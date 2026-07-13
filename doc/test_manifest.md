# 测试资产清单

## 维护规则

- 本文件只登记仓库中真实存在、已实际执行且具有可核验结果的测试资产。
- 每项资产记录真实路径、执行命令或手工步骤、覆盖行为、最近核验环境与仍存在的覆盖空白。
- 未执行、执行结果未知或仅在设计文档中提出的测试，不进入本文件；这些线索保留在 `test_progress.md`。
- 测试文件变化、命令失效或环境要求改变时，应重新执行并更新记录，不能沿用旧证据宣称覆盖仍然有效。

## 模块索引

| 测试模块 | 测试资产 | 最近执行证据 | 状态 |
| --- | --- | --- | --- |
| Manifest V3 最小扩展烟雾测试 | `tests/index.html`、`tests/test-harness.js`、`tests/smoke-tests.js` | 2026-07-13，Edge `150.0.4078.48` | Chromium 验收通过 |

## 测试文件说明

### Manifest V3 最小扩展烟雾测试

- 真实路径：`tests/index.html`、`tests/test-harness.js`、`tests/smoke-tests.js`。
- 执行步骤：旁加载仓库根目录后，打开 `chrome-extension://koonkflbgknnlchnppiaojdelhcakfib/tests/index.html`；再追加 `?includeFailure=1` 验证失败结果展示。
- 覆盖行为：扩展上下文、Manifest 身份与最低版本、工具栏弹窗、精确权限、HTTPS-only 可选权限、禁止的越界入口、浏览器 API 命名空间和弹窗资源结构。
- 最近核验：2026-07-13，Microsoft Edge `150.0.4078.48`；默认模式 8 项通过、0 项失败，故障演示模式 8 项通过、1 项预期失败。
- 结果说明：故障演示模式的失败由 `smoke-tests.js` 主动抛出，用于验证失败详情和汇总状态，不是产品缺陷。
- 验收口径：用户明确接受该 Edge Chromium/MV3 实测等价满足本任务的 Chrome 验收；没有伪造独立 Chrome 执行环境或版本。

## 已知覆盖空白

本资产未覆盖后续配置存储、校验、DNR 编译、权限事务、完整 UI、重启恢复或服务端联调行为。明确要求跨浏览器差异验证的后续任务仍须分别在 Chrome 与 Edge 执行；具体待核验区域见 `doc/test_progress.md`。
