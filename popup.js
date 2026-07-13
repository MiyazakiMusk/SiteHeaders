import { reconcileStoredState } from "./transaction.js";

const statusSection = document.querySelector(".scaffold-status");
const statusTitle = document.querySelector("#scaffold-title");
const statusDescription = document.querySelector("#scaffold-description");

function showStatus(status, title, description) {
  statusSection.dataset.status = status;
  statusTitle.textContent = title;
  statusDescription.textContent = description;
}

let result;
try {
  result = await reconcileStoredState();
} catch {
  showStatus(
    "failed",
    "状态核对失败",
    "未能恢复派生规则（unexpected_error）。本地配置未被覆盖。",
  );
}

if (result && !result.ok) {
  showStatus(
    "failed",
    "状态核对失败",
    `未能恢复派生规则（${result.error.code}）。本地配置未被覆盖。`,
  );
} else if (result?.issues.length > 0) {
  showStatus(
    "warning",
    "部分配置未生效",
    `已恢复其余有效规则；${result.issues.length} 个配置需要处理。`,
  );
} else if (result) {
  showStatus(
    "passed",
    "状态核对完成",
    "已按本地配置恢复动态规则。配置管理将在后续任务中接入。",
  );
}
