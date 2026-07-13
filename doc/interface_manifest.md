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
| 浏览器测试入口 | `tests/index.html` | 扩展内部测试页面 | Chromium 验证通过 |
| 测试工具 | `tests/test-harness.js` | ES Module 导出 | Chromium 验证通过 |

## 模块详情

### 扩展清单与工具栏入口

- 真实路径：`manifest.json`、`popup.html`、`popup.css`。
- 职责：声明 SiteHeaders `0.1.0` 的 Manifest V3 工具栏弹窗，并展示当前仅完成基础入口的准确状态。
- 公开入口：`action.default_popup` 指向 `popup.html`；没有独立设置页、后台服务或内容脚本。
- 权限约束：固定权限仅为 `storage`、`activeTab` 和 `declarativeNetRequestWithHostAccess`；可选网站权限仅为 `https://*/*`，没有永久 `host_permissions`。
- 调用约束：弹窗为无脚本静态页面，只加载仓库内 `popup.css`；配置管理和请求头注入尚未实现。

### 浏览器原生测试入口

- 真实路径：`tests/index.html`、`tests/test-harness.js`、`tests/smoke-tests.js`。
- 职责：在已旁加载扩展的页面上下文中验证 Manifest、权限边界、Chrome API 可用性和弹窗资源。
- 公开入口：`test-harness.js` 导出 `assert`、`assertEqual`、`assertSetEqual` 和 `runTests`；`smoke-tests.js` 负责注册并执行 8 项烟雾测试。
- 输出：逐项生成通过或失败结果、错误堆栈和汇总，并在 `<html data-test-status>` 暴露 `passed` 或 `failed`。
- 调用约束：默认 URL 为 `chrome-extension://<扩展ID>/tests/index.html`；追加 `?includeFailure=1` 会增加一项预期失败，用于核验失败结果展示。测试资产无第三方依赖，已在 Edge `150.0.4078.48` 验证；用户明确接受该 Chromium/MV3 结果等价满足本任务的 Chrome 验收。

设计大纲提到的 `popup.js`、`rules.js`、`storage.js`、`validation.js` 及其概念数据结构仍为建议方案。只有相应文件和调用关系实际存在后，才在本文件新增模块详情。
