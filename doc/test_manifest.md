# 测试资产清单

## 维护规则

- 本文件只登记仓库中真实存在、已实际执行且具有可核验结果的测试资产。
- 每项资产记录真实路径、执行命令或手工步骤、覆盖行为、最近核验环境与仍存在的覆盖空白。
- 未执行、执行结果未知或仅在设计文档中提出的测试，不进入本文件；这些线索保留在 `test_progress.md`。
- 测试文件变化、命令失效或环境要求改变时，应重新执行并更新记录，不能沿用旧证据宣称覆盖仍然有效。

## 模块索引

| 测试模块 | 测试资产 | 最近执行证据 | 状态 |
| --- | --- | --- | --- |
| Manifest V3 最小扩展烟雾测试 | `tests/index.html`、`tests/test-harness.js`、`tests/smoke-tests.js` | 2026-07-13，Edge `150.0.4078.48` 8/8 | Chromium 验收通过 |
| 版本化本地配置存储测试 | `tests/storage-tests.js`、`storage.js` | 2026-07-13，Node.js `24.14.0` 15/15；Edge `150.0.4078.48` 15/15 | Chromium 验收通过 |
| 限定输入与匹配校验测试 | `tests/validation-tests.js`、`validation.js` | 2026-07-13，Node.js `24.14.0` 19/19；Edge `150.0.4078.48` 20/20 | Chromium 验收通过 |
| DNR 动态规则编译测试 | `tests/rules-tests.js`、`rules.js` | 2026-07-13，Node.js `24.14.0` 14/14；Edge `150.0.4078.48` 14/14 | Chromium 验收通过 |
| 一致性事务测试 | `tests/transaction-tests.js`、`transaction.js` | 2026-07-13，Node.js `24.14.0` 24/24；Edge `150.0.4078.48` 24/24 | Chromium 验收通过 |

## 测试文件说明

### Manifest V3 最小扩展烟雾测试

- 真实路径：`tests/index.html`、`tests/test-harness.js`、`tests/smoke-tests.js`。
- 执行步骤：旁加载仓库根目录后，打开 `chrome-extension://koonkflbgknnlchnppiaojdelhcakfib/tests/index.html`；再追加 `?includeFailure=1` 验证失败结果展示。
- 覆盖行为：扩展上下文、Manifest 身份与最低版本、工具栏弹窗、精确权限、HTTPS-only 可选权限、禁止的越界入口、弹窗恢复资源结构，以及测试前后 `siteHeadersState`、真实动态规则与网站权限只读快照一致。
- 最近核验：2026-07-13，Microsoft Edge `150.0.4078.48`；工具栏弹窗正常，故障演示模式中的 8 项烟雾测试全部通过，仅附加的故障展示测试按预期失败。
- 结果说明：故障演示模式的失败由 `smoke-tests.js` 主动抛出，用于验证失败详情和汇总状态，不是产品缺陷。
- 当前核验：用户作为测试协作者在扩展 ID `koonkflbgknnlchnppiaojdelhcakfib` 的 Microsoft Edge `150.0.4078.48` 上重新加载当前功能分支；`?includeFailure=1` 中 81 项正常测试全部通过，仅附加 1 项预期失败。该模式完整包含默认集合，自动快照断言确认测试未修改真实存储、动态规则或网站权限。

### 版本化本地配置存储测试

- 真实路径：`tests/storage-tests.js`、`storage.js`，由 `tests/smoke-tests.js` 汇总进扩展内部测试页。
- 已执行步骤：使用本机 Node.js `24.14.0` 导入 `storageTests` 并逐项执行，得到 15/15 通过；同时对 `storage.js`、`storage-tests.js`、`smoke-tests.js` 和 `test-harness.js` 执行语法检查。
- 覆盖行为：缺失键默认状态与引用隔离、有效读写、单一存储键、精确字段、字段类型、ID 非空与唯一性、安全整数时间戳、未知版本、损坏数据、读写异常，以及验证失败前不调用写入 API。
- 隔离方式：全部读写测试使用可注入内存替身，不读取、创建、覆盖或删除真实 `chrome.storage.local` 数据。
- 当前核验：本机 Node.js `24.14.0` 复验 15/15 通过；同一组测试已在 Edge `150.0.4078.48` 的当前功能分支测试页执行并全部通过。该测试使用替身，不构成真实 `chrome.storage.local` 数据往返验证。

