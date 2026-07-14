import { STORAGE_KEY } from "../storage.js";
import { THEME_STORAGE_KEY, initializeTheme } from "../theme.js";
import { renderPopupEditor, renderPopupMain } from "../popup-view.js";
import { assert, assertDeepEqual, assertEqual, assertSetEqual, runTests } from "./test-harness.js";
import { popupEditorTests } from "./popup-editor-tests.js";
import { popupModelTests } from "./popup-model-tests.js";
import { rulesTests } from "./rules-tests.js";
import { storageTests } from "./storage-tests.js";
import { transactionTests } from "./transaction-tests.js";
import { themeTests } from "./theme-tests.js";
import { browserValidationTests, validationTests } from "./validation-tests.js";

await initializeTheme();

const expectedPermissions = [
  "activeTab",
  "declarativeNetRequestWithHostAccess",
  "storage",
];

const expectedIcons = {
  "16": "icons/icon-16.png",
  "32": "icons/icon-32.png",
  "48": "icons/icon-48.png",
  "128": "icons/icon-128.png",
};

const manifest = chrome.runtime.getManifest();

async function captureExtensionState() {
  const [storage, dynamicRules, permissions] = await Promise.all([
    chrome.storage.local.get([STORAGE_KEY, THEME_STORAGE_KEY]),
    chrome.declarativeNetRequest.getDynamicRules(),
    chrome.permissions.getAll(),
  ]);

  return {
    storage,
    dynamicRules: [...dynamicRules].sort((left, right) => left.id - right.id),
    permissions: {
      origins: [...(permissions.origins ?? [])].sort(),
      permissions: [...(permissions.permissions ?? [])].sort(),
    },
  };
}

let initialExtensionState;
let initialStateError;
try {
  initialExtensionState = await captureExtensionState();
} catch (error) {
  initialStateError = error;
}

