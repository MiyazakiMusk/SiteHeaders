# SiteHeaders 0.1.0 可信分发记录

## 交付状态

- 功能分支：`feat/trusted-zip-0.1.0`。
- 运行时源码基线：`e27d360bef484e5662678b65a95452de8cd70046`；最终交付提交以本功能分支的提交记录为准。
- 开发侧状态：最小运行包已生成并通过静态、回归、可重复性和归档内容验证。
- 待测状态：从全新解压目录执行 Chrome 与 Edge 当前稳定版旁加载及核心冒烟；准确浏览器版本由测试协作者回填。

## 产物与校验

| 项目 | 值 |
| --- | --- |
| 扩展版本 | `0.1.0` |
| ZIP | `dist/SiteHeaders-0.1.0.zip` |
| SHA-256 文件 | `dist/SiteHeaders-0.1.0.zip.sha256` |
| SHA-256 | `5eee2f5fd25c0d75bc45a6b5b0b00dc43ce1c4f5753b28b07dc0e2effbf1a4a7` |
| 生成命令 | `.\tools\package-release.ps1` |

打包脚本从 `manifest.json` 读取版本，以稳定顺序、固定条目时间和 UTF-8/LF 文本写入 ZIP；连续两次生成得到相同 SHA-256。ZIP 没有外层包裹目录，`manifest.json` 位于归档根目录。

## 发布内容

- 根目录：`manifest.json`、`popup.html`、`popup.css`、`popup.js`、`popup-model.js`、`popup-editor.js`、`popup-view.js`、`theme.js`、`storage.js`、`validation.js`、`rules.js`、`transaction.js`、`LICENSE`。
- 图标：`icons/icon-16.png`、`icons/icon-32.png`、`icons/icon-48.png`、`icons/icon-128.png`。
- 明确排除：`tests/`、`doc/`、`SiteHeaders-assets/`、`icons/siteheaders.svg`、Git 元数据、环境文件、日志、临时文件、私钥和 `.crx`。

## 测试交接

1. 使用 SHA-256 文件核对 ZIP，再解压到全新目录；选择直接包含 `manifest.json` 的目录旁加载。
2. 在功能分支源码目录旁加载扩展并执行 `tests/index.html`，分别在 Chrome 与 Edge 确认 123 项通过；测试资产不进入最小发布包。
3. 在同一浏览器改为旁加载全新解压的发布包，验证无错误安装、移除后重复安装、弹窗打开、创建 HTTPS 规则、目标收到请求头，以及关闭请求头、配置和总开关后停止注入。
4. 仅使用自有 HTTPS 测试端点和可轮换测试值，不把真实密钥写入仓库、截图或交付记录。