### 限定输入与匹配校验测试

- 真实路径：`tests/validation-tests.js`、`validation.js`，由 `tests/smoke-tests.js` 汇总进扩展内部测试页。
- 已执行步骤：使用本机 Node.js `24.14.0` 导入 `validationTests` 并逐项执行，得到 19/19 通过；同时重新执行 15 项存储回归，纯模块合计 34/34，并对新增和受影响 JavaScript 执行 `node --check`。
- 覆盖行为：精确与通配 DNS、标签边界、HTTPS-only、路径目录边界、Unicode URL 编码、最小 origin 权限、DNR 正则边界、非法模式、HTTP token、值与换行、重复名称、全部请求头关闭、Fetch 受限请求头、危险方法覆盖值、配置规范化不修改输入，以及 DNR 支持检查的成功、不支持和异常返回。
- 隔离方式：纯模块测试使用 URL 标准对象和可注入 DNR API 替身，不申请网站权限、不安装动态规则、不读取或修改真实本地配置。
- 当前核验：本机 Node.js `24.14.0` 复验 19/19 纯校验测试通过；Edge `150.0.4078.48` 中相同 19 项测试及 1 项真实 DNR 正则支持检查全部通过，包含允许至少一条合法请求头全部关闭的最新契约。

### DNR 动态规则编译测试

- 真实路径：`tests/rules-tests.js`、`rules.js`，由 `tests/smoke-tests.js` 汇总进扩展内部测试页。
- 已执行步骤：使用本机 Node.js `24.14.0` 导入 `rulesTests` 并逐项执行，得到 14/14 通过；同时重新执行 15 项存储、19 项输入校验和 24 项事务测试，纯模块合计 72/72，并对全部相关 JavaScript 执行 `node --check`。
- 覆盖行为：总开关、配置和请求头开关过滤；全部请求头关闭时生成零规则；每个有效配置生成主框架与非主框架两条互斥规则并共享 priority；多请求头排序；路径、精确域、更新时间和配置 ID 决胜；同名覆盖与不同名合并；重复编译、数组重排和四规则哈希碰撞；结构与业务校验失败；旧规则读取和单次原子替换；API 缺失、异常结果及读写异常。
- 隔离方式：规则更新测试只使用可注入 DNR API 替身，不读取、创建、覆盖或删除真实 Chromium 动态规则；配置测试也不访问真实本地存储。
- 当前核验：Node.js `24.14.0` 下 14/14 规则测试及 72/72 纯模块回归通过；Edge `150.0.4078.48` 中相同 14 项规则测试全部通过，包括新增的零规则场景。

### 权限、存储与 DNR 一致性事务测试

- 真实路径：`tests/transaction-tests.js`、`transaction.js`，由 `tests/smoke-tests.js` 汇总进扩展内部测试页。
- 已执行步骤：使用本机 Node.js `24.14.0` 导入 `transactionTests` 并逐项执行，得到 24/24 通过；与存储、校验和规则测试合计 72/72，并对事务、弹窗及全部相关测试执行 `node --check`。
- 覆盖行为：六类状态变更、最后一条请求头关闭、旧业务异常配置修复、最小权限与通配授权复用、权限拒绝和异常、正则失败、状态冲突、存储失败、DNR 失败与存储回滚、回滚失败、新授权回收、可选撤权成功/拒绝/异常，以及有效、缺权、业务异常、正则异常和整体损坏状态恢复。
- 隔离方式：全部 Storage、Permissions 和 DNR 写入使用可注入内存替身；纯模块测试不读取或修改真实 `chrome.storage.local`、动态规则和网站授权。
- 当前核验：24/24 纯事务测试在 Node.js `24.14.0` 和 Edge `150.0.4078.48` 当前功能分支测试页中均通过；浏览器执行仍使用可注入替身，不读取或修改真实扩展状态。

## 已知覆盖空白

当前存储、规则和事务测试不执行真实写入或权限申请；浏览器测试页的快照只用于证明测试自身不改变真实存储、动态规则和授权。真实用户手势授权、拒绝、撤权、浏览器重启恢复、完整 CRUD UI 和服务端联调仍是覆盖空白；跨浏览器任务仍须分别在 Chrome 与 Edge 执行，具体见 `doc/test_progress.md`。
