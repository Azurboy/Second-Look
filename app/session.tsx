import { createContext, useContext, useEffect, useRef, useState } from "react";
import { currentDataset } from "../lib/catalog";
import { hosted, isPages } from "../lib/links";
import { call, type Notify } from "./client";

type Account = { signedIn: boolean; name?: string; saved: string[] };
const guest: Account = { signedIn: false, saved: [] };
export const Session = createContext(guest);
export const useAccount = () => useContext(Session);
export const beginLogin = (route: string) => {
  if (isPages) location.assign(hosted("/?login=1#" + route));
  else window.dispatchEvent(new Event("second-look-login"));
};

function validIDs(values: unknown) {
  return Array.isArray(values)
    ? [...new Set(values.slice(0, 500).flatMap((k) => (typeof k === "string" ? currentDataset(k)?.id || [] : [])))]
    : [];
}

export function useCollection(notify: Notify) {
  const [account, update] = useState(guest);
  const [status, state] = useState<"ready" | "loading" | "failed">(isPages ? "ready" : "loading");
  const [legacy, remember] = useState<string[]>([]);
  const [pending, wait] = useState(false);
  const current = useRef(0),
    writing = useRef(false);
  async function refresh() {
    if (isPages || writing.current) return;
    const id = ++current.current;
    try {
      const data = await call<Account>("GET", undefined, "/api/account");
      if (id === current.current) {
        update(data);
        state("ready");
      }
    } catch {
      if (id === current.current) {
        update(guest);
        state("failed");
      }
    }
  }
  useEffect(() => {
    try {
      remember(validIDs(JSON.parse(localStorage.getItem("sl-collection") || "[]")));
    } catch {}
    refresh();
    const resume = (event: PageTransitionEvent) => {
      if (event.persisted) refresh();
    };
    window.addEventListener("pageshow", resume);
    window.addEventListener("focus", refresh);
    return () => {
      ++current.current;
      window.removeEventListener("pageshow", resume);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  async function save(input: { dataset: string; saved: boolean } | { datasets: string[] }) {
    if (writing.current) return false;
    writing.current = true;
    ++current.current;
    wait(true);
    try {
      update(await call<Account>("POST", input, "/api/account"));
      if ("datasets" in input && legacy.length) {
        remember([]);
        try {
          localStorage.removeItem("sl-collection");
        } catch {}
      }
      notify("datasets" in input ? "已导入收藏" : input.saved ? "已加入收藏" : "已取消收藏");
      return true;
    } catch (e) {
      writing.current = false;
      void refresh();
      notify((e as Error).message);
      return false;
    } finally {
      writing.current = false;
      wait(false);
    }
  }
  return { account, status, refresh, save, pending, legacy, validIDs };
}
