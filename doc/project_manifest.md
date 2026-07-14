# 项目综述

## 快速项目概览

| 项目 | 当前事实 |
| --- | --- |
| 目标 | 构建 SiteHeaders：为用户明确授权的 HTTPS 网站按域名和路径注入自定义请求头的 Chromium Manifest V3 扩展 |
| 当前阶段 | SiteHeaders 0.1.0 最小可信分发 ZIP 已通过 Chrome 与 Edge 全新解压验收，可供可信技术用户使用 |
| 目标技术栈 | Manifest V3、原生 HTML/CSS/JavaScript ES Modules、Chrome/Edge；不设构建步骤和第三方运行时 |
| 首版交付 | 面向可信技术用户提供 ZIP，解压后在 Chrome 或 Edge 中旁加载；不包含浏览器商店提交材料 |
| 本地主分支 | `main`（已建立项目基线提交） |
| 许可证 | MPL-2.0，见 `LICENSE` |
| 核心开发命令 | 无安装与构建步骤；直接从仓库根目录旁加载扩展；`.\tools\package-release.ps1` 生成可信分发 ZIP 与 SHA-256 |
| 必需验证命令 | 静态解析 Manifest、`git diff --check`，以及由用户执行 Chrome/Edge 旁加载和扩展内部测试页 |

产品范围的当前权威来源是 `SiteHeaders-project-outline.md`。其中的目标与明确约定是当前设计基线；带有“建议”“后续”“候选”等措辞的内容仍属规划，不代表已经实现。

## 项目目标与边界

### 核心能力

- 通过工具栏弹窗管理彼此独立的网站配置，每项配置包含限定的域名/路径模式和一条或多条请求头。
- 仅匹配 HTTPS 目标请求；配置保存、编辑、删除或启停后，按设计重新生成 `chrome.declarativeNetRequest` 动态规则。
- 使用 `chrome.storage.local` 保存本地配置，以配置为事实来源，以动态规则为可重建的派生状态。
- 按最小范围申请可选网站权限，不默认持有 `<all_urls>` 永久访问权限。
- 提供配置级、请求头级和扩展总开关，并明确反馈权限、存储和规则更新错误。

### 首版非目标

- 不提供账号、云同步、团队协作、遥测、广告、远程脚本或自动联网功能。
- 不提供任意正则、流量抓包、请求历史、完整开发者工具或 Postman 类 API 调试能力。
- 不正式支持 Firefox、Safari、移动浏览器或外部分发 `.crx`。
- 不在首版准备 Chrome Web Store 或 Edge Add-ons 的隐私声明、截图和提交材料。
- 不把自定义请求头、Cloudflare 或 Nginx `444` 描述为正式身份认证或不可探测的安全保障。

### 重要约束

- 请求头值按明文保存在本机；界面默认遮挡，但本地存储不是加密保险库。
- 匹配语法、冲突优先级、受限请求头、权限范围和 DNR 更新必须遵守设计大纲，并在实现时以当时的 Chrome 官方文档复核。
- 目标请求按 URL 匹配；不得仅因请求来源页面属于目标站点而向第三方域名发送密钥。
- 概念图是视觉基准，不是最终品牌稿；其中的 `Header Rules` 和临时图标必须在实现时替换。

## 技术栈与目录

### 已确认技术方向

- Chromium Manifest V3 扩展，目标浏览器为 Google Chrome 与 Microsoft Edge。
- 原生 HTML、CSS、JavaScript ES Modules；设计上不使用 React、Vue、Node.js、Python 或第三方运行时。
- `manifest.json` 已声明 `storage`、`activeTab`、`declarativeNetRequestWithHostAccess` 及 `https://*/*` 可选网站权限；Google Chrome `150.0.7871.115` 与 Microsoft Edge `150.0.4078.48` 已完成 0.1.0 源码测试和全新解压发布包验收。
- 当前仓库没有依赖声明或构建脚本；`manifest.json`、`icons/`、`popup.html`、`popup.js`、`popup-model.js`、`popup-editor.js`、`popup-view.js`、`theme.js`、`storage.js`、`validation.js`、`rules.js`、`transaction.js` 和 `tests/index.html` 已构成扩展身份与入口、主题偏好、状态与规则核心、主视图、配置编辑器和测试入口。

