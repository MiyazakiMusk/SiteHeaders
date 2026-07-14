import {
  DEFAULT_THEME_PREFERENCE,
  THEME_PREFERENCES,
  THEME_STORAGE_KEY,
  applyThemePreference,
  initializeTheme,
  loadThemePreference,
  saveThemePreference,
} from "../theme.js";
import { assert, assertDeepEqual, assertEqual } from "./test-harness.js";

function createStorageArea({ storedValues = {}, getError, setError, getResult } = {}) {
  const calls = { get: [], set: [] };
  return {
    calls,
    async get(key) {
      calls.get.push(key);
      if (getError) {
        throw getError;
      }
      return getResult ?? { ...storedValues };
    },
    async set(values) {
      calls.set.push(values);
      if (setError) {
        throw setError;
      }
      Object.assign(storedValues, values);
    },
  };
}

export const themeTests = [
  {
    name: "主题偏好缺失时默认跟随系统",
    async run() {
      const storageArea = createStorageArea();
      const result = await loadThemePreference(storageArea);
      assert(result.ok, "默认主题读取应成功");
      assertEqual(result.preference, DEFAULT_THEME_PREFERENCE, "默认主题不正确");
      assertEqual(result.source, "default", "默认主题来源不正确");
      assertDeepEqual(storageArea.calls.get, [THEME_STORAGE_KEY], "主题读取键不正确");
    },
  },
  {
    name: "三种合法主题偏好均可读取",
    async run() {
      for (const preference of THEME_PREFERENCES) {
        const result = await loadThemePreference(
          createStorageArea({ storedValues: { [THEME_STORAGE_KEY]: preference } }),
        );
        assert(result.ok, `${preference} 应可读取`);
        assertEqual(result.preference, preference, `${preference} 读取结果不正确`);
        assertEqual(result.source, "storage", `${preference} 来源不正确`);
      }
    },
  },
  {
    name: "损坏主题偏好返回失败且不伪装默认值",
    async run() {
      const result = await loadThemePreference(
        createStorageArea({ storedValues: { [THEME_STORAGE_KEY]: "midnight" } }),
      );
      assert(!result.ok, "损坏主题偏好不应成功");
      assertEqual(result.error.code, "invalid_theme_preference", "损坏主题错误码不正确");
    },
  },
  {
    name: "无效主题存储返回值会被拒绝",
    async run() {
      const result = await loadThemePreference(createStorageArea({ getResult: [] }));
      assert(!result.ok, "无效存储返回值不应成功");
      assertEqual(result.error.code, "invalid_theme_preference", "无效存储结果错误码不正确");
    },
  },
  {
    name: "主题读取异常返回明确失败",
    async run() {
      const cause = new Error("read failed");
      const result = await loadThemePreference(createStorageArea({ getError: cause }));
      assert(!result.ok, "主题读取异常不应成功");
      assertEqual(result.error.code, "theme_storage_read_failed", "读取异常错误码不正确");
      assertEqual(result.error.cause, cause, "读取异常原因未保留");
    },
  },
  {
    name: "三种合法主题偏好按独立键保存",
    async run() {
      for (const preference of THEME_PREFERENCES) {
        const storageArea = createStorageArea();
        const result = await saveThemePreference(preference, storageArea);
        assert(result.ok, `${preference} 应可保存`);
        assertDeepEqual(
          storageArea.calls.set,
          [{ [THEME_STORAGE_KEY]: preference }],
          `${preference} 保存内容不正确`,
        );
      }
    },
  },
  {
    name: "非法主题偏好不会写入存储",
    async run() {
      const storageArea = createStorageArea();
      const result = await saveThemePreference("midnight", storageArea);
      assert(!result.ok, "非法主题不应保存");
      assertEqual(result.error.code, "invalid_theme_preference", "非法主题错误码不正确");
      assertDeepEqual(storageArea.calls.set, [], "非法主题不应调用写入");
    },
  },
  {
    name: "主题写入异常返回明确失败",
    async run() {
      const cause = new Error("write failed");
      const result = await saveThemePreference(
        "dark",
        createStorageArea({ setError: cause }),
      );
      assert(!result.ok, "主题写入异常不应成功");
      assertEqual(result.error.code, "theme_storage_write_failed", "写入异常错误码不正确");
      assertEqual(result.error.cause, cause, "写入异常原因未保留");
    },
  },
  {
    name: "主题应用只更新根节点主题属性",
    run() {
      const root = { dataset: { preserved: "yes" } };
      const result = applyThemePreference("dark", root);
      assert(result.ok, "合法主题应可应用");
      assertDeepEqual(root.dataset, { preserved: "yes", theme: "dark" }, "主题属性不正确");

      const invalid = applyThemePreference("midnight", root);
      assert(!invalid.ok, "非法主题不应应用");
      assertEqual(root.dataset.theme, "dark", "非法主题不应改变当前主题");
    },
  },
  {
    name: "主题初始化失败时降级为系统并解除隐藏",
    async run() {
      const root = { dataset: {} };
      const classes = new Set(["theme-pending", "popup-page"]);
      const pendingElement = {
        classList: {
          remove(value) {
            classes.delete(value);
          },
        },
      };
      const result = await initializeTheme({
        storageArea: createStorageArea({ getError: new Error("read failed") }),
        root,
        pendingElement,
      });
      assert(!result.ok, "读取失败应保留失败结果");
      assertEqual(result.preference, "system", "初始化降级主题不正确");
      assertEqual(root.dataset.theme, "system", "降级主题未应用");
      assert(!classes.has("theme-pending"), "初始化后应解除主题隐藏");
      assert(classes.has("popup-page"), "初始化不应移除其他类名");
    },
  },
];
