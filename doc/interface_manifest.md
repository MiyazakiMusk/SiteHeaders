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
| 本地配置存储 | `storage.js` | ES Module 导出 | Chromium 开发验证通过 |
| 浏览器测试入口 | `tests/index.html` | 扩展内部测试页面 | Chromium 开发验证通过 |
| 测试工具 | `tests/test-harness.js` | ES Module 导出 | Chromium 开发验证通过 |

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
- 数据约束：v1 顶层、profile 和 header 使用精确字段集合；ID 非空且在对应范围唯一，`updatedAt` 为非负安全整数。名称、pattern 和 header 名称/值本轮只保证字符串类型，其业务语义由后续校验模块负责。
- 调用约束：键缺失时只返回新的默认状态而不写入；数据通过完整校验后才执行单键写入；未知版本、损坏数据及 API 异常不会触发覆盖。测试可注入兼容 `get`/`set` 的替身，产品调用方不得借此改用其他持久化区域。

### 浏览器原生测试入口

- 真实路径：`tests/index.html`、`tests/test-harness.js`、`tests/smoke-tests.js`、`tests/storage-tests.js`。
- 职责：在已旁加载扩展的页面上下文中验证 Manifest、权限边界、Chrome API、弹窗资源及版本化存储契约。
- 公开入口：`test-harness.js` 导出 `assert`、`assertEqual`、`assertSetEqual`、`assertDeepEqual` 和 `runTests`；`smoke-tests.js` 汇总 8 项烟雾测试与 `storage-tests.js` 导出的 15 项存储测试。
- 输出：逐项生成通过或失败结果、错误堆栈和汇总，并在 `<html data-test-status>` 暴露 `passed` 或 `failed`。
- 调用约束：默认 URL 为 `chrome-extension://<扩展ID>/tests/index.html`，当前执行 23 项；追加 `?includeFailure=1` 会增加一项预期失败。测试资产无第三方依赖，不修改真实本地配置；当前 23 项正常场景已在用户旁加载的 Chromium 扩展上下文通过，浏览器产品与版本未在本次结果中重新报告。

设计大纲提到的 `popup.js`、`rules.js`、`validation.js` 及其概念数据结构仍为建议方案。只有相应文件和调用关系实际存在后，才在本文件新增模块详情。
