import { STORAGE_KEY } from "../storage.js";
import { assert, assertDeepEqual, assertEqual, assertSetEqual, runTests } from "./test-harness.js";
import { popupEditorTests } from "./popup-editor-tests.js";
import { popupModelTests } from "./popup-model-tests.js";
import { rulesTests } from "./rules-tests.js";
import { storageTests } from "./storage-tests.js";
import { transactionTests } from "./transaction-tests.js";
import { browserValidationTests, validationTests } from "./validation-tests.js";

const expectedPermissions = [
  "activeTab",
  "declarativeNetRequestWithHostAccess",
  "storage",
];

const manifest = chrome.runtime.getManifest();

async function captureExtensionState() {
  const [storage, dynamicRules, permissions] = await Promise.all([
    chrome.storage.local.get(STORAGE_KEY),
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
    name: "工具栏动作只配置弹窗入口",
    run() {
      assertEqual(manifest.action?.default_title, "SiteHeaders", "工具栏标题不正确");
      assertEqual(manifest.action?.default_popup, "popup.html", "弹窗入口不正确");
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
      assertEqual(popup.querySelector('link[rel="stylesheet"]')?.getAttribute("href"), "popup.css", "弹窗样式入口不正确");
      assertEqual(popup.querySelector('script[type="module"]')?.getAttribute("src"), "popup.js", "弹窗恢复入口不正确");

      for (const path of [
        "popup-editor.js",
        "popup-model.js",
        "popup-view.js",
        "tests/popup-states.html",
      ]) {
        const resource = await fetch(chrome.runtime.getURL(path));
        assert(resource.ok, `${path} 读取失败：${resource.status}`);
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
    assertDeepEqual(finalExtensionState.storage, initialExtensionState.storage, "测试不应修改 siteHeadersState");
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
