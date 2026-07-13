import {
  checkDnrRegexSupport,
  matchesUrl,
  normalizePattern,
  validateProfileInput,
} from "../validation.js";
import { assert, assertDeepEqual, assertEqual } from "./test-harness.js";

function assertFailure(result, code, message) {
  assertEqual(result.ok, false, `${message}（应失败）`);
  assertEqual(result.error?.code, code, `${message}（错误码）`);
}

function requirePattern(input) {
  const result = normalizePattern(input);
  assertEqual(result.ok, true, `规则应有效：${input}`);
  return result.patternInfo;
}

function createProfile(overrides = {}) {
  return {
    id: "profile-1",
    name: " Private Service ",
    enabled: true,
    pattern: "HTTPS://EXAMPLE.COM/private/*",
    updatedAt: 1783785600000,
    headers: [
      {
        id: "header-1",
        name: " X-Access-Key ",
        value: " secret-value ",
        enabled: true,
      },
    ],
    ...overrides,
  };
}

export const validationTests = [
  {
    name: "校验：规范化精确域规则并推导最小权限",
    run() {
      const pattern = requirePattern("  HTTPS://EXAMPLE.COM/private/*  ");

      assertEqual(pattern.pattern, "example.com/private/*", "规范规则不正确");
      assertEqual(pattern.hostname, "example.com", "规范主机不正确");
      assertEqual(pattern.includeSubdomains, false, "精确域不应包含子域");
      assertEqual(pattern.pathPrefix, "/private/", "路径前缀不正确");
      assertDeepEqual(pattern.permissionOrigins, ["https://example.com/*"], "权限推导不正确");
    },
  },
  {
    name: "校验：通配域显式覆盖主域和子域权限",
    run() {
      const pattern = requirePattern("*.Example.COM/*");

      assertEqual(pattern.pattern, "*.example.com/*", "通配规则规范化不正确");
      assertEqual(pattern.includeSubdomains, true, "通配标记不正确");
      assertDeepEqual(
        pattern.permissionOrigins,
        ["https://example.com/*", "https://*.example.com/*"],
        "通配权限推导不正确",
      );
    },
  },
  {
    name: "校验：Unicode 路径编码并规范化点段",
    run() {
      const pattern = requirePattern("example.com/私密/../安全/*");

      assertEqual(pattern.pathPrefix, "/%E5%AE%89%E5%85%A8/", "Unicode 路径规范化不正确");
      assertEqual(pattern.pattern, "example.com/%E5%AE%89%E5%85%A8/*", "规范规则不正确");
    },
  },
  {
    name: "校验：精确域匹配 HTTPS、查询和任意端口",
    run() {
      const pattern = requirePattern("example.com/*");

      assertEqual(matchesUrl(pattern, "https://example.com/").matches, true, "根路径应匹配");
      assertEqual(matchesUrl(pattern, "https://example.com:8443/path?q=1").matches, true, "端口和查询不应限制匹配");
      assertEqual(matchesUrl(pattern, "http://example.com/").matches, false, "HTTP 不应匹配");
      assertEqual(matchesUrl(pattern, "https://sub.example.com/").matches, false, "子域不应匹配精确域");
    },
  },
  {
    name: "校验：通配域匹配主域和任意层级子域但排除相似域",
    run() {
      const pattern = requirePattern("*.example.com/*");

      for (const url of [
        "https://example.com/",
        "https://api.example.com/",
        "https://deep.api.example.com/",
      ]) {
        assertEqual(matchesUrl(pattern, url).matches, true, `${url} 应匹配`);
      }
      for (const url of ["https://notexample.com/", "https://example.com.evil.test/"]) {
        assertEqual(matchesUrl(pattern, url).matches, false, `${url} 不应匹配`);
      }
    },
  },
  {
    name: "校验：路径前缀保持目录边界和大小写",
    run() {
      const pattern = requirePattern("example.com/private/*");

      for (const url of ["https://example.com/private/", "https://example.com/private/child"]) {
        assertEqual(matchesUrl(pattern, url).matches, true, `${url} 应匹配`);
      }
      for (const url of [
        "https://example.com/private",
        "https://example.com/private-other/",
        "https://example.com/Private/",
      ]) {
        assertEqual(matchesUrl(pattern, url).matches, false, `${url} 不应匹配`);
      }
    },
  },
  {
    name: "校验：拒绝协议、主机和端口越界",
    run() {
      const invalidPatterns = [
        "http://example.com/*",
        "ftp://example.com/*",
        "//example.com/*",
        "127.0.0.1/*",
        "localhost/*",
        "münich.example/*",
        "example.com:8443/*",
        "example.com./*",
        "user@example.com/*",
        "-bad.example/*",
      ];

      for (const pattern of invalidPatterns) {
        assertFailure(normalizePattern(pattern), "invalid_pattern", `非法规则 ${pattern}`);
      }
      assertEqual(requirePattern("intranet/*").hostname, "intranet", "精确单标签内网 DNS 应有效");
      assertFailure(normalizePattern("*.internal/*"), "invalid_pattern", "单标签通配基域");
    },
  },
  {
    name: "校验：拒绝非法星号、路径和 URL 组成",
    run() {
      for (const pattern of [
        "*example.com/*",
        "example.*.com/*",
        "example.com/private/",
        "example.com/private*",
        "example.com/pri*vate/*",
        "example.com/private/*?mode=1",
        "example.com/private/*#section",
        "example.com\\private\\*",
        "example.com/%zz/*",
      ]) {
        assertFailure(normalizePattern(pattern), "invalid_pattern", `非法规则 ${pattern}`);
      }
    },
  },
  {
    name: "校验：规范化有效配置且不修改输入",
    run() {
      const profile = createProfile({
        headers: [
          {
            id: "header-1",
            name: " Authorization ",
            value: " Bearer secret ",
            enabled: true,
          },
        ],
      });
      const snapshot = structuredClone(profile);
      const result = validateProfileInput(profile);

      assertEqual(result.ok, true, "有效配置应通过");
      assertEqual(result.profile.name, "Private Service", "配置名称未规范化");
      assertEqual(result.profile.pattern, "example.com/private/*", "配置规则未规范化");
      assertEqual(result.profile.headers[0].name, "Authorization", "请求头名称未规范化");
      assertEqual(result.profile.headers[0].value, " Bearer secret ", "请求头值不应改变");
      assertDeepEqual(profile, snapshot, "输入配置不应被修改");
    },
  },
  {
    name: "校验：拒绝空配置名称和非法请求头 token",
    run() {
      assertFailure(validateProfileInput(createProfile({ name: "   " })), "invalid_profile_name", "空配置名称");

      for (const name of ["", "Bad Header", "Bad:Header", "请求头"]) {
        const result = validateProfileInput(
          createProfile({ headers: [{ id: "header-1", name, value: "value", enabled: true }] }),
        );
        assertFailure(result, "invalid_header_name", `非法请求头名称 ${name}`);
      }

      const invalidPattern = validateProfileInput(createProfile({ pattern: "http://example.com/*" }));
      assertFailure(invalidPattern, "invalid_pattern", "配置内非法匹配规则");
      assertEqual(invalidPattern.error.path, "profile.pattern", "配置规则错误路径不正确");
    },
  },
  {
    name: "校验：拒绝空白和含 CR 或 LF 的请求头值",
    run() {
      for (const value of ["", "   ", "line\rbreak", "line\nbreak"]) {
        const result = validateProfileInput(
          createProfile({ headers: [{ id: "header-1", name: "X-Test", value, enabled: true }] }),
        );
        assertFailure(result, "invalid_header_value", `非法请求头值 ${JSON.stringify(value)}`);
      }
    },
  },
  {
    name: "校验：大小写无关地拒绝重复请求头名称",
    run() {
      const result = validateProfileInput(
        createProfile({
          headers: [
            { id: "header-1", name: "X-Access-Key", value: "first", enabled: true },
            { id: "header-2", name: "x-access-key", value: "second", enabled: false },
          ],
        }),
      );

      assertFailure(result, "duplicate_header_name", "重复请求头名称");
    },
  },
  {
    name: "校验：要求至少一条请求头但允许全部关闭",
    run() {
      assertFailure(validateProfileInput(createProfile({ headers: [] })), "invalid_headers", "空请求头集合");
      const result = validateProfileInput(
        createProfile({
          headers: [{ id: "header-1", name: "X-Test", value: "value", enabled: false }],
        }),
      );

      assertEqual(result.ok, true, "全部关闭的请求头应保持为有效配置");
      assertEqual(result.profile.headers[0].enabled, false, "请求头关闭状态应保留");
    },
  },
  {
    name: "校验：拒绝 Fetch 固定保留请求头",
    run() {
      const restrictedNames = [
        "Accept-Charset",
        "Accept-Encoding",
        "Access-Control-Request-Headers",
        "Access-Control-Request-Method",
        "Connection",
        "Content-Length",
        "Cookie",
        "Cookie2",
        "Date",
        "DNT",
        "Expect",
        "Host",
        "Keep-Alive",
        "Origin",
        "Referer",
        "Set-Cookie",
        "TE",
        "Trailer",
        "Transfer-Encoding",
        "Upgrade",
        "Via",
      ];

      for (const name of restrictedNames) {
        const result = validateProfileInput(
          createProfile({ headers: [{ id: "header-1", name, value: "value", enabled: true }] }),
        );
        assertFailure(result, "restricted_header_name", `受限请求头 ${name}`);
      }
    },
  },
  {
    name: "校验：拒绝保留前缀和危险方法覆盖值",
    run() {
      for (const name of ["Proxy-Authorization", "Sec-Fetch-Site"]) {
        const result = validateProfileInput(
          createProfile({ headers: [{ id: "header-1", name, value: "value", enabled: true }] }),
        );
        assertFailure(result, "restricted_header_name", `受限请求头 ${name}`);
      }

      for (const value of ["CONNECT", "get, TRACE", "TRACK"]) {
        const result = validateProfileInput(
          createProfile({
            headers: [{ id: "header-1", name: "X-HTTP-Method-Override", value, enabled: true }],
          }),
        );
        assertFailure(result, "restricted_header_name", `危险方法覆盖值 ${value}`);
      }

      const allowed = validateProfileInput(
        createProfile({
          headers: [{ id: "header-1", name: "X-HTTP-Method-Override", value: "PATCH", enabled: true }],
        }),
      );
      assertEqual(allowed.ok, true, "安全的方法覆盖值应允许");
    },
  },
  {
    name: "校验：生成的 DNR 正则保持域名、路径和编码边界",
    run() {
      const pattern = requirePattern("*.example.com/私密/*");
      const regex = new RegExp(pattern.regexFilter);

      for (const url of [
        "https://example.com/%E7%A7%81%E5%AF%86/",
        "https://deep.api.example.com:8443/%e7%a7%81%e5%af%86/child?q=1",
      ]) {
        assertEqual(regex.test(url), true, `${url} 应被生成正则匹配`);
      }
      for (const url of [
        "http://example.com/%E7%A7%81%E5%AF%86/",
        "https://notexample.com/%E7%A7%81%E5%AF%86/",
        "https://example.com/%E7%A7%81%E5%AF%86-other/",
      ]) {
        assertEqual(regex.test(url), false, `${url} 不应被生成正则匹配`);
      }
    },
  },
  {
    name: "校验：DNR 正则支持检查传递精确选项",
    async run() {
      const pattern = requirePattern("*.example.com/private/*");
      const calls = [];
      const result = await checkDnrRegexSupport(pattern, {
        async isRegexSupported(options) {
          calls.push(options);
          return { isSupported: true };
        },
      });

      assertDeepEqual(result, { ok: true }, "正则支持结果不正确");
      assertDeepEqual(
        calls,
        [{ regex: pattern.regexFilter, isCaseSensitive: true, requireCapturing: false }],
        "正则支持检查选项不正确",
      );
    },
  },
  {
    name: "校验：浏览器报告不支持时返回明确错误",
    async run() {
      const pattern = requirePattern("example.com/*");
      const result = await checkDnrRegexSupport(pattern, {
        async isRegexSupported() {
          return { isSupported: false, reason: "syntaxError" };
        },
      });

      assertFailure(result, "unsupported_regex", "不支持的 DNR 正则");
      assertEqual(result.error.reason, "syntaxError", "不支持原因未保留");
    },
  },
  {
    name: "校验：DNR 正则检查异常保留原始原因",
    async run() {
      const pattern = requirePattern("example.com/*");
      const cause = new Error("check failed");
      const result = await checkDnrRegexSupport(pattern, {
        async isRegexSupported() {
          throw cause;
        },
      });

      assertFailure(result, "regex_check_failed", "DNR 正则检查异常");
      assertEqual(result.error.cause, cause, "原始异常未保留");
    },
  },
];

export const browserValidationTests = [
  {
    name: "校验：当前 Chromium 支持生成的 DNR 正则",
    async run() {
      const pattern = requirePattern("*.example.com/私密/*");
      const result = await checkDnrRegexSupport(pattern);

      assertEqual(result.ok, true, result.error?.message ?? "DNR 正则应受支持");
    },
  },
];
