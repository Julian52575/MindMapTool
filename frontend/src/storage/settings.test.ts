import { DEFAULT_SETTINGS, loadSettings, saveSettings } from "./settings";

function storage(value: string | null) {
  return { getItem: () => value };
}

describe("settings", () => {
  it("falls back to defaults on missing or broken data", () => {
    expect(loadSettings(storage(null))).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(storage("{oops"))).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(storage("[1]"))).toEqual(DEFAULT_SETTINGS);
  });

  it("clamps the autosave delay to 1–60 minutes", () => {
    expect(loadSettings(storage('{"autosaveMinutes": 600}')).autosaveMinutes).toBe(60);
    expect(loadSettings(storage('{"autosaveMinutes": 0}')).autosaveMinutes).toBe(1);
  });

  it("keeps valid values and drops malformed ones", () => {
    const s = loadSettings(
      storage(
        JSON.stringify({
          theme: "dark",
          exportFormat: "svg",
          aiTool: "gemini",
          toolbarHeight: 12.4,
          openTabs: ["A", "B", "A", 3],
          activeTab: "B",
        }),
      ),
    );
    expect(s).toMatchObject({ theme: "dark", exportFormat: "svg", aiTool: "gemini", toolbarHeight: 12, openTabs: ["A", "B"], activeTab: "B" });
    expect(loadSettings(storage('{"toolbarHeight": -3}')).toolbarHeight).toBeNull();
    expect(loadSettings(storage('{"noteHeight": 240.6, "focusMode": true}'))).toMatchObject({ noteHeight: 241, focusMode: true });
    expect(loadSettings(storage('{"noteHeight": 0, "focusMode": "yes"}'))).toMatchObject({ noteHeight: null, focusMode: false });
    expect(loadSettings(storage('{"openTabs":["A"],"activeTab":"Z","theme":"neon"}'))).toMatchObject({ activeTab: "A", theme: "system" });
  });

  it("round-trips through storage", () => {
    let saved = "";
    saveSettings({ ...DEFAULT_SETTINGS, theme: "light" }, { setItem: (_k, v) => (saved = v) });
    expect(loadSettings(storage(saved)).theme).toBe("light");
  });
});
