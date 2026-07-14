export const THEME_STORAGE_KEY = "siteHeadersTheme";
export const THEME_PREFERENCES = Object.freeze(["system", "light", "dark"]);
export const DEFAULT_THEME_PREFERENCE = "system";

function failure(code, message, details = {}) {
  return {
    ok: false,
    error: {
      code,
      message,
      ...details,
    },
  };
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function isThemePreference(value) {
  return THEME_PREFERENCES.includes(value);
}

export async function loadThemePreference(storageArea = chrome.storage.local) {
  let storedValues;
  try {
    storedValues = await storageArea.get(THEME_STORAGE_KEY);
  } catch (cause) {
    return failure("theme_storage_read_failed", "读取主题偏好失败", { cause });
  }

  if (!isRecord(storedValues)) {
    return failure("invalid_theme_preference", "主题存储 API 返回了无效结果");
  }

  if (!Object.prototype.hasOwnProperty.call(storedValues, THEME_STORAGE_KEY)) {
    return {
      ok: true,
      preference: DEFAULT_THEME_PREFERENCE,
      source: "default",
    };
  }

  const preference = storedValues[THEME_STORAGE_KEY];
  if (!isThemePreference(preference)) {
    return failure("invalid_theme_preference", "存储的主题偏好无效", {
      foundPreference: preference,
    });
  }

  return {
    ok: true,
    preference,
    source: "storage",
  };
}

export async function saveThemePreference(preference, storageArea = chrome.storage.local) {
  if (!isThemePreference(preference)) {
    return failure("invalid_theme_preference", "不支持的主题偏好", {
      foundPreference: preference,
    });
  }

  try {
    await storageArea.set({ [THEME_STORAGE_KEY]: preference });
  } catch (cause) {
    return failure("theme_storage_write_failed", "保存主题偏好失败", { cause });
  }

  return { ok: true, preference };
}

export function applyThemePreference(preference, root = document.documentElement) {
  if (!isThemePreference(preference)) {
    return failure("invalid_theme_preference", "无法应用不支持的主题偏好", {
      foundPreference: preference,
    });
  }
  if (!root?.dataset) {
    return failure("theme_root_unavailable", "主题根节点不可用");
  }

  root.dataset.theme = preference;
  return { ok: true, preference };
}

export async function initializeTheme(options = {}) {
  const storageArea = options.storageArea ?? chrome.storage.local;
  const root = options.root ?? document.documentElement;
  const pendingElement = options.pendingElement ?? document.body;

  const loaded = await loadThemePreference(storageArea);
  const preference = loaded.ok ? loaded.preference : DEFAULT_THEME_PREFERENCE;
  const applied = applyThemePreference(preference, root);
  pendingElement?.classList?.remove("theme-pending");

  if (!applied.ok) {
    return applied;
  }
  if (!loaded.ok) {
    return { ...loaded, preference };
  }
  return loaded;
}
