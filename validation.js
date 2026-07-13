const HTTP_TOKEN_PATTERN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
const DNS_LABEL_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const IPV4_SHAPE_PATTERN = /^(?:\d{1,3}\.){3}\d{1,3}$/;

const FORBIDDEN_REQUEST_HEADERS = new Set([
  "accept-charset",
  "accept-encoding",
  "access-control-request-headers",
  "access-control-request-method",
  "connection",
  "content-length",
  "cookie",
  "cookie2",
  "date",
  "dnt",
  "expect",
  "host",
  "keep-alive",
  "origin",
  "referer",
  "set-cookie",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "via",
]);

const METHOD_OVERRIDE_HEADERS = new Set([
  "x-http-method",
  "x-http-method-override",
  "x-method-override",
]);

const FORBIDDEN_METHODS = new Set(["connect", "trace", "track"]);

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

function normalizePercentEscapes(value) {
  return value.replace(/%[0-9a-f]{2}/gi, (escape) => escape.toUpperCase());
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function escapePathRegex(value) {
  let regex = "";

  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if (character === "%" && /^[0-9A-F]{2}$/.test(value.slice(index + 1, index + 3))) {
      const [first, second] = value.slice(index + 1, index + 3);
      const firstPattern = /[A-F]/.test(first) ? `[${first}${first.toLowerCase()}]` : first;
      const secondPattern = /[A-F]/.test(second) ? `[${second}${second.toLowerCase()}]` : second;
      regex += `%${firstPattern}${secondPattern}`;
      index += 2;
      continue;
    }

    regex += escapeRegex(character);
  }

  return regex;
}

function validateHostname(hostname, includeSubdomains) {
  if (
    hostname.length === 0 ||
    hostname.length > 253 ||
    hostname === "localhost" ||
    hostname.endsWith(".") ||
    !/^[a-z0-9.-]+$/.test(hostname) ||
    IPV4_SHAPE_PATTERN.test(hostname)
  ) {
    return failure("invalid_pattern", "匹配规则必须使用合法的 ASCII DNS 主机名", "pattern");
  }

  const labels = hostname.split(".");
  if (labels.some((label) => !DNS_LABEL_PATTERN.test(label))) {
    return failure("invalid_pattern", "匹配规则包含非法的 DNS 标签", "pattern");
  }

  if (includeSubdomains && labels.length < 2) {
    return failure("invalid_pattern", "通配主机必须包含至少两个 DNS 标签", "pattern");
  }

  return { ok: true };
}

function isRestrictedHeader(name, value) {
  const normalizedName = name.toLowerCase();
  if (
    FORBIDDEN_REQUEST_HEADERS.has(normalizedName) ||
    normalizedName.startsWith("proxy-") ||
    normalizedName.startsWith("sec-")
  ) {
    return true;
  }

  if (!METHOD_OVERRIDE_HEADERS.has(normalizedName)) {
    return false;
  }

  return value
    .split(",")
    .map((method) => method.trim().toLowerCase())
    .some((method) => FORBIDDEN_METHODS.has(method));
}

