import { reduceProfileEditorSession } from "../popup-editor.js";
import { renderPopupEditor, renderPopupMain } from "../popup-view.js";
import {
  DEFAULT_THEME_PREFERENCE,
  applyThemePreference,
  initializeTheme,
} from "../theme.js";

const root = document.querySelector("#fixture-root");
const select = document.querySelector("#fixture-select");
const themeSelect = document.querySelector("#fixture-theme");
const initializedTheme = await initializeTheme();
let fixtureTheme = initializedTheme.preference ?? DEFAULT_THEME_PREFERENCE;
themeSelect.value = fixtureTheme;

function profile(id, name, pattern, options = {}) {
  return {
    id,
    name,
    pattern,
    enabled: options.enabled ?? true,
    effective: options.effective ?? true,
    issues: options.issues ?? [],
    statusText: options.statusText ?? "已启用",
  };
}

function baseModel(overrides = {}) {
  return {
    hasState: true,
    canToggle: true,
    canEdit: true,
    globalEnabled: true,
    busy: false,
    operationNotice: null,
    themePreference: fixtureTheme,
    site: {
      kind: "https",
      hostname: "private.service.com",
      url: "https://private.service.com/admin",
      suggestedPattern: "private.service.com/*",
      message: "正在检查匹配配置",
    },
    matchingProfileCount: 1,
    currentSiteStatus: { tone: "passed", text: "匹配 1 个启用配置" },
    profiles: [
      profile("private", "Private Service", "private.service.com/*"),
      profile("gateway", "API Gateway", "api.example.com/*", {
        enabled: false,
        effective: false,
        statusText: "已停用",
      }),
    ],
    rulesStatus: {
      tone: "passed",
      title: "规则已生效",
      description: "已恢复 1 个配置的动态规则。",
    },
    ...overrides,
  };
}

const fixtures = {
  multiple: () => baseModel(),
  empty: () =>
    baseModel({
      matchingProfileCount: 0,
      currentSiteStatus: { tone: "muted", text: "当前地址未匹配启用配置" },
      profiles: [],
      rulesStatus: {
        tone: "idle",
        title: "尚未配置规则",
        description: "创建配置后，匹配请求将携带自定义请求头。",
      },
    }),
  paused: () =>
    baseModel({
      globalEnabled: false,
      profiles: [
        profile("private", "Private Service", "private.service.com/*", {
          effective: false,
          statusText: "扩展已暂停",
        }),
      ],
      rulesStatus: {
        tone: "paused",
        title: "扩展已暂停",
        description: "配置仍保留，当前没有动态规则生效。",
      },
    }),
  long: () =>
    baseModel({
      site: {
        kind: "https",
        hostname: "a-very-long-private-service-name.for-a-deep-internal-environment.example.com",
        url: "https://a-very-long-private-service-name.for-a-deep-internal-environment.example.com/",
        suggestedPattern:
          "a-very-long-private-service-name.for-a-deep-internal-environment.example.com/*",
        message: "正在检查匹配配置",
      },
      profiles: Array.from({ length: 7 }, (_, index) =>
        profile(
          `long-${index}`,
          `Very Long Private Service Configuration Name ${index + 1}`,
          `service-${index}.a-very-long-internal-environment.example.com/deep/path/*`,
          index === 2
            ? {
                effective: false,
                issues: ["permission_missing"],
                statusText: "未生效（permission_missing）",
              }
            : {},
        ),
      ),
      rulesStatus: {
        tone: "warning",
        title: "部分配置未生效",
        description: "已恢复其余有效规则；1 个配置需要处理。",
      },
    }),
  unavailable: () =>
    baseModel({
      site: {
        kind: "unavailable",
        hostname: "当前网站",
        url: null,
        suggestedPattern: null,
        message: "无法读取当前页面",
      },
      matchingProfileCount: 0,
      currentSiteStatus: { tone: "muted", text: "无法读取当前页面" },
    }),
  "no-match": () =>
    baseModel({
      matchingProfileCount: 0,
      currentSiteStatus: { tone: "muted", text: "当前地址未匹配启用配置" },
    }),
  failed: () =>
    baseModel({
      canToggle: false,
      rulesStatus: {
        tone: "failed",
        title: "规则状态异常",
        description: "未能恢复动态规则（dnr_update_failed）。本地配置未被覆盖。",
      },
    }),
  "editor-new": () => ({
    model: baseModel({ profiles: [] }),
    editor: editorSession({
      mode: "create",
      profileId: "profile-new",
      draft: editableProfile("profile-new", "", "private.service.com/*", [
        editableHeader("header-new", "", ""),
      ]),
    }),
  }),
  "editor-multiple": () => ({
    model: baseModel(),
    editor: editorSession({
      draft: editableProfile("private", "Private Service", "private.service.com/*", [
        editableHeader("authorization", "Authorization", "Bearer private-token"),
        editableHeader("access", "X-Access-Key", "secondary-secret", false),
      ]),
      warnings: [
        {
          code: "overlapping_header_name",
          profileId: "gateway",
          profileName: "API Gateway",
          headerName: "Authorization",
        },
      ],
    }),
  }),
  "editor-invalid": () => ({
    model: baseModel(),
    editor: editorSession({
      draft: editableProfile("private", "", "http://private.service.com/*", [
        editableHeader("authorization", "Authorization", ""),
      ]),
      fieldErrors: {
        "profile.name": "配置名称不能为空",
        "profile.pattern": "匹配规则只允许 HTTPS",
        "header:authorization:value": "请求头值不能为空且不得包含 CR 或 LF",
      },
      notice: { tone: "failed", message: "请修正配置内容（invalid_profile_name）。" },
    }),
  }),
  "editor-permission": () => ({
    model: baseModel(),
    editor: editorSession({
      notice: {
        tone: "failed",
        message: "配置保存失败（permission_denied），编辑内容已保留。",
      },
    }),
  }),
  "editor-long": () => ({
    model: baseModel({
      site: {
        kind: "https",
        hostname: "a-very-long-private-service-name.for-a-deep-internal-environment.example.com",
        url: "https://a-very-long-private-service-name.for-a-deep-internal-environment.example.com/",
        suggestedPattern:
          "a-very-long-private-service-name.for-a-deep-internal-environment.example.com/*",
        message: "正在检查匹配配置",
      },
    }),
    editor: editorSession({
      draft: editableProfile(
        "long-profile",
        "Very Long Private Service Configuration Name For Internal Operations",
        "a-very-long-private-service-name.for-a-deep-internal-environment.example.com/deep/private/path/*",
        [
          editableHeader(
            "long-header",
            "X-A-Very-Long-Private-Service-Authorization-Header",
            "a-very-long-sensitive-value-that-must-remain-contained-and-masked-by-default",
          ),
        ],
      ),
    }),
  }),
};

