import { buildPopupViewModel, createToggledState, queryCurrentTab } from "./popup-model.js";
import {
  applyProfileEditorSession,
  createProfileEditorSession,
  reduceProfileEditorSession,
  validateProfileEditorSession,
} from "./popup-editor.js";
import { renderPopupEditor, renderPopupMain } from "./popup-view.js";
import {
  commitStateChange,
  prepareStateChange,
  reconcileStoredState,
} from "./transaction.js";
import {
  DEFAULT_THEME_PREFERENCE,
  applyThemePreference,
  initializeTheme,
  saveThemePreference,
} from "./theme.js";

const root = document.querySelector("#popup-root");

let reconcileResult;
let currentTabResult;
let busy = false;
let operationNotice = null;
let pendingFocusKey = null;
let editorSession = null;
let themePreference = DEFAULT_THEME_PREFERENCE;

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
  const viewModel = {
    ...model,
    busy,
    operationNotice,
    restoreFocusKey,
    themePreference,
  };
  if (editorSession) {
    renderPopupEditor(root, viewModel, editorSession, {
      onCancel: handleEditorCancel,
      onEditorAction: handleEditorAction,
      onSave: handleEditorSave,
      onThemeChange: handleThemeChange,
      onValidate: handleEditorValidate,
    });
  } else {
    renderPopupMain(root, viewModel, {
      onCreate: handleEditorCreate,
      onEdit: handleEditorEdit,
      onThemeChange: handleThemeChange,
      onToggle: handleToggle,
    });
  }
  if (restoreFocusKey) {
    pendingFocusKey = null;
  }
}

async function handleThemeChange(nextPreference) {
  if (busy || nextPreference === themePreference) {
    return;
  }

  const previousPreference = themePreference;
  const applied = applyThemePreference(nextPreference);
  if (!applied.ok) {
    operationNotice = {
      tone: "failed",
      message: `无法应用主题偏好（${applied.error.code}）。`,
    };
    pendingFocusKey = "theme-select";
    render();
    return;
  }

  themePreference = nextPreference;
  busy = true;
  pendingFocusKey = "theme-select";
  operationNotice = {
    tone: "working",
    message: "正在保存主题偏好…",
  };
  render();

  let result;
  try {
    result = await saveThemePreference(nextPreference);
  } catch {
    result = unexpectedFailure("theme_storage_write_failed");
  }

  busy = false;
  if (result.ok) {
    operationNotice = {
      tone: "passed",
      message: "主题偏好已保存。",
    };
  } else {
    themePreference = previousPreference;
    applyThemePreference(previousPreference);
    operationNotice = {
      tone: "failed",
      message: `主题偏好保存失败（${result.error.code}），已恢复原主题。`,
    };
  }
  render();
}

function startEditor(result, focusKey) {
  if (!result.ok) {
    operationNotice = {
      tone: "failed",
      message: `无法打开配置编辑器（${result.error.code}）。`,
    };
    render();
    return;
  }
  editorSession = result.session;
  operationNotice = null;
  pendingFocusKey = focusKey;
  render();
}

function handleEditorCreate() {
  if (busy || !reconcileResult?.ok || !reconcileResult.state) {
    return;
  }
  startEditor(
    createProfileEditorSession(reconcileResult.state, {
      suggestedPattern: currentTabResult?.site?.suggestedPattern,
    }),
    "profile.name",
  );
}

function handleEditorEdit(profileId) {
  if (busy || !reconcileResult?.ok || !reconcileResult.state) {
    return;
  }
  startEditor(
    createProfileEditorSession(reconcileResult.state, { profileId }),
    "profile.name",
  );
}

function editorWarnings(session = editorSession) {
  const analysis = validateProfileEditorSession(reconcileResult?.state, session);
  return analysis.ok ? analysis.warnings : [];
}

