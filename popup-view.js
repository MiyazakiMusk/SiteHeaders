const SVG_NS = "http://www.w3.org/2000/svg";

function element(tagName, className, text) {
  const node = document.createElement(tagName);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function svgIcon(name, className = "ui-icon") {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.classList.add(className);

  const paths = {
    globe: [
      "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z",
      "M3.6 9h16.8M3.6 15h16.8M12 3c2.1 2.5 3.2 5.5 3.2 9S14.1 18.5 12 21M12 3c-2.1 2.5-3.2 5.5-3.2 9S9.9 18.5 12 21",
    ],
    document: [
      "M7 3.75h6.6L18 8.15v12.1H7V3.75Z",
      "M13.5 3.75v4.8H18",
    ],
    check: ["m7.5 12.3 3 3 6-6.6", "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z"],
    warning: ["M12 8.25v4.5", "M12 16.25h.01", "M10.4 4.45 3.55 17a1.7 1.7 0 0 0 1.5 2.5h13.9a1.7 1.7 0 0 0 1.5-2.5L13.6 4.45a1.8 1.8 0 0 0-3.2 0Z"],
    failed: ["M9 9l6 6M15 9l-6 6", "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z"],
    paused: ["M9.5 8.5v7M14.5 8.5v7", "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z"],
    idle: ["M12 8v4.5", "M12 16h.01", "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z"],
    plus: ["M12 5v14M5 12h14"],
    edit: ["M13.5 6.5 17.5 10.5", "M5 19l3.8-.8L18.5 7.5a2.1 2.1 0 0 0-3-3L4.8 15.2 4 19Z"],
    eye: ["M3.5 12s3.1-5 8.5-5 8.5 5 8.5 5-3.1 5-8.5 5-8.5-5-8.5-5Z", "M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"],
    "eye-off": ["M4 4l16 16", "M9.7 7.3A9.7 9.7 0 0 1 12 7c5.4 0 8.5 5 8.5 5a12 12 0 0 1-2.2 2.7", "M14.4 14.4A3.4 3.4 0 0 1 9.6 9.6", "M6.1 9.1A12.4 12.4 0 0 0 3.5 12s3.1 5 8.5 5c.8 0 1.5-.1 2.2-.3"],
    trash: ["M5 7h14", "M9 7V4.5h6V7", "M7 7l.8 12h8.4L17 7", "M10 10.5v5M14 10.5v5"],
  };

  for (const pathData of paths[name] ?? paths.idle) {
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", pathData);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "1.8");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    svg.append(path);
  }
  return svg;
}

function switchButton({ checked, disabled, label, focusKey, onToggle }) {
  const button = element("button", "switch-control");
  button.type = "button";
  button.setAttribute("role", "switch");
  button.setAttribute("aria-checked", String(checked));
  button.setAttribute("aria-label", label);
  button.dataset.focusKey = focusKey;
  button.disabled = disabled;

  const thumb = element("span", "switch-thumb");
  thumb.setAttribute("aria-hidden", "true");
  button.append(thumb);
  button.addEventListener("click", () => onToggle?.(!checked));
  return button;
}

function textButton(text, className, options = {}) {
  const button = element("button", className);
  button.type = options.type ?? "button";
  button.disabled = Boolean(options.disabled);
  if (options.label) {
    button.setAttribute("aria-label", options.label);
  }
  if (options.pressed !== undefined) {
    button.setAttribute("aria-pressed", String(options.pressed));
  }
  if (options.focusKey) {
    button.dataset.focusKey = options.focusKey;
  }
  if (options.title) {
    button.title = options.title;
  }
  if (options.onClick) {
    button.addEventListener("click", options.onClick);
  }
  if (options.icon) {
    button.append(svgIcon(options.icon, "button-icon"), element("span", "button-label", text));
  } else {
    button.textContent = text;
  }
  return button;
}

function iconButton(icon, className, options) {
  const button = textButton("", `${className} icon-button`, options);
  button.replaceChildren(svgIcon(icon, "button-icon"));
  return button;
}

function themePicker(model, actions) {
  const label = element("label", "theme-control");
  const labelText = element("span", "theme-label", "主题");
  const select = element("select", "theme-select");
  select.setAttribute("aria-label", "外观主题");
  select.dataset.focusKey = "theme-select";
  select.disabled = Boolean(model.busy);

  for (const [value, text] of [
    ["system", "跟随系统"],
    ["light", "浅色"],
    ["dark", "暗色"],
  ]) {
    const option = element("option", "", text);
    option.value = value;
    select.append(option);
  }
  select.value = model.themePreference ?? "system";
  select.addEventListener("change", () => actions.onThemeChange?.(select.value));
  label.append(labelText, select);
  return label;
}

function brandLockup(model, actions) {
  const lockup = element("div", "brand-lockup");
  const identity = element("div", "brand-identity");
  const icon = element("img", "brand-icon");
  icon.src = "/icons/icon-32.png";
  icon.alt = "";
  icon.width = 32;
  icon.height = 32;
  identity.append(icon, element("h1", "brand-title", "SiteHeaders"));
  lockup.append(identity, themePicker(model, actions));
  return lockup;
}

function renderHeader(model, actions) {
  const header = element("header", "popup-header");
  header.append(brandLockup(model, actions));

  const globalSection = element("div", "global-switch");
  const stateLabel = element(
    "span",
    "global-state",
    model.globalEnabled ? "已启用" : "已停用",
  );
  globalSection.append(
    stateLabel,
    switchButton({
      checked: model.globalEnabled,
      disabled: model.busy || model.lockMainControls || !model.canToggle,
      label: model.globalEnabled ? "停用 SiteHeaders" : "启用 SiteHeaders",
      focusKey: "global-toggle",
      onToggle: (enabled) => actions.onToggle?.({ kind: "global", enabled }),
    }),
  );
  header.append(globalSection);
  return header;
}

function renderCurrentSite(model) {
  const section = element("section", "current-site");
  section.setAttribute("aria-labelledby", "current-site-title");
  section.append(svgIcon("globe", "section-icon"));

  const copy = element("div", "current-site-copy");
  const label = element("span", "section-label", "当前网站");
  const title = element("h2", "current-hostname", model.site.hostname);
  title.id = "current-site-title";
  title.title = model.site.hostname;

  const status = element("div", "current-match");
  status.dataset.tone = model.currentSiteStatus.tone;
  status.append(
    svgIcon(model.currentSiteStatus.tone === "passed" ? "check" : "idle", "match-icon"),
    element("span", "current-match-text", model.currentSiteStatus.text),
  );
  copy.append(label, title, status);
  section.append(copy);
  return section;
}

function renderProfiles(model, actions) {
  const section = element("section", "profiles-section");
  section.setAttribute("aria-labelledby", "profiles-title");
  const heading = element("div", "section-heading");
  const title = element("h2", "section-title", "配置");
  title.id = "profiles-title";
  const headingActions = element("div", "section-heading-actions");
  headingActions.append(
    element("span", "profile-count", `${model.profiles.length} 个`),
    textButton("新建配置", "secondary-action", {
      icon: "plus",
      disabled: model.busy || !model.canEdit,
      focusKey: "profile-create",
      onClick: () => actions.onCreate?.(),
    }),
  );
  heading.append(title, headingActions);
  section.append(heading);

  if (model.profiles.length === 0) {
    const empty = element("div", "empty-state");
    empty.append(
      svgIcon("document", "empty-icon"),
      element("p", "empty-title", "还没有网站配置"),
      element("p", "empty-description", "新建配置，为明确授权的 HTTPS 网站添加请求头。"),
    );
    section.append(empty);
    return section;
  }

  const list = element("ul", "profile-list");
  list.setAttribute("aria-label", "网站配置");
  for (const profile of model.profiles) {
    const item = element("li", "profile-row");
    item.dataset.enabled = String(profile.enabled);
    item.dataset.effective = String(profile.effective);

    const marker = element("span", "profile-marker");
    marker.setAttribute("aria-hidden", "true");
    item.append(marker, svgIcon("document", "profile-icon"));

    const copy = element("div", "profile-copy");
    const name = element("h3", "profile-name", profile.name);
    name.title = profile.name;
    const pattern = element("p", "profile-pattern", profile.pattern);
    pattern.title = profile.pattern;
    const status = element("p", "profile-status", profile.statusText);
    if (profile.issues.length > 0) {
      status.dataset.tone = "warning";
    }
    copy.append(name, pattern, status);
    item.append(copy);

    const controls = element("div", "profile-controls");
    controls.append(
      iconButton("edit", "profile-edit", {
        disabled: model.busy || !model.canEdit,
        label: `编辑配置 ${profile.name}`,
        title: `编辑配置 ${profile.name}`,
        focusKey: `profile-edit-${profile.id}`,
        onClick: () => actions.onEdit?.(profile.id),
      }),
      switchButton({
        checked: profile.enabled,
        disabled: model.busy || !model.canToggle,
        label: `${profile.enabled ? "停用" : "启用"}配置 ${profile.name}`,
        focusKey: `profile-toggle-${profile.id}`,
        onToggle: (enabled) =>
          actions.onToggle?.({ kind: "profile", profileId: profile.id, enabled }),
      }),
    );
    item.append(controls);
    list.append(item);
  }
  section.append(list);
  return section;
}

function errorFor(session, fieldKey) {
  return session.fieldErrors?.[fieldKey] ?? null;
}

function setDescription(input, ids) {
  const description = ids.filter(Boolean).join(" ");
  if (description) {
    input.setAttribute("aria-describedby", description);
  } else {
    input.removeAttribute("aria-describedby");
  }
}

function renderFieldError(message, id) {
  if (!message) {
    return null;
  }
  const error = element("p", "field-error", message);
  error.id = id;
  return error;
}

function renderTextField({
  id,
  label,
  value,
  type = "text",
  disabled,
  focusKey,
  helper,
  error,
  autocomplete,
  onInput,
  onValidate,
}) {
  const field = element("div", "editor-field");
  const labelNode = element("label", "editor-label", label);
  labelNode.htmlFor = id;
  const input = element("input", "editor-input");
  input.id = id;
  input.type = type;
  input.value = value;
  input.disabled = disabled;
  input.dataset.focusKey = focusKey;
  if (autocomplete) {
    input.autocomplete = autocomplete;
  }
  const helperId = helper ? `${id}-helper` : null;
  const errorId = error ? `${id}-error` : null;
  setDescription(input, [helperId, errorId]);
  input.setAttribute("aria-invalid", String(Boolean(error)));
  input.addEventListener("input", () => {
    onInput?.(input.value);
    if (errorId) {
      input.setAttribute("aria-invalid", "false");
      field.querySelector(`#${CSS.escape(errorId)}`)?.remove();
      setDescription(input, [helperId]);
    }
    input.closest("form")?.querySelector(".editor-notice")?.remove();
  });
  input.addEventListener("change", () => onValidate?.());
  field.append(labelNode, input);
  if (helper) {
    const helperNode = element("p", "field-helper", helper);
    helperNode.id = helperId;
    field.append(helperNode);
  }
  const errorNode = renderFieldError(error, errorId);
  if (errorNode) {
    field.append(errorNode);
  }
  return { field, input };
}

function renderHeaderEditor(session, header, index, model, actions) {
  const row = element("fieldset", "header-editor-row");
  row.disabled = Boolean(model.busy);
  const legend = element("legend", "header-editor-legend", `请求头 ${index + 1}`);
  row.append(legend);

  const nameKey = `header:${header.id}:name`;
  const nameField = renderTextField({
    id: `header-name-${index}`,
    label: "名称",
    value: header.name,
    disabled: model.busy,
    focusKey: nameKey,
    error: errorFor(session, nameKey),
    autocomplete: "off",
    onInput: (value) =>
      actions.onEditorAction?.({
        kind: "set_header_field",
        headerId: header.id,
        field: "name",
        value,
      }, false),
    onValidate: actions.onValidate,
  });
  row.append(nameField.field);

  const valueKey = `header:${header.id}:value`;
  const valueField = renderTextField({
    id: `header-value-${index}`,
    label: "值",
    value: header.value,
    type: session.revealedHeaderIds.includes(header.id) ? "text" : "password",
    disabled: model.busy,
    focusKey: valueKey,
    error: errorFor(session, valueKey),
    autocomplete: "off",
    onInput: (value) =>
      actions.onEditorAction?.({
        kind: "set_header_field",
        headerId: header.id,
        field: "value",
        value,
      }, false),
    onValidate: actions.onValidate,
  });
  const valueControl = element("div", "secret-value-control");
  valueControl.append(
    valueField.field,
    iconButton(
      session.revealedHeaderIds.includes(header.id) ? "eye-off" : "eye",
      "secret-reveal",
      {
        disabled: model.busy,
        label: `${session.revealedHeaderIds.includes(header.id) ? "隐藏" : "显示"}请求头 ${index + 1} 的值`,
        title: `${session.revealedHeaderIds.includes(header.id) ? "隐藏" : "显示"}请求头 ${index + 1} 的值`,
        pressed: session.revealedHeaderIds.includes(header.id),
        focusKey: `header:${header.id}:reveal`,
        onClick: () =>
          actions.onEditorAction?.({
            kind: "set_header_revealed",
            headerId: header.id,
            revealed: !session.revealedHeaderIds.includes(header.id),
          }),
      },
    ),
  );
  row.append(valueControl);

  const controls = element("div", "header-editor-controls");
  controls.append(
    element("span", "header-enabled-label", header.enabled ? "已启用" : "已停用"),
    switchButton({
      checked: header.enabled,
      disabled: model.busy,
      label: `${header.enabled ? "停用" : "启用"}请求头 ${index + 1}`,
      focusKey: `header:${header.id}:enabled`,
      onToggle: (enabled) =>
        actions.onEditorAction?.({
          kind: "set_header_enabled",
          headerId: header.id,
          enabled,
        }),
    }),
    iconButton("trash", "danger-text-action", {
      disabled: model.busy || session.draft.headers.length === 1,
      label: `删除请求头 ${index + 1}`,
      title: `删除请求头 ${index + 1}`,
      focusKey: `header:${header.id}:remove`,
      onClick: () =>
        actions.onEditorAction?.({ kind: "remove_header", headerId: header.id }),
    }),
  );
  row.append(controls);
  return row;
}

function updateEditorWarnings(region, warnings) {
  region.replaceChildren();
  region.hidden = !warnings?.length;
  if (!warnings?.length) {
    return;
  }
  region.append(element("p", "editor-warning-title", "可能存在同名覆盖"));
  const list = element("ul", "editor-warning-list");
  for (const warning of warnings) {
    list.append(
      element(
        "li",
        null,
        `请求头 ${warning.headerName} 与配置 ${warning.profileName} 的匹配范围重叠，将按规则优先级决定。`,
      ),
    );
  }
  region.append(list);
}

function renderEditorWarnings(session) {
  const region = element("div", "editor-warnings");
  region.setAttribute("role", "status");
  region.setAttribute("aria-live", "polite");
  updateEditorWarnings(region, session.warnings);
  return region;
}

function renderProfileEditor(model, session, actions) {
  const section = element("section", "profile-editor-section");
  section.setAttribute("aria-labelledby", "profile-editor-title");
  const heading = element("div", "editor-heading");
  const title = element(
    "h2",
    "section-title",
    session.mode === "create" ? "新建配置" : "编辑配置",
  );
  title.id = "profile-editor-title";
  heading.append(title, element("p", "editor-security-note", "请求头值以明文保存在本机，界面默认遮挡。"));
  section.append(heading);

  const form = element("form", "profile-editor-form");
  form.noValidate = true;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    actions.onSave?.();
  });
  let warningsRegion;
  const validateWithoutRerender = () => {
    const warnings = actions.onValidate?.() ?? [];
    if (warningsRegion) {
      updateEditorWarnings(warningsRegion, warnings);
    }
  };

  const nameField = renderTextField({
    id: "profile-name",
    label: "配置名称",
    value: session.draft.name,
    disabled: model.busy,
    focusKey: "profile.name",
    error: errorFor(session, "profile.name"),
    autocomplete: "off",
    onInput: (value) =>
      actions.onEditorAction?.({ kind: "set_profile_field", field: "name", value }, false),
    onValidate: validateWithoutRerender,
  });
  form.append(nameField.field);

  const patternField = renderTextField({
    id: "profile-pattern",
    label: "HTTPS 匹配规则",
    value: session.draft.pattern,
    disabled: model.busy,
    focusKey: "profile.pattern",
    helper: "示例：example.com/private/*；只匹配目标 HTTPS 请求。",
    error: errorFor(session, "profile.pattern"),
    autocomplete: "off",
    onInput: (value) =>
      actions.onEditorAction?.({ kind: "set_profile_field", field: "pattern", value }, false),
    onValidate: validateWithoutRerender,
  });
  form.append(patternField.field);

  const headersHeading = element("div", "headers-editor-heading");
  headersHeading.append(
    element("h3", "headers-editor-title", "请求头"),
    textButton("添加请求头", "secondary-action", {
      icon: "plus",
      disabled: model.busy,
      focusKey: "header-add",
      onClick: () => actions.onEditorAction?.({ kind: "add_header" }),
    }),
  );
  form.append(headersHeading);
  for (const [index, header] of session.draft.headers.entries()) {
    form.append(
      renderHeaderEditor(session, header, index, model, {
        ...actions,
        onValidate: validateWithoutRerender,
      }),
    );
  }

  const headersError = renderFieldError(
    errorFor(session, "profile.headers"),
    "profile-headers-error",
  );
  if (headersError) {
    form.append(headersError);
  }
  const formError = renderFieldError(errorFor(session, "profile.form"), "profile-form-error");
  if (formError) {
    form.append(formError);
  }
  warningsRegion = renderEditorWarnings(session);
  form.append(warningsRegion);
  if (session.notice) {
    const notice = element("p", "editor-notice", session.notice.message);
    notice.dataset.tone = session.notice.tone;
    notice.setAttribute("role", session.notice.tone === "failed" ? "alert" : "status");
    form.append(notice);
  }

  const formActions = element("div", "editor-actions");
  formActions.append(
    textButton("取消", "secondary-action editor-cancel", {
      disabled: model.busy,
      focusKey: "editor-cancel",
      onClick: () => actions.onCancel?.(),
    }),
    textButton(model.busy ? "正在保存…" : "保存配置", "primary-action", {
      type: "submit",
      disabled: model.busy,
      focusKey: "editor-save",
    }),
  );
  form.append(formActions);
  section.append(form);
  return section;
}

