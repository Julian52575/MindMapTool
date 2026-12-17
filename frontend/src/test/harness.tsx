import { act, render } from "@testing-library/react";
import App from "../App";
import type { AuthProvider } from "../google/auth";
import { emptyTopic } from "../model/tree";
import type { MapNode, MindMap, TopicNode } from "../model/types";
import { memoryCache } from "../storage/cache";
import { FakeDriveClient } from "../storage/drive";
import type { MapRecord } from "../storage/record";
import { createAppStore } from "../state/store";

export function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
}

export class FakeAuth implements AuthProvider {
  drive = new FakeDriveClient();
  fail: Error | null = null;
  picked: string | null = null;
  signedOut = false;
  resumable = false;
  async signIn() {
    if (this.fail) throw this.fail;
    return this.drive;
  }
  resume() {
    return this.resumable ? this.drive : null;
  }
  signOut() {
    this.signedOut = true;
  }
  async pickMapFile() {
    return this.picked;
  }
}

export function topic(id: string, title: string, children: MapNode[] = [], extra: Partial<TopicNode> = {}): TopicNode {
  return { ...emptyTopic(id, title), children, ...extra };
}

export function mindMap(root: TopicNode, extra: Partial<MindMap> = {}): MindMap {
  return { schema: 1, version: 1, updatedAt: "2026-01-01T00:00:00.000Z", name: root.title, language: "en", root, ...extra };
}

export function record(folder: string, map: MindMap, extra: Partial<MapRecord> = {}): MapRecord {
  return { folder, map, images: {}, pendingSync: false, ...extra };
}

export function makeApp(opts: { records?: MapRecord[]; auth?: FakeAuth | null; settings?: object; online?: boolean } = {}) {
  const cache = memoryCache();
  const auth = opts.auth === undefined ? new FakeAuth() : opts.auth;
  const storage = memoryStorage(opts.settings ? { "mindmaptool.settings": JSON.stringify(opts.settings) } : {});
  const app = createAppStore({ cache, auth, storage, language: () => "en-GB", online: () => opts.online ?? true });
  const seed = Promise.all((opts.records ?? []).map((r) => cache.put(r)));
  return { app, cache, auth, storage, seed };
}

/** Renders the whole app on a fresh store and waits for its first load. */
export async function renderApp(opts: Parameters<typeof makeApp>[0] & { hash?: string } = {}) {
  location.hash = opts.hash ?? "";
  const made = makeApp(opts);
  await made.seed;
  const view = render(<App app={made.app} />);
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  return { ...made, view };
}
