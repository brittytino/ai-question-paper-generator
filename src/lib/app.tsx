import { createContext, useCallback, useContext, useEffect, useState, type DependencyList, type ReactNode } from "react";
import { toast } from "sonner";
import type { PublicSettings } from "../../shared/types.ts";
import { ApiError, serverApi, type Api } from "./api.ts";

export let api: Api = serverApi;
/** The demo code is only downloaded in the demo build. */
export async function loadApi() { if (__DEMO__) api = (await import("./demo.ts")).demoApi; }

export const say = (e: unknown) => { if (!(e instanceof ApiError && e.login)) toast.error(e instanceof Error ? e.message : "Something went wrong."); };

export function useLoad<T>(load: () => Promise<T>, deps: DependencyList) {
  const [state, set] = useState<{ data?: T; error?: string }>({});
  const reload = useCallback(() => { let live = true; load().then((data) => live && set({ data }), (e) => live && set({ error: e.message })); return () => { live = false; }; }, deps);
  useEffect(reload, [reload]);
  return { ...state, reload, setData: (data: T) => set({ data }) };
}

const Ctx = createContext<{ settings: PublicSettings; setSettings: (s: PublicSettings) => void } | null>(null);
export const useSettings = () => useContext(Ctx)!;
export function SettingsProvider({ value, onChange, children }: { value: PublicSettings; onChange: (s: PublicSettings) => void; children: ReactNode }) {
  return <Ctx value={{ settings: value, setSettings: onChange }}>{children}</Ctx>;
}

export async function copy(text: string, done = "Copied") {
  try { await navigator.clipboard.writeText(text); }
  catch {
    // Clipboard access needs https or localhost. This still works on a plain http address.
    const t = Object.assign(document.createElement("textarea"), { value: text });
    (document.querySelector("dialog[open]") ?? document.body).append(t); t.select();
    const ok = document.execCommand("copy"); t.remove();
    if (!ok) return void toast.error("Your browser blocked copying.");
  }
  toast.success(done);
}
export const ago = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
};
