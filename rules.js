import { validateState } from "./storage.js";
import { validateProfileInput } from "./validation.js";

const MAX_RULE_ID = 0x7fffffff;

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

function compareUtf16(left, right) {
  if (left < right) {
    return -1;
  }
  if (left > right) {
    return 1;
  }
  return 0;
}

function hashProfileId(profileId) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < profileId.length; index += 1) {
    hash ^= profileId.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }

  return ((hash >>> 0) % MAX_RULE_ID) + 1;
}

function assignRuleIds(profiles) {
  const assignedIds = new Map();
  const usedIds = new Set();
  const profileIds = profiles.map(({ profile }) => profile.id).sort(compareUtf16);

  for (const profileId of profileIds) {
    let ruleId = hashProfileId(profileId);
    while (usedIds.has(ruleId)) {
      ruleId = ruleId === MAX_RULE_ID ? 1 : ruleId + 1;
    }

    assignedIds.set(profileId, ruleId);
    usedIds.add(ruleId);
  }

  return assignedIds;
}

function comparePrecedence(left, right) {
  const pathLengthDifference = right.patternInfo.pathPrefix.length - left.patternInfo.pathPrefix.length;
  if (pathLengthDifference !== 0) {
    return pathLengthDifference;
  }

  if (left.patternInfo.includeSubdomains !== right.patternInfo.includeSubdomains) {
    return left.patternInfo.includeSubdomains ? 1 : -1;
  }

  if (left.profile.updatedAt !== right.profile.updatedAt) {
    return left.profile.updatedAt < right.profile.updatedAt ? 1 : -1;
  }

  return compareUtf16(left.profile.id, right.profile.id);
}

function compareHeaders(left, right) {
  const nameDifference = compareUtf16(left.name.toLowerCase(), right.name.toLowerCase());
  return nameDifference !== 0 ? nameDifference : compareUtf16(left.id, right.id);
}

export function compileDynamicRules(state) {
  const stateResult = validateState(state);
  if (!stateResult.ok) {
    return stateResult;
  }

  if (!state.enabled) {
    return { ok: true, rules: [] };
  }

  const profiles = [];
  for (const [profileIndex, profile] of state.profiles.entries()) {
    if (!profile.enabled) {
      continue;
    }

    const profileResult = validateProfileInput(profile);
    if (!profileResult.ok) {
      return {
        ...profileResult,
        error: {
          ...profileResult.error,
          profileId: profile.id,
          profileIndex,
        },
      };
    }

    profiles.push({
      profile: profileResult.profile,
      patternInfo: profileResult.patternInfo,
    });
  }

  const ruleIds = assignRuleIds(profiles);
  const priorityOrder = [...profiles].sort(comparePrecedence);
  const priorities = new Map(
    priorityOrder.map(({ profile }, index) => [profile.id, priorityOrder.length - index]),
  );

  const rules = [...profiles]
    .sort((left, right) => compareUtf16(left.profile.id, right.profile.id))
    .map(({ profile, patternInfo }) => ({
      id: ruleIds.get(profile.id),
      priority: priorities.get(profile.id),
      action: {
        type: "modifyHeaders",
        requestHeaders: profile.headers
          .filter((header) => header.enabled)
          .sort(compareHeaders)
          .map((header) => ({
            header: header.name,
            operation: "set",
            value: header.value,
          })),
      },
      condition: {
        regexFilter: patternInfo.regexFilter,
        isUrlFilterCaseSensitive: true,
      },
    }));

  return { ok: true, rules };
}

export async function replaceDynamicRules(
  state,
  dnrApi = globalThis.chrome?.declarativeNetRequest,
) {
  const compilation = compileDynamicRules(state);
  if (!compilation.ok) {
    return compilation;
  }

  if (
    !dnrApi ||
    typeof dnrApi.getDynamicRules !== "function" ||
    typeof dnrApi.updateDynamicRules !== "function"
  ) {
    return failure(
      "dnr_unavailable",
      "浏览器未提供动态规则读取与更新接口",
      "chrome.declarativeNetRequest",
    );
  }

  let existingRules;
  try {
    existingRules = await dnrApi.getDynamicRules();
  } catch (cause) {
    return failure(
      "dnr_read_failed",
      "读取现有动态规则失败",
      "chrome.declarativeNetRequest.getDynamicRules",
      { cause },
    );
  }

  if (!Array.isArray(existingRules)) {
    return failure(
      "dnr_read_failed",
      "动态规则接口返回了无效结果",
      "chrome.declarativeNetRequest.getDynamicRules",
    );
  }

  const removeRuleIds = existingRules.map(({ id }) => id).sort((left, right) => left - right);
  try {
    await dnrApi.updateDynamicRules({
      removeRuleIds,
      addRules: compilation.rules,
    });
  } catch (cause) {
    return failure(
      "dnr_update_failed",
      "原子替换动态规则失败",
      "chrome.declarativeNetRequest.updateDynamicRules",
      { cause },
    );
  }

  return {
    ok: true,
    rules: compilation.rules,
    removedRuleIds: removeRuleIds,
  };
}
