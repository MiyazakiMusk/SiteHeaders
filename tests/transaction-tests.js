import { STORAGE_KEY, createDefaultState } from "../storage.js";
import {
  commitStateChange,
  prepareStateChange,
  reconcileStoredState,
} from "../transaction.js";
import { assert, assertDeepEqual, assertEqual } from "./test-harness.js";

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function createHeader(overrides = {}) {
  return {
    id: "header-1",
    name: "X-Access-Key",
    value: "secret-value",
    enabled: true,
    ...overrides,
  };
}

function createProfile(overrides = {}) {
  return {
    id: "profile-1",
    name: "Example",
    pattern: "example.com/*",
    enabled: true,
    updatedAt: 1,
    headers: [createHeader()],
    ...overrides,
  };
}

function createState(profiles = [], overrides = {}) {
  return {
    version: 1,
    enabled: true,
    profiles,
    ...overrides,
  };
}

function createStorageArea(initialState, { getError, setResults = [] } = {}) {
  let values = initialState === undefined ? {} : { [STORAGE_KEY]: clone(initialState) };
  const calls = { get: [], set: [] };
  let setIndex = 0;

  return {
    calls,
    async get(key) {
      calls.get.push(key);
      if (getError) {
        throw getError;
      }
      return clone(values);
    },
    async set(nextValues) {
      calls.set.push(clone(nextValues));
      const result = setResults[setIndex];
      setIndex += 1;
      if (result instanceof Error) {
        throw result;
      }
      values = clone(nextValues);
    },
    snapshot() {
      return clone(values);
    },
  };
}

function createDnrApi({ rules = [], regexResult = { isSupported: true }, updateResults = [] } = {}) {
  let currentRules = clone(rules);
  const calls = { regex: [], get: 0, update: [] };
  let updateIndex = 0;

  return {
    calls,
    async isRegexSupported(options) {
      calls.regex.push(clone(options));
      if (regexResult instanceof Error) {
        throw regexResult;
      }
      return clone(regexResult);
    },
    async getDynamicRules() {
      calls.get += 1;
      return clone(currentRules);
    },
    async updateDynamicRules(options) {
      calls.update.push(clone(options));
      const result = updateResults[updateIndex];
      updateIndex += 1;
      if (result instanceof Error) {
        throw result;
      }
      currentRules = clone(options.addRules ?? []);
    },
    snapshot() {
      return clone(currentRules);
    },
  };
}

function createPermissionsApi({
  origins = [],
  requestResult = true,
  removeResults = [],
  getAllError,
  events,
} = {}) {
  const granted = new Set(origins);
  const calls = { getAll: 0, request: [], remove: [] };
  let removeIndex = 0;

  return {
    calls,
    async getAll() {
      calls.getAll += 1;
      if (getAllError) {
        throw getAllError;
      }
      return { origins: [...granted] };
    },
    async request(options) {
      events?.push("permission.request");
      calls.request.push(clone(options));
      if (requestResult instanceof Error) {
        throw requestResult;
      }
      if (requestResult) {
        for (const origin of options.origins) {
          granted.add(origin);
        }
      }
      return requestResult;
    },
    async remove(options) {
      calls.remove.push(clone(options));
      const result = removeResults[removeIndex] ?? true;
      removeIndex += 1;
      if (result instanceof Error) {
        throw result;
      }
      if (result) {
        for (const origin of options.origins) {
          granted.delete(origin);
        }
      }
      return result;
    },
    snapshot() {
      return [...granted].sort();
    },
  };
}

function assertFailure(result, code, message) {
  assertEqual(result.ok, false, `${message}（应失败）`);
  assertEqual(result.error?.code, code, `${message}（错误码）`);
}

function createSuccessfulOptions(previousState, overrides = {}) {
  return {
    storageArea: createStorageArea(previousState),
    dnrApi: createDnrApi(),
    permissionsApi: createPermissionsApi(),
    ...overrides,
  };
}