const smokeTests = [
  {
    name: "运行于扩展上下文",
    run() {
      assert(chrome.runtime.id, "chrome.runtime.id 不可用");
      assert(location.protocol === "chrome-extension:", "测试页不是扩展页面");
    },
  },
  {
    name: "Manifest 使用预期身份与最低版本",
    run() {
      assertEqual(manifest.manifest_version, 3, "manifest_version 不正确");
      assertEqual(manifest.name, "SiteHeaders", "扩展名称不正确");
      assertEqual(manifest.version, "0.1.0", "扩展版本不正确");
      assertEqual(manifest.minimum_chrome_version, "96", "最低 Chrome 版本不正确");
    },
  },
  {
    name: "工具栏动作保留标题与弹窗入口",
    run() {
      assertEqual(manifest.action?.default_title, "SiteHeaders", "工具栏标题不正确");
      assertEqual(manifest.action?.default_popup, "popup.html", "弹窗入口不正确");
    },
  },
  {
    name: "Manifest 声明并提供精确尺寸图标",
    async run() {
      assertDeepEqual(manifest.icons, expectedIcons, "扩展图标映射不正确");
      assertDeepEqual(manifest.action?.default_icon, expectedIcons, "工具栏图标映射不正确");

      for (const [sizeText, path] of Object.entries(expectedIcons)) {
        const expectedSize = Number(sizeText);
        const response = await fetch(chrome.runtime.getURL(path));
        assert(response.ok, `${path} 读取失败：${response.status}`);
        const bitmap = await createImageBitmap(await response.blob());
        try {
          assertEqual(bitmap.width, expectedSize, `${path} 宽度不正确`);
          assertEqual(bitmap.height, expectedSize, `${path} 高度不正确`);
        } finally {
          bitmap.close();
        }
      }
    },
  },
  {
    name: "扩展权限保持为精确基线",
    run() {
      assertSetEqual(manifest.permissions ?? [], expectedPermissions, "权限集合不正确");
    },
  },
  {
    name: "可选网站权限仅允许 HTTPS",
    run() {
      assertSetEqual(manifest.optional_host_permissions ?? [], ["https://*/*"], "可选网站权限不正确");
    },
  },
  {
    name: "未声明超出当前任务的入口",
    run() {
      for (const key of ["background", "content_scripts", "declarative_net_request", "host_permissions"]) {
        assert(!(key in manifest), `不应声明 ${key}`);
      }
    },
  },
  {
    name: "弹窗资源可读取且结构正确",
    async run() {
      const response = await fetch(chrome.runtime.getURL("popup.html"));
      assert(response.ok, `popup.html 读取失败：${response.status}`);

      const documentText = await response.text();
      const popup = new DOMParser().parseFromString(documentText, "text/html");
      assertEqual(popup.documentElement.lang, "zh-CN", "弹窗语言不正确");
      assertEqual(popup.title, "SiteHeaders", "弹窗标题不正确");
      assertEqual(popup.querySelector("h1")?.textContent, "SiteHeaders", "弹窗主标题不正确");
      assertEqual(popup.querySelector("h2")?.textContent, "正在核对状态", "弹窗初始状态不正确");
      assertEqual(popup.querySelector("main")?.id, "popup-root", "弹窗渲染根节点不正确");
      assertEqual(popup.querySelector("main")?.getAttribute("aria-busy"), "true", "弹窗初始忙碌状态不正确");
      assert(popup.body.classList.contains("theme-pending"), "弹窗应在主题初始化前隐藏正文");
      assertEqual(popup.querySelector('link[rel="stylesheet"]')?.getAttribute("href"), "popup.css", "弹窗样式入口不正确");
      assertEqual(popup.querySelector('script[type="module"]')?.getAttribute("src"), "popup.js", "弹窗恢复入口不正确");

      for (const path of [
        "popup-editor.js",
        "popup-model.js",
        "popup-view.js",
        "theme.js",
        "tests/popup-states.html",
        "tests/theme-tests.js",
      ]) {
        const resource = await fetch(chrome.runtime.getURL(path));
        assert(resource.ok, `${path} 读取失败：${resource.status}`);
      }
    },
  },
  {
    name: "弹窗图标按钮提供名称、提示与非颜色状态表达",
    run() {
      const root = document.createElement("main");
      root.hidden = true;
      document.body.append(root);

      const model = {
        busy: false,
        globalEnabled: true,
        canToggle: true,
        canEdit: true,
        site: { hostname: "example.com" },
        currentSiteStatus: { tone: "passed", text: "匹配 1 个配置" },
        profiles: [{
          id: "profile-example",
          name: "Example",
          pattern: "example.com/*",
          enabled: true,
          effective: true,
          statusText: "规则已生效",
          issues: [],
        }],
        rulesStatus: {
          tone: "passed",
          title: "规则已生效",
          description: "已按当前配置应用动态规则。",
        },
        operationNotice: null,
      };

      const assertIconButton = (button, label) => {
        assert(button, `缺少图标按钮：${label}`);
        assertEqual(button.getAttribute("aria-label"), label, `${label} 的无障碍名称不正确`);
        assertEqual(button.title, label, `${label} 的工具提示不正确`);
        assertEqual(button.textContent, "", `${label} 不应依赖隐藏文字充当图标`);
        assertEqual(
          button.querySelector("svg")?.getAttribute("aria-hidden"),
          "true",
          `${label} 的装饰图标应对辅助技术隐藏`,
        );
      };

      try {
        renderPopupMain(root, model);
        assertEqual(root.querySelector(".brand-title")?.textContent, "SiteHeaders", "品牌文字不正确");
        assertEqual(root.querySelector(".brand-icon")?.getAttribute("alt"), "", "品牌图标应为装饰性");
        assert(root.querySelector(".secondary-action .button-icon"), "新建配置应包含加号图标");
        assertIconButton(root.querySelector(".profile-edit"), "编辑配置 Example");
        assertEqual(root.querySelector(".current-match-text")?.textContent, "匹配 1 个配置", "匹配状态缺少文字");
        assertEqual(root.querySelector(".rules-status-title")?.textContent, "规则已生效", "规则状态缺少文字");

        const editorSession = {
          mode: "edit",
          profileId: "profile-example",
          draft: {
            id: "profile-example",
            name: "Example",
            pattern: "example.com/*",
            enabled: true,
            updatedAt: 1,
            headers: [{ id: "header-example", name: "Authorization", value: "secret", enabled: true }],
          },
          revealedHeaderIds: [],
          fieldErrors: {},
          warnings: [],
          notice: null,
        };
        renderPopupEditor(root, model, editorSession);
        assert(root.querySelector(".headers-editor-heading .button-icon"), "添加请求头应包含加号图标");
        const revealButton = root.querySelector(".secret-reveal");
        assertIconButton(revealButton, "显示请求头 1 的值");
        assertEqual(revealButton.getAttribute("aria-pressed"), "false", "遮挡状态不正确");
        assertIconButton(root.querySelector(".danger-text-action"), "删除请求头 1");
        assertEqual(root.querySelector(".header-enabled-label")?.textContent, "已启用", "请求头状态缺少文字");

        renderPopupEditor(root, model, { ...editorSession, revealedHeaderIds: ["header-example"] });
        const hideButton = root.querySelector(".secret-reveal");
        assertIconButton(hideButton, "隐藏请求头 1 的值");
        assertEqual(hideButton.getAttribute("aria-pressed"), "true", "显示状态不正确");
      } finally {
        root.remove();
      }
    },
  },
  {
    name: "主视图与编辑器提供三态主题选择器",
    run() {
      const root = document.createElement("main");
      root.hidden = true;
      document.body.append(root);
      const selectedThemes = [];
      const model = {
        busy: false,
        globalEnabled: true,
        canToggle: true,
        canEdit: true,
        themePreference: "system",
        site: { hostname: "example.com" },
        currentSiteStatus: { tone: "passed", text: "匹配 1 个配置" },
        profiles: [],
        rulesStatus: {
          tone: "passed",
          title: "规则已生效",
          description: "已按当前配置应用动态规则。",
        },
        operationNotice: null,
      };
      const editorSession = {
        mode: "create",
        profileId: "profile-new",
        draft: {
          id: "profile-new",
          name: "",
          pattern: "example.com/*",
          enabled: true,
          updatedAt: 1,
          headers: [{ id: "header-new", name: "", value: "", enabled: true }],
        },
        revealedHeaderIds: [],
        fieldErrors: {},
        warnings: [],
        notice: null,
      };
      const actions = {
        onThemeChange(preference) {
          selectedThemes.push(preference);
        },
      };

      const assertThemePicker = (expectedPreference) => {
        const picker = root.querySelector(".theme-select");
        assert(picker, "缺少主题选择器");
        assertEqual(picker.getAttribute("aria-label"), "外观主题", "主题选择器名称不正确");
        assertEqual(picker.value, expectedPreference, "主题选择值不正确");
        assertDeepEqual(
          [...picker.options].map((option) => [option.value, option.textContent]),
          [
            ["system", "跟随系统"],
            ["light", "浅色"],
            ["dark", "暗色"],
          ],
          "主题选项不正确",
        );
        return picker;
      };

      try {
        renderPopupMain(root, model, actions);
        const mainPicker = assertThemePicker("system");
        mainPicker.value = "dark";
        mainPicker.dispatchEvent(new Event("change"));

        renderPopupEditor(root, { ...model, themePreference: "dark" }, editorSession, actions);
        const editorPicker = assertThemePicker("dark");
        editorPicker.value = "light";
        editorPicker.dispatchEvent(new Event("change"));
        assertDeepEqual(selectedThemes, ["dark", "light"], "主题切换回调不正确");
      } finally {
        root.remove();
      }
    },
  },
];

