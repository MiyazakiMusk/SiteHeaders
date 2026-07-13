import {
  buildPopupViewModel,
  createToggledState,
  queryCurrentTab,
} from "../popup-model.js";
import { assert, assertDeepEqual, assertEqual } from "./test-harness.js";

function header(overrides = {}) {
  return {
    id: "header-1",
    name: "Authorization",
    value: "secret-value-must-not-render",
    enabled: true,
    ...overrides,
  };
}

function profile(overrides = {}) {
  return {
    id: "profile-1",
    name: "Private Service",
    pattern: "private.example/*",
    enabled: true,
    updatedAt: 100,
    headers: [header()],
    ...overrides,
  };
}

function state(profiles = [], overrides = {}) {
  return {
    version: 1,
    enabled: true,
    profiles,
    ...overrides,
  };
}

function currentSite(url = "https://private.example/admin") {
  return {
    ok: true,
    site: {
      kind: "https",
      hostname: new URL(url).hostname,
      url,
      suggestedPattern: `${new URL(url).hostname}/*`,
      message: "正在检查匹配配置",
    },
  };
}

function reconciled(storedState, overrides = {}) {
  return {
    ok: true,
    state: storedState,
    effectiveState: storedState,
    rules: storedState.enabled && storedState.profiles.length > 0 ? [{ id: 1 }] : [],
    grantedOrigins: ["https://private.example/*"],
    issues: [],
    ...overrides,
  };
}

