# 接口清单

## 维护规则

- 本文件只登记代码中真实存在的模块、文件路径、公开入口、类型和调用约束；仓库与实际调用关系优先于设计文档。
- 新增或变更接口时，先核对定义、导出、调用方和相关测试，再同步模块索引与详情。
- 规划中的模块、数据结构和 API 必须留在设计或进度文档，不得写成已实现事实。
- 模块详情至少包含：真实路径、职责、公开入口、主要输入输出或类型、调用约束；无公开接口时明确说明。

## 模块索引

| 模块 | 真实路径 | 公开入口 | 状态 |
| --- | --- | --- | --- |
| 扩展清单 | `manifest.json` | Manifest V3 工具栏动作 | 已实现 |
| 静态弹窗 | `popup.html`、`popup.css` | `action.default_popup` | 已实现 |
| 本地配置存储 | `storage.js` | ES Module 导出 | Chromium 验收通过 |
| 输入与匹配校验 | `validation.js` | ES Module 导出 | 开发验证通过，待 Chromium 验收 |
| 浏览器测试入口 | `tests/index.html` | 扩展内部测试页面 | 既有 23 项验收通过，新增 20 项待验收 |
| 测试工具 | `tests/test-harness.js` | ES Module 导出 | Chromium 验收通过 |

## 模块详情

### 扩展清单与工具栏入口

- 真实路径：`manifest.json`、`popup.html`、`popup.css`。
- 职责：声明 SiteHeaders `0.1.0` 的 Manifest V3 工具栏弹窗，并展示当前仅完成基础入口的准确状态。
- 公开入口：`action.default_popup` 指向 `popup.html`；没有独立设置页、后台服务或内容脚本。
- 权限约束：固定权限仅为 `storage`、`activeTab` 和 `declarativeNetRequestWithHostAccess`；可选网站权限仅为 `https://*/*`，没有永久 `host_permissions`。
- 调用约束：弹窗为无脚本静态页面，只加载仓库内 `popup.css`；配置管理和请求头注入尚未实现。

### 受版本保护的本地配置存储

- 真实路径：`storage.js`。
- 职责：以单一 `siteHeadersState` 键维护 v1 顶层状态、配置档案和请求头数据契约；提供默认状态、严格结构校验及 `chrome.storage.local` 异步读写。
- 公开入口：导出 `STORAGE_KEY`、`STORAGE_VERSION`、`createDefaultState()`、`validateState(candidate)`、`loadState(storageArea)` 和 `saveState(state, storageArea)`；省略 `storageArea` 时使用 `chrome.storage.local`。
- 成功结果：读取返回 `{ ok: true, state, source: "default" | "storage" }`，写入返回 `{ ok: true }`，校验返回 `{ ok: true, state }`。
- 失败结果：统一返回 `{ ok: false, error }`，错误码为 `invalid_state`、`unsupported_version`、`storage_read_failed` 或 `storage_write_failed`；可附带 `path`、`foundVersion` 或原始 `cause`，失败结果不包含 `state`。
- 数据约束：v1 顶层、profile 和 header 使用精确字段集合；ID 非空且在对应范围唯一，`updatedAt` 为非负安全整数。名称、pattern 和 header 名称/值在本模块只保证字符串类型，业务语义由 `validation.js` 负责。
- 调用约束：键缺失时只返回新的默认状态而不写入；数据通过完整校验后才执行单键写入；未知版本、损坏数据及 API 异常不会触发覆盖。测试可注入兼容 `get`/`set` 的替身，产品调用方不得借此改用其他持久化区域。

### 限定输入、匹配与权限推导

- 真实路径：`validation.js`。
- 职责：将配置输入规范化为可供权限申请和 DNR 编译使用的确定数据；校验 HTTPS 域名/路径、请求头业务语义和浏览器 DNR 正则支持，并提供不依赖请求来源页面的目标 URL 匹配。
- 公开入口：导出 `normalizePattern(input)`、`matchesUrl(patternInfo, url)`、`validateProfileInput(profile)` 和异步 `checkDnrRegexSupport(patternInfo, dnrApi)`；省略 `dnrApi` 时使用 `chrome.declarativeNetRequest`，测试可注入 `isRegexSupported()` 替身。
- 成功结果：模式规范化返回 `{ ok: true, patternInfo }`，其中包含规范 `pattern`、`hostname`、`includeSubdomains`、`pathPrefix`、`regexFilter` 和 `permissionOrigins`；URL 匹配返回 `{ ok: true, matches }`；配置校验返回不修改输入的 `{ ok: true, profile, patternInfo }`；正则支持检查返回 `{ ok: true }`。
- 失败结果：统一返回 `{ ok: false, error: { code, message, path, ... } }`；错误码为 `invalid_profile_name`、`invalid_pattern`、`invalid_headers`、`invalid_header_name`、`restricted_header_name`、`invalid_header_value`、`duplicate_header_name`、`unsupported_regex` 或 `regex_check_failed`，浏览器异常保留 `cause`，不支持结果保留 `reason`。
- 匹配约束：输入只接受 ASCII DNS 主机、可选 `https://`、目录前缀和末尾星号；拒绝 IP、`localhost`、端口、查询、片段和任意星号，Unicode 路径经 WHATWG URL 规范化。精确域不包含子域，`*.` 同时覆盖主域和任意层级子域；目标只匹配 HTTPS，查询和端口不作为匹配维度。
- 请求头约束：名称须为 HTTP token，值须含非空白内容且不含 CR/LF，同配置名称按大小写无关去重；拒绝 Fetch forbidden request-header、`Proxy-`/`Sec-` 前缀及危险方法覆盖值，允许 `Authorization` 和普通自定义头。
- 调用约束：`storage.js` 仍只负责版本与结构契约；后续保存事务须先通过业务校验和 DNR 正则支持检查，再写入存储或编译规则。权限结果仅包含 origin 粒度，通配规则显式返回主域和通配域两项。

### 浏览器原生测试入口

- 真实路径：`tests/index.html`、`tests/test-harness.js`、`tests/smoke-tests.js`、`tests/storage-tests.js`、`tests/validation-tests.js`。
- 职责：在已旁加载扩展的页面上下文中验证 Manifest、权限边界、Chrome API、弹窗资源、版本化存储及输入匹配契约。
- 公开入口：`test-harness.js` 导出 `assert`、`assertEqual`、`assertSetEqual`、`assertDeepEqual` 和 `runTests`；`smoke-tests.js` 汇总 8 项烟雾、15 项存储、19 项纯校验及 1 项真实 Chromium DNR 正则支持测试。
- 输出：逐项生成通过或失败结果、错误堆栈和汇总，并在 `<html data-test-status>` 暴露 `passed` 或 `failed`。
- 调用约束：默认 URL 为 `chrome-extension://<扩展ID>/tests/index.html`，当前执行 43 项；追加 `?includeFailure=1` 会增加一项预期失败。测试资产无第三方依赖，不修改真实本地配置；既有 23 项已在 Chromium 通过，新增 20 项等待功能分支测试交接。

设计大纲提到的 `popup.js`、`rules.js` 及其概念数据结构仍为建议方案。只有相应文件和调用关系实际存在后，才在本文件新增模块详情。
