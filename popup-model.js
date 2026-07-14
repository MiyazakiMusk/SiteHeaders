import { validateState } from "./storage.js";
import { matchesUrl, normalizePattern } from "./validation.js";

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

function unavailableSite(message = "无法读取当前页面") {
  return {
    kind: "unavailable",
    hostname: "当前网站",
    url: null,
    suggestedPattern: null,
    message,
  };
}

function currentSiteFromTab(tab) {
  if (!tab || typeof tab.url !== "string" || tab.url.length === 0) {
    return unavailableSite();
  }

  let url;
  try {
    url = new URL(tab.url);
  } catch {
    return unavailableSite("当前页面地址不可识别");
  }

  if (url.protocol !== "https:" || !url.hostname) {
    return {
      kind: "unsupported",
      hostname: url.hostname || "当前网站",
      url: url.href,
      suggestedPattern: null,
      message: "此页面不支持 HTTPS 配置建议",
    };
  }

  return {
    kind: "https",
    hostname: url.hostname,
    url: url.href,
    suggestedPattern: `${url.hostname}/*`,
    message: "正在检查匹配配置",
  };
}

export async function queryCurrentTab(tabsApi = globalThis.chrome?.tabs) {
  if (!tabsApi || typeof tabsApi.query !== "function") {
    return failure("tab_unavailable", "浏览器未提供当前标签页读取接口", {
      site: unavailableSite("浏览器未提供当前标签页信息"),
    });
  }

  let tabs;
  try {
    tabs = await tabsApi.query({ active: true, currentWindow: true });
  } catch (cause) {
    return failure("tab_query_failed", "读取当前标签页时发生错误", {
      cause,
      site: unavailableSite(),
    });
  }

  if (!Array.isArray(tabs) || tabs.length === 0) {
    return failure("tab_unavailable", "没有可读取的当前标签页", {
      site: unavailableSite(),
    });
  }

  return {
    ok: true,
    site: currentSiteFromTab(tabs[0]),
  };
}

function issueMap(issues) {
  const issuesByProfile = new Map();
  for (const issue of Array.isArray(issues) ? issues : []) {
    if (typeof issue?.profileId !== "string") {
      continue;
    }
    const profileIssues = issuesByProfile.get(issue.profileId) ?? [];
    profileIssues.push(issue.code ?? "unknown_issue");
    issuesByProfile.set(issue.profileId, profileIssues);
  }
  return issuesByProfile;
}

function profileMatchesUrl(profile, url) {
  if (!profile.enabled || typeof url !== "string") {
    return false;
  }

  const patternResult = normalizePattern(profile.pattern);
  if (!patternResult.ok) {
    return false;
  }

  const matchResult = matchesUrl(patternResult.patternInfo, url);
  return matchResult.ok && matchResult.matches;
}

function rulesStatus(result, state, profiles) {
  if (!result?.ok) {
    const code = result?.error?.code ?? "unexpected_error";
    return {
      tone: "failed",
      title: "规则状态异常",
      description: `未能恢复动态规则（${code}）。本地配置未被覆盖。`,
    };
  }

  if (result.issues?.length > 0) {
    return {
      tone: "warning",
      title: "部分配置未生效",
      description: `已恢复其余有效规则；${result.issues.length} 个配置需要处理。`,
    };
  }

  if (state.enabled === false) {
    return {
      tone: "paused",
      title: "扩展已暂停",
      description: "配置仍保留，当前没有动态规则生效。",
    };
  }

  if (profiles.length === 0) {
    return {
      tone: "idle",
      title: "尚未配置规则",
      description: "创建配置后，匹配请求将携带自定义请求头。",
    };
  }

  if (!Array.isArray(result.rules) || result.rules.length === 0) {
    return {
      tone: "idle",
      title: "暂无生效规则",
      description: "没有启用的配置或请求头。",
    };
  }

  const activeCount = profiles.filter((profile) => profile.effective).length;
  return {
    tone: "passed",
    title: "规则已生效",
    description: `已恢复 ${activeCount} 个配置的动态规则。`,
  };
}

