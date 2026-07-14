# 测试资产清单

## 维护规则

- 本文件只登记仓库中真实存在、已实际执行且具有可核验结果的测试资产。
- 每项资产记录真实路径、执行命令或手工步骤、覆盖行为、最近核验环境与仍存在的覆盖空白。
- 未执行、执行结果未知或仅在设计文档中提出的测试，不进入本文件；这些线索保留在 `test_progress.md`。
- 测试文件变化、命令失效或环境要求改变时，应重新执行并更新记录，不能沿用旧证据宣称覆盖仍然有效。

## 模块索引

| 测试模块 | 测试资产 | 最近执行证据 | 状态 |
| --- | --- | --- | --- |
| Manifest V3 最小扩展烟雾测试 | `tests/index.html`、`tests/test-harness.js`、`tests/smoke-tests.js` | 2026-07-15，Chrome 与 Edge 当前汇总 123/123 | 双浏览器验收通过 |
| 弹窗主视图模型与视觉状态测试 | `tests/popup-model-tests.js`、`tests/popup-states.html`、`tests/popup-states.js`、`popup-model.js`、`popup-view.js` | Node.js 与双浏览器模型 12/12；明暗视觉状态通过 | 双浏览器验收通过 |
| 配置编辑器模型测试 | `tests/popup-editor-tests.js`、`popup-editor.js` | 2026-07-14，Node.js 与 Chromium 17/17 | Chromium 自动化通过 |
| 版本化本地配置存储测试 | `tests/storage-tests.js`、`storage.js` | 2026-07-13，Node.js `24.14.0` 15/15；2026-07-14，Chromium 15/15 | Chromium 验收通过 |
| 三态主题偏好测试 | `tests/theme-tests.js`、`theme.js` | Node.js、Chrome 与 Edge 10/10；持久化与视觉通过 | 双浏览器验收通过 |
| 限定输入与匹配校验测试 | `tests/validation-tests.js`、`validation.js` | 2026-07-13，Node.js `24.14.0` 19/19；2026-07-14，Chromium 20/20 | Chromium 验收通过 |
| DNR 动态规则编译测试 | `tests/rules-tests.js`、`rules.js` | 2026-07-13，Node.js `24.14.0` 14/14；2026-07-14，Chromium 14/14 | Chromium 验收通过 |
| 一致性事务测试 | `tests/transaction-tests.js`、`transaction.js` | 2026-07-13，Node.js `24.14.0` 24/24；2026-07-14，Chromium 24/24 | Chromium 验收通过 |

## 测试文件说明

### Manifest V3 最小扩展烟雾测试

- 真实路径：`tests/index.html`、`tests/test-harness.js`、`tests/smoke-tests.js`。
- 执行步骤：旁加载仓库根目录后，打开 `chrome-extension://koonkflbgknnlchnppiaojdelhcakfib/tests/index.html`；再追加 `?includeFailure=1` 验证失败结果展示。
- 覆盖行为：扩展上下文、Manifest 身份与最低版本、工具栏弹窗、精确权限、HTTPS-only 可选权限、禁止的越界入口、弹窗恢复与主题资源结构、三态主题选择器 DOM 与回调，以及测试前后 `siteHeadersState`、`siteHeadersTheme`、真实动态规则与网站权限只读快照一致。
- 最近核验：2026-07-13，Microsoft Edge `150.0.4078.48`；工具栏弹窗正常，故障演示模式中的 8 项烟雾测试全部通过，仅附加的故障展示测试按预期失败。
- 结果说明：故障演示模式的失败由 `smoke-tests.js` 主动抛出，用于验证失败详情和汇总状态，不是产品缺陷。
- 当前核验：2026-07-15，用户在 Chrome `150.0.7871.115` 与 Edge `150.0.4078.48` 从功能分支源码目录执行当前测试页，均得到 123 项通过、0 项失败；随后分别从全新解压的最小发布包完成真实冒烟，未报告缺陷。

### 弹窗主视图模型与视觉状态测试

