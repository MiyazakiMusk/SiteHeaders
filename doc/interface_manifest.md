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
| 品牌与扩展图标 | `icons/siteheaders.svg`、`icons/icon-*.png` | `icons`、`action.default_icon` | Chromium 视觉验收通过 |
| 弹窗主入口 | `popup.html`、`popup.css`、`popup.js` | `action.default_popup` | Chrome 与 Edge 验收通过 |
| 弹窗模型与渲染 | `popup-model.js`、`popup-view.js` | ES Module 导出 | Chromium 自动化与视觉验收通过 |
| 配置编辑会话 | `popup-editor.js` | ES Module 导出 | Chromium 自动化与真实新增通过，剩余场景待测 |
| 本地配置存储 | `storage.js` | ES Module 导出 | Chromium 验收通过 |
| 主题偏好 | `theme.js` | ES Module 导出 | Node.js、Chrome 与 Edge 验收通过 |
| 输入与匹配校验 | `validation.js` | ES Module 导出 | Chromium 验收通过 |
| DNR 动态规则编译 | `rules.js` | ES Module 导出 | Chromium 验收通过 |
| 一致性事务 | `transaction.js` | ES Module 导出 | Chromium 验收通过 |
| 浏览器测试入口 | `tests/index.html` | 扩展内部测试页面 | Chrome 与 Edge 当前 123 项通过 |
| 测试工具 | `tests/test-harness.js` | ES Module 导出 | Chromium 验收通过 |
| 可信分发打包 | `tools/package-release.ps1` | PowerShell 命令 | 0.1.0 产物开发与双浏览器验收通过 |

## 模块详情

### 扩展清单与工具栏入口

- 真实路径：`manifest.json`、`icons/siteheaders.svg`、`icons/icon-16.png`、`icons/icon-32.png`、`icons/icon-48.png`、`icons/icon-128.png`、`popup.html`、`popup.css`、`popup.js`。
- 职责：声明 SiteHeaders `0.1.0` 的 Manifest V3 扩展身份、工具栏图标与弹窗；弹窗先应用持久化主题偏好，再读取当前标签页与按本地配置、网站权限和动态规则执行的恢复核对，最后渲染主视图或同弹窗配置编辑视图。
- 公开入口：顶层 `icons` 与 `action.default_icon` 均映射 16、32、48、128 像素 PNG，`action.default_popup` 指向 `popup.html`；`icons/siteheaders.svg` 是可维护源稿但不由 Manifest 直接加载。没有独立设置页、后台服务或内容脚本。
- 权限约束：固定权限仅为 `storage`、`activeTab` 和 `declarativeNetRequestWithHostAccess`；可选网站权限仅为 `https://*/*`，没有永久 `host_permissions`。
- 调用约束：`popup.js` 通过一致性事务提交总开关、配置开关以及配置新增和编辑；配置保存同步准备下一状态并在表单提交事件栈内立即调用事务，使 `permissions.request()` 保留用户手势。主题变更独立写入 `siteHeadersTheme`，写入期间同样阻止重复操作，失败时恢复原主题；配置删除和可选撤权确认尚未接入。

### 弹窗主视图模型与共享渲染

- 真实路径：`popup-model.js`、`popup-view.js`。
- 职责：读取当前标签页，推导 HTTPS 配置建议、当前地址匹配数量、配置有效性与动态规则状态；将同一视图模型渲染到正式弹窗和隔离的视觉状态页。
- 公开入口：`popup-model.js` 导出异步 `queryCurrentTab(tabsApi)`、`buildPopupViewModel(reconcileResult, currentTabResult)` 和 `createToggledState(state, target)`；`popup-view.js` 导出 `renderPopupMain(root, model, actions)` 和 `renderPopupEditor(root, model, session, actions)`。
- 当前标签页结果：HTTPS 页面返回规范化 URL、hostname 和 `hostname/*` 建议；HTTP、浏览器内部页、缺少 URL、API 缺失或查询异常均不生成建议，并返回可直接展示的不可用状态。读取使用 `activeTab` 与 `chrome.tabs.query({ active: true, currentWindow: true })`，未增加 `tabs` 或常驻网站权限。
- 视图约束：配置按存储顺序显示；匹配数基于有效状态内启用且匹配当前 HTTPS URL 的配置，总开关关闭时仍显示潜在匹配但规则状态明确为暂停。失败文案只展示安全错误码，不拼接原始异常或任何请求头数据。加载态和正式标题区显示装饰性 SiteHeaders 品牌图标；品牌行右侧的原生选择器提供跟随系统、浅色和暗色三态并具有“外观主题”名称。新建和添加操作使用图标加文字，编辑、显示/隐藏和删除使用纯图标按钮并同时提供 `aria-label`、`title` 与不小于 32 像素的点击区域，内部 SVG 对辅助技术隐藏。
- 开关约束：`createToggledState` 不修改输入，总开关只变更顶层 `enabled`，配置开关只变更目标配置的 `enabled` 且保留 `updatedAt`；未知配置返回 `profile_not_found`。共享渲染器使用原生 switch 语义、可见焦点、文本加图标状态和内部滚动布局；真实 action popup 固定 390 像素宽度，高度随内容增长并在 600 像素封顶，避免依赖首次 `100vh` 或为短内容强制留白。渲染根节点以 `data-view="main|editor"` 区分布局，编辑模式只压缩非敏感的视觉间距，不改变表单或存储契约。

