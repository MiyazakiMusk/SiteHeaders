# 测试进度与交接

## 维护规则

- 按准确任务标题和本地功能分支建立小节，并结合实际 diff 维护待测重点、执行命令、环境、结果和缺陷。
- `[ ]` 表示待测试、未执行、失败或缺少足够证据；`[x]` 只表示对应测试已在记录的环境中真实执行并通过。
- 文件存在、开发者自述或 `project_progress.md` 已勾选都不能代替测试证据。
- 只有相关测试和必需验证全部通过、没有未解决缺陷且工作区安全时，测试协作者才能按项目工作流执行本地合并。
- 已核验且应长期保留的测试资产同步归档到 `test_manifest.md`；从未执行的测试只保留在本文件。

## 建立可加载的 Manifest V3 最小扩展与无依赖测试入口

- 功能分支：`feat/mv3-scaffold`
- 实际 diff：`manifest.json`、`popup.html`、`popup.css`、`tests/` 及相关协作文档
- 开发验证：PowerShell 成功解析 Manifest，并通过精确权限、HTTPS-only 可选主机权限和禁止字段检查；`git diff --cached --check` 已通过
- 测试环境：Microsoft Edge `150.0.4078.48`，扩展 ID `koonkflbgknnlchnppiaojdelhcakfib`，2026-07-13 用户手工执行
- 测试结论：Edge 验收已通过且无报告缺陷；用户明确接受该 Chromium/MV3 结果等价满足 Chrome 验收。本任务测试要求全部通过，无需追加独立复测任务

### 待测试场景

- [x] 用户明确接受 Edge `150.0.4078.48` 的无错误旁加载结果等价满足本任务的 Chrome 稳定版验收。
- [x] 在 Edge 中点击工具栏动作，只打开 SiteHeaders 弹窗，且显示“基础入口已就绪”和配置管理尚未实现的准确状态。
- [x] 打开 `chrome-extension://koonkflbgknnlchnppiaojdelhcakfib/tests/index.html`，默认 8 项通过、0 项失败。
- [x] 打开同一测试页并追加 `?includeFailure=1`，得到 8 项通过、1 项预期失败；错误详情正确显示“这是用于验证失败结果展示的预期错误”。
- [x] 在 Edge `150.0.4078.48` 中完成旁加载、弹窗和测试页场景，无报告缺陷。
- [x] 测试确认 Manifest 权限仅为 `storage`、`activeTab`、`declarativeNetRequestWithHostAccess`，没有永久网站权限；可选范围仅为 HTTPS。
- 主要回归风险：Manifest 字段或权限在目标浏览器中不兼容、扩展 CSP 阻止 ES Modules、测试页 API 命名空间不可用、360px 弹窗出现裁切或长文本溢出。
- 结果与缺陷：本任务全部通过；`?includeFailure=1` 中的单项失败为测试工具的预期演示，不是产品缺陷。没有未解决缺陷。

## 实现受版本保护的本地配置存储

- 功能分支：`feat/versioned-storage`
- 实际 diff：`storage.js`、`tests/` 中的存储测试与汇总入口，以及相关协作文档
- 开发验证：Manifest 静态解析与权限边界检查通过；`storage.js` 及相关测试文件通过 JavaScript 语法检查；15/15 纯存储模块测试通过；`git diff --check` 通过
- Chromium 开发验证：2026-07-13，用户在扩展 ID `koonkflbgknnlchnppiaojdelhcakfib` 的已旁加载 Chromium 上执行 `?includeFailure=1`，得到 23 项正常场景通过、1 项预期故障演示失败；浏览器产品与版本未在本次结果中重新报告。弹窗文件未变化，当前烟雾测试验证了 Manifest 弹窗入口和弹窗资源结构
- 测试环境：2026-07-13，用户作为本轮测试协作者在已旁加载的 Chromium 扩展上下文执行；扩展 ID `koonkflbgknnlchnppiaojdelhcakfib`，浏览器产品与版本未重新报告
- 测试结论：全部 23 项正常场景通过，故障演示按预期产生唯一失败；结合未变化的弹窗文件、当前弹窗入口与资源测试及既有弹窗手工证据，本任务没有未解决缺陷，满足本地合并条件

### 待测试场景