let model;
let editor;

function editableHeader(id, name, value, enabled = true) {
  return { id, name, value, enabled };
}

function editableProfile(id, name, pattern, headers) {
  return { id, name, pattern, headers, enabled: true, updatedAt: 100 };
}

function editorSession(overrides = {}) {
  return {
    mode: "edit",
    profileId: "private",
    draft: editableProfile("private", "Private Service", "private.service.com/*", [
      editableHeader("authorization", "Authorization", "Bearer private-token"),
    ]),
    revealedHeaderIds: [],
    fieldErrors: {},
    warnings: [],
    notice: null,
    ...overrides,
  };
}

function render() {
  if (editor) {
    renderPopupEditor(root, model, editor, {
      onCancel() {
        editor = null;
        render();
      },
      onEditorAction(action, shouldRender = true) {
        const result = reduceProfileEditorSession(editor, action, {
          idFactory: () => `fixture-header-${editor.draft.headers.length + 1}`,
        });
        if (result.ok) {
          editor = result.session;
        }
        if (shouldRender) {
          render();
        }
      },
      onSave() {
        editor = {
          ...editor,
          revealedHeaderIds: [],
          notice: { tone: "working", message: "视觉夹具正在模拟保存。" },
        };
        render();
      },
      onThemeChange(preference) {
        setFixtureTheme(preference);
      },
      onValidate() {
        return editor.warnings;
      },
    });
    return;
  }

  renderPopupMain(root, model, {
    onCreate() {
      const fixture = fixtures["editor-new"]();
      model = fixture.model;
      editor = fixture.editor;
      render();
    },
    onEdit() {
      const fixture = fixtures["editor-multiple"]();
      model = fixture.model;
      editor = fixture.editor;
      render();
    },
    onThemeChange(preference) {
      setFixtureTheme(preference);
    },
    onToggle(target) {
      if (target.kind === "global") {
        model = {
          ...model,
          globalEnabled: target.enabled,
          profiles: model.profiles.map((item) => ({
            ...item,
            effective: target.enabled && item.enabled && item.issues.length === 0,
            statusText: target.enabled
              ? item.enabled
                ? "已启用"
                : "已停用"
              : item.enabled
                ? "扩展已暂停"
                : "已停用",
          })),
          rulesStatus: target.enabled
            ? {
                tone: "passed",
                title: "规则已生效",
                description: "视觉夹具已切换为启用状态。",
              }
            : {
                tone: "paused",
                title: "扩展已暂停",
                description: "配置仍保留，当前没有动态规则生效。",
              },
        };
      } else {
        model = {
          ...model,
          profiles: model.profiles.map((item) =>
            item.id === target.profileId
              ? {
                  ...item,
                  enabled: target.enabled,
                  effective: model.globalEnabled && target.enabled && item.issues.length === 0,
                  statusText: target.enabled ? "已启用" : "已停用",
                }
              : item,
          ),
        };
      }
      render();
    },
  });
}

function setFixtureTheme(preference) {
  const result = applyThemePreference(preference);
  if (!result.ok) {
    return;
  }
  fixtureTheme = preference;
  themeSelect.value = preference;
  model = { ...model, themePreference: preference };
  render();
}

function loadFixture(name) {
  const fixture = (fixtures[name] ?? fixtures.multiple)();
  if (fixture.model && fixture.editor) {
    model = fixture.model;
    editor = fixture.editor;
  } else {
    model = fixture;
    editor = null;
  }
  render();
}

select.addEventListener("change", () => loadFixture(select.value));
themeSelect.addEventListener("change", () => setFixtureTheme(themeSelect.value));
loadFixture(select.value);
