import {
  STORAGE_KEY,
  createDefaultState,
  loadState,
  saveState,
  validateState,
} from "../storage.js";
import { assert, assertDeepEqual, assertEqual } from "./test-harness.js";

function createValidState() {
  return {
    version: 1,
    enabled: true,
    profiles: [
      {
        id: "profile-1",
        name: "Private Service",
        enabled: true,
        pattern: "domain.com/private/*",
        updatedAt: 1783785600000,
        headers: [
          {
            id: "header-1",
            name: "X-Access-Key",
            value: "secret-value",
            enabled: true,
          },
        ],
      },
    ],
  };
}

function createStorageArea({ storedValues = {}, getError, setError } = {}) {
  const calls = {
    get: [],
    set: [],
  };

  return {
    calls,
    async get(key) {
      calls.get.push(key);
      if (getError) {
        throw getError;
      }
      return storedValues;
    },
    async set(values) {
      calls.set.push(values);
      if (setError) {
        throw setError;
      }
    },
  };
}

function assertFailure(result, code, message) {
  assertEqual(result.ok, false, `${message}（应失败）`);
  assertEqual(result.error?.code, code, `${message}（错误码）`);
  assert(!Object.hasOwn(result, "state"), `${message}（失败结果不应包含 state）`);
}

export const storageTests = [
  {
    name: "存储：缺失键返回互不共享的默认状态且不写入",
    async run() {
      const storageArea = createStorageArea();
      const first = await loadState(storageArea);
      const second = await loadState(storageArea);

      assertEqual(first.ok, true, "首次读取应成功");
      assertEqual(first.source, "default", "首次读取来源不正确");
      assertDeepEqual(first.state, createDefaultState(), "默认状态不正确");
      assert(first.state !== second.state, "默认状态对象不应共享");
      assert(first.state.profiles !== second.state.profiles, "默认 profiles 数组不应共享");
      assertEqual(storageArea.calls.set.length, 0, "缺失键时不应写入");
    },
  },
  {
    name: "存储：读取有效 v1 状态",
    async run() {
      const state = createValidState();
      const storageArea = createStorageArea({
        storedValues: { [STORAGE_KEY]: state },
      });
      const result = await loadState(storageArea);

      assertEqual(result.ok, true, "读取应成功");
      assertEqual(result.source, "storage", "读取来源不正确");
      assertDeepEqual(result.state, state, "读取状态不正确");
      assertDeepEqual(storageArea.calls.get, [STORAGE_KEY], "读取键不正确");
      assertEqual(storageArea.calls.set.length, 0, "读取不应写入");
    },
  },
  {
    name: "存储：写入有效 v1 状态且仅使用单一存储键",
    async run() {
      const state = createValidState();
      const storageArea = createStorageArea();
      const result = await saveState(state, storageArea);

      assertDeepEqual(result, { ok: true }, "写入结果不正确");
      assertEqual(storageArea.calls.set.length, 1, "应执行一次写入");
      assertDeepEqual(storageArea.calls.set[0], { [STORAGE_KEY]: state }, "写入内容不正确");
    },
  },
  {
    name: "存储：严格拒绝非对象及顶层字段偏差",
    run() {
      const valid = createValidState();
      const cases = [
        null,
        [],
        { enabled: true, profiles: [] },
        { ...valid, unexpected: true },
      ];

      for (const candidate of cases) {
        assertFailure(validateState(candidate), "invalid_state", "顶层结构偏差");
      }
    },
  },
  {
    name: "存储：严格拒绝配置和请求头字段偏差",
    run() {
      const valid = createValidState();
      const profile = valid.profiles[0];
      const header = profile.headers[0];
      const { name: omittedProfileName, ...profileWithoutName } = profile;
      const { value: omittedHeaderValue, ...headerWithoutValue } = header;
      const cases = [
        { ...valid, profiles: [profileWithoutName] },
        { ...valid, profiles: [{ ...profile, unexpected: true }] },
        { ...valid, profiles: [{ ...profile, headers: [headerWithoutValue] }] },
        { ...valid, profiles: [{ ...profile, headers: [{ ...header, unexpected: true }] }] },
      ];

      for (const candidate of cases) {
        assertFailure(validateState(candidate), "invalid_state", "嵌套结构偏差");
      }
    },
  },
  {
    name: "存储：拒绝错误字段类型和非法时间戳",
    run() {
      const valid = createValidState();
      const profile = valid.profiles[0];
      const header = profile.headers[0];
      const cases = [
        { ...valid, enabled: "true" },
        { ...valid, profiles: [{ ...profile, name: 42 }] },
        { ...valid, profiles: [{ ...profile, headers: [{ ...header, value: 42 }] }] },
        { ...valid, profiles: [{ ...profile, updatedAt: -1 }] },
        { ...valid, profiles: [{ ...profile, updatedAt: Number.MAX_SAFE_INTEGER + 1 }] },
      ];

      for (const candidate of cases) {
        assertFailure(validateState(candidate), "invalid_state", "字段类型或时间戳错误");
      }
    },
  },
  {
    name: "存储：拒绝空白或重复的配置 ID",
    run() {
      const valid = createValidState();
      const profile = valid.profiles[0];
      const blankId = { ...valid, profiles: [{ ...profile, id: "   " }] };
      const duplicateId = {
        ...valid,
        profiles: [profile, { ...profile, name: "Second profile" }],
      };

      assertFailure(validateState(blankId), "invalid_state", "空白配置 ID");
      assertFailure(validateState(duplicateId), "invalid_state", "重复配置 ID");
    },
  },
  {
    name: "存储：拒绝空白或配置内重复的请求头 ID",
    run() {
      const valid = createValidState();
      const profile = valid.profiles[0];
      const header = profile.headers[0];
      const blankId = {
        ...valid,
        profiles: [{ ...profile, headers: [{ ...header, id: "" }] }],
      };
      const duplicateId = {
        ...valid,
        profiles: [{ ...profile, headers: [header, { ...header, name: "X-Second" }] }],
      };

      assertFailure(validateState(blankId), "invalid_state", "空白请求头 ID");
      assertFailure(validateState(duplicateId), "invalid_state", "重复请求头 ID");
    },
  },
  {
    name: "存储：区分未知版本与损坏版本字段",
    run() {
      for (const version of [0, 2]) {
        const result = validateState({ ...createValidState(), version });
        assertFailure(result, "unsupported_version", `未知版本 ${version}`);
        assertEqual(result.error.foundVersion, version, "未知版本详情不正确");
      }

      for (const candidate of [
        { enabled: true, profiles: [] },
        { ...createValidState(), version: "2" },
      ]) {
        assertFailure(validateState(candidate), "invalid_state", "损坏版本字段");
      }
    },
  },
  {
    name: "存储：读取损坏数据不会写回或返回状态",
    async run() {
      const storageArea = createStorageArea({
        storedValues: { [STORAGE_KEY]: { version: 1 } },
      });
      const result = await loadState(storageArea);

      assertFailure(result, "invalid_state", "损坏数据读取");
      assertEqual(storageArea.calls.set.length, 0, "损坏数据不应被覆盖");
    },
  },
  {
    name: "存储：读取未知版本不会写回或返回状态",
    async run() {
      const storageArea = createStorageArea({
        storedValues: { [STORAGE_KEY]: { ...createValidState(), version: 2 } },
      });
      const result = await loadState(storageArea);

      assertFailure(result, "unsupported_version", "未知版本读取");
      assertEqual(storageArea.calls.set.length, 0, "未知版本不应被覆盖");
    },
  },
  {
    name: "存储：读取异常返回明确错误且保留原因",
    async run() {
      const cause = new Error("read failed");
      const result = await loadState(createStorageArea({ getError: cause }));

      assertFailure(result, "storage_read_failed", "读取异常");
      assertEqual(result.error.cause, cause, "读取异常原因不正确");
    },
  },
  {
    name: "存储：写入异常返回明确错误且保留原因",
    async run() {
      const cause = new Error("write failed");
      const storageArea = createStorageArea({ setError: cause });
      const result = await saveState(createValidState(), storageArea);

      assertFailure(result, "storage_write_failed", "写入异常");
      assertEqual(result.error.cause, cause, "写入异常原因不正确");
      assertEqual(storageArea.calls.set.length, 1, "有效状态应尝试一次写入");
    },
  },
  {
    name: "存储：无效状态在调用写入 API 前被拒绝",
    async run() {
      const storageArea = createStorageArea();
      const result = await saveState({ version: 1 }, storageArea);

      assertFailure(result, "invalid_state", "无效状态写入");
      assertEqual(storageArea.calls.set.length, 0, "无效状态不应调用写入 API");
    },
  },
  {
    name: "存储：未知版本在调用写入 API 前被拒绝",
    async run() {
      const storageArea = createStorageArea();
      const result = await saveState({ ...createValidState(), version: 2 }, storageArea);

      assertFailure(result, "unsupported_version", "未知版本写入");
      assertEqual(storageArea.calls.set.length, 0, "未知版本不应调用写入 API");
    },
  },
];