- [x] 已旁加载的当前工作树可正常运行扩展内部测试页；Manifest 弹窗入口和弹窗资源结构通过，弹窗业务文件未变化，既有工具栏弹窗手工验收仍适用。
- [x] `?includeFailure=1` 模式中的全部 23 项正常测试通过；该模式只在默认 23 项后附加故障演示，因此等价覆盖默认测试集合。
- [x] 故障演示得到 23 项通过、1 项预期失败，失败详情为“这是用于验证失败结果展示的预期错误”。
- [x] 默认状态、正常读写、精确字段、ID 唯一性、时间戳、未知版本、损坏数据及读写异常场景均有对应通过项。
- [x] 测试使用可注入替身，没有创建、覆盖或删除真实 `siteHeadersState` 配置。
- 主要回归风险：ES Module 跨目录导入被扩展 CSP 或路径解析阻止、Promise 形式的 Storage API 在目标 Chromium 中行为异常、测试汇总数量或预期失败模式失真、严格结构校验误接收未知字段或让失败结果携带可编译状态。
- 结果与缺陷：本任务全部通过；`?includeFailure=1` 的单项失败为预期测试工具演示，不是产品缺陷。没有未解决缺陷。

## 实现限定匹配、请求头和权限范围校验

- 功能分支：`feat/input-validation`
- 实际 diff：`validation.js`、`tests/validation-tests.js`、测试汇总入口及相关协作文档
- 开发验证：Node.js `24.14.0` 对新增和受影响 JavaScript 完成语法检查；无依赖 runner 执行 15 项存储和 19 项纯校验测试，34/34 通过；Manifest 静态解析、精确权限边界和 `git diff --check` 通过
- 测试环境：2026-07-13，本机 Node.js `24.14.0`；用户作为本轮测试协作者在已旁加载的 Chromium 扩展上下文执行当前 `?includeFailure=1` 测试页，浏览器产品与版本未在本次结果中重新报告
- 测试结论：34/34 纯模块回归、补充契约检查、Manifest 权限边界及 43 项 Chromium 正常场景全部通过；故障演示按预期产生唯一失败，没有未解决缺陷，满足本地合并条件

### 待测试场景

- [x] 已旁加载的当前功能分支可运行扩展内部测试页；扩展上下文、Manifest 工具栏入口和弹窗资源结构通过，弹窗业务文件未变化，既有工具栏弹窗手工验收仍适用。
- [x] `?includeFailure=1` 模式中的全部 43 项正常测试通过，其中真实 `chrome.declarativeNetRequest.isRegexSupported()` 场景通过；该模式只在默认集合后附加故障演示，因此等价覆盖默认 43 项。
- [x] 故障演示得到 43 项通过、1 项预期失败，失败详情为“这是用于验证失败结果展示的预期错误”。
- [x] 精确域、主域与多级子域通配、相似恶意域、HTTPS-only、路径目录边界、Unicode 路径编码、查询忽略和目标端口场景均有对应通过项。
- [x] 非法协议、IP、`localhost`、Unicode 主机、输入端口、查询、片段、DNS 标签、星号、路径和 percent-encoding 均有对应失败断言；补充命令确认非法目标 URL 返回 `invalid_pattern` 且路径为 `url`。
- [x] 请求头 token、空白值、CR/LF、大小写重复、无请求头、无启用请求头、完整 Fetch 保守拒绝集和危险方法覆盖值均通过；补充命令再次确认 `Authorization` 成功路径。
- [x] 8 项烟雾、15 项存储、19 项纯校验及 1 项真实 DNR 支持测试全部通过；测试使用替身，不读取、创建、覆盖或删除真实 `siteHeadersState`。
- 主要回归风险：扩展 CSP 或模块路径阻止新增 ES Module；Chromium RE2 与 JavaScript RegExp 行为差异；权限 origin 顺序或通配语义偏差；URL 编码与路径大小写导致误匹配；受限请求头策略误拒绝 `Authorization` 或漏过浏览器保留头。
- 结果与缺陷：本任务全部通过；`?includeFailure=1` 的单项失败为预期测试工具演示，不是产品缺陷。没有未解决缺陷。

## 编译确定且可重建的 DNR 动态规则