const environmentStateTest = {
  name: "后续任务所需浏览器 API 可用且测试不修改真实状态",
  async run() {
    assert(chrome.storage?.local, "chrome.storage.local 不可用");
    assert(chrome.declarativeNetRequest, "chrome.declarativeNetRequest 不可用");
    assert(chrome.permissions, "chrome.permissions 不可用");
    if (initialStateError) {
      throw initialStateError;
    }

    const finalExtensionState = await captureExtensionState();
    assertDeepEqual(
      finalExtensionState.storage,
      initialExtensionState.storage,
      "测试不应修改 siteHeadersState 或主题偏好",
    );
    assertDeepEqual(finalExtensionState.dynamicRules, initialExtensionState.dynamicRules, "测试不应修改真实动态规则");
    assertDeepEqual(finalExtensionState.permissions, initialExtensionState.permissions, "测试不应修改真实网站权限");
  },
};

const tests = [
  ...smokeTests,
  ...popupModelTests,
  ...popupEditorTests,
  ...storageTests,
  ...validationTests,
  ...rulesTests,
  ...transactionTests,
  ...themeTests,
  ...browserValidationTests,
  environmentStateTest,
];

if (new URLSearchParams(location.search).has("includeFailure")) {
  tests.push({
    name: "演示失败结果",
    run() {
      throw new Error("这是用于验证失败结果展示的预期错误。");
    },
  });
}

await runTests(tests);
