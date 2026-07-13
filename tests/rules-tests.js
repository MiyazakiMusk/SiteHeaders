import { compileDynamicRules, replaceDynamicRules } from "../rules.js";
import { assert, assertDeepEqual, assertEqual } from "./test-harness.js";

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
    name: "Private Service",
    enabled: true,
    pattern: "example.com/*",
    updatedAt: 100,
    headers: [createHeader()],
    ...overrides,
  };
}

function createState(profiles = [createProfile()], overrides = {}) {
  return {
    version: 1,
    enabled: true,
    profiles,
    ...overrides,
  };
}

function requireRules(state) {
  const result = compileDynamicRules(state);
  assertEqual(result.ok, true, "规则应编译成功");
  return result.rules;
}

function ruleForValue(rules, value) {
  return rules.find((rule) => rule.action.requestHeaders.some((header) => header.value === value));
}

function rulesForValue(rules, value) {
  return rules.filter((rule) => rule.action.requestHeaders.some((header) => header.value === value));
}

function assertFailure(result, code, message) {
  assertEqual(result.ok, false, `${message}（应失败）`);
  assertEqual(result.error?.code, code, `${message}（错误码）`);
  assert(!("rules" in result), `${message}（失败结果不应包含规则）`);
}

export const rulesTests = [
  {
    name: "规则：总开关关闭时不校验或编译配置",
    run() {
      const invalidProfile = createProfile({ name: "", pattern: "http://example.com/*" });
      assertDeepEqual(requireRules(createState([invalidProfile], { enabled: false })), [], "总开关应清空规则");
    },
  },
  {
    name: "规则：只编译启用配置和启用请求头",
    run() {
      const enabled = createProfile({
        headers: [
          createHeader(),
          createHeader({ id: "header-2", name: "X-Disabled", value: "disabled", enabled: false }),
        ],
      });
      const disabled = createProfile({
        id: "profile-2",
        enabled: false,
        name: "",
        pattern: "invalid",
        headers: [],
      });
      const rules = requireRules(createState([disabled, enabled]));

      assertEqual(rules.length, 2, "启用配置应生成主框架和非主框架规则");
      for (const rule of rules) {
        assertDeepEqual(
          rule.action.requestHeaders,
          [{ header: "X-Access-Key", operation: "set", value: "secret-value" }],
          "只应保留启用请求头",
        );
      }
    },
  },
  {
    name: "规则：全部请求头关闭的配置生成零条规则",
    run() {
      const profile = createProfile({
        headers: [createHeader({ enabled: false })],
      });

      assertDeepEqual(requireRules(createState([profile])), [], "无启用请求头时不应生成空动作规则");
    },
  },
  {
    name: "规则：生成目标 URL 全资源类型的确定 DNR 结构",
    run() {
      const rules = requireRules(createState());
      const [mainFrameRule, nonMainFrameRule] = rules;

      assertEqual(rules.length, 2, "单个配置应生成两条互斥资源类型规则");
      for (const rule of rules) {
        assert(Number.isInteger(rule.id) && rule.id >= 1 && rule.id <= 0x7fffffff, "规则 ID 范围不正确");
        assertEqual(rule.priority, 1, "同配置规则 priority 不正确");
        assertEqual(rule.action.type, "modifyHeaders", "动作类型不正确");
      }
      assert(mainFrameRule.id !== nonMainFrameRule.id, "同配置两条规则 ID 必须不同");
      assertDeepEqual(
        mainFrameRule.condition,
        {
          regexFilter: "^https://example\\.com(:[0-9]+)?/.*$",
          isUrlFilterCaseSensitive: true,
          resourceTypes: ["main_frame"],
        },
        "主框架规则条件不正确",
      );
      assertDeepEqual(
        nonMainFrameRule.condition,
        {
          regexFilter: "^https://example\\.com(:[0-9]+)?/.*$",
          isUrlFilterCaseSensitive: true,
          excludedResourceTypes: ["main_frame"],
        },
        "非主框架规则条件不正确",
      );
    },
  },
  {
    name: "规则：同一配置的多请求头按名称确定排序",
    run() {
      const profile = createProfile({
        headers: [
          createHeader({ id: "header-z", name: "X-Zeta", value: "zeta" }),
          createHeader({ id: "header-a", name: "Authorization", value: "Bearer value" }),
        ],
      });
      const rules = requireRules(createState([profile]));

      for (const rule of rules) {
        assertDeepEqual(
          rule.action.requestHeaders,
          [
            { header: "Authorization", operation: "set", value: "Bearer value" },
            { header: "X-Zeta", operation: "set", value: "zeta" },
          ],
          "请求头输出顺序不确定",
        );
      }
    },
  },
  {
    name: "规则：路径具体度优先于其余冲突维度",
    run() {
      const broad = createProfile({
        id: "a-broad",
        pattern: "example.com/*",
        updatedAt: 999,
        headers: [createHeader({ value: "broad" })],
      });
      const specific = createProfile({
        id: "z-specific",
        pattern: "*.example.com/private/*",
        updatedAt: 1,
        headers: [createHeader({ value: "specific" })],
      });
      const rules = requireRules(createState([broad, specific]));

      assert(
        ruleForValue(rules, "specific").priority > ruleForValue(rules, "broad").priority,
        "更具体路径应具有更高 priority",
      );
    },
  },
  {
    name: "规则：精确域优先于通配域",
    run() {
      const wildcard = createProfile({
        id: "a-wildcard",
        pattern: "*.example.com/private/*",
        updatedAt: 999,
        headers: [createHeader({ value: "wildcard" })],
      });
      const exact = createProfile({
        id: "z-exact",
        pattern: "example.com/private/*",
        updatedAt: 1,
        headers: [createHeader({ value: "exact" })],
      });
      const rules = requireRules(createState([wildcard, exact]));

      assert(
        ruleForValue(rules, "exact").priority > ruleForValue(rules, "wildcard").priority,
        "精确域应具有更高 priority",
      );
    },
  },
  {
    name: "规则：更新时间和稳定标识完成最终决胜",
    run() {
      const older = createProfile({
        id: "z-older",
        updatedAt: 10,
        headers: [createHeader({ value: "older" })],
      });
      const newer = createProfile({
        id: "m-newer",
        updatedAt: 20,
        headers: [createHeader({ value: "newer" })],
      });
      const firstId = createProfile({
        id: "a-first",
        updatedAt: 30,
        headers: [createHeader({ value: "first-id" })],
      });
      const lastId = createProfile({
        id: "b-last",
        updatedAt: 30,
        headers: [createHeader({ value: "last-id" })],
      });
      const rules = requireRules(createState([older, lastId, newer, firstId]));

      assert(ruleForValue(rules, "newer").priority > ruleForValue(rules, "older").priority, "更新时间决胜错误");
      assert(ruleForValue(rules, "first-id").priority > ruleForValue(rules, "last-id").priority, "稳定 ID 决胜错误");
      assertEqual(new Set(rules.map(({ priority }) => priority)).size, 4, "不同配置的 priority 必须互不相同");
      for (const value of ["older", "newer", "first-id", "last-id"]) {
        const profileRules = rulesForValue(rules, value);
        assertEqual(profileRules.length, 2, "每个配置应生成两条规则");
        assertEqual(profileRules[0].priority, profileRules[1].priority, "同配置规则应共享 priority");
      }
    },
  },
  {
    name: "规则：同名头由最高优先级设置且不同名头可共同生效",
    run() {
      const broad = createProfile({
        id: "profile-broad",
        headers: [
          createHeader({ value: "broad-key" }),
          createHeader({ id: "header-trace", name: "X-Trace", value: "trace" }),
        ],
      });
      const specific = createProfile({
        id: "profile-specific",
        pattern: "example.com/private/*",
        headers: [createHeader({ value: "specific-key" })],
      });
      const rules = requireRules(createState([broad, specific]));
      const high = ruleForValue(rules, "specific-key");
      const low = ruleForValue(rules, "broad-key");

      assert(high.priority > low.priority, "同名头的胜出规则 priority 不正确");
      assert(low.action.requestHeaders.some(({ header }) => header === "X-Trace"), "低优先级规则的不同名头应保留");
    },
  },
  {
    name: "规则：重复编译、输入重排和哈希碰撞保持确定",
    run() {
      const costarring = createProfile({
        id: "costarring",
        headers: [
          createHeader({ id: "header-z", name: "X-Zeta", value: "zeta" }),
          createHeader({ id: "header-a", name: "X-Alpha", value: "alpha" }),
        ],
      });
      const liquid = createProfile({
        id: "liquid",
        pattern: "example.com/private/*",
        headers: [createHeader({ value: "liquid" })],
      });
      const first = requireRules(createState([costarring, liquid]));
      const second = requireRules(
        createState([
          liquid,
          { ...costarring, headers: [...costarring.headers].reverse() },
        ]),
      );

      assertDeepEqual(second, first, "逻辑相同配置的编译结果应稳定");
      assertEqual(first.length, 4, "两个配置应生成四条规则");
      assertEqual(new Set(first.map(({ id }) => id)).size, 4, "碰撞后规则 ID 必须唯一");
    },
  },
  {
    name: "规则：结构或业务校验失败时不返回部分规则",
    run() {
      assertFailure(compileDynamicRules({ version: 1 }), "invalid_state", "损坏状态");

      const valid = createProfile({ id: "valid" });
      const invalid = createProfile({ id: "invalid", pattern: "http://example.com/*" });
      const result = compileDynamicRules(createState([valid, invalid]));
      assertFailure(result, "invalid_pattern", "无效启用配置");
      assertEqual(result.error.profileId, "invalid", "失败应标识配置 ID");
      assertEqual(result.error.profileIndex, 1, "失败应标识配置位置");
    },
  },
  {
    name: "规则：一次调用原子替换全部旧规则",
    async run() {
      const calls = [];
      const dnrApi = {
        async getDynamicRules() {
          calls.push({ method: "get" });
          return [{ id: 9 }, { id: 2 }];
        },
        async updateDynamicRules(options) {
          calls.push({ method: "update", options });
        },
      };
      const result = await replaceDynamicRules(createState(), dnrApi);

      assertEqual(result.ok, true, "替换应成功");
      assertEqual(calls.length, 2, "应各调用一次读取和更新");
      assertDeepEqual(calls[0], { method: "get" }, "读取调用不正确");
      assertDeepEqual(
        calls[1],
        {
          method: "update",
          options: { removeRuleIds: [2, 9], addRules: result.rules },
        },
        "原子更新参数不正确",
      );
      assertDeepEqual(result.removedRuleIds, [2, 9], "成功结果应返回移除 ID");
    },
  },
  {
    name: "规则：动态规则 API 缺失或读取结果异常时明确失败",
    async run() {
      assertFailure(await replaceDynamicRules(createState(), {}), "dnr_unavailable", "API 缺失");

      const invalidResult = await replaceDynamicRules(createState(), {
        async getDynamicRules() {
          return null;
        },
        async updateDynamicRules() {
          throw new Error("不应更新");
        },
      });
      assertFailure(invalidResult, "dnr_read_failed", "读取结果异常");
    },
  },
  {
    name: "规则：读取和原子更新异常保留原始原因",
    async run() {
      const readCause = new Error("read failed");
      const readResult = await replaceDynamicRules(createState(), {
        async getDynamicRules() {
          throw readCause;
        },
        async updateDynamicRules() {},
      });
      assertFailure(readResult, "dnr_read_failed", "读取异常");
      assertEqual(readResult.error.cause, readCause, "读取异常原因丢失");

      const updateCause = new Error("update failed");
      let updateCalls = 0;
      const updateResult = await replaceDynamicRules(createState(), {
        async getDynamicRules() {
          return [{ id: 7 }];
        },
        async updateDynamicRules() {
          updateCalls += 1;
          throw updateCause;
        },
      });
      assertFailure(updateResult, "dnr_update_failed", "更新异常");
      assertEqual(updateResult.error.cause, updateCause, "更新异常原因丢失");
      assertEqual(updateCalls, 1, "更新异常前应只调用一次原子更新");
    },
  },
];