### 当前真实目录

| 路径 | 用途 |
| --- | --- |
| `SiteHeaders-project-outline.md` | 首版产品目标、边界、架构与验收设想的设计基线 |
| `README.md` | GitHub 项目名称与中英文一句话简介 |
| `SiteHeaders-assets/siteheaders-popup-concept.png` | 弹窗布局与视觉方向概念图 |
| `icons/` | 可维护的 SiteHeaders SVG 品牌源稿，以及 Manifest 与工具栏使用的 16、32、48、128 像素 PNG 图标 |
| `manifest.json`、`popup.html`、`popup.css`、`popup.js` | 可旁加载清单，以及主题初始化、读取当前标签页、协调恢复、开关与配置保存事务的弹窗入口 |
| `popup-model.js`、`popup-editor.js`、`popup-view.js` | 主视图模型、可测试的配置编辑会话，以及正式弹窗和视觉状态页共用的 DOM 渲染器 |
| `theme.js` | 独立三态主题偏好的校验、可注入本地读写、根节点应用与初始化降级接口 |
| `storage.js` | v1 本地配置契约、严格结构校验及 `chrome.storage.local` 读写接口 |
| `validation.js` | 限定 HTTPS 匹配、请求头语义、DNR 正则支持和最小 origin 权限推导 |
| `rules.js` | 从有效状态确定编译 DNR 动态请求头规则，并通过可注入 API 原子替换旧规则 |
| `transaction.js` | 准备、提交和恢复权限、存储与 DNR 一致性事务，包含失败回滚与权限清理结果 |
| `tests/` | 无第三方依赖的扩展内浏览器测试入口、弹窗模型与视觉状态、烟雾、存储、输入校验、规则和事务测试 |
| `tools/package-release.ps1` | 按最小运行时白名单生成稳定的版本化 ZIP 与 SHA-256，并核对归档内容 |
| `dist/` | 已生成且纳入版本控制的可信分发 ZIP 与校验文件；不作为扩展源码旁加载入口 |
| `doc/` | AI 协作入口、进度、接口和测试文档 |
| `LICENSE` | MPL-2.0 许可证文本 |
| `.gitignore` | 系统、编辑器、环境、日志、私钥和 `.crx` 产物忽略规则 |

## 开发与验证命令

| 类别 | 当前命令与要求 |
| --- | --- |
| 相关验证 | 对相关模块和测试文件执行 `node --check`；无依赖 Node runner 导入 `popupModelTests`、`popupEditorTests`、`storageTests`、`validationTests`、`rulesTests`、`transactionTests` 和 `themeTests`，当前应为 111 项通过；`Get-Content manifest.json -Raw \| ConvertFrom-Json \| Out-Null` 并核对权限边界 |
| 可信分发验证 | 连续两次执行 `.\tools\package-release.ps1` 并比较 SHA-256；读取 ZIP 核对 17 项固定白名单、根级 Manifest、排除项和校验文件；发布包不包含 `tests/` |
| 完整验证 | 旁加载后打开 `chrome-extension://<扩展ID>/tests/index.html`；默认应为 123 项通过、0 项失败；`tests/popup-states.html` 用于隔离 12 组主视图与配置编辑状态，并可不落盘预览三态主题 |
| 合并前必需验证 | `git diff --check`、目标 Chromium 浏览器无错误旁加载、工具栏弹窗检查、默认测试页全部通过；一般烟雾任务可使用 Chrome 或 Edge 任一当前稳定版，明确的跨浏览器任务仍须分别验证 |
| 可选验证 | 测试页追加 `?includeFailure=1` 应显示 123 项通过、1 项预期失败；Cloudflare + Nginx 场景属于后续任务 |

