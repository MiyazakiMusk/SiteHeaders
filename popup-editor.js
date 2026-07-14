import { validateState } from "./storage.js";
import { validateProfileInput } from "./validation.js";

function failure(code, message, details = {}) {
  return {
    ok: false,
    error: {
      code,
      message,
      ...details,
    },
  };
}

function defaultIdFactory(kind) {
  if (typeof globalThis.crypto?.randomUUID !== "function") {
    throw new Error("crypto.randomUUID is unavailable");
  }
  return `${kind}-${globalThis.crypto.randomUUID()}`;
}

function createId(kind, idFactory) {
  let id;
  try {
    id = idFactory(kind);
  } catch (cause) {
    return failure("id_generation_failed", "无法生成编辑项标识", { cause });
  }
  if (typeof id !== "string" || id.trim().length === 0) {
    return failure("id_generation_failed", "生成的编辑项标识无效");
  }
  return { ok: true, id };
}

function cloneProfile(profile) {
  return {
    ...profile,
    headers: profile.headers.map((header) => ({ ...header })),
  };
}

function fieldKeyForError(error, draft) {
  if (error?.path === "profile.name") {
    return "profile.name";
  }
  if (error?.path === "profile.pattern" || error?.path === "pattern") {
    return "profile.pattern";
  }
  if (error?.path === "profile.headers") {
    return "profile.headers";
  }

  const match = /^profile\.headers\[(\d+)]\.(name|value|enabled)$/.exec(error?.path ?? "");
  if (!match) {
    return "profile.form";
  }
  const header = draft.headers[Number(match[1])];
  return header ? `header:${header.id}:${match[2]}` : "profile.headers";
}

function hostSetsOverlap(left, right) {
  if (left.hostname === right.hostname) {
    return true;
  }
  if (left.includeSubdomains && right.hostname.endsWith(`.${left.hostname}`)) {
    return true;
  }
  return right.includeSubdomains && left.hostname.endsWith(`.${right.hostname}`);
}

function patternsOverlap(left, right) {
  return (
    hostSetsOverlap(left, right) &&
    (left.pathPrefix.startsWith(right.pathPrefix) || right.pathPrefix.startsWith(left.pathPrefix))
  );
}

function findConflictWarnings(state, profile, patternInfo, editingProfileId) {
  if (!profile.enabled) {
    return [];
  }

  const activeNames = new Map(
    profile.headers
      .filter((header) => header.enabled)
      .map((header) => [header.name.toLowerCase(), header.name]),
  );
  if (activeNames.size === 0) {
    return [];
  }

  const warnings = [];
  for (const otherProfile of state.profiles) {
    if (otherProfile.id === editingProfileId || !otherProfile.enabled) {
      continue;
    }
    const otherResult = validateProfileInput(otherProfile);
    if (!otherResult.ok || !patternsOverlap(patternInfo, otherResult.patternInfo)) {
      continue;
    }

    const warnedNames = new Set();
    for (const otherHeader of otherResult.profile.headers) {
      const canonicalName = otherHeader.name.toLowerCase();
      if (!otherHeader.enabled || warnedNames.has(canonicalName) || !activeNames.has(canonicalName)) {
        continue;
      }
      warnedNames.add(canonicalName);
      warnings.push({
        code: "overlapping_header_name",
        profileId: otherProfile.id,
        profileName: otherProfile.name,
        headerName: activeNames.get(canonicalName),
      });
    }
  }
  return warnings;
}

function clearFieldFeedback(session, fieldKey) {
  if (!session.fieldErrors?.[fieldKey]) {
    return session.fieldErrors ?? {};
  }
  const fieldErrors = { ...session.fieldErrors };
  delete fieldErrors[fieldKey];
  return fieldErrors;
}

export function createProfileEditorSession(state, options = {}) {
  const stateResult = validateState(state);
  if (!stateResult.ok) {
    return stateResult;
  }

  const idFactory = options.idFactory ?? defaultIdFactory;
  if (typeof options.profileId === "string") {
    const profile = stateResult.state.profiles.find((item) => item.id === options.profileId);
    if (!profile) {
      return failure("profile_not_found", "未找到需要编辑的配置", {
        profileId: options.profileId,
      });
    }
    return {
      ok: true,
      session: {
        mode: "edit",
        profileId: profile.id,
        draft: cloneProfile(profile),
        revealedHeaderIds: [],
        fieldErrors: {},
        warnings: [],
        notice: null,
      },
    };
  }

  const profileId = createId("profile", idFactory);
  if (!profileId.ok) {
    return profileId;
  }
  const headerId = createId("header", idFactory);
  if (!headerId.ok) {
    return headerId;
  }

  return {
    ok: true,
    session: {
      mode: "create",
      profileId: profileId.id,
      draft: {
        id: profileId.id,
        name: "",
        enabled: true,
        pattern: typeof options.suggestedPattern === "string" ? options.suggestedPattern : "",
        updatedAt: 0,
        headers: [
          {
            id: headerId.id,
            name: "",
            value: "",
            enabled: true,
          },
        ],
      },
      revealedHeaderIds: [],
      fieldErrors: {},
      warnings: [],
      notice: null,
    },
  };
}

