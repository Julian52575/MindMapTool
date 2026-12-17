import type { DriveClient } from "../storage/drive";
import { GoogleDriveClient } from "../storage/googleDrive";

export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
export const GIS_SRC = "https://accounts.google.com/gsi/client";
export const GAPI_SRC = "https://apis.google.com/js/api.js";

/** Signs in, hands out a Drive client and picks files; swapped for a fake in tests. */
export interface AuthProvider {
  signIn(): Promise<DriveClient>;
  /** Restores the connection saved by an earlier sign-in in this tab, while its token is valid (D84). */
  resume(): DriveClient | null;
  signOut(): void;
  /** Opens the Google Picker for a map.json made elsewhere (D5); resolves to its file id. */
  pickMapFile(): Promise<string | null>;
}

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
}

interface TokenClient {
  requestAccessToken(opts?: { prompt?: string }): void;
}

interface GoogleGlobal {
  accounts: {
    oauth2: {
      initTokenClient(cfg: { client_id: string; scope: string; callback: (r: TokenResponse) => void; error_callback?: (e: { type: string }) => void }): TokenClient;
      revoke(token: string, done?: () => void): void;
    };
  };
  picker?: PickerNamespace;
}

interface PickerNamespace {
  PickerBuilder: new () => PickerBuilder;
  DocsView: new (viewId?: string) => { setMimeTypes(t: string): unknown; setIncludeFolders(b: boolean): unknown };
  ViewId: { DOCS: string };
  Action: { PICKED: string; CANCEL: string };
}

interface PickerBuilder {
  addView(v: unknown): PickerBuilder;
  setOAuthToken(t: string): PickerBuilder;
  setDeveloperKey(k: string): PickerBuilder;
  setAppId(id: string): PickerBuilder;
  setCallback(cb: (d: { action: string; docs?: { id: string }[] }) => void): PickerBuilder;
  build(): { setVisible(v: boolean): void };
}

type GoogleWindow = Window & { google?: GoogleGlobal; gapi?: { load(name: string, cb: () => void): void } };

type TokenStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type Token = { value: string; expires: number };
export const TOKEN_KEY = "mindmaptool.driveToken";

const loading = new Map<string, Promise<void>>();

export function loadScript(src: string, doc: Document = document): Promise<void> {
  let p = loading.get(src);
  if (!p) {
    p = new Promise<void>((resolve, reject) => {
      const s = doc.createElement("script");
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => {
        loading.delete(src);
        reject(new Error(`could not load ${src}`));
      };
      doc.head.append(s);
    });
    loading.set(src, p);
  }
  return p;
}

/** Google Identity Services token flow, in the browser only (D20). */
export class GoogleAuth implements AuthProvider {
  private client: TokenClient | null = null;
  private token: Token | null = null;
  private pending: { resolve: (t: string) => void; reject: (e: Error) => void } | null = null;

  constructor(
    private readonly clientId: string,
    private readonly apiKey: string,
    private readonly appId: string,
    private readonly win: GoogleWindow = window,
    private readonly store: TokenStore = sessionStorage,
  ) {}

  private setToken(token: Token | null): void {
    this.token = token;
    if (token) this.store.setItem(TOKEN_KEY, JSON.stringify(token));
    else this.store.removeItem(TOKEN_KEY);
  }

  private drive(): DriveClient {
    return new GoogleDriveClient((refresh) => this.accessToken(refresh));
  }

  private async tokenClient(): Promise<TokenClient> {
    if (this.client) return this.client;
    await loadScript(GIS_SRC);
    const google = this.win.google;
    if (!google) throw new Error("Google Identity Services did not load");
    this.client = google.accounts.oauth2.initTokenClient({
      client_id: this.clientId,
      scope: DRIVE_SCOPE,
      callback: (r) => {
        const p = this.pending;
        this.pending = null;
        if (r.error || !r.access_token) p?.reject(new Error(r.error ?? "no access token"));
        else {
          this.setToken({ value: r.access_token, expires: Date.now() + ((r.expires_in ?? 3600) - 60) * 1000 });
          p?.resolve(r.access_token);
        }
      },
      error_callback: (e) => {
        const p = this.pending;
        this.pending = null;
        p?.reject(new Error(e.type === "popup_closed" ? "sign-in was cancelled" : `sign-in failed: ${e.type}`));
      },
    });
    return this.client;
  }

  private async accessToken(refresh: boolean): Promise<string> {
    if (!refresh && this.token && this.token.expires > Date.now()) return this.token.value;
    const client = await this.tokenClient();
    return new Promise<string>((resolve, reject) => {
      this.pending = { resolve, reject };
      client.requestAccessToken({ prompt: "" });
    });
  }

  async signIn(): Promise<DriveClient> {
    await this.accessToken(true);
    return this.drive();
  }

  resume(): DriveClient | null {
    let saved: Partial<Token> | null = null;
    try {
      saved = JSON.parse(this.store.getItem(TOKEN_KEY) ?? "null") as Partial<Token> | null;
    } catch {
      saved = null;
    }
    if (typeof saved?.value !== "string" || typeof saved.expires !== "number" || saved.expires <= Date.now()) {
      this.setToken(null);
      return null;
    }
    this.token = { value: saved.value, expires: saved.expires };
    return this.drive();
  }

  signOut(): void {
    if (this.token) this.win.google?.accounts.oauth2.revoke(this.token.value);
    this.setToken(null);
  }

  async pickMapFile(): Promise<string | null> {
    const token = await this.accessToken(false);
    await loadScript(GAPI_SRC);
    await new Promise<void>((resolve) => this.win.gapi?.load("picker", resolve));
    const picker = this.win.google?.picker;
    if (!picker) throw new Error("the Google Picker did not load");
    const view = new picker.DocsView(picker.ViewId.DOCS);
    view.setMimeTypes("application/json");
    return new Promise((resolve) => {
      new picker.PickerBuilder()
        .addView(view)
        .setOAuthToken(token)
        .setDeveloperKey(this.apiKey)
        .setAppId(this.appId)
        .setCallback((d) => {
          if (d.action === picker.Action.PICKED) resolve(d.docs?.[0]?.id ?? null);
          else if (d.action === picker.Action.CANCEL) resolve(null);
        })
        .build()
        .setVisible(true);
    });
  }
}