export const popupModelTests = [
  {
    name: "弹窗模型：HTTPS 当前标签页生成主机建议",
    async run() {
      let query;
      const result = await queryCurrentTab({
        async query(options) {
          query = options;
          return [{ url: "https://private.example/admin?mode=1" }];
        },
      });

      assert(result.ok, "HTTPS 标签页应读取成功");
      assertDeepEqual(query, { active: true, currentWindow: true }, "标签页查询范围错误");
      assertEqual(result.site.hostname, "private.example", "主机名错误");
      assertEqual(result.site.suggestedPattern, "private.example/*", "建议模式错误");
    },
  },
  {
    name: "弹窗模型：非 HTTPS 页面不生成建议",
    async run() {
      const result = await queryCurrentTab({
        async query() {
          return [{ url: "http://private.example/admin" }];
        },
      });

      assert(result.ok, "可读 HTTP 标签页仍应返回上下文");
      assertEqual(result.site.kind, "unsupported", "HTTP 页面状态错误");
      assertEqual(result.site.suggestedPattern, null, "HTTP 页面不应生成建议");
    },
  },
  {
    name: "弹窗模型：不可访问与查询异常安全降级",
    async run() {
      const missingUrl = await queryCurrentTab({ async query() { return [{}]; } });
      assert(missingUrl.ok, "缺少 URL 的标签页应安全返回上下文");
      assertEqual(missingUrl.site.kind, "unavailable", "缺少 URL 状态错误");

      const failed = await queryCurrentTab({ async query() { throw new Error("denied"); } });
      assert(!failed.ok, "查询异常应失败");
      assertEqual(failed.error.code, "tab_query_failed", "查询异常错误码错误");
      assertEqual(failed.error.site.suggestedPattern, null, "异常时不应生成建议");
    },
  },
  {
    name: "弹窗模型：空配置显示准确空状态",
    run() {
      const storedState = state();
      const model = buildPopupViewModel(reconciled(storedState), currentSite());
      assertEqual(model.profiles.length, 0, "空状态不应包含配置");
      assertEqual(model.rulesStatus.tone, "idle", "空状态语义错误");
      assertEqual(model.rulesStatus.title, "尚未配置规则", "空状态标题错误");
    },
  },
  {
    name: "弹窗模型：多配置只统计有效启用匹配",
    run() {
      const matching = profile();
      const disabled = profile({
        id: "profile-2",
        name: "Disabled",
        enabled: false,
        pattern: "private.example/admin/*",
      });
      const other = profile({
        id: "profile-3",
        name: "Other",
        pattern: "other.example/*",
      });
      const storedState = state([matching, disabled, other]);
      const model = buildPopupViewModel(reconciled(storedState), currentSite());

      assertEqual(model.profiles.length, 3, "配置列表数量错误");
      assertEqual(model.matchingProfileCount, 1, "匹配配置数量错误");
      assertEqual(model.currentSiteStatus.tone, "passed", "匹配状态错误");
      assert(!JSON.stringify(model).includes("secret-value-must-not-render"), "视图模型不应携带请求头值");
    },
  },
  {
    name: "弹窗模型：总开关关闭仍显示潜在匹配并标记暂停",
    run() {
      const storedState = state([profile()], { enabled: false });
      const model = buildPopupViewModel(
        reconciled(storedState, { rules: [] }),
        currentSite(),
      );

      assertEqual(model.matchingProfileCount, 1, "暂停时仍应显示潜在匹配");
      assertEqual(model.rulesStatus.tone, "paused", "暂停状态错误");
      assertEqual(model.profiles[0].statusText, "扩展已暂停", "配置暂停状态错误");
    },
  },
  {
    name: "弹窗模型：部分失效配置不计入匹配并显示安全错误码",
    run() {
      const storedProfile = profile();
      const storedState = state([storedProfile]);
      const effectiveState = state([{ ...storedProfile, enabled: false }]);
      const model = buildPopupViewModel(
        reconciled(storedState, {
          effectiveState,
          rules: [],
          issues: [{ code: "permission_missing", profileId: storedProfile.id }],
        }),
        currentSite(),
      );

      assertEqual(model.matchingProfileCount, 0, "失效配置不应计入匹配");
      assertEqual(model.rulesStatus.tone, "warning", "部分失效语义错误");
      assert(model.profiles[0].statusText.includes("permission_missing"), "应显示安全错误码");
    },
  },
  {
    name: "弹窗模型：规则失败保留配置但禁用开关",
    run() {
      const storedState = state([profile()]);
      const model = buildPopupViewModel(
        {
          ok: false,
          state: storedState,
          error: { code: "dnr_update_failed", message: "secret-value-must-not-render" },
        },
        currentSite(),
      );

      assertEqual(model.profiles.length, 1, "失败时仍应展示持久化配置");
      assertEqual(model.canToggle, false, "失败时不应允许开关操作");
      assert(model.rulesStatus.description.includes("dnr_update_failed"), "应显示安全错误码");
      assert(!model.rulesStatus.description.includes("secret-value"), "不应显示原始敏感错误内容");
    },
  },
  {
    name: "弹窗模型：长域名和无匹配状态保持原文",
    run() {
      const hostname = "a-very-long-service-name.for-a-deep-environment.example.com";
      const storedState = state([profile({ pattern: "other.example/*" })]);
      const model = buildPopupViewModel(
        reconciled(storedState),
        currentSite(`https://${hostname}/deep/path`),
      );

      assertEqual(model.site.hostname, hostname, "长域名不应被模型截断");
      assertEqual(model.matchingProfileCount, 0, "无匹配数量错误");
      assertEqual(model.currentSiteStatus.text, "当前地址未匹配启用配置", "无匹配文案错误");
    },
  },
  {
    name: "弹窗模型：总开关切换不修改原状态",
    run() {
      const original = state([profile()]);
      const result = createToggledState(original, { kind: "global", enabled: false });
      assert(result.ok, "总开关切换应成功");
      assertEqual(result.state.enabled, false, "总开关结果错误");
      assertEqual(original.enabled, true, "不得修改原状态");
      assert(result.state !== original, "应返回新状态对象");
    },
  },
  {
    name: "弹窗模型：配置开关保持更新时间且不修改原配置",
    run() {
      const originalProfile = profile({ updatedAt: 987 });
      const original = state([originalProfile]);
      const result = createToggledState(original, {
        kind: "profile",
        profileId: originalProfile.id,
        enabled: false,
      });

      assert(result.ok, "配置开关切换应成功");
      assertEqual(result.state.profiles[0].enabled, false, "配置开关结果错误");
      assertEqual(result.state.profiles[0].updatedAt, 987, "切换不应改变更新时间");
      assertEqual(originalProfile.enabled, true, "不得修改原配置");
    },
  },
  {
    name: "弹窗模型：未知配置 ID 返回明确失败",
    run() {
      const result = createToggledState(state([profile()]), {
        kind: "profile",
        profileId: "missing-profile",
        enabled: false,
      });
      assert(!result.ok, "未知配置应失败");
      assertEqual(result.error.code, "profile_not_found", "未知配置错误码错误");
    },
  },
];