- 功能分支：`feat/dnr-rule-compiler`
- 实际 diff：新增 `rules.js`、`tests/rules-tests.js`，接入测试页；测试阶段修复主框架覆盖并在 `tests/smoke-tests.js` 增加真实状态只读快照断言，同步产品大纲与五份协作文档。
- 测试环境：2026-07-13，本机 Node.js `24.14.0`；用户在 Microsoft Edge `150.0.4078.48` 旁加载当前功能分支。
- 待测重点：目标 HTTPS URL 下全资源类型覆盖、开关过滤、同名头优先级、不同名头合并、稳定规则 ID、原子替换参数和既有回归。
- 开发验证：测试协作者复跑 13/13 规则测试，连同 15 项存储和 19 项输入校验测试共 47/47 纯模块通过；相关 JavaScript 语法、Manifest 精确权限边界和 `git diff --check` 通过。规则更新测试使用替身，状态保护测试仅执行真实只读快照。
- [x] 在当前功能分支重新加载扩展且无错误，工具栏弹窗正常；打开 `chrome-extension://koonkflbgknnlchnppiaojdelhcakfib/tests/index.html` 得到 56 项通过、0 项失败。
- [x] 追加 `?includeFailure=1` 后得到 56 项通过、1 项预期失败，失败详情仍为“这是用于验证失败结果展示的预期错误”。
- [x] 13 项规则场景全部通过，包括目标 URL 全资源类型规则对、三层开关、四级优先级、同名覆盖、不同名合并、重复编译、输入重排、四规则哈希碰撞和失败结果。
- [x] 测试页在全部场景前后只读比较真实动态规则集合与本地 `siteHeadersState`，自动断言两者均未变化。
- [x] 8 项烟雾、15 项存储、19 项纯校验、13 项规则及 1 项真实 DNR 正则支持测试全部通过。
- 主要回归风险：扩展 CSP 或模块路径阻止 `rules.js` 加载；规则对增加动态规则配额消耗；替身与真实 `updateDynamicRules` 校验仍存在差异。
- 结果与缺陷：审查发现 Chromium 省略资源类型时默认排除 `main_frame`，已在 `3267650` 以主框架/非主框架互斥规则对修复并补充回归；`282801d` 增加状态不变自动断言。当前全部门禁通过，没有未解决缺陷。

## 实现权限、存储与 DNR 的一致性事务

- 功能分支：`feat/state-transaction`
- 实际 diff：新增 `transaction.js`、`popup.js` 和 `tests/transaction-tests.js`；调整输入校验、规则编译、弹窗入口、测试汇总及协作文档。
- 测试环境：2026-07-13，本机 Node.js `24.14.0`；用户在 Microsoft Edge `150.0.4078.48` 旁加载当前功能分支。
- 开发验证：测试协作者复跑 15 项存储、19 项校验、14 项规则和 24 项事务测试，共 72/72 纯模块通过；11 个相关 JavaScript 文件语法、Manifest 解析与精确权限边界、`git diff --check main...HEAD` 通过。事务、权限、存储和规则写入测试全部使用替身。
- 待测重点：弹窗恢复入口、81 项浏览器汇总、真实权限快照保护，以及后续 CRUD 接入时的用户手势授权与可选撤权。
- [x] 在目标 Chromium 中重新加载 `feat/state-transaction`，扩展无错误且工具栏弹窗正常打开并完成状态核对。
- [x] 打开 `chrome-extension://koonkflbgknnlchnppiaojdelhcakfib/tests/index.html?includeFailure=1`，81 项正常测试全部通过，仅附加的故障展示测试按预期失败；该模式完整包含默认测试集合，等价确认默认 81 项全部通过。
- [x] 浏览器汇总中的快照断言确认测试页前后 `siteHeadersState`、动态规则和已授予网站权限均未变化。
- [x] 浏览器测试页中的 24 项可注入事务测试覆盖规则漂移修复、缺权或异常配置隔离、整体损坏状态失败关闭，以及授权、存储和 DNR 失败处理；这些场景使用替身，不冒充真实 API 写入验证。
- [ ] 真实授权申请、拒绝、编辑/删除后的可选撤权和浏览器重启流程待完整 CRUD 界面接入后执行；当前弹窗没有配置编辑入口，不将替身结果冒充真实权限生命周期验收。
- 主要回归风险：`permissions.request()` 的用户手势约束在后续 UI 接入中被异步流程破坏；权限快照与浏览器实际匹配语义偏差；恢复入口在真实 DNR 或权限异常时显示错误但未能清空规则；弹窗模块或顶层 `await` 在目标 Chromium 中加载失败。
- 结果与缺陷：本地门禁和当前 Edge Chromium 验收全部通过，未发现未解决缺陷；真实权限生命周期仍属于后续 CRUD 测试范围，不阻塞本任务合并。