function handleEditorAction(action, shouldRender = true) {
  if (busy || !editorSession) {
    return;
  }
  const result = reduceProfileEditorSession(editorSession, action);
  if (!result.ok) {
    editorSession = {
      ...editorSession,
      notice: {
        tone: "failed",
        message: `无法更新编辑内容（${result.error.code}）。`,
      },
    };
    if (shouldRender) {
      render();
    }
    return;
  }

  editorSession = result.session;
  if (shouldRender) {
    editorSession = { ...editorSession, warnings: editorWarnings(editorSession) };
    pendingFocusKey = result.focusKey ?? pendingFocusKey;
    render();
  }
}

function handleEditorValidate() {
  if (busy || !editorSession) {
    return [];
  }
  const warnings = editorWarnings();
  editorSession = { ...editorSession, warnings };
  return warnings;
}

function handleEditorCancel() {
  if (busy || !editorSession) {
    return;
  }
  const focusKey =
    editorSession.mode === "edit"
      ? `profile-edit-${editorSession.profileId}`
      : "profile-create";
  editorSession = null;
  operationNotice = null;
  pendingFocusKey = focusKey;
  render();
}

function editorFailure(code, message) {
  editorSession = {
    ...editorSession,
    revealedHeaderIds: [],
    notice: { tone: "failed", message: `${message}（${code}）。` },
  };
  pendingFocusKey = "editor-save";
  render();
}

function handleEditorSave() {
  if (busy || !editorSession || !reconcileResult?.state) {
    return;
  }

  const applied = applyProfileEditorSession(reconcileResult.state, editorSession);
  if (!applied.ok) {
    editorSession = {
      ...editorSession,
      revealedHeaderIds: [],
      fieldErrors: applied.fieldErrors ?? { "profile.form": applied.error.message },
      warnings: applied.warnings ?? [],
      notice: {
        tone: "failed",
        message: `请修正配置内容（${applied.error.code}）。`,
      },
    };
    pendingFocusKey = applied.fieldKey ?? "editor-save";
    render();
    return;
  }

  const plan = prepareStateChange(
    reconcileResult.state,
    applied.state,
    reconcileResult.grantedOrigins,
  );
  if (!plan.ok) {
    editorFailure(plan.error.code, "无法准备配置保存");
    return;
  }

  let commitPromise;
  try {
    // Keep this call inside the submit event stack so permissions.request() retains user activation.
    commitPromise = commitStateChange(plan, { removeUnusedPermissions: false });
  } catch {
    commitPromise = Promise.resolve(unexpectedFailure());
  }

  busy = true;
  editorSession = {
    ...editorSession,
    revealedHeaderIds: [],
    fieldErrors: {},
    warnings: applied.warnings,
    notice: { tone: "working", message: "正在申请权限并更新配置与动态规则…" },
  };
  pendingFocusKey = "editor-save";
  render();
  void finishEditorSave(commitPromise, applied.profile.id);
}

async function finishEditorSave(commitPromise, profileId) {
  let result;
  try {
    result = await commitPromise;
  } catch {
    result = unexpectedFailure();
  }
  reconcileResult = await safeReconcile();
  busy = false;

  if (result.ok) {
    editorSession = null;
    operationNotice = {
      tone: "passed",
      message: "配置、网站权限与动态规则已更新。",
    };
    pendingFocusKey = `profile-edit-${profileId}`;
    render();
    return;
  }

  editorSession = {
    ...editorSession,
    revealedHeaderIds: [],
    notice: {
      tone: "failed",
      message: `配置保存失败（${result.error.code}），编辑内容已保留。`,
    },
  };
  pendingFocusKey = "editor-save";
  render();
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
  const themeResult = await initializeTheme();
  themePreference = themeResult.preference ?? DEFAULT_THEME_PREFERENCE;
  if (!themeResult.ok) {
    operationNotice = {
      tone: "warning",
      message: `无法读取主题偏好（${themeResult.error.code}），已临时跟随系统。`,
    };
  }

  [currentTabResult, reconcileResult] = await Promise.all([
    queryCurrentTab(),
    safeReconcile(),
  ]);
  render();
}

await initialize();