### 配置编辑会话

- 真实路径：`popup-editor.js`。
- 职责：建立不修改持久化状态的新增或编辑草稿，处理多请求头字段、启停与临时显示状态，把业务校验错误映射为可聚焦字段，并生成可交给一致性事务的下一状态。
- 公开入口：导出 `createProfileEditorSession(state, options)`、`reduceProfileEditorSession(session, action, options)`、`validateProfileEditorSession(state, session)` 和 `applyProfileEditorSession(state, session, options)`；`idFactory` 与 `now` 可注入以便确定测试，产品默认使用 `crypto.randomUUID()` 与 `Date.now()`。
- 草稿约束：新配置和首条请求头默认启用，HTTPS 当前网站建议仅作为未保存的初值；编辑保留既有配置和请求头 ID，新增请求头生成新 ID，最后一条请求头不可删除，全部请求头允许停用。显示状态、字段错误、警告和操作提示均不进入 v1 存储结构。
- 校验与冲突：复用 `validateProfileInput()` 规范化配置；同配置重复头名阻止保存。跨配置只在启用配置的规范域名集合和目录路径相交、且同名请求头双方启用时产生 `overlapping_header_name` 非阻塞警告，不读取或展示请求头值。
- 应用结果：成功返回 `{ ok: true, state, profile, warnings }`，按存储顺序追加或原位替换配置并刷新 `updatedAt`；失败沿用结构或业务错误，可补充 `fieldKey`、`fieldErrors` 和 `warnings`。取消、权限拒绝或事务失败不调用本模块写入任何状态。

### 受版本保护的本地配置存储

- 真实路径：`storage.js`。
- 职责：以单一 `siteHeadersState` 键维护 v1 顶层状态、配置档案和请求头数据契约；提供默认状态、严格结构校验及 `chrome.storage.local` 异步读写。
- 公开入口：导出 `STORAGE_KEY`、`STORAGE_VERSION`、`createDefaultState()`、`validateState(candidate)`、`loadState(storageArea)` 和 `saveState(state, storageArea)`；省略 `storageArea` 时使用 `chrome.storage.local`。
- 成功结果：读取返回 `{ ok: true, state, source: "default" | "storage" }`，写入返回 `{ ok: true }`，校验返回 `{ ok: true, state }`。
- 失败结果：统一返回 `{ ok: false, error }`，错误码为 `invalid_state`、`unsupported_version`、`storage_read_failed` 或 `storage_write_failed`；可附带 `path`、`foundVersion` 或原始 `cause`，失败结果不包含 `state`。
- 数据约束：v1 顶层、profile 和 header 使用精确字段集合；ID 非空且在对应范围唯一，`updatedAt` 为非负安全整数。名称、pattern 和 header 名称/值在本模块只保证字符串类型，业务语义由 `validation.js` 负责。
- 调用约束：键缺失时只返回新的默认状态而不写入；数据通过完整校验后才执行单键写入；未知版本、损坏数据及 API 异常不会触发覆盖。测试可注入兼容 `get`/`set` 的替身，产品调用方不得借此改用其他持久化区域。

### 三态主题偏好

