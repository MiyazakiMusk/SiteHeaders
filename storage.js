export const STORAGE_KEY = "siteHeadersState";
export const STORAGE_VERSION = 1;

const STATE_KEYS = ["enabled", "profiles", "version"];
const PROFILE_KEYS = ["enabled", "headers", "id", "name", "pattern", "updatedAt"];
const HEADER_KEYS = ["enabled", "id", "name", "value"];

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

function hasOwn(value, key) {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function validateExactKeys(value, expectedKeys, path) {
  const actualKeys = Object.keys(value).sort();

  for (const key of expectedKeys) {
    if (!hasOwn(value, key)) {
      return failure("invalid_state", `缺少字段 ${path}.${key}`, {
        path: `${path}.${key}`,
      });
    }
  }

  for (const key of actualKeys) {
    if (!expectedKeys.includes(key)) {
      return failure("invalid_state", `不支持字段 ${path}.${key}`, {
        path: `${path}.${key}`,
      });
    }
  }

  return { ok: true };
}

function validateString(value, path, { nonBlank = false } = {}) {
  if (typeof value !== "string") {
    return failure("invalid_state", `${path} 必须是字符串`, { path });
  }

  if (nonBlank && value.trim().length === 0) {
    return failure("invalid_state", `${path} 不能为空`, { path });
  }

  return { ok: true };
}

function validateBoolean(value, path) {
  if (typeof value !== "boolean") {
    return failure("invalid_state", `${path} 必须是布尔值`, { path });
  }

  return { ok: true };
}

function validateHeader(header, path) {
  if (!isRecord(header)) {
    return failure("invalid_state", `${path} 必须是对象`, { path });
  }

  const keysResult = validateExactKeys(header, HEADER_KEYS, path);
  if (!keysResult.ok) {
    return keysResult;
  }

  for (const [field, options] of [
    ["id", { nonBlank: true }],
    ["name", {}],
    ["value", {}],
  ]) {
    const result = validateString(header[field], `${path}.${field}`, options);
    if (!result.ok) {
      return result;
    }
  }

  return validateBoolean(header.enabled, `${path}.enabled`);
}

function validateProfile(profile, path) {
  if (!isRecord(profile)) {
    return failure("invalid_state", `${path} 必须是对象`, { path });
  }

  const keysResult = validateExactKeys(profile, PROFILE_KEYS, path);
  if (!keysResult.ok) {
    return keysResult;
  }

  for (const [field, options] of [
    ["id", { nonBlank: true }],
    ["name", {}],
    ["pattern", {}],
  ]) {
    const result = validateString(profile[field], `${path}.${field}`, options);
    if (!result.ok) {
      return result;
    }
  }

  const enabledResult = validateBoolean(profile.enabled, `${path}.enabled`);
  if (!enabledResult.ok) {
    return enabledResult;
  }

  if (!Number.isSafeInteger(profile.updatedAt) || profile.updatedAt < 0) {
    return failure("invalid_state", `${path}.updatedAt 必须是非负安全整数`, {
      path: `${path}.updatedAt`,
    });
  }

  if (!Array.isArray(profile.headers)) {
    return failure("invalid_state", `${path}.headers 必须是数组`, {
      path: `${path}.headers`,
    });
  }

  const headerIds = new Set();
  for (const [index, header] of profile.headers.entries()) {
    const headerPath = `${path}.headers[${index}]`;
    const headerResult = validateHeader(header, headerPath);
    if (!headerResult.ok) {
      return headerResult;
    }

    if (headerIds.has(header.id)) {
      return failure("invalid_state", `${headerPath}.id 在配置内重复`, {
        path: `${headerPath}.id`,
      });
    }
    headerIds.add(header.id);
  }

  return { ok: true };
}

export function createDefaultState() {
  return {
    version: STORAGE_VERSION,
    enabled: true,
    profiles: [],
  };
}

export function validateState(candidate) {
  if (!isRecord(candidate)) {
    return failure("invalid_state", "存储状态必须是对象", { path: "$" });
  }

  if (!hasOwn(candidate, "version") || !Number.isSafeInteger(candidate.version)) {
    return failure("invalid_state", "$.version 必须是整数版本号", {
      path: "$.version",
    });
  }

  if (candidate.version !== STORAGE_VERSION) {
    return failure("unsupported_version", `不支持存储版本 ${candidate.version}`, {
      path: "$.version",
      foundVersion: candidate.version,
    });
  }

  const keysResult = validateExactKeys(candidate, STATE_KEYS, "$");
  if (!keysResult.ok) {
    return keysResult;
  }

  const enabledResult = validateBoolean(candidate.enabled, "$.enabled");
  if (!enabledResult.ok) {
    return enabledResult;
  }

  if (!Array.isArray(candidate.profiles)) {
    return failure("invalid_state", "$.profiles 必须是数组", {
      path: "$.profiles",
    });
  }

  const profileIds = new Set();
  for (const [index, profile] of candidate.profiles.entries()) {
    const profilePath = `$.profiles[${index}]`;
    const profileResult = validateProfile(profile, profilePath);
    if (!profileResult.ok) {
      return profileResult;
    }

    if (profileIds.has(profile.id)) {
      return failure("invalid_state", `${profilePath}.id 在状态内重复`, {
        path: `${profilePath}.id`,
      });
    }
    profileIds.add(profile.id);
  }

  return {
    ok: true,
    state: candidate,
  };
}

export async function loadState(storageArea = chrome.storage.local) {
  let storedValues;
  try {
    storedValues = await storageArea.get(STORAGE_KEY);
  } catch (cause) {
    return failure("storage_read_failed", "读取本地配置失败", { cause });
  }

  if (!isRecord(storedValues)) {
    return failure("invalid_state", "存储 API 返回了无效结果", {
      path: "$storage",
    });
  }

  if (!hasOwn(storedValues, STORAGE_KEY)) {
    return {
      ok: true,
      state: createDefaultState(),
      source: "default",
    };
  }

  const validation = validateState(storedValues[STORAGE_KEY]);
  if (!validation.ok) {
    return validation;
  }

  return {
    ok: true,
    state: validation.state,
    source: "storage",
  };
}

export async function saveState(state, storageArea = chrome.storage.local) {
  const validation = validateState(state);
  if (!validation.ok) {
    return validation;
  }

  try {
    await storageArea.set({
      [STORAGE_KEY]: validation.state,
    });
  } catch (cause) {
    return failure("storage_write_failed", "写入本地配置失败", { cause });
  }

  return { ok: true };
}
