import { buildPopupViewModel, createToggledState, queryCurrentTab } from "./popup-model.js";
import { renderPopupMain } from "./popup-view.js";
import {
  commitStateChange,
  prepareStateChange,
  reconcileStoredState,
} from "./transaction.js";

const root = document.querySelector("#popup-root");

let reconcileResult;
let currentTabResult;
let busy = false;
let operationNotice = null;
let pendingFocusKey = null;

function unexpectedFailure(code = "unexpected_error") {
  return {
    ok: false,
    error: {
      code,
      message: "弹窗状态处理发生意外错误",
    },
  };
}

async function safeReconcile() {
  try {
    return await reconcileStoredState();
  } catch {
    return unexpectedFailure();
  }
}

function render() {
  const model = buildPopupViewModel(reconcileResult, currentTabResult);
  const restoreFocusKey = busy ? null : pendingFocusKey;
  renderPopupMain(
    root,
    {
      ...model,
      busy,
      operationNotice,
      restoreFocusKey,
    },
    { onToggle: handleToggle },
  );
  if (restoreFocusKey) {
    pendingFocusKey = null;
  }
}

async function handleToggle(target) {
  if (busy || !reconcileResult?.ok || !reconcileResult.state) {
    return;
  }

  const toggled = createToggledState(reconcileResult.state, target);
  if (!toggled.ok) {
    operationNotice = {
      tone: "failed",
      message: `无法更新状态（${toggled.error.code}）。`,
    };
    render();
    return;
  }

  const plan = prepareStateChange(
    reconcileResult.state,
    toggled.state,
    reconcileResult.grantedOrigins,
  );
  if (!plan.ok) {
    operationNotice = {
      tone: "failed",
      message: `无法准备状态更新（${plan.error.code}）。`,
    };
    render();
    return;
  }

  if (plan.requestOrigins.length > 0) {
    operationNotice = {
      tone: "warning",
      message: "此配置需要网站授权；请在后续编辑流程中处理。",
    };
    render();
    return;
  }

  busy = true;
  pendingFocusKey =
    target.kind === "global" ? "global-toggle" : `profile-toggle-${target.profileId}`;
  operationNotice = {
    tone: "working",
    message: "正在更新存储与动态规则…",
  };
  render();

  let result;
  try {
    result = await commitStateChange(plan, { removeUnusedPermissions: false });
  } catch {
    result = unexpectedFailure();
  }

  reconcileResult = await safeReconcile();
  busy = false;
  operationNotice = result.ok
    ? { tone: "passed", message: "状态与动态规则已更新。" }
    : { tone: "failed", message: `状态更新失败（${result.error.code}）。` };
  render();
}

async function initialize() {
  [currentTabResult, reconcileResult] = await Promise.all([
    queryCurrentTab(),
    safeReconcile(),
  ]);
  render();
}

await initialize();