`git status --short --branch` 可用于检查分支和工作区安全，但不等同于功能验证。不得为了填充本节而引入未经项目采用的包管理器、测试框架或临时命令。

## AI 协作工作流

### 公共规则：信息加载与事实标准

1. 默认使用精炼中文交流和维护文档，代码标识符、路径、命令和配置项保留必要英文。
2. 每轮完整读取本文件；其余文档先查看标题、索引或搜索命中，只展开与当前目标、功能分支和实际 diff 相关的部分，信息不足时再扩大范围。
3. 代码同样渐进加载：先查看目录、配置、搜索结果、符号关系和差异清单，再读取相关入口、调用链与测试，不无差别加载整个仓库。
4. 真实仓库和命令结果优先于文档；文档只记录已确认事实，不凭 Checkbox 或文件存在宣称实现、测试或合并已经完成。
5. `project_progress.md` 的 `[x]` 表示实现和开发验证已经完成并提交到功能分支；`test_progress.md` 的 `[x]` 表示对应测试已经真实执行并通过；是否合并以 Git 历史为准。
6. 在用户确认浏览器操控插件不是 Codex 崩溃根因前，AI 不得调用该插件进行自行验证；Chrome/Edge 旁加载、工具栏弹窗、扩展内部页面和视觉截图由用户作为测试协作者亲自执行并反馈，AI 不得用普通网页或其他浏览器自动化绕过。

### 公共规则：开发、测试与 Git 交接

1. 开发和测试通过准确任务标题、功能分支名与实际 diff 交接，不使用永久任务编号或固定状态机。
2. 开发协作者在本地功能分支实现、验证、更新文档并提交，不负责合并或删除分支。
3. 测试协作者按功能分支和实际 diff 完成测试；只有相关测试和必需验证全部通过、没有未解决缺陷且工作区安全时，才本地合并并使用 `git branch -d` 删除功能分支。
4. 保留用户已有改动，只暂存明确属于当前任务的路径并审查暂存差异；不得使用 `reset`、强制删除、历史重写或批量清理掩盖问题。
5. 除非用户另行明确授权，不执行 `fetch`、`pull`、`push`、远端分支删除或其他远端操作；权限或沙箱阻塞时按 Codex 规范申请授权，不降低验证标准规避限制。

### 项目特有约定

- 研发中持续区分设计基线与已实现事实；接口、命令和测试只有在仓库真实存在并核验后才能登记。
- 所有注入范围保持 HTTPS-only，并按实际配置申请最小网站权限；任何扩大权限的变更都必须显式说明并验证。
- 配置数据是事实来源，DNR 动态规则是派生状态；存储或规则更新失败不得产生误导性的成功状态。
- 涉及权限、DNR、Match Patterns、受限请求头或浏览器兼容性的决定，实现时重新核对 Chrome 官方文档，不仅依赖设计大纲。
- UI 实现应以概念图的紧凑工具型方向为基准，同时替换临时名称和图标，并保留键盘、焦点、无障碍名称与长文本布局验证。

## 文档索引

| 文档 | 用途 |
| --- | --- |
| `doc/project_manifest.md` | 每轮完整读取的稳定项目入口、事实基线与协作规则 |
| `doc/project_progress.md` | 按阶段维护开发任务、目标和验收 Checklist |
| `doc/interface_manifest.md` | 索引代码中真实存在的模块、入口、公开接口和调用约束 |
| `doc/test_progress.md` | 按任务标题和功能分支交接待测重点与真实执行结果 |
| `doc/test_manifest.md` | 归档已真实执行的测试资产、覆盖行为和覆盖空白 |
| `SiteHeaders-project-outline.md` | 当前首版产品设计基线；规划内容不自动等于实现事实 |
| `SiteHeaders-assets/siteheaders-popup-concept.png` | 弹窗视觉基准；临时品牌元素不属于最终设计 |