export function reduceProfileEditorSession(session, action, options = {}) {
  if (!session?.draft || !action || typeof action.kind !== "string") {
    return failure("invalid_editor_action", "编辑操作无效");
  }
  const idFactory = options.idFactory ?? defaultIdFactory;

  if (action.kind === "set_profile_field") {
    if (!["name", "pattern"].includes(action.field) || typeof action.value !== "string") {
      return failure("invalid_editor_action", "配置字段更新无效");
    }
    const fieldKey = `profile.${action.field}`;
    return {
      ok: true,
      session: {
        ...session,
        draft: { ...session.draft, [action.field]: action.value },
        fieldErrors: clearFieldFeedback(session, fieldKey),
        notice: null,
      },
    };
  }

  if (action.kind === "add_header") {
    const headerId = createId("header", idFactory);
    if (!headerId.ok) {
      return headerId;
    }
    return {
      ok: true,
      session: {
        ...session,
        draft: {
          ...session.draft,
          headers: [
            ...session.draft.headers,
            { id: headerId.id, name: "", value: "", enabled: true },
          ],
        },
        fieldErrors: clearFieldFeedback(session, "profile.headers"),
        notice: null,
      },
      focusKey: `header:${headerId.id}:name`,
    };
  }

  const headerIndex = session.draft.headers.findIndex((header) => header.id === action.headerId);
  if (headerIndex === -1) {
    return failure("header_not_found", "未找到需要编辑的请求头", {
      headerId: action.headerId,
    });
  }

  if (action.kind === "remove_header") {
    if (session.draft.headers.length === 1) {
      return failure("last_header_required", "配置至少需要一条请求头");
    }
    const headers = session.draft.headers.filter((header) => header.id !== action.headerId);
    return {
      ok: true,
      session: {
        ...session,
        draft: { ...session.draft, headers },
        revealedHeaderIds: session.revealedHeaderIds.filter((id) => id !== action.headerId),
        fieldErrors: {},
        notice: null,
      },
      focusKey: `header:${headers[Math.min(headerIndex, headers.length - 1)].id}:name`,
    };
  }

  const headers = session.draft.headers.map((header) => {
    if (header.id !== action.headerId) {
      return header;
    }
    if (action.kind === "set_header_field") {
      return { ...header, [action.field]: action.value };
    }
    if (action.kind === "set_header_enabled") {
      return { ...header, enabled: action.enabled };
    }
    return header;
  });

  if (action.kind === "set_header_field") {
    if (!["name", "value"].includes(action.field) || typeof action.value !== "string") {
      return failure("invalid_editor_action", "请求头字段更新无效");
    }
    return {
      ok: true,
      session: {
        ...session,
        draft: { ...session.draft, headers },
        fieldErrors: clearFieldFeedback(session, `header:${action.headerId}:${action.field}`),
        notice: null,
      },
    };
  }

  if (action.kind === "set_header_enabled") {
    if (typeof action.enabled !== "boolean") {
      return failure("invalid_editor_action", "请求头启用状态无效");
    }
    return {
      ok: true,
      session: {
        ...session,
        draft: { ...session.draft, headers },
        notice: null,
      },
    };
  }

  if (action.kind === "set_header_revealed") {
    if (typeof action.revealed !== "boolean") {
      return failure("invalid_editor_action", "请求头显示状态无效");
    }
    const revealed = new Set(session.revealedHeaderIds);
    if (action.revealed) {
      revealed.add(action.headerId);
    } else {
      revealed.delete(action.headerId);
    }
    return {
      ok: true,
      session: {
        ...session,
        revealedHeaderIds: [...revealed],
      },
      focusKey: `header:${action.headerId}:reveal`,
    };
  }

  return failure("invalid_editor_action", "未知的编辑操作");
}

export function validateProfileEditorSession(state, session) {
  const stateResult = validateState(state);
  if (!stateResult.ok) {
    return stateResult;
  }
  if (!session?.draft) {
    return failure("invalid_editor_session", "编辑会话无效");
  }

  const profileResult = validateProfileInput(session.draft);
  if (!profileResult.ok) {
    const fieldKey = fieldKeyForError(profileResult.error, session.draft);
    return {
      ...profileResult,
      fieldKey,
      fieldErrors: { [fieldKey]: profileResult.error.message },
      warnings: [],
    };
  }

  return {
    ok: true,
    profile: profileResult.profile,
    patternInfo: profileResult.patternInfo,
    fieldErrors: {},
    warnings: findConflictWarnings(
      stateResult.state,
      profileResult.profile,
      profileResult.patternInfo,
      session.mode === "edit" ? session.profileId : null,
    ),
  };
}

export function applyProfileEditorSession(state, session, options = {}) {
  const analysis = validateProfileEditorSession(state, session);
  if (!analysis.ok) {
    return analysis;
  }

  const now = options.now ?? Date.now;
  let updatedAt;
  try {
    updatedAt = now();
  } catch (cause) {
    return failure("invalid_updated_at", "无法生成配置更新时间", { cause });
  }
  if (!Number.isSafeInteger(updatedAt) || updatedAt < 0) {
    return failure("invalid_updated_at", "配置更新时间必须是非负安全整数");
  }

  const profile = {
    ...analysis.profile,
    updatedAt,
  };
  let profiles;
  if (session.mode === "edit") {
    const profileIndex = state.profiles.findIndex((item) => item.id === session.profileId);
    if (profileIndex === -1) {
      return failure("profile_not_found", "未找到需要编辑的配置", {
        profileId: session.profileId,
      });
    }
    profiles = [...state.profiles];
    profiles[profileIndex] = profile;
  } else if (session.mode === "create") {
    profiles = [...state.profiles, profile];
  } else {
    return failure("invalid_editor_session", "编辑模式无效");
  }

  const nextState = { ...state, profiles };
  const stateResult = validateState(nextState);
  if (!stateResult.ok) {
    return stateResult;
  }
  return {
    ok: true,
    state: stateResult.state,
    profile,
    warnings: analysis.warnings,
  };
}
