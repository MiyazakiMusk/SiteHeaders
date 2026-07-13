import { renderPopupMain } from "../popup-view.js";

const root = document.querySelector("#fixture-root");
const select = document.querySelector("#fixture-select");

function profile(id, name, pattern, options = {}) {
  return {
    id,
    name,
    pattern,
    enabled: options.enabled ?? true,
    effective: options.effective ?? true,
    issues: options.issues ?? [],
    statusText: options.statusText ?? "已启用",
  };
}

function baseModel(overrides = {}) {
  return {
    hasState: true,
    canToggle: true,
    globalEnabled: true,
    busy: false,
    operationNotice: null,
    site: {
      kind: "https",
      hostname: "private.service.com",
      url: "https://private.service.com/admin",
      suggestedPattern: "private.service.com/*",
      message: "正在检查匹配配置",
    },
    matchingProfileCount: 1,
    currentSiteStatus: { tone: "passed", text: "匹配 1 个启用配置" },
    profiles: [
      profile("private", "Private Service", "private.service.com/*"),
      profile("gateway", "API Gateway", "api.example.com/*", {
        enabled: false,
        effective: false,
        statusText: "已停用",
      }),
    ],
    rulesStatus: {
      tone: "passed",
      title: "规则已生效",
      description: "已恢复 1 个配置的动态规则。",
    },
    ...overrides,
  };
}

const fixtures = {
  multiple: () => baseModel(),
  empty: () =>
    baseModel({
      matchingProfileCount: 0,
      currentSiteStatus: { tone: "muted", text: "当前地址未匹配启用配置" },
      profiles: [],
      rulesStatus: {
        tone: "idle",
        title: "尚未配置规则",
        description: "创建配置后，匹配请求将携带自定义请求头。",
      },
    }),
  paused: () =>
    baseModel({
      globalEnabled: false,
      profiles: [
        profile("private", "Private Service", "private.service.com/*", {
          effective: false,
          statusText: "扩展已暂停",
        }),
      ],
      rulesStatus: {
        tone: "paused",
        title: "扩展已暂停",
        description: "配置仍保留，当前没有动态规则生效。",
      },
    }),
  long: () =>
    baseModel({
      site: {
        kind: "https",
        hostname: "a-very-long-private-service-name.for-a-deep-internal-environment.example.com",
        url: "https://a-very-long-private-service-name.for-a-deep-internal-environment.example.com/",
        suggestedPattern:
          "a-very-long-private-service-name.for-a-deep-internal-environment.example.com/*",
        message: "正在检查匹配配置",
      },
      profiles: Array.from({ length: 7 }, (_, index) =>
        profile(
          `long-${index}`,
          `Very Long Private Service Configuration Name ${index + 1}`,
          `service-${index}.a-very-long-internal-environment.example.com/deep/path/*`,
          index === 2
            ? {
                effective: false,
                issues: ["permission_missing"],
                statusText: "未生效（permission_missing）",
              }
            : {},
        ),
      ),
      rulesStatus: {
        tone: "warning",
        title: "部分配置未生效",
        description: "已恢复其余有效规则；1 个配置需要处理。",
      },
    }),
  unavailable: () =>
    baseModel({
      site: {
        kind: "unavailable",
        hostname: "当前网站",
        url: null,
        suggestedPattern: null,
        message: "无法读取当前页面",
      },
      matchingProfileCount: 0,
      currentSiteStatus: { tone: "muted", text: "无法读取当前页面" },
    }),
  "no-match": () =>
    baseModel({
      matchingProfileCount: 0,
      currentSiteStatus: { tone: "muted", text: "当前地址未匹配启用配置" },
    }),
  failed: () =>
    baseModel({
      canToggle: false,
      rulesStatus: {
        tone: "failed",
        title: "规则状态异常",
        description: "未能恢复动态规则（dnr_update_failed）。本地配置未被覆盖。",
      },
    }),
};

let model;

function render() {
  renderPopupMain(root, model, {
    onToggle(target) {
      if (target.kind === "global") {
        model = {
          ...model,
          globalEnabled: target.enabled,
          profiles: model.profiles.map((item) => ({
            ...item,
            effective: target.enabled && item.enabled && item.issues.length === 0,
            statusText: target.enabled
              ? item.enabled
                ? "已启用"
                : "已停用"
              : item.enabled
                ? "扩展已暂停"
                : "已停用",
          })),
          rulesStatus: target.enabled
            ? {
                tone: "passed",
                title: "规则已生效",
                description: "视觉夹具已切换为启用状态。",
              }
            : {
                tone: "paused",
                title: "扩展已暂停",
                description: "配置仍保留，当前没有动态规则生效。",
              },
        };
      } else {
        model = {
          ...model,
          profiles: model.profiles.map((item) =>
            item.id === target.profileId
              ? {
                  ...item,
                  enabled: target.enabled,
                  effective: model.globalEnabled && target.enabled && item.issues.length === 0,
                  statusText: target.enabled ? "已启用" : "已停用",
                }
              : item,
          ),
        };
      }
      render();
    },
  });
}

function loadFixture(name) {
  model = (fixtures[name] ?? fixtures.multiple)();
  render();
}

select.addEventListener("change", () => loadFixture(select.value));
loadFixture(select.value);