function currentSiteStatus(site, matchingProfileCount) {
  if (site.kind !== "https") {
    return {
      tone: "muted",
      text: site.message,
    };
  }

  if (matchingProfileCount === 0) {
    return {
      tone: "muted",
      text: "当前地址未匹配启用配置",
    };
  }

  return {
    tone: "passed",
    text: `匹配 ${matchingProfileCount} 个启用配置`,
  };
}

export function buildPopupViewModel(reconcileResult, currentTabResult) {
  const state = reconcileResult?.state;
  const validState = state ? validateState(state) : null;
  const safeState = validState?.ok
    ? validState.state
    : { enabled: false, profiles: [], version: 1 };
  const effectiveProfiles = new Map(
    (reconcileResult?.effectiveState?.profiles ?? []).map((profile) => [profile.id, profile]),
  );
  const issuesByProfile = issueMap(reconcileResult?.issues);
  const site = currentTabResult?.site ?? currentTabResult?.error?.site ?? unavailableSite();

  const profiles = safeState.profiles.map((profile) => {
    const issues = issuesByProfile.get(profile.id) ?? [];
    const effectiveProfile = effectiveProfiles.get(profile.id);
    const effective = Boolean(
      reconcileResult?.ok &&
        safeState.enabled &&
        profile.enabled &&
        effectiveProfile?.enabled &&
        effectiveProfile.headers.some((header) => header.enabled),
    );

    return {
      id: profile.id,
      name: profile.name,
      pattern: profile.pattern,
      enabled: profile.enabled,
      effective,
      issues,
      statusText: !profile.enabled
        ? "已停用"
        : issues.length > 0
          ? `未生效（${issues[0]}）`
          : safeState.enabled
            ? "已启用"
            : "扩展已暂停",
    };
  });

  const matchingProfileCount =
    site.kind === "https"
      ? (reconcileResult?.effectiveState?.profiles ?? []).filter((profile) =>
          profileMatchesUrl(profile, site.url),
        ).length
      : 0;

  return {
    hasState: Boolean(validState?.ok),
    canToggle: Boolean(validState?.ok && reconcileResult?.ok),
    canEdit: Boolean(validState?.ok && reconcileResult?.ok),
    globalEnabled: Boolean(validState?.ok && safeState.enabled),
    site,
    matchingProfileCount,
    currentSiteStatus: currentSiteStatus(site, matchingProfileCount),
    profiles,
    rulesStatus: rulesStatus(reconcileResult, safeState, profiles),
  };
}

export function createToggledState(state, target) {
  const stateResult = validateState(state);
  if (!stateResult.ok) {
    return stateResult;
  }
  if (!target || typeof target.enabled !== "boolean") {
    return failure("invalid_toggle", "开关目标必须包含布尔 enabled", {
      path: "target.enabled",
    });
  }

  if (target.kind === "global") {
    return {
      ok: true,
      state: {
        ...stateResult.state,
        enabled: target.enabled,
      },
    };
  }

  if (target.kind !== "profile" || typeof target.profileId !== "string") {
    return failure("invalid_toggle", "未知的开关目标", { path: "target.kind" });
  }

  const profileIndex = stateResult.state.profiles.findIndex(
    (profile) => profile.id === target.profileId,
  );
  if (profileIndex === -1) {
    return failure("profile_not_found", "未找到需要切换的配置", {
      path: "target.profileId",
      profileId: target.profileId,
    });
  }

  const profiles = [...stateResult.state.profiles];
  profiles[profileIndex] = {
    ...profiles[profileIndex],
    enabled: target.enabled,
  };

  return {
    ok: true,
    state: {
      ...stateResult.state,
      profiles,
    },
  };
}