- 真实路径：`theme.js`；样式与入口调用方为 `popup.css`、`popup.js`、`tests/smoke-tests.js` 和 `tests/popup-states.js`。
- 职责：以独立 `siteHeadersTheme` 键维护 `system | light | dark` 外观偏好，将偏好映射到根节点 `data-theme`，并在初始化结束后解除 `theme-pending`，不改变 `siteHeadersState`、动态规则或网站权限。
- 公开入口：导出 `THEME_STORAGE_KEY`、`THEME_PREFERENCES`、`DEFAULT_THEME_PREFERENCE`、`isThemePreference(value)`、`loadThemePreference(storageArea)`、`saveThemePreference(preference, storageArea)`、`applyThemePreference(preference, root)` 和 `initializeTheme(options)`；读写、根节点和待显示元素均可注入以便测试。
- 成功与失败：键缺失返回 `{ ok: true, preference: "system", source: "default" }`；存储值成功返回 `source: "storage"`。失败使用 `invalid_theme_preference`、`theme_storage_read_failed`、`theme_storage_write_failed` 或 `theme_root_unavailable`；初始化读取失败仍应用 `system` 并在结果中保留错误，写入失败由弹窗恢复此前偏好。
- 样式约束：显式主题由 `data-theme` 决定，`system` 通过 `prefers-color-scheme` 实时跟随操作系统；三个 HTML 入口在初始化前隐藏正文。视觉状态页的主题预览只调用 `applyThemePreference()`，不写真实主题偏好。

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

- 真实路径：`tests/index.html`、`tests/test-harness.js`、`tests/smoke-tests.js`、`tests/theme-tests.js`、`tests/popup-model-tests.js`、`tests/popup-editor-tests.js`、`tests/storage-tests.js`、`tests/validation-tests.js`、`tests/rules-tests.js`、`tests/transaction-tests.js`；视觉状态入口为 `tests/popup-states.html` 与 `tests/popup-states.js`。
- 职责：在已旁加载扩展的页面上下文中验证 Manifest、权限边界、主题偏好、弹窗资源与主视图/编辑模型、存储、输入、规则与一致性事务契约，并核对测试前后真实状态不变；视觉状态入口复用生产渲染器展示既有 12 组状态，并提供不落盘的主题预览。
- 公开入口：`test-harness.js` 导出断言与 `runTests`；`smoke-tests.js` 汇总 10 项烟雾、12 项弹窗模型、17 项配置编辑器、15 项存储、19 项纯校验、14 项规则、24 项事务、10 项主题偏好、1 项真实 Chromium DNR 正则支持及 1 项真实状态快照测试。
- 输出：逐项生成通过或失败结果、错误堆栈和汇总，并在 `<html data-test-status>` 暴露 `passed` 或 `failed`。
- 调用约束：默认 URL 为 `chrome-extension://<扩展ID>/tests/index.html`，当前执行 123 项；追加 `?includeFailure=1` 会增加一项预期失败。弹窗模型、编辑器、主题和事务测试使用替身；前后快照保护 `siteHeadersState`、`siteHeadersTheme`、动态规则及权限。2026-07-15 用户已在 Chrome `150.0.7871.115` 与 Edge `150.0.4078.48` 完成当前 123 项汇总及真实发布包验收。

### 可信分发打包

- 真实路径：`tools/package-release.ps1`；生成产物位于 `dist/`。
- 职责：从 Manifest 版本和固定运行时白名单直接生成可解压旁加载的最小 ZIP 与 SHA-256 文件，不创建临时工作目录。
- 公开入口：在仓库根目录执行 `.\tools\package-release.ps1`，无参数；当前输出 `dist/SiteHeaders-0.1.0.zip` 和同名 `.zip.sha256`。
- 内容约束：ZIP 根目录包含 `manifest.json`、弹窗入口、9 个生产 JavaScript 模块和 `LICENSE`，`icons/` 仅包含 Manifest 使用的 4 个 PNG；测试、文档、设计资产、SVG 源稿和开发产物不进入归档。
- 确定性约束：文件按固定白名单排序，文本统一为无 BOM UTF-8 与 LF，条目时间固定为 UTC `1980-01-01`；脚本生成后重新读取 ZIP 并核对精确条目和根级 Manifest，再写出小写 SHA-256。
- 失败约束：Manifest 缺失、不是 MV3、版本格式非法、任一白名单文件缺失、归档内容偏离白名单或根级 Manifest 缺失时立即失败，不保留虚假成功结果。