## 完成主视图和当前网站状态

- 功能分支：`feat/popup-main-view`
- 实际 diff：新增 `popup-model.js`、`popup-view.js`、12 项弹窗模型测试及隔离视觉状态页；重做 `popup.html`、`popup.css`、`popup.js` 主视图与开关事务，并更新测试汇总和协作文档。
- 测试环境：2026-07-13，本机 Node.js `24.14.0`。84/84 纯模块测试、全部相关 JavaScript 语法、Manifest JSON 解析与精确权限边界、`git diff --check` 已通过。
- 浏览器约束：在用户确认浏览器操控插件不是 Codex 崩溃根因前，AI 不使用该插件自行验证。此前一次连接仅找到既有扩展测试页，随后访问 `chrome-extension://` 的导航被控制层拒绝；未改动扩展存储、动态规则、网站权限或仓库，也没有浏览器截图或可沿用结果。以下 Chromium 场景全部由用户亲自执行并反馈。
- 待测重点：真实 `activeTab` 当前网站读取、总开关与配置开关事务、93 项扩展测试汇总、长文本与内部滚动、键盘焦点、无障碍状态，以及概念图到实际弹窗的视觉一致性。
- [ ] 在目标 Chromium 中重新加载 `feat/popup-main-view`，确认扩展无错误；从 HTTPS、HTTP 和浏览器内部页面打开工具栏弹窗，分别得到主机建议可用、不可建议和不可读取的准确状态。
- [ ] 打开 `chrome-extension://koonkflbgknnlchnppiaojdelhcakfib/tests/index.html`，确认 93 项通过、0 项失败；追加 `?includeFailure=1` 后确认 93 项正常测试通过且仅有 1 项预期失败，测试前后真实存储、动态规则和授权快照不变。
- [ ] 打开 `tests/popup-states.html`，逐项检查空状态、多配置、扩展暂停、长域名与内部滚动、不可访问标签页、无匹配和规则失败；约 390 像素宽度下无横向溢出，状态不只依赖颜色。
- [ ] 使用真实已授权配置切换总开关和配置开关，确认操作期间不会重复提交，成功后存储与动态规则同步，失败时不显示虚假成功；配置开关不改变 `updatedAt`。
- [ ] 仅用键盘操作总开关和配置开关，确认原生 switch 名称、`aria-checked`、可见焦点、操作完成后的焦点恢复和规则状态 `aria-live` 均正确。
- [ ] 对照 `SiteHeaders-assets/siteheaders-popup-concept.png` 与实际弹窗截图，核对 SiteHeaders 文字品牌、区域层级、真白/冷灰/绿色色彩、细分隔线、间距、开关、状态图标、长文本与滚动；仅允许最终图标和后续编辑操作尚未实现。
- 主要回归风险：`activeTab` 在真实工具栏动作中的 URL 可见性；顶层 `await` 与新增模块受扩展 CSP 影响；事务失败后重新核对与焦点恢复；不同 Chromium 的弹窗高度上限和滚动条宽度差异。
- 结果与缺陷：本地自动化开发门禁通过；所有真实 Chromium、视觉与交互项尚未执行，等待用户测试协作者反馈，不构成浏览器验收完成。

## 后续产品测试区域

### 待测试区域

- [ ] 权限与规则生命周期：最小网站授权、拒绝授权、保存/编辑/删除/启停、存储失败、规则更新失败及浏览器重启恢复。
- [ ] Chrome 与 Edge：在届时约定的稳定版中完成扩展加载、核心流程和兼容性验证。
- [ ] UI 与无障碍：弹窗载体、紧凑布局、长文本、键盘与焦点、图标按钮名称、密钥遮挡和最终品牌替换。
- [ ] Cloudflare + Nginx：使用自有 HTTPS 测试端点核验请求头，并观察源站 `444` 经 Cloudflare 后的真实客户端表现。

以上后续条目来自产品设计基线，均未执行，不构成测试结果或测试资产。

## 后续任务记录模板

### `<准确任务标题>`

- 功能分支：`<branch>`
- 实际 diff：`<paths or commit>`
- 测试环境：`<browser/runtime/version>`
- 待测重点：`<behavior and risk>`
- [ ] `<真实测试命令或手工场景>`
- 结果与缺陷：`<真实结果；未执行时保持待测>`
