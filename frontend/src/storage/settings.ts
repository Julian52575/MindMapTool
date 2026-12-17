export type ThemeSetting = "light" | "dark" | "system";
export type ExportFormat = "png" | "svg";

export interface Settings {
  theme: ThemeSetting;
  language: "en";
  /** D16: 1 to 60 minutes. */
  autosaveMinutes: number;
  exportFormat: ExportFormat;
  aiTool: string;
  /** Height of the Mind mapping toolbar in pixels; null = full height. */
  toolbarHeight: number | null;
  /** Width of the node panel in pixels; null = the default width. */
  panelWidth: number | null;
  panelHeight: number | null;
  /** Height of the node note editor in pixels; null = its default height. */
  noteHeight: number | null;
  /** The canvas frames the selected node and its parent by itself. */
  focusMode: boolean;
  openTabs: string[];
  activeTab: string | null;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: "system",
  language: "en",
  autosaveMinutes: 1,
  exportFormat: "png",
  aiTool: "claude",
  toolbarHeight: null,
  panelWidth: null,
  panelHeight: null,
  noteHeight: null,
  focusMode: false,
  openTabs: [],
  activeTab: null,
};

const KEY = "mindmaptool.settings";

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Settings from storage; anything missing or malformed falls back to the default. */
export function loadSettings(storage: Pick<Storage, "getItem"> = localStorage): Settings {
  let raw: unknown;
  try {
    raw = JSON.parse(storage.getItem(KEY) ?? "{}");
  } catch {
    raw = {};
  }
  const s = isObject(raw) ? raw : {};
  const d = DEFAULT_SETTINGS;
  const minutes = typeof s.autosaveMinutes === "number" ? Math.round(s.autosaveMinutes) : d.autosaveMinutes;
  const tabs = Array.isArray(s.openTabs) ? s.openTabs.filter((t): t is string => typeof t === "string") : d.openTabs;
  return {
    theme: s.theme === "light" || s.theme === "dark" || s.theme === "system" ? s.theme : d.theme,
    language: "en",
    autosaveMinutes: Math.min(60, Math.max(1, minutes)),
    exportFormat: s.exportFormat === "svg" ? "svg" : "png",
    aiTool: typeof s.aiTool === "string" ? s.aiTool : d.aiTool,
    toolbarHeight: typeof s.toolbarHeight === "number" && s.toolbarHeight >= 0 ? Math.round(s.toolbarHeight) : null,
    panelWidth: typeof s.panelWidth === "number" && s.panelWidth >= 0 ? Math.round(s.panelWidth) : null,
    panelHeight: typeof s.panelHeight === "number" && s.panelHeight >= 0 ? Math.round(s.panelHeight) : null,
    noteHeight: typeof s.noteHeight === "number" && s.noteHeight > 0 ? Math.round(s.noteHeight) : null,
    focusMode: s.focusMode === true,
    openTabs: [...new Set(tabs)],
    activeTab: typeof s.activeTab === "string" && tabs.includes(s.activeTab) ? s.activeTab : (tabs[0] ?? null),
  };
}

export function saveSettings(settings: Settings, storage: Pick<Storage, "setItem"> = localStorage): void {
  storage.setItem(KEY, JSON.stringify(settings));
}
