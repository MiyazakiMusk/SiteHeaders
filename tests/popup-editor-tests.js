import {
  applyProfileEditorSession,
  createProfileEditorSession,
  reduceProfileEditorSession,
  validateProfileEditorSession,
} from "../popup-editor.js";
import { assert, assertDeepEqual, assertEqual } from "./test-harness.js";

function header(id = "header-1", overrides = {}) {
  return {
    id,
    name: "X-Access-Key",
    value: "secret-value",
    enabled: true,
    ...overrides,
  };
}

function profile(id = "profile-1", overrides = {}) {
  return {
    id,
    name: "Private Service",
    enabled: true,
    pattern: "private.example/*",
    updatedAt: 100,
    headers: [header()],
    ...overrides,
  };
}

function state(profiles = []) {
  return { version: 1, enabled: true, profiles };
}

function sequenceIdFactory(...ids) {
  let index = 0;
  return () => ids[index++];
}

function validCreateSession(storedState = state()) {
  const created = createProfileEditorSession(storedState, {
    suggestedPattern: "Example.COM/private/*",
    idFactory: sequenceIdFactory("profile-new", "header-new"),
  });
  const session = {
    ...created.session,
    draft: {
      ...created.session.draft,
      name: "  Example  ",
      headers: [
        {
          ...created.session.draft.headers[0],
          name: "  X-Access-Key  ",
          value: "secret",
        },
      ],
    },
  };
  return session;
}