- 真实路径：`tests/popup-model-tests.js`、`tests/popup-states.html`、`tests/popup-states.js`、`popup-model.js`、`popup-view.js`；模型测试由 `tests/smoke-tests.js` 汇总进扩展内部测试页，视觉状态页复用生产渲染器。
- 已执行步骤：使用本机 Node.js `24.14.0` 导入 `popupModelTests` 并逐项执行，得到 12/12 通过；同时执行配置编辑器、存储、输入校验、规则、事务和主题测试，纯模块合计 111/111，并对全部 19 个 JavaScript 文件执行 `node --check`。
- 覆盖行为：HTTPS 当前标签页与 `hostname/*` 建议、非 HTTPS 与不可访问降级、空状态、多配置、有效启用匹配、总开关暂停、部分配置失效、规则恢复失败、长域名与无匹配，以及总开关和配置开关的不可变状态更新、`updatedAt` 保持和未知配置 ID。
- 隔离方式：当前标签页读取使用可注入 `tabs.query()` 替身；模型测试不访问真实标签页、存储、权限或动态规则，也不渲染请求头名称和值。
- 当前核验：Node.js `24.14.0` 与用户执行的 Chromium 汇总中 12/12 弹窗模型测试通过；用户也检查了 5 组新增编辑视觉状态。真实 action popup 首张截图暴露相对视口高度导致的纵向压缩，第二张截图确认固定 600 像素虽消除裁切却为短内容留下大块空白；最终 CSS 改为内容自适应并以 600 像素封顶，用户重新加载后确认实际高度、滚动和编辑紧凑度正常。

### 配置编辑器模型测试

- 真实路径：`tests/popup-editor-tests.js`、`popup-editor.js`，由 `tests/smoke-tests.js` 汇总进扩展内部测试页；编辑视觉夹具位于 `tests/popup-states.html` 与 `tests/popup-states.js`。
- 已执行步骤：使用本机 Node.js `24.14.0` 导入 `popupEditorTests` 并逐项执行，得到 17/17 通过；连同弹窗模型、存储、校验、规则、事务和主题测试得到 111/111 纯模块回归，并对 19 个生产与测试 JavaScript 文件执行 `node --check`。
- 覆盖行为：HTTPS 建议和空建议新建草稿、编辑深拷贝与 ID 保留、不可变字段更新、请求头增删与最后一行保护、请求头启停、临时显示状态、字段错误映射、输入规范化、追加与原位替换、时间戳更新、全部请求头停用，以及精确/通配域名与目录路径的同名启用头冲突和不相交反例。
- 隔离方式：ID 与时间由测试注入；测试只转换内存状态，不调用真实 Storage、Permissions 或 DNR API，不渲染 DOM，也不读取或输出请求头值到错误信息。
- 当前核验：2026-07-14，本机 Node.js `24.14.0` 与用户执行的 Chromium 汇总中 17/17 配置编辑器测试通过；5 组编辑视觉状态、主要键盘校验交互和真实用户手势授权新增配置已通过，目标 HTTPS 网站实际收到自定义请求头。拒绝后草稿保留、完整编辑、冲突预警、取消和弹窗关闭后重新遮挡仍待执行。

### 三态主题偏好测试

- 真实路径：`tests/theme-tests.js`、`theme.js`，由 `tests/smoke-tests.js` 汇总进扩展内部测试页；真实弹窗、测试页和视觉状态页共用该主题模块与 `popup.css` 语义颜色变量。
- 已执行步骤：2026-07-14 使用本机 Node.js `24.14.0` 导入 `themeTests` 并逐项执行，得到 10/10 通过；完整纯模块回归为 111/111，并对 19 个 JavaScript 文件执行 `node --check`。
- 覆盖行为：键缺失默认跟随系统、三种合法偏好读取与独立键写入、损坏值、无效 Storage 返回、读写异常、非法偏好写入前拒绝、根节点主题应用，以及初始化读取失败后降级系统主题并解除页面隐藏。
- 隔离方式：全部读写使用可注入内存替身，DOM 应用使用最小根节点与类名替身；Node.js 测试不读取或修改真实 `chrome.storage.local`。视觉状态页的主题预览也只改根节点属性，不持久化。
- 当前核验：主题纯模块 10/10、Chrome 与 Edge 当前测试页汇总、真实弹窗选择器持久化、系统主题响应及明暗视觉状态均由用户确认通过。

### 版本化本地配置存储测试

- 真实路径：`tests/storage-tests.js`、`storage.js`，由 `tests/smoke-tests.js` 汇总进扩展内部测试页。
- 已执行步骤：使用本机 Node.js `24.14.0` 导入 `storageTests` 并逐项执行，得到 15/15 通过；同时对 `storage.js`、`storage-tests.js`、`smoke-tests.js` 和 `test-harness.js` 执行语法检查。
- 覆盖行为：缺失键默认状态与引用隔离、有效读写、单一存储键、精确字段、字段类型、ID 非空与唯一性、安全整数时间戳、未知版本、损坏数据、读写异常，以及验证失败前不调用写入 API。
- 隔离方式：全部读写测试使用可注入内存替身，不读取、创建、覆盖或删除真实 `chrome.storage.local` 数据。
- 当前核验：本机 Node.js `24.14.0` 复验 15/15 通过；2026-07-14 用户执行的当前 Chromium 汇总中相同 15 项全部通过。该测试使用替身，不构成真实 `chrome.storage.local` 数据往返验证。

### 限定输入与匹配校验测试

