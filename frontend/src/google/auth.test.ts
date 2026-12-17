import { GoogleDriveClient } from "../storage/googleDrive";
import { memoryStorage } from "../test/harness";
import { DRIVE_SCOPE, GIS_SRC, GoogleAuth, TOKEN_KEY, loadScript } from "./auth";

function tokenStore(initial: Record<string, string> = {}) {
  const s = memoryStorage(initial);
  return { ...s, removeItem: (k: string) => void s.data.delete(k) };
}

/** Resolves every script tag the module appends, as if it loaded. */
function autoloadScripts(fail = false) {
  const observer = new MutationObserver((records) => {
    for (const r of records)
      r.addedNodes.forEach((n) => {
        if (n instanceof HTMLScriptElement) setTimeout(() => (fail ? n.onerror?.(new Event("error")) : n.onload?.(new Event("load"))));
      });
  });
  observer.observe(document.head, { childList: true });
  return observer;
}

function fakeGoogle(response: { access_token?: string; error?: string; errorType?: string }) {
  const revoke = vi.fn();
  const requests: (string | undefined)[] = [];
  let cfg: { callback: (r: object) => void; error_callback?: (e: { type: string }) => void; scope: string } | null = null;
  const pickerCallbacks: ((d: object) => void)[] = [];
  const builder = {
    addView: () => builder,
    setOAuthToken: () => builder,
    setDeveloperKey: () => builder,
    setAppId: () => builder,
    setCallback: (cb: (d: object) => void) => (pickerCallbacks.push(cb), builder),
    build: () => ({ setVisible: () => {} }),
  };
  const win = {
    google: {
      accounts: {
        oauth2: {
          initTokenClient: (c: typeof cfg) => {
            cfg = c;
            return {
              requestAccessToken: (o?: { prompt?: string }) => {
                requests.push(o?.prompt);
                if (response.errorType) cfg?.error_callback?.({ type: response.errorType });
                else cfg?.callback(response);
              },
            };
          },
          revoke,
        },
      },
      picker: {
        PickerBuilder: function () {
          return builder;
        },
        DocsView: function () {
          return { setMimeTypes: () => {}, setIncludeFolders: () => {} };
        },
        ViewId: { DOCS: "docs" },
        Action: { PICKED: "picked", CANCEL: "cancel" },
      },
    },
    gapi: { load: (_: string, cb: () => void) => cb() },
  };
  return { win: win as unknown as Window, revoke, requests, pickerCallbacks, scope: () => cfg?.scope };
}

describe("loadScript", () => {
  it("loads a script once and retries after a failure", async () => {
    let obs = autoloadScripts(true);
    await expect(loadScript("https://x.test/fail.js")).rejects.toThrow(/could not load/);
    obs.disconnect();
    obs = autoloadScripts();
    await loadScript("https://x.test/fail.js");
    await loadScript("https://x.test/fail.js");
    expect(document.head.querySelectorAll('script[src="https://x.test/fail.js"]')).toHaveLength(2);
    obs.disconnect();
  });
});

describe("GoogleAuth", () => {
  let obs: MutationObserver;
  beforeEach(() => (obs = autoloadScripts()));
  afterEach(() => obs.disconnect());

  it("asks for the drive.file scope and returns a Drive client", async () => {
    const g = fakeGoogle({ access_token: "tok" });
    const auth = new GoogleAuth("client", "key", "app", g.win);
    expect(await auth.signIn()).toBeInstanceOf(GoogleDriveClient);
    expect(g.scope()).toBe(DRIVE_SCOPE);
    expect(document.head.querySelector(`script[src="${GIS_SRC}"]`)).not.toBeNull();
    auth.signOut();
    expect(g.revoke).toHaveBeenCalledWith("tok");
  });

  it("keeps the token across a reload until it expires, and forgets it on sign-out", async () => {
    const store = tokenStore();
    const g = fakeGoogle({ access_token: "tok" });
    await new GoogleAuth("c", "k", "a", g.win, store).signIn();
    const reloaded = new GoogleAuth("c", "k", "a", g.win, store);
    expect(reloaded.resume()).toBeInstanceOf(GoogleDriveClient);
    expect(g.requests).toHaveLength(1);
    reloaded.signOut();
    expect(g.revoke).toHaveBeenCalledWith("tok");
    expect(store.data.has(TOKEN_KEY)).toBe(false);
    expect(new GoogleAuth("c", "k", "a", g.win, store).resume()).toBeNull();
  });

  it("drops an expired or corrupt saved token", () => {
    const expired = tokenStore({ [TOKEN_KEY]: JSON.stringify({ value: "old", expires: Date.now() - 1 }) });
    expect(new GoogleAuth("c", "k", "a", {} as Window, expired).resume()).toBeNull();
    expect(expired.data.has(TOKEN_KEY)).toBe(false);
    expect(new GoogleAuth("c", "k", "a", {} as Window, tokenStore({ [TOKEN_KEY]: "{" })).resume()).toBeNull();
  });

  it("reports refusals and cancelled pop-ups", async () => {
    await expect(new GoogleAuth("c", "k", "a", fakeGoogle({ error: "access_denied" }).win).signIn()).rejects.toThrow("access_denied");
    await expect(new GoogleAuth("c", "k", "a", fakeGoogle({ errorType: "popup_closed" }).win).signIn()).rejects.toThrow("sign-in was cancelled");
    await expect(new GoogleAuth("c", "k", "a", fakeGoogle({ errorType: "unknown" }).win).signIn()).rejects.toThrow("sign-in failed: unknown");
    await expect(new GoogleAuth("c", "k", "a", {} as Window).signIn()).rejects.toThrow(/did not load/);
  });

  it("picks a file with the Picker, or nothing on cancel", async () => {
    const g = fakeGoogle({ access_token: "tok" });
    const auth = new GoogleAuth("c", "k", "a", g.win);
    await auth.signIn();
    const picked = auth.pickMapFile();
    await vi.waitFor(() => expect(g.pickerCallbacks).toHaveLength(1));
    g.pickerCallbacks[0]({ action: "picked", docs: [{ id: "file1" }] });
    expect(await picked).toBe("file1");
    const cancelled = auth.pickMapFile();
    await vi.waitFor(() => expect(g.pickerCallbacks).toHaveLength(2));
    g.pickerCallbacks[1]({ action: "cancel" });
    expect(await cancelled).toBeNull();
    // a cached token is reused: one request for sign-in only
    expect(g.requests).toEqual([""]);
  });
});
