import { createContext, useContext, type ReactNode } from "react";
import { useStore } from "zustand";
import type { AppActions, AppState } from "./store";

const Ctx = createContext<AppActions | null>(null);

export function StoreProvider({ app, children }: { app: AppActions; children: ReactNode }) {
  return <Ctx.Provider value={app}>{children}</Ctx.Provider>;
}

export function useActions(): AppActions {
  const app = useContext(Ctx);
  if (!app) throw new Error("StoreProvider is missing");
  return app;
}

export function useApp<T>(selector: (s: AppState) => T): T {
  return useStore(useActions().store, selector);
}
