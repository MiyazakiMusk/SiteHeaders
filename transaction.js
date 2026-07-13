import { compileDynamicRules, replaceDynamicRules } from "./rules.js";
import { createDefaultState, loadState, saveState, validateState } from "./storage.js";
import {
  checkDnrRegexSupport,
  normalizePattern,
  validateProfileInput,
} from "./validation.js";

function failure(code, message, path, details = {}) {
  return {
    ok: false,
    error: {
      code,
      message,
      path,
      ...details,
    },
  };
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function compareUtf16(left, right) {
  if (left < right) {
    return -1;
  }
  if (left > right) {
    return 1;
  }
  return 0;
}

function sortedUnique(values) {
  return [...new Set(values)].sort(compareUtf16);
}

function statesEqual(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function normalizeStateProfiles(state, label) {
  const structuralResult = validateState(state);
  if (!structuralResult.ok) {
    return structuralResult;
  }

  const profiles = [];
  const permissionOrigins = [];
  for (const [profileIndex, profile] of state.profiles.entries()) {
    const profileResult = validateProfileInput(profile);
    if (!profileResult.ok) {
      const relativePath = profileResult.error.path.replace(/^profile(?=\.|$)/, "");
      return {
        ...profileResult,
        error: {
          ...profileResult.error,
          path: `${label}.profiles[${profileIndex}]${relativePath}`,
          profileId: profile.id,
          profileIndex,
        },
      };
    }

    profiles.push(profileResult.profile);
    permissionOrigins.push(...profileResult.patternInfo.permissionOrigins);
  }

  return {
    ok: true,
    state: {
      ...state,
      profiles,
    },
    permissionOrigins: sortedUnique(permissionOrigins),
  };
}

function inspectPreviousState(state) {
  const structuralResult = validateState(state);
  if (!structuralResult.ok) {
    return structuralResult;
  }

  const permissionOrigins = [];
  for (const profile of state.profiles) {
    const patternResult = normalizePattern(profile.pattern);
    if (patternResult.ok) {
      permissionOrigins.push(...patternResult.patternInfo.permissionOrigins);
    }
  }

  return {
    ok: true,
    permissionOrigins: sortedUnique(permissionOrigins),
  };
}

function parseOriginPattern(pattern) {
  if (pattern === "https://*/*") {
    return { host: "*", includeSubdomains: true };
  }

  const match = /^https:\/\/(\*\.)?([^/]+)\/\*$/.exec(pattern);
  if (!match) {
    return null;
  }

  return {
    host: match[2].toLowerCase(),
    includeSubdomains: Boolean(match[1]),
  };
}

function originIsCovered(requiredOrigin, grantedOrigins) {
  const required = parseOriginPattern(requiredOrigin);
  if (!required) {
    return false;
  }

  return grantedOrigins.some((grantedOrigin) => {
    const granted = parseOriginPattern(grantedOrigin);
    if (!granted) {
      return false;
    }
    if (granted.host === "*") {
      return true;
    }
    if (!granted.includeSubdomains) {
      return !required.includeSubdomains && granted.host === required.host;
    }
    if (required.includeSubdomains) {
      return required.host === granted.host || required.host.endsWith(`.${granted.host}`);
    }
    return required.host === granted.host || required.host.endsWith(`.${granted.host}`);
  });
}

function validateGrantedOrigins(grantedOrigins) {
  if (!Array.isArray(grantedOrigins) || grantedOrigins.some((origin) => typeof origin !== "string")) {
    return failure(
      "invalid_permission_snapshot",
      "已授权 origin 快照必须是字符串数组",
      "grantedOrigins",
    );
  }

  return { ok: true, origins: sortedUnique(grantedOrigins) };
}

async function checkStateRegexSupport(state, dnrApi) {
  if (!state.enabled) {
    return { ok: true };
  }

  for (const [profileIndex, profile] of state.profiles.entries()) {
    if (!profile.enabled || !profile.headers.some((header) => header.enabled)) {
      continue;
    }

    const patternResult = normalizePattern(profile.pattern);
    const supportResult = await checkDnrRegexSupport(patternResult.patternInfo, dnrApi);
    if (!supportResult.ok) {
      return {
        ...supportResult,
        error: {
          ...supportResult.error,
          profileId: profile.id,
          profileIndex,
        },
      };
    }
  }

  return { ok: true };
}

async function removeOrigins(origins, permissionsApi) {
  const requested = sortedUnique(origins);
  if (requested.length === 0) {
    return { ok: true, requested, removed: [], retained: [] };
  }

  if (!permissionsApi || typeof permissionsApi.remove !== "function") {
    return {
      ok: false,
      requested,
      removed: [],
      retained: requested,
      error: {
        code: "permission_remove_failed",
        message: "浏览器未提供网站权限撤销接口",
        path: "chrome.permissions.remove",
      },
    };
  }

  let removed;
  try {
    removed = await permissionsApi.remove({ origins: requested });
  } catch (cause) {
    return {
      ok: false,
      requested,
      removed: [],
      retained: requested,
      error: {
        code: "permission_remove_failed",
        message: "撤销网站权限时发生错误",
        path: "chrome.permissions.remove",
        cause,
      },
    };
  }

  if (!removed) {
    return {
      ok: false,
      requested,
      removed: [],
      retained: requested,
      error: {
        code: "permission_remove_failed",
        message: "浏览器未撤销网站权限",
        path: "chrome.permissions.remove",
      },
    };
  }

  return { ok: true, requested, removed: requested, retained: [] };
}

function withCleanup(result, permissionCleanup) {
  return {
    ...result,
    permissionCleanup,
  };
}

export function prepareStateChange(previousState, nextState, grantedOrigins = []) {
  const previousResult = inspectPreviousState(previousState);
  if (!previousResult.ok) {
    return previousResult;
  }

  const nextResult = normalizeStateProfiles(nextState, "nextState");
  if (!nextResult.ok) {
    return nextResult;
  }

  const grantsResult = validateGrantedOrigins(grantedOrigins);
  if (!grantsResult.ok) {
    return grantsResult;
  }

  const compilation = compileDynamicRules(nextResult.state);
  if (!compilation.ok) {
    return compilation;
  }

  const requestOrigins = nextResult.permissionOrigins.filter(
    (origin) => !originIsCovered(origin, grantsResult.origins),
  );
  const nextOrigins = new Set(nextResult.permissionOrigins);
  const unusedOrigins = previousResult.permissionOrigins.filter((origin) => !nextOrigins.has(origin));

  return {
    ok: true,
    previousState,
    nextState: nextResult.state,
    grantedOrigins: grantsResult.origins,
    requiredOrigins: nextResult.permissionOrigins,
    requestOrigins,
    unusedOrigins,
    rules: compilation.rules,
  };
}

export async function commitStateChange(plan, options = {}) {
  if (!isRecord(plan)) {
    return failure("invalid_transaction_plan", "状态事务计划必须是对象", "plan");
  }

  const prepared = prepareStateChange(plan.previousState, plan.nextState, plan.grantedOrigins);
  if (!prepared.ok) {
    return prepared;
  }

  const storageArea = options.storageArea ?? globalThis.chrome?.storage?.local;
  const dnrApi = options.dnrApi ?? globalThis.chrome?.declarativeNetRequest;
  const permissionsApi = options.permissionsApi ?? globalThis.chrome?.permissions;
  const removeUnusedPermissions = options.removeUnusedPermissions === true;

  let permissionRequest;
  if (prepared.requestOrigins.length > 0) {
    if (!permissionsApi || typeof permissionsApi.request !== "function") {
      return failure(
        "permission_unavailable",
        "浏览器未提供网站权限申请接口",
        "chrome.permissions.request",
      );
    }

    try {
      permissionRequest = permissionsApi.request({ origins: prepared.requestOrigins });
    } catch (cause) {
      return failure(
        "permission_request_failed",
        "申请网站权限时发生错误",
        "chrome.permissions.request",
        { cause },
      );
    }
  }

  if (permissionRequest) {
    let granted;
    try {
      granted = await permissionRequest;
    } catch (cause) {
      return failure(
        "permission_request_failed",
        "申请网站权限时发生错误",
        "chrome.permissions.request",
        { cause },
      );
    }

    if (!granted) {
      return failure(
        "permission_denied",
        "用户未授予所需网站权限",
        "chrome.permissions.request",
        { origins: prepared.requestOrigins },
      );
    }
  }

  const cleanupNewPermissions = async (result) =>
    withCleanup(result, await removeOrigins(prepared.requestOrigins, permissionsApi));

  const regexResult = await checkStateRegexSupport(prepared.nextState, dnrApi);
  if (!regexResult.ok) {
    return cleanupNewPermissions(regexResult);
  }

  const currentResult = await loadState(storageArea);
  if (!currentResult.ok) {
    return cleanupNewPermissions(currentResult);
  }
  if (!statesEqual(currentResult.state, prepared.previousState)) {
    return cleanupNewPermissions(
      failure(
        "state_conflict",
        "本地配置已在事务准备后发生变化",
        "siteHeadersState",
      ),
    );
  }

  const saveResult = await saveState(prepared.nextState, storageArea);
  if (!saveResult.ok) {
    return cleanupNewPermissions(saveResult);
  }

  const rulesResult = await replaceDynamicRules(prepared.nextState, dnrApi);
  if (!rulesResult.ok) {
    const rollbackResult = await saveState(prepared.previousState, storageArea);
    const permissionCleanup = await removeOrigins(prepared.requestOrigins, permissionsApi);
    if (!rollbackResult.ok) {
      return {
        ...failure(
          "rollback_failed",
          "动态规则更新失败且无法恢复原本地配置",
          "siteHeadersState",
          {
            primaryError: rulesResult.error,
            rollbackError: rollbackResult.error,
          },
        ),
        permissionCleanup,
      };
    }

    return {
      ...rulesResult,
      rollback: { storageRestored: true },
      permissionCleanup,
    };
  }

  const permissionCleanup = removeUnusedPermissions
    ? await removeOrigins(prepared.unusedOrigins, permissionsApi)
    : {
        ok: true,
        requested: [],
        removed: [],
        retained: prepared.unusedOrigins,
      };

  return {
    ok: true,
    state: prepared.nextState,
    rules: rulesResult.rules,
    requiredOrigins: prepared.requiredOrigins,
    requestedOrigins: prepared.requestOrigins,
    unusedOrigins: prepared.unusedOrigins,
    permissionCleanup,
  };
}

async function clearDerivedRules(dnrApi) {
  const result = await replaceDynamicRules(createDefaultState(), dnrApi);
  return result.ok
    ? { ok: true, rulesCleared: true }
    : { ok: false, rulesCleared: false, error: result.error };
}

export async function reconcileStoredState(options = {}) {
  const storageArea = options.storageArea ?? globalThis.chrome?.storage?.local;
  const dnrApi = options.dnrApi ?? globalThis.chrome?.declarativeNetRequest;
  const permissionsApi = options.permissionsApi ?? globalThis.chrome?.permissions;
  const storedResult = await loadState(storageArea);

  if (!storedResult.ok) {
    return {
      ...storedResult,
      recovery: await clearDerivedRules(dnrApi),
    };
  }

  if (!permissionsApi || typeof permissionsApi.getAll !== "function") {
    return {
      ...failure(
        "permission_read_failed",
        "浏览器未提供网站权限读取接口",
        "chrome.permissions.getAll",
      ),
      state: storedResult.state,
      recovery: await clearDerivedRules(dnrApi),
    };
  }

  let permissions;
  try {
    permissions = await permissionsApi.getAll();
  } catch (cause) {
    return {
      ...failure(
        "permission_read_failed",
        "读取网站权限时发生错误",
        "chrome.permissions.getAll",
        { cause },
      ),
      state: storedResult.state,
      recovery: await clearDerivedRules(dnrApi),
    };
  }

  if (!isRecord(permissions) || !Array.isArray(permissions.origins ?? [])) {
    return {
      ...failure(
        "permission_read_failed",
        "网站权限接口返回了无效结果",
        "chrome.permissions.getAll",
      ),
      state: storedResult.state,
      recovery: await clearDerivedRules(dnrApi),
    };
  }

  const grantedOrigins = sortedUnique(permissions.origins ?? []);
  const issues = [];
  const profiles = [];
  for (const [profileIndex, profile] of storedResult.state.profiles.entries()) {
    const profileResult = validateProfileInput(profile);
    if (!profileResult.ok) {
      issues.push({
        ...profileResult.error,
        profileId: profile.id,
        profileIndex,
      });
      profiles.push({ ...profile, enabled: false });
      continue;
    }

    const missingOrigins = profileResult.patternInfo.permissionOrigins.filter(
      (origin) => !originIsCovered(origin, grantedOrigins),
    );
    if (missingOrigins.length > 0) {
      issues.push({
        code: "permission_missing",
        message: "配置缺少所需网站权限",
        path: `profiles[${profileIndex}].pattern`,
        profileId: profile.id,
        profileIndex,
        origins: missingOrigins,
      });
      profiles.push({ ...profileResult.profile, enabled: false });
      continue;
    }

    if (
      storedResult.state.enabled &&
      profileResult.profile.enabled &&
      profileResult.profile.headers.some((header) => header.enabled)
    ) {
      const supportResult = await checkDnrRegexSupport(profileResult.patternInfo, dnrApi);
      if (!supportResult.ok) {
        issues.push({
          ...supportResult.error,
          profileId: profile.id,
          profileIndex,
        });
        profiles.push({ ...profileResult.profile, enabled: false });
        continue;
      }
    }

    profiles.push(profileResult.profile);
  }

  const effectiveState = {
    ...storedResult.state,
    profiles,
  };
  const rulesResult = await replaceDynamicRules(effectiveState, dnrApi);
  if (!rulesResult.ok) {
    return {
      ...rulesResult,
      state: storedResult.state,
      effectiveState,
      grantedOrigins,
      issues,
    };
  }

  return {
    ok: true,
    state: storedResult.state,
    source: storedResult.source,
    effectiveState,
    rules: rulesResult.rules,
    grantedOrigins,
    issues,
  };
}