- 真实路径：`tests/validation-tests.js`、`validation.js`，由 `tests/smoke-tests.js` 汇总进扩展内部测试页。
- 已执行步骤：使用本机 Node.js `24.14.0` 导入 `validationTests` 并逐项执行，得到 19/19 通过；同时重新执行 15 项存储回归，纯模块合计 34/34，并对新增和受影响 JavaScript 执行 `node --check`。
- 覆盖行为：精确与通配 DNS、标签边界、HTTPS-only、路径目录边界、Unicode URL 编码、最小 origin 权限、DNR 正则边界、非法模式、HTTP token、值与换行、重复名称、全部请求头关闭、Fetch 受限请求头、危险方法覆盖值、配置规范化不修改输入，以及 DNR 支持检查的成功、不支持和异常返回。
- 隔离方式：纯模块测试使用 URL 标准对象和可注入 DNR API 替身，不申请网站权限、不安装动态规则、不读取或修改真实本地配置。
- 当前核验：本机 Node.js `24.14.0` 复验 19/19 纯校验测试通过；2026-07-14 用户执行的当前 Chromium 汇总中相同 19 项测试及 1 项真实 DNR 正则支持检查全部通过，包含允许至少一条合法请求头全部关闭的最新契约。

### DNR 动态规则编译测试

- 真实路径：`tests/rules-tests.js`、`rules.js`，由 `tests/smoke-tests.js` 汇总进扩展内部测试页。
- 已执行步骤：使用本机 Node.js `24.14.0` 导入 `rulesTests` 并逐项执行，得到 14/14 通过；同时重新执行 12 项弹窗模型、15 项存储、19 项输入校验和 24 项事务测试，纯模块合计 84/84，并对全部相关 JavaScript 执行 `node --check`。
- 覆盖行为：总开关、配置和请求头开关过滤；全部请求头关闭时生成零规则；每个有效配置生成主框架与非主框架两条互斥规则并共享 priority；多请求头排序；路径、精确域、更新时间和配置 ID 决胜；同名覆盖与不同名合并；重复编译、数组重排和四规则哈希碰撞；结构与业务校验失败；旧规则读取和单次原子替换；API 缺失、异常结果及读写异常。
- 隔离方式：规则更新测试只使用可注入 DNR API 替身，不读取、创建、覆盖或删除真实 Chromium 动态规则；配置测试也不访问真实本地存储。
- 当前核验：Node.js `24.14.0` 下 14/14 规则测试及 111/111 纯模块回归通过；2026-07-15 Chrome 与 Edge 当前 123 项汇总中的 14 项规则测试均通过，全新解压发布包的真实 HTTPS 注入和三级关闭场景也通过。

### 权限、存储与 DNR 一致性事务测试

- 真实路径：`tests/transaction-tests.js`、`transaction.js`，由 `tests/smoke-tests.js` 汇总进扩展内部测试页。
- 已执行步骤：使用本机 Node.js `24.14.0` 导入 `transactionTests` 并逐项执行，得到 24/24 通过；与弹窗模型、配置编辑器、存储、校验和规则测试合计 101/101，并对事务、弹窗及全部相关测试执行 `node --check`。
- 覆盖行为：六类状态变更、最后一条请求头关闭、旧业务异常配置修复、最小权限与通配授权复用、权限拒绝和异常、正则失败、状态冲突、存储失败、DNR 失败与存储回滚、回滚失败、新授权回收、可选撤权成功/拒绝/异常，以及有效、缺权、业务异常、正则异常和整体损坏状态恢复。
- 隔离方式：全部 Storage、Permissions 和 DNR 写入使用可注入内存替身；纯模块测试不读取或修改真实 `chrome.storage.local`、动态规则和网站授权。
- 当前核验：24/24 纯事务测试在 Node.js `24.14.0` 中通过；2026-07-14 用户执行的当前 Chromium 汇总中相同 24 项全部通过。浏览器自动化仍使用可注入替身，不读取或修改真实扩展状态；真实总开关与配置开关事务另由用户手工验收通过。

## 已知覆盖空白

当前弹窗模型、配置编辑器、存储、主题、规则和事务自动化测试不执行真实写入或权限申请；浏览器测试页的快照只用于证明测试自身不改变真实配置、主题偏好、动态规则和授权。用户已手工验收主视图、真实 `activeTab`、三级开关事务、真实新增授权、目标网站请求头注入、自适应高度、主题持久化、系统主题响应、暗色视觉，以及 Chrome 与 Edge 的全新解压发布包。拒绝后草稿保留、完整编辑、冲突预警、取消和重新遮挡仍是覆盖空白；暂缓的撤权、完整 CRUD 和服务端联调也不冒充当前验收结果，具体见 `doc/test_progress.md`。