function renderRulesStatus(model) {
  const footer = element("footer", "rules-status");
  footer.dataset.tone = model.rulesStatus.tone;
  footer.setAttribute("aria-live", "polite");

  const iconName = {
    passed: "check",
    warning: "warning",
    failed: "failed",
    paused: "paused",
    idle: "idle",
  }[model.rulesStatus.tone];
  footer.append(svgIcon(iconName, "rules-status-icon"));

  const copy = element("div", "rules-status-copy");
  copy.append(
    element("h2", "rules-status-title", model.rulesStatus.title),
    element("p", "rules-status-description", model.rulesStatus.description),
  );
  footer.append(copy);

  if (model.operationNotice) {
    const notice = element("p", "operation-notice", model.operationNotice.message);
    notice.dataset.tone = model.operationNotice.tone;
    footer.append(notice);
  }

  return footer;
}

export function renderPopupMain(root, model, actions = {}) {
  if (!(root instanceof HTMLElement)) {
    throw new TypeError("弹窗根节点不可用");
  }

  const focusKey = model.restoreFocusKey ?? document.activeElement?.dataset?.focusKey;
  root.dataset.view = "main";
  root.setAttribute("aria-busy", String(Boolean(model.busy)));
  root.replaceChildren(
    renderHeader(model, actions),
    renderCurrentSite(model),
    renderProfiles(model, actions),
    renderRulesStatus(model),
  );

  if (focusKey) {
    root.querySelector(`[data-focus-key="${CSS.escape(focusKey)}"]`)?.focus();
  }
}

export function renderPopupEditor(root, model, session, actions = {}) {
  if (!(root instanceof HTMLElement)) {
    throw new TypeError("弹窗根节点不可用");
  }
  if (!session?.draft) {
    throw new TypeError("配置编辑会话不可用");
  }

  const focusKey = model.restoreFocusKey ?? document.activeElement?.dataset?.focusKey;
  const editorModel = { ...model, lockMainControls: true };
  root.dataset.view = "editor";
  root.setAttribute("aria-busy", String(Boolean(model.busy)));
  root.replaceChildren(
    renderHeader(editorModel, actions),
    renderCurrentSite(editorModel),
    renderProfileEditor(editorModel, session, actions),
    renderRulesStatus(editorModel),
  );

  if (focusKey) {
    root.querySelector(`[data-focus-key="${CSS.escape(focusKey)}"]`)?.focus();
  }
}
