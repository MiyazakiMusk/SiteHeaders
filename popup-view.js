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

function renderHeader(model, actions) {
  const header = element("header", "popup-header");
  const title = element("h1", "brand-title", "SiteHeaders");
  header.append(title);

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
      disabled: model.busy || !model.canToggle,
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
  heading.append(title, element("span", "profile-count", `${model.profiles.length} 个`));
  section.append(heading);

  if (model.profiles.length === 0) {
    const empty = element("div", "empty-state");
    empty.append(
      svgIcon("document", "empty-icon"),
      element("p", "empty-title", "还没有网站配置"),
      element("p", "empty-description", "后续可在此创建并管理 HTTPS 请求头规则。"),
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

    item.append(
      switchButton({
        checked: profile.enabled,
        disabled: model.busy || !model.canToggle,
        label: `${profile.enabled ? "停用" : "启用"}配置 ${profile.name}`,
        focusKey: `profile-toggle-${profile.id}`,
        onToggle: (enabled) =>
          actions.onToggle?.({ kind: "profile", profileId: profile.id, enabled }),
      }),
    );
    list.append(item);
  }
  section.append(list);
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
