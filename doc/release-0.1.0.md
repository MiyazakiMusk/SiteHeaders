# SiteHeaders 0.1.0 可信分发记录

## 交付状态

- 功能分支：`feat/trusted-zip-0.1.0`。
- 运行时源码基线：`e27d360bef484e5662678b65a95452de8cd70046`；最终交付提交以本功能分支的提交记录为准。
- 开发侧状态：最小运行包已生成并通过静态、回归、可重复性和归档内容验证。
- 测试状态：2026-07-15，用户在 Google Chrome `150.0.7871.115` 与 Microsoft Edge `150.0.4078.48` 完成源码测试和全新解压发布包验收，未报告缺陷。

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

## 测试归档

1. SHA-256 与 ZIP 一致；全新解压目录以根级 `manifest.json` 旁加载，发布内容符合 17 项白名单和排除约束。
2. Chrome 与 Edge 从功能分支源码目录执行 `tests/index.html`，均得到 123 项通过、0 项失败；测试资产不进入最小发布包。
3. 两款浏览器均从全新解压发布包完成无错误安装、移除后重复安装、弹窗打开、创建 HTTPS 规则、目标收到测试请求头，以及关闭请求头、配置和总开关后停止注入。
4. 测试使用自有 HTTPS 端点和测试值，未在仓库与交付记录中保存真实密钥。
