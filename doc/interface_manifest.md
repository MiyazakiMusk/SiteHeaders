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
| 弹窗恢复入口 | `popup.html`、`popup.css`、`popup.js` | `action.default_popup` | 开发验证通过 |
| 本地配置存储 | `storage.js` | ES Module 导出 | Chromium 验收通过 |
| 输入与匹配校验 | `validation.js` | ES Module 导出 | Chromium 验收通过 |
| DNR 动态规则编译 | `rules.js` | ES Module 导出 | Chromium 验收通过 |
| 一致性事务 | `transaction.js` | ES Module 导出 | 开发验证通过 |
| 浏览器测试入口 | `tests/index.html` | 扩展内部测试页面 | 当前 81 项待 Chromium 验收 |
| 测试工具 | `tests/test-harness.js` | ES Module 导出 | Chromium 验收通过 |

## 模块详情

### 扩展清单与工具栏入口

- 真实路径：`manifest.json`、`popup.html`、`popup.css`、`popup.js`。
- 职责：声明 SiteHeaders `0.1.0` 的 Manifest V3 工具栏弹窗；弹窗打开时按本地配置、网站权限和动态规则执行一次恢复核对。
- 公开入口：`action.default_popup` 指向 `popup.html`；没有独立设置页、后台服务或内容脚本。
- 权限约束：固定权限仅为 `storage`、`activeTab` 和 `declarativeNetRequestWithHostAccess`；可选网站权限仅为 `https://*/*`，没有永久 `host_permissions`。
- 调用约束：`popup.js` 只调用事务恢复入口并显示完成、部分未生效或失败状态，不展示请求头名称和值；完整配置管理尚未实现。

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
- 请求头约束：配置至少包含一条请求头；名称须为 HTTP token，值须含非空白内容且不含 CR/LF，同配置名称按大小写无关去重；允许全部请求头关闭，拒绝 Fetch forbidden request-header、`Proxy-`/`Sec-` 前缀及危险方法覆盖值，允许 `Authorization` 和普通自定义头。
- 调用约束：`storage.js` 仍只负责版本与结构契约；后续保存事务须先通过业务校验和 DNR 正则支持检查，再写入存储或编译规则。权限结果仅包含 origin 粒度，通配规则显式返回主域和通配域两项。

### 确定且可重建的 DNR 动态规则

- 真实路径：`rules.js`。
- 职责：从 v1 本地状态确定生成 DNR `modifyHeaders` 动态规则，并通过可注入 API 读取旧规则、以单次原子操作完整替换派生规则。
- 公开入口：导出 `compileDynamicRules(state)` 和异步 `replaceDynamicRules(state, dnrApi)`；后者省略 `dnrApi` 时使用 `chrome.declarativeNetRequest`，测试可注入兼容 `getDynamicRules()` 与 `updateDynamicRules()` 的替身。
- 成功结果：编译返回 `{ ok: true, rules }`；替换返回 `{ ok: true, rules, removedRuleIds }`。每个启用配置生成两条共享 priority 和请求头动作的互斥规则：一条使用 `resourceTypes: ["main_frame"]`，另一条使用 `excludedResourceTypes: ["main_frame"]`，合计覆盖匹配目标 URL 下的全部当前及未来资源类型。
- 确定性约束：不同配置的 priority 依次按更长路径、精确域优于通配域、较新 `updatedAt`、UTF-16 顺序较小的配置 ID 决胜；同配置规则对共享 priority。规则 ID 从配置 ID 的正 31 位稳定哈希开始，按配置 ID 及固定的主框架、非主框架顺序处理全局碰撞；配置、规则范围和请求头输出均按稳定顺序生成。
- 失败结果：状态或启用配置校验失败沿用存储/输入校验错误并补充 `profileId`、`profileIndex`；DNR API 失败使用 `dnr_unavailable`、`dnr_read_failed` 或 `dnr_update_failed`，异常保留 `cause`，失败结果不包含 `rules`。
- 调用约束：总开关关闭时生成空规则集；配置、请求头关闭或某配置没有启用请求头时不生成对应内容；替换操作先成功编译并读取全部旧动态规则，再恰好调用一次 `updateDynamicRules({ removeRuleIds, addRules })`。浏览器保证该调用全成或全败，本模块不负责存储回滚或权限事务。

### 权限、存储与 DNR 一致性事务

- 真实路径：`transaction.js`。
- 职责：按配置状态推导最小网站权限，准备并提交状态变更，在失败后恢复旧存储和新授权，并根据持久化配置、现有权限恢复有效动态规则。
- 公开入口：导出 `prepareStateChange(previousState, nextState, grantedOrigins)`、异步 `commitStateChange(plan, options)` 和异步 `reconcileStoredState(options)`；`options` 可注入 Storage、Permissions 与 DNR API 替身。
- 准备结果：成功返回规范化 `nextState`、预编译 `rules`、`requiredOrigins`、`requestOrigins` 和 `unusedOrigins`；权限按全部已保存配置计算，不因总开关、配置开关或请求头开关关闭而撤销。
- 提交约束：缺少的新权限申请先于任何异步存储写入启动；随后检查 DNR 正则、核对旧存储快照、写入新状态并原子替换规则。存储失败不更新规则，DNR 失败恢复旧存储；恢复失败使用 `rollback_failed` 并同时保留主要错误与回滚错误。
- 权限清理：提交失败后尽力撤销本次新取得的 origin；成功后仅在调用方传入 `removeUnusedPermissions: true` 时撤销无引用 origin。拒绝或撤权异常不回滚已成功删除的配置，结果通过 `permissionCleanup.removed`、`retained` 和错误准确表达。
- 恢复约束：整体存储损坏、未知版本或权限读取失败时保留存储并尝试清空派生规则；单个业务异常、缺权或正则异常配置只从有效派生状态中停用，其他有效规则继续重建。

### 浏览器原生测试入口

- 真实路径：`tests/index.html`、`tests/test-harness.js`、`tests/smoke-tests.js`、`tests/storage-tests.js`、`tests/validation-tests.js`、`tests/rules-tests.js`、`tests/transaction-tests.js`。
- 职责：在已旁加载扩展的页面上下文中验证 Manifest、权限边界、弹窗恢复资源、存储、输入、规则与一致性事务契约，并核对测试前后真实状态不变。
- 公开入口：`test-harness.js` 导出断言与 `runTests`；`smoke-tests.js` 汇总 8 项烟雾、15 项存储、19 项纯校验、14 项规则、24 项事务及 1 项真实 Chromium DNR 正则支持测试，其中最后一项烟雾测试只读比较存储、动态规则与网站权限的前后快照。
- 输出：逐项生成通过或失败结果、错误堆栈和汇总，并在 `<html data-test-status>` 暴露 `passed` 或 `failed`。
- 调用约束：默认 URL 为 `chrome-extension://<扩展ID>/tests/index.html`，当前执行 81 项；追加 `?includeFailure=1` 会增加一项预期失败。事务测试全部使用替身，不修改真实存储、规则或权限；当前变更尚待 Chromium 测试协作者执行。