export function normalizePattern(input) {
  if (typeof input !== "string") {
    return failure("invalid_pattern", "匹配规则必须是字符串", "pattern");
  }

  let candidate = input.trim();
  if (candidate.length === 0) {
    return failure("invalid_pattern", "匹配规则不能为空", "pattern");
  }

  const schemeMatch = candidate.match(/^([a-z][a-z0-9+.-]*):\/\//i);
  if (schemeMatch) {
    if (schemeMatch[1].toLowerCase() !== "https") {
      return failure("invalid_pattern", "匹配规则只允许 HTTPS", "pattern");
    }
    candidate = candidate.slice(schemeMatch[0].length);
  } else if (candidate.includes("://") || candidate.startsWith("//")) {
    return failure("invalid_pattern", "匹配规则包含非法协议", "pattern");
  }

  if (/[?#\\\u0000-\u001f\u007f]/u.test(candidate)) {
    return failure("invalid_pattern", "匹配规则不得包含查询、片段、反斜杠或控制字符", "pattern");
  }

  const slashIndex = candidate.indexOf("/");
  if (slashIndex <= 0) {
    return failure("invalid_pattern", "匹配规则必须包含以 / 开始的路径", "pattern");
  }

  let hostExpression = candidate.slice(0, slashIndex).toLowerCase();
  const pathExpression = candidate.slice(slashIndex);
  const includeSubdomains = hostExpression.startsWith("*.");
  if (includeSubdomains) {
    hostExpression = hostExpression.slice(2);
  }

  if (hostExpression.includes("*") || pathExpression.slice(0, -1).includes("*")) {
    return failure("invalid_pattern", "星号只允许出现在域名前缀和路径末尾", "pattern");
  }

  if (hostExpression.includes(":") || hostExpression.includes("@")) {
    return failure("invalid_pattern", "匹配规则不接受端口或凭据", "pattern");
  }

  const hostnameResult = validateHostname(hostExpression, includeSubdomains);
  if (!hostnameResult.ok) {
    return hostnameResult;
  }

  if (!pathExpression.endsWith("/*") || pathExpression.length < 2) {
    return failure("invalid_pattern", "路径必须以 /* 结尾", "pattern");
  }

  const rawPathPrefix = pathExpression.slice(0, -1);
  if (!rawPathPrefix.startsWith("/") || !rawPathPrefix.endsWith("/")) {
    return failure("invalid_pattern", "路径必须表示目录前缀", "pattern");
  }

  if (/%(?![0-9a-f]{2})/i.test(rawPathPrefix)) {
    return failure("invalid_pattern", "路径包含无效的 percent-encoding", "pattern");
  }

  let pathPrefix;
  try {
    pathPrefix = normalizePercentEscapes(new URL(`https://${hostExpression}${rawPathPrefix}`).pathname);
  } catch (cause) {
    return failure("invalid_pattern", "路径无法规范化", "pattern", { cause });
  }

  const hostRegex = includeSubdomains
    ? `([a-z0-9-]+\\.)*${escapeRegex(hostExpression)}`
    : escapeRegex(hostExpression);
  const regexFilter = `^https://${hostRegex}(:[0-9]+)?${escapePathRegex(pathPrefix)}.*$`;
  const permissionOrigins = [`https://${hostExpression}/*`];
  if (includeSubdomains) {
    permissionOrigins.push(`https://*.${hostExpression}/*`);
  }

  return {
    ok: true,
    patternInfo: {
      pattern: `${includeSubdomains ? "*." : ""}${hostExpression}${pathPrefix}*`,
      hostname: hostExpression,
      includeSubdomains,
      pathPrefix,
      regexFilter,
      permissionOrigins,
    },
  };
}

export function matchesUrl(patternInfo, url) {
  if (
    !isRecord(patternInfo) ||
    typeof patternInfo.hostname !== "string" ||
    typeof patternInfo.includeSubdomains !== "boolean" ||
    typeof patternInfo.pathPrefix !== "string"
  ) {
    return failure("invalid_pattern", "缺少规范化的匹配规则", "patternInfo");
  }

  if (typeof url !== "string") {
    return failure("invalid_pattern", "目标 URL 必须是字符串", "url");
  }

  let target;
  try {
    target = new URL(url);
  } catch (cause) {
    return failure("invalid_pattern", "目标 URL 无效", "url", { cause });
  }

  if (target.protocol !== "https:") {
    return { ok: true, matches: false };
  }

  const targetHostname = target.hostname.toLowerCase();
  const hostnameMatches =
    targetHostname === patternInfo.hostname ||
    (patternInfo.includeSubdomains && targetHostname.endsWith(`.${patternInfo.hostname}`));
  const targetPath = normalizePercentEscapes(target.pathname);

  return {
    ok: true,
    matches: hostnameMatches && targetPath.startsWith(patternInfo.pathPrefix),
  };
}

export function validateProfileInput(profile) {
  if (!isRecord(profile) || typeof profile.name !== "string" || profile.name.trim().length === 0) {
    return failure("invalid_profile_name", "配置名称不能为空", "profile.name");
  }

  const patternResult = normalizePattern(profile.pattern);
  if (!patternResult.ok) {
    return {
      ...patternResult,
      error: {
        ...patternResult.error,
        path: "profile.pattern",
      },
    };
  }

  if (!Array.isArray(profile.headers) || profile.headers.length === 0) {
    return failure("invalid_headers", "配置至少需要一条请求头", "profile.headers");
  }

  const normalizedHeaders = [];
  const seenNames = new Set();
  let hasEnabledHeader = false;

  for (const [index, header] of profile.headers.entries()) {
    const headerPath = `profile.headers[${index}]`;
    if (!isRecord(header) || typeof header.name !== "string") {
      return failure("invalid_header_name", "请求头名称必须是字符串", `${headerPath}.name`);
    }

    const name = header.name.trim();
    if (!HTTP_TOKEN_PATTERN.test(name)) {
      return failure("invalid_header_name", "请求头名称必须符合 HTTP token 格式", `${headerPath}.name`);
    }

    if (
      typeof header.value !== "string" ||
      header.value.trim().length === 0 ||
      /[\r\n]/.test(header.value)
    ) {
      return failure("invalid_header_value", "请求头值不能为空且不得包含 CR 或 LF", `${headerPath}.value`);
    }

    if (typeof header.enabled !== "boolean") {
      return failure("invalid_headers", "请求头启用状态必须是布尔值", `${headerPath}.enabled`);
    }

    if (isRestrictedHeader(name, header.value)) {
      return failure(
        "restricted_header_name",
        `请求头 ${name} 由浏览器保留或具有高风险语义`,
        `${headerPath}.name`,
        { headerName: name },
      );
    }

    const canonicalName = name.toLowerCase();
    if (seenNames.has(canonicalName)) {
      return failure(
        "duplicate_header_name",
        `请求头 ${name} 在配置中重复`,
        `${headerPath}.name`,
        { headerName: name },
      );
    }
    seenNames.add(canonicalName);

    if (header.enabled) {
      hasEnabledHeader = true;
    }

    normalizedHeaders.push({
      ...header,
      name,
    });
  }

  if (!hasEnabledHeader) {
    return failure("invalid_headers", "配置至少需要一条已启用的请求头", "profile.headers");
  }

  return {
    ok: true,
    profile: {
      ...profile,
      name: profile.name.trim(),
      pattern: patternResult.patternInfo.pattern,
      headers: normalizedHeaders,
    },
    patternInfo: patternResult.patternInfo,
  };
}

export async function checkDnrRegexSupport(
  patternInfo,
  dnrApi = globalThis.chrome?.declarativeNetRequest,
) {
  if (!isRecord(patternInfo) || typeof patternInfo.regexFilter !== "string") {
    return failure("invalid_pattern", "缺少可检查的 DNR 正则", "patternInfo.regexFilter");
  }

  if (!dnrApi || typeof dnrApi.isRegexSupported !== "function") {
    return failure("regex_check_failed", "浏览器未提供 DNR 正则支持检查", "patternInfo.regexFilter");
  }

  let support;
  try {
    support = await dnrApi.isRegexSupported({
      regex: patternInfo.regexFilter,
      isCaseSensitive: true,
      requireCapturing: false,
    });
  } catch (cause) {
    return failure("regex_check_failed", "检查 DNR 正则支持时发生错误", "patternInfo.regexFilter", {
      cause,
    });
  }

  if (!support?.isSupported) {
    return failure("unsupported_regex", "浏览器不支持生成的 DNR 正则", "patternInfo.regexFilter", {
      reason: support?.reason,
    });
  }

  return { ok: true };
}