export const transactionTests = [
  {
    name: "事务：准备新增配置并规范化最小权限",
    run() {
      const plan = prepareStateChange(
        createDefaultState(),
        createState([createProfile({ name: "  Example  ", pattern: "HTTPS://EXAMPLE.COM/*" })]),
      );

      assertEqual(plan.ok, true, "准备应成功");
      assertEqual(plan.nextState.profiles[0].name, "Example", "名称应规范化");
      assertEqual(plan.nextState.profiles[0].pattern, "example.com/*", "模式应规范化");
      assertDeepEqual(plan.requestOrigins, ["https://example.com/*"], "应只申请目标 origin");
      assertEqual(plan.rules.length, 2, "启用配置应预编译两条规则");
    },
  },
  {
    name: "事务：通配授权覆盖精确与子域权限",
    run() {
      const nextState = createState([createProfile({ pattern: "*.example.com/*" })]);
      const plan = prepareStateChange(createDefaultState(), nextState, ["https://*/*"]);

      assertEqual(plan.ok, true, "准备应成功");
      assertDeepEqual(
        plan.requiredOrigins,
        ["https://*.example.com/*", "https://example.com/*"],
        "通配配置应明确保留两项 origin",
      );
      assertDeepEqual(plan.requestOrigins, [], "全 HTTPS 授权应覆盖所需 origin");
    },
  },
  {
    name: "事务：六类状态变更均可形成确定计划",
    run() {
      const original = createState([createProfile()]);
      const cases = [
        [createDefaultState(), original, "新增"],
        [original, createState([createProfile({ pattern: "other.example/*", updatedAt: 2 })]), "编辑"],
        [original, createDefaultState(), "删除"],
        [original, { ...original, enabled: false }, "总开关"],
        [original, createState([createProfile({ enabled: false })]), "配置开关"],
        [original, createState([createProfile({ headers: [createHeader({ enabled: false })] })]), "请求头开关"],
      ];

      for (const [previousState, nextState, label] of cases) {
        const plan = prepareStateChange(previousState, nextState, ["https://example.com/*"]);
        assertEqual(plan.ok, true, `${label}应可准备`);
      }

      const headerOff = prepareStateChange(
        original,
        createState([createProfile({ headers: [createHeader({ enabled: false })] })]),
        ["https://example.com/*"],
      );
      assertDeepEqual(headerOff.rules, [], "最后一条请求头关闭后应生成零条规则");
      assertDeepEqual(headerOff.requiredOrigins, ["https://example.com/*"], "关闭请求头后仍应保留授权");
    },
  },
  {
    name: "事务：允许删除旧状态中的业务异常配置",
    async run() {
      const previousState = createState([createProfile({ name: "" })]);
      const permissionsApi = createPermissionsApi({ origins: ["https://example.com/*"] });
      const plan = prepareStateChange(previousState, createDefaultState(), permissionsApi.snapshot());

      assertEqual(plan.ok, true, "业务异常旧配置不应阻止修复事务");
      assertDeepEqual(plan.unusedOrigins, ["https://example.com/*"], "仍应识别可撤销的旧 origin");

      const result = await commitStateChange(plan, {
        ...createSuccessfulOptions(previousState, { permissionsApi }),
        removeUnusedPermissions: true,
      });
      assertEqual(result.ok, true, "删除业务异常配置应成功");
      assertDeepEqual(result.permissionCleanup.removed, ["https://example.com/*"], "应撤销旧授权");
    },
  },
  {
    name: "事务：权限申请在异步持久化前启动并成功提交",
    async run() {
      const events = [];
      const previousState = createDefaultState();
      const nextState = createState([createProfile()]);
      const storageArea = createStorageArea(previousState);
      const originalSet = storageArea.set.bind(storageArea);
      storageArea.set = async (values) => {
        events.push("storage.set");
        return originalSet(values);
      };
      const permissionsApi = createPermissionsApi({ events });
      const dnrApi = createDnrApi();
      const plan = prepareStateChange(previousState, nextState);
      const result = await commitStateChange(plan, { storageArea, permissionsApi, dnrApi });

      assertEqual(result.ok, true, "提交应成功");
      assertEqual(events[0], "permission.request", "权限申请必须先于存储写入启动");
      assertEqual(events[1], "storage.set", "授权后才应写入存储");
      assertEqual(storageArea.calls.set.length, 1, "应写入一次新状态");
      assertEqual(dnrApi.calls.update.length, 1, "应原子更新一次规则");
      assertDeepEqual(permissionsApi.snapshot(), ["https://example.com/*"], "应保留新授权");
    },
  },
  {
    name: "事务：已有授权不重复申请",
    async run() {
      const previousState = createDefaultState();
      const nextState = createState([createProfile()]);
      const permissionsApi = createPermissionsApi({ origins: ["https://example.com/*"] });
      const plan = prepareStateChange(previousState, nextState, permissionsApi.snapshot());
      const result = await commitStateChange(
        plan,
        createSuccessfulOptions(previousState, { permissionsApi }),
      );

      assertEqual(result.ok, true, "提交应成功");
      assertEqual(permissionsApi.calls.request.length, 0, "已有授权不应重复申请");
    },
  },
  {
    name: "事务：权限拒绝不写存储或规则",
    async run() {
      const previousState = createDefaultState();
      const storageArea = createStorageArea(previousState);
      const dnrApi = createDnrApi();
      const permissionsApi = createPermissionsApi({ requestResult: false });
      const plan = prepareStateChange(previousState, createState([createProfile()]));
      const result = await commitStateChange(plan, { storageArea, dnrApi, permissionsApi });

      assertFailure(result, "permission_denied", "权限拒绝");
      assertEqual(storageArea.calls.set.length, 0, "拒绝后不应写存储");
      assertEqual(dnrApi.calls.update.length, 0, "拒绝后不应更新规则");
    },
  },
  {
    name: "事务：权限申请异常不写存储或规则",
    async run() {
      const previousState = createDefaultState();
      const options = createSuccessfulOptions(previousState, {
        permissionsApi: createPermissionsApi({ requestResult: new Error("request failed") }),
      });
      const plan = prepareStateChange(previousState, createState([createProfile()]));
      const result = await commitStateChange(plan, options);

      assertFailure(result, "permission_request_failed", "权限申请异常");
      assertEqual(options.storageArea.calls.set.length, 0, "异常后不应写存储");
      assertEqual(options.dnrApi.calls.update.length, 0, "异常后不应更新规则");
    },
  },
  {
    name: "事务：正则不支持时回收新授权且不写存储",
    async run() {
      const previousState = createDefaultState();
      const permissionsApi = createPermissionsApi();
      const options = createSuccessfulOptions(previousState, {
        permissionsApi,
        dnrApi: createDnrApi({ regexResult: { isSupported: false, reason: "syntaxError" } }),
      });
      const plan = prepareStateChange(previousState, createState([createProfile()]));
      const result = await commitStateChange(plan, options);

      assertFailure(result, "unsupported_regex", "正则不支持");
      assertDeepEqual(result.permissionCleanup.removed, ["https://example.com/*"], "应回收新授权");
      assertEqual(options.storageArea.calls.set.length, 0, "正则失败不应写存储");
    },
  },
  {
    name: "事务：存储失败不更新规则并回收新授权",
    async run() {
      const previousState = createDefaultState();
      const storageArea = createStorageArea(previousState, {
        setResults: [new Error("storage failed")],
      });
      const permissionsApi = createPermissionsApi();
      const dnrApi = createDnrApi();
      const plan = prepareStateChange(previousState, createState([createProfile()]));
      const result = await commitStateChange(plan, { storageArea, permissionsApi, dnrApi });

      assertFailure(result, "storage_write_failed", "存储失败");
      assertEqual(dnrApi.calls.update.length, 0, "存储失败不应更新规则");
      assertDeepEqual(result.permissionCleanup.removed, ["https://example.com/*"], "应回收新授权");
    },
  },
  {
    name: "事务：DNR 失败恢复旧存储和新授权",
    async run() {
      const previousState = createDefaultState();
      const storageArea = createStorageArea(previousState);
      const permissionsApi = createPermissionsApi();
      const dnrApi = createDnrApi({ updateResults: [new Error("dnr failed")] });
      const plan = prepareStateChange(previousState, createState([createProfile()]));
      const result = await commitStateChange(plan, { storageArea, permissionsApi, dnrApi });

      assertFailure(result, "dnr_update_failed", "DNR 失败");
      assertEqual(result.rollback.storageRestored, true, "应报告存储已恢复");
      assertEqual(storageArea.calls.set.length, 2, "应先写新状态再恢复旧状态");
      assertDeepEqual(storageArea.snapshot(), { [STORAGE_KEY]: previousState }, "最终应保留旧状态");
      assertDeepEqual(result.permissionCleanup.removed, ["https://example.com/*"], "应回收新授权");
    },
  },
  {
    name: "事务：旧存储恢复失败返回阻塞错误",
    async run() {
      const previousState = createDefaultState();
      const storageArea = createStorageArea(previousState, {
        setResults: [undefined, new Error("rollback failed")],
      });
      const plan = prepareStateChange(previousState, createState([createProfile()]));
      const result = await commitStateChange(plan, {
        storageArea,
        permissionsApi: createPermissionsApi(),
        dnrApi: createDnrApi({ updateResults: [new Error("dnr failed")] }),
      });

      assertFailure(result, "rollback_failed", "回滚失败");
      assertEqual(result.error.primaryError.code, "dnr_update_failed", "应保留主要错误");
      assertEqual(result.error.rollbackError.code, "storage_write_failed", "应保留回滚错误");
    },
  },
  {
    name: "事务：失败后的授权回收异常准确保留 origin",
    async run() {
      const previousState = createDefaultState();
      const permissionsApi = createPermissionsApi({ removeResults: [new Error("remove failed")] });
      const plan = prepareStateChange(previousState, createState([createProfile()]));
      const result = await commitStateChange(plan, {
        storageArea: createStorageArea(previousState, {
          setResults: [new Error("storage failed")],
        }),
        permissionsApi,
        dnrApi: createDnrApi(),
      });

      assertFailure(result, "storage_write_failed", "主要失败应保留");
      assertEqual(result.permissionCleanup.ok, false, "权限回收失败应可见");
      assertDeepEqual(result.permissionCleanup.retained, ["https://example.com/*"], "应列出保留授权");
    },
  },
  {
    name: "事务：状态冲突不覆盖新状态并回收新授权",
    async run() {
      const previousState = createDefaultState();
      const changedState = createState([createProfile({ id: "outside-change" })]);
      const permissionsApi = createPermissionsApi();
      const storageArea = createStorageArea(changedState);
      const plan = prepareStateChange(previousState, createState([createProfile()]));
      const result = await commitStateChange(plan, {
        storageArea,
        permissionsApi,
        dnrApi: createDnrApi(),
      });

      assertFailure(result, "state_conflict", "状态冲突");
      assertEqual(storageArea.calls.set.length, 0, "冲突时不应覆盖存储");
      assertDeepEqual(result.permissionCleanup.removed, ["https://example.com/*"], "应回收新授权");
    },
  },
  {
    name: "事务：删除默认保留授权并返回撤权候选",
    async run() {
      const previousState = createState([createProfile()]);
      const permissionsApi = createPermissionsApi({ origins: ["https://example.com/*"] });
      const plan = prepareStateChange(previousState, createDefaultState(), permissionsApi.snapshot());
      const result = await commitStateChange(
        plan,
        createSuccessfulOptions(previousState, { permissionsApi }),
      );

      assertEqual(result.ok, true, "删除应成功");
      assertDeepEqual(result.unusedOrigins, ["https://example.com/*"], "应返回撤权候选");
      assertDeepEqual(result.permissionCleanup.retained, ["https://example.com/*"], "默认应保留授权");
      assertEqual(permissionsApi.calls.remove.length, 0, "未确认时不应撤权");
    },
  },
  {
    name: "事务：确认后撤销不再使用的授权",
    async run() {
      const previousState = createState([createProfile()]);
      const permissionsApi = createPermissionsApi({ origins: ["https://example.com/*"] });
      const plan = prepareStateChange(previousState, createDefaultState(), permissionsApi.snapshot());
      const result = await commitStateChange(plan, {
        ...createSuccessfulOptions(previousState, { permissionsApi }),
        removeUnusedPermissions: true,
      });

      assertEqual(result.ok, true, "删除应成功");
      assertEqual(result.permissionCleanup.ok, true, "撤权应成功");
      assertDeepEqual(result.permissionCleanup.removed, ["https://example.com/*"], "应撤销候选授权");
    },
  },
  {
    name: "事务：拒绝撤权不阻止配置删除",
    async run() {
      const previousState = createState([createProfile()]);
      const permissionsApi = createPermissionsApi({
        origins: ["https://example.com/*"],
        removeResults: [false],
      });
      const plan = prepareStateChange(previousState, createDefaultState(), permissionsApi.snapshot());
      const result = await commitStateChange(plan, {
        ...createSuccessfulOptions(previousState, { permissionsApi }),
        removeUnusedPermissions: true,
      });

      assertEqual(result.ok, true, "配置删除仍应成功");
      assertEqual(result.permissionCleanup.ok, false, "撤权拒绝应明确反馈");
      assertDeepEqual(result.permissionCleanup.retained, ["https://example.com/*"], "应显示授权仍保留");
    },
  },
  {
    name: "事务：撤权异常不回滚已完成的配置删除",
    async run() {
      const previousState = createState([createProfile()]);
      const permissionsApi = createPermissionsApi({
        origins: ["https://example.com/*"],
        removeResults: [new Error("remove failed")],
      });
      const plan = prepareStateChange(previousState, createDefaultState(), permissionsApi.snapshot());
      const options = createSuccessfulOptions(previousState, { permissionsApi });
      const result = await commitStateChange(plan, {
        ...options,
        removeUnusedPermissions: true,
      });

      assertEqual(result.ok, true, "配置删除仍应成功");
      assertEqual(result.permissionCleanup.ok, false, "撤权异常应明确反馈");
      assertEqual(result.permissionCleanup.error.code, "permission_remove_failed", "撤权错误码应准确");
      assertDeepEqual(
        options.storageArea.snapshot(),
        { [STORAGE_KEY]: createDefaultState() },
        "已提交的删除不应因撤权异常回滚",
      );
    },
  },
  {
    name: "恢复：有效配置修复规则漂移",
    async run() {
      const state = createState([createProfile()]);
      const dnrApi = createDnrApi({ rules: [{ id: 999, priority: 1 }] });
      const result = await reconcileStoredState({
        storageArea: createStorageArea(state),
        permissionsApi: createPermissionsApi({ origins: ["https://example.com/*"] }),
        dnrApi,
      });

      assertEqual(result.ok, true, "恢复应成功");
      assertEqual(result.issues.length, 0, "不应报告问题");
      assertEqual(result.rules.length, 2, "应恢复两条有效规则");
      assertEqual(dnrApi.calls.update.length, 1, "应原子替换漂移规则");
    },
  },
  {
    name: "恢复：缺权配置不影响其他有效配置",
    async run() {
      const valid = createProfile({ id: "valid", pattern: "valid.example/*" });
      const missing = createProfile({ id: "missing", pattern: "missing.example/*" });
      const result = await reconcileStoredState({
        storageArea: createStorageArea(createState([valid, missing])),
        permissionsApi: createPermissionsApi({ origins: ["https://valid.example/*"] }),
        dnrApi: createDnrApi(),
      });

      assertEqual(result.ok, true, "部分恢复应成功");
      assertEqual(result.issues.length, 1, "应报告一个缺权配置");
      assertEqual(result.issues[0].code, "permission_missing", "问题类型应准确");
      assertEqual(result.rules.length, 2, "有效配置规则应保留");
    },
  },
  {
    name: "恢复：业务异常配置不清除其他有效配置",
    async run() {
      const valid = createProfile({ id: "valid" });
      const invalid = createProfile({ id: "invalid", name: "" });
      const result = await reconcileStoredState({
        storageArea: createStorageArea(createState([valid, invalid])),
        permissionsApi: createPermissionsApi({ origins: ["https://example.com/*"] }),
        dnrApi: createDnrApi(),
      });

      assertEqual(result.ok, true, "部分恢复应成功");
      assertEqual(result.issues[0].code, "invalid_profile_name", "应报告业务校验错误");
      assertEqual(result.rules.length, 2, "有效配置规则应保留");
    },
  },
  {
    name: "恢复：单个正则检查异常不清除其他有效配置",
    async run() {
      const first = createProfile({ id: "first", pattern: "first.example/*" });
      const second = createProfile({ id: "second", pattern: "second.example/*" });
      const dnrApi = createDnrApi();
      let regexCalls = 0;
      const originalCheck = dnrApi.isRegexSupported.bind(dnrApi);
      dnrApi.isRegexSupported = async (options) => {
        regexCalls += 1;
        if (regexCalls === 2) {
          throw new Error("regex check failed");
        }
        return originalCheck(options);
      };
      const result = await reconcileStoredState({
        storageArea: createStorageArea(createState([first, second])),
        permissionsApi: createPermissionsApi({
          origins: ["https://first.example/*", "https://second.example/*"],
        }),
        dnrApi,
      });

      assertEqual(result.ok, true, "部分恢复应成功");
      assertEqual(result.issues.length, 1, "应报告一个正则检查异常");
      assertEqual(result.issues[0].code, "regex_check_failed", "问题类型应准确");
      assertEqual(result.rules.length, 2, "另一配置规则应保留");
    },
  },
  {
    name: "恢复：顶层损坏时保留存储并清空派生规则",
    async run() {
      const storageArea = createStorageArea({ version: 1 });
      const dnrApi = createDnrApi({ rules: [{ id: 7, priority: 1 }] });
      const before = storageArea.snapshot();
      const result = await reconcileStoredState({
        storageArea,
        permissionsApi: createPermissionsApi(),
        dnrApi,
      });

      assertFailure(result, "invalid_state", "损坏状态");
      assertEqual(result.recovery.ok, true, "应成功执行失败关闭");
      assertDeepEqual(dnrApi.snapshot(), [], "派生规则应清空");
      assertDeepEqual(storageArea.snapshot(), before, "损坏存储不得覆盖");
    },
  },
  {
    name: "恢复：权限读取异常时清空规则且保留配置",
    async run() {
      const state = createState([createProfile()]);
      const storageArea = createStorageArea(state);
      const dnrApi = createDnrApi({ rules: [{ id: 7, priority: 1 }] });
      const result = await reconcileStoredState({
        storageArea,
        permissionsApi: createPermissionsApi({ getAllError: new Error("getAll failed") }),
        dnrApi,
      });

      assertFailure(result, "permission_read_failed", "权限读取异常");
      assertEqual(result.recovery.ok, true, "应成功执行失败关闭");
      assertDeepEqual(dnrApi.snapshot(), [], "派生规则应清空");
      assertDeepEqual(storageArea.snapshot(), { [STORAGE_KEY]: state }, "配置应保留");
    },
  },
];