export const popupEditorTests = [
  {
    name: "配置编辑器：新建会话使用 HTTPS 建议和稳定草稿结构",
    run() {
      const result = createProfileEditorSession(state(), {
        suggestedPattern: "private.example/*",
        idFactory: sequenceIdFactory("profile-new", "header-new"),
      });

      assertEqual(result.ok, true, "新建会话应成功");
      assertEqual(result.session.mode, "create", "新建模式不正确");
      assertEqual(result.session.draft.id, "profile-new", "配置 ID 不正确");
      assertEqual(result.session.draft.pattern, "private.example/*", "建议规则不正确");
      assertEqual(result.session.draft.enabled, true, "新配置应默认启用");
      assertEqual(result.session.draft.headers[0].id, "header-new", "请求头 ID 不正确");
      assertEqual(result.session.draft.headers[0].enabled, true, "新请求头应默认启用");
      assertDeepEqual(result.session.revealedHeaderIds, [], "请求头值应默认遮挡");
    },
  },
  {
    name: "配置编辑器：不可建议页面创建空匹配规则",
    run() {
      const result = createProfileEditorSession(state(), {
        idFactory: sequenceIdFactory("profile-new", "header-new"),
      });
      assertEqual(result.session.draft.pattern, "", "不可建议页面不应填充模式");
    },
  },
  {
    name: "配置编辑器：编辑会话深拷贝并保留配置和请求头标识",
    run() {
      const original = state([profile()]);
      const result = createProfileEditorSession(original, { profileId: "profile-1" });

      assertEqual(result.ok, true, "编辑会话应成功");
      assertEqual(result.session.mode, "edit", "编辑模式不正确");
      assertEqual(result.session.draft.id, "profile-1", "配置 ID 应保留");
      assertEqual(result.session.draft.headers[0].id, "header-1", "请求头 ID 应保留");
      assert(result.session.draft !== original.profiles[0], "配置草稿不应共享引用");
      assert(result.session.draft.headers[0] !== original.profiles[0].headers[0], "请求头不应共享引用");
    },
  },
  {
    name: "配置编辑器：字段更新不修改原会话并清除对应错误",
    run() {
      const created = createProfileEditorSession(state(), {
        idFactory: sequenceIdFactory("profile-new", "header-new"),
      });
      const original = {
        ...created.session,
        fieldErrors: { "profile.name": "配置名称不能为空" },
      };
      const result = reduceProfileEditorSession(original, {
        kind: "set_profile_field",
        field: "name",
        value: "Example",
      });

      assertEqual(result.ok, true, "字段更新应成功");
      assertEqual(result.session.draft.name, "Example", "字段值未更新");
      assertEqual(original.draft.name, "", "原会话不应被修改");
      assertEqual(result.session.fieldErrors["profile.name"], undefined, "对应错误应清除");
    },
  },
  {
    name: "配置编辑器：添加和删除请求头并保护最后一行",
    run() {
      const created = createProfileEditorSession(state(), {
        idFactory: sequenceIdFactory("profile-new", "header-new"),
      });
      const added = reduceProfileEditorSession(created.session, { kind: "add_header" }, {
        idFactory: sequenceIdFactory("header-second"),
      });
      const removed = reduceProfileEditorSession(added.session, {
        kind: "remove_header",
        headerId: "header-new",
      });
      const lastRemoval = reduceProfileEditorSession(removed.session, {
        kind: "remove_header",
        headerId: "header-second",
      });

      assertEqual(added.session.draft.headers.length, 2, "应添加请求头");
      assertEqual(added.session.draft.headers[1].id, "header-second", "新增 ID 不正确");
      assertDeepEqual(removed.session.draft.headers.map((item) => item.id), ["header-second"], "删除结果不正确");
      assertEqual(lastRemoval.ok, false, "最后一行不应被删除");
      assertEqual(lastRemoval.error.code, "last_header_required", "最后一行错误码不正确");
    },
  },
  {
    name: "配置编辑器：请求头字段和分项开关保持不可变更新",
    run() {
      const original = createProfileEditorSession(state([profile()]), {
        profileId: "profile-1",
      }).session;
      const named = reduceProfileEditorSession(original, {
        kind: "set_header_field",
        headerId: "header-1",
        field: "name",
        value: "Authorization",
      });
      const disabled = reduceProfileEditorSession(named.session, {
        kind: "set_header_enabled",
        headerId: "header-1",
        enabled: false,
      });

      assertEqual(disabled.session.draft.headers[0].name, "Authorization", "名称未更新");
      assertEqual(disabled.session.draft.headers[0].enabled, false, "开关未更新");
      assertEqual(original.draft.headers[0].name, "X-Access-Key", "原请求头不应被修改");
      assertEqual(original.draft.headers[0].enabled, true, "原开关不应被修改");
    },
  },
  {
    name: "配置编辑器：请求头显示状态仅存在于编辑会话",
    run() {
      const original = createProfileEditorSession(state([profile()]), {
        profileId: "profile-1",
      }).session;
      const shown = reduceProfileEditorSession(original, {
        kind: "set_header_revealed",
        headerId: "header-1",
        revealed: true,
      });
      const hidden = reduceProfileEditorSession(shown.session, {
        kind: "set_header_revealed",
        headerId: "header-1",
        revealed: false,
      });

      assertDeepEqual(original.revealedHeaderIds, [], "原会话应保持遮挡");
      assertDeepEqual(shown.session.revealedHeaderIds, ["header-1"], "显示状态不正确");
      assertDeepEqual(hidden.session.revealedHeaderIds, [], "隐藏状态不正确");
      assertEqual("revealed" in shown.session.draft.headers[0], false, "显示状态不得写入配置");
    },
  },
  {
    name: "配置编辑器：配置名称和模式错误映射到可聚焦字段",
    run() {
      const session = validCreateSession();
      const blankName = validateProfileEditorSession(state(), {
        ...session,
        draft: { ...session.draft, name: " " },
      });
      const badPattern = validateProfileEditorSession(state(), {
        ...session,
        draft: { ...session.draft, pattern: "http://example.com/*" },
      });

      assertEqual(blankName.ok, false, "空名称应失败");
      assertEqual(blankName.fieldKey, "profile.name", "名称错误字段不正确");
      assertEqual(badPattern.ok, false, "HTTP 模式应失败");
      assertEqual(badPattern.fieldKey, "profile.pattern", "模式错误字段不正确");
    },
  },
  {
    name: "配置编辑器：请求头值与重复名称错误映射到具体行",
    run() {
      const session = validCreateSession();
      const firstHeader = session.draft.headers[0];
      const blankValue = validateProfileEditorSession(state(), {
        ...session,
        draft: {
          ...session.draft,
          headers: [{ ...firstHeader, value: " " }],
        },
      });
      const duplicate = validateProfileEditorSession(state(), {
        ...session,
        draft: {
          ...session.draft,
          headers: [firstHeader, header("header-second", { name: "x-access-key" })],
        },
      });

      assertEqual(blankValue.fieldKey, `header:${firstHeader.id}:value`, "值错误字段不正确");
      assertEqual(duplicate.error.code, "duplicate_header_name", "重复名称错误码不正确");
      assertEqual(duplicate.fieldKey, "header:header-second:name", "重复名称字段不正确");
    },
  },
  {
    name: "配置编辑器：新建保存规范化输入并追加配置",
    run() {
      const original = state();
      const result = applyProfileEditorSession(original, validCreateSession(original), {
        now: () => 200,
      });

      assertEqual(result.ok, true, "应用新建草稿应成功");
      assertEqual(result.state.profiles.length, 1, "应追加配置");
      assertEqual(result.profile.name, "Example", "名称应去除空白");
      assertEqual(result.profile.pattern, "example.com/private/*", "模式应规范化");
      assertEqual(result.profile.headers[0].name, "X-Access-Key", "请求头名称应规范化");
      assertEqual(result.profile.updatedAt, 200, "更新时间不正确");
      assertEqual(original.profiles.length, 0, "原状态不应被修改");
    },
  },
  {
    name: "配置编辑器：编辑保存保留顺序和标识并更新时间",
    run() {
      const first = profile("profile-first");
      const target = profile("profile-target", {
        name: "Target",
        pattern: "target.example/*",
        headers: [header("header-target", { enabled: false })],
      });
      const original = state([first, target]);
      const session = createProfileEditorSession(original, { profileId: "profile-target" }).session;
      const result = applyProfileEditorSession(original, {
        ...session,
        draft: { ...session.draft, name: "Updated" },
      }, { now: () => 300 });

      assertEqual(result.ok, true, "应用编辑草稿应成功");
      assertEqual(result.state.profiles[0].id, "profile-first", "配置顺序不应改变");
      assertEqual(result.state.profiles[1].id, "profile-target", "配置 ID 应保留");
      assertEqual(result.state.profiles[1].headers[0].id, "header-target", "请求头 ID 应保留");
      assertEqual(result.state.profiles[1].headers[0].enabled, false, "停用状态应保留");
      assertEqual(result.state.profiles[1].updatedAt, 300, "更新时间应刷新");
    },
  },
  {
    name: "配置编辑器：允许全部请求头停用后保存",
    run() {
      const original = state([profile()]);
      const session = createProfileEditorSession(original, { profileId: "profile-1" }).session;
      const result = applyProfileEditorSession(original, {
        ...session,
        draft: {
          ...session.draft,
          headers: session.draft.headers.map((item) => ({ ...item, enabled: false })),
        },
      }, { now: () => 200 });

      assertEqual(result.ok, true, "全部请求头停用仍应允许保存");
      assertEqual(result.profile.headers[0].enabled, false, "停用状态应保留");
    },
  },
  {
    name: "配置编辑器：拒绝无效更新时间",
    run() {
      const result = applyProfileEditorSession(state(), validCreateSession(), {
        now: () => -1,
      });
      assertEqual(result.ok, false, "负数更新时间应失败");
      assertEqual(result.error.code, "invalid_updated_at", "更新时间错误码不正确");
    },
  },
  {
    name: "配置编辑器：重叠域名和路径的同名启用头产生非阻塞预警",
    run() {
      const existing = profile("profile-existing", {
        name: "Existing",
        pattern: "example.com/private/*",
        headers: [header("header-existing", { name: "Authorization" })],
      });
      const storedState = state([existing]);
      const session = validCreateSession(storedState);
      const candidate = {
        ...session,
        draft: {
          ...session.draft,
          pattern: "example.com/private/admin/*",
          headers: [{ ...session.draft.headers[0], name: "authorization" }],
        },
      };
      const result = validateProfileEditorSession(storedState, candidate);

      assertEqual(result.ok, true, "冲突预警不应阻止校验");
      assertEqual(result.warnings.length, 1, "应生成一项预警");
      assertEqual(result.warnings[0].profileName, "Existing", "预警配置名不正确");
      assertEqual(result.warnings[0].headerName, "authorization", "预警请求头名不正确");
    },
  },
  {
    name: "配置编辑器：通配父域与精确子域可识别重叠",
    run() {
      const existing = profile("profile-existing", {
        pattern: "*.example.com/*",
        headers: [header("header-existing", { name: "Authorization" })],
      });
      const storedState = state([existing]);
      const session = validCreateSession(storedState);
      const result = validateProfileEditorSession(storedState, {
        ...session,
        draft: {
          ...session.draft,
          pattern: "api.example.com/private/*",
          headers: [{ ...session.draft.headers[0], name: "Authorization" }],
        },
      });

      assertEqual(result.warnings.length, 1, "通配父域应与精确子域重叠");
    },
  },
  {
    name: "配置编辑器：不相交域名和路径不产生冲突预警",
    run() {
      const existingProfiles = [
        profile("other-domain", {
          pattern: "other.example/*",
          headers: [header("other-domain-header", { name: "Authorization" })],
        }),
        profile("other-path", {
          pattern: "example.com/api/*",
          headers: [header("other-path-header", { name: "Authorization" })],
        }),
      ];
      const storedState = state(existingProfiles);
      const session = validCreateSession(storedState);
      const result = validateProfileEditorSession(storedState, {
        ...session,
        draft: {
          ...session.draft,
          pattern: "example.com/private/*",
          headers: [{ ...session.draft.headers[0], name: "Authorization" }],
        },
      });

      assertDeepEqual(result.warnings, [], "不相交规则不应预警");
    },
  },
  {
    name: "配置编辑器：停用配置或请求头不产生冲突预警",
    run() {
      const existingProfiles = [
        profile("disabled-profile", {
          enabled: false,
          headers: [header("disabled-profile-header", { name: "Authorization" })],
        }),
        profile("disabled-header", {
          headers: [header("disabled-header-value", { name: "Authorization", enabled: false })],
        }),
        profile("invalid-profile", {
          headers: [header("invalid-profile-header", { name: "Bad Header" })],
        }),
      ];
      const storedState = state(existingProfiles);
      const session = validCreateSession(storedState);
      const result = validateProfileEditorSession(storedState, {
        ...session,
        draft: {
          ...session.draft,
          pattern: "private.example/*",
          headers: [{ ...session.draft.headers[0], name: "Authorization" }],
        },
      });

      assertDeepEqual(result.warnings, [], "停用项不应预警");
    },
  },
];
