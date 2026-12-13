import { createStore } from "zustand/vanilla";
import type { Query } from "../../../contracts/catalog";
export const defaults: Query = { order: "new", text: "", page: 1 };
type Mode = "grid" | "list";
export function libraryStore() {
  return createStore<{
    query: Query;
    mode: Mode;
    setMode: (mode: Mode) => void;
    filter: (value: Partial<Query>) => void;
    reset: () => void;
  }>((set) => ({
    query: defaults,
    mode: "grid",
    setMode: (mode) => {
      localStorage.setItem("layout", mode);
      set({ mode });
    },
    filter: (value) =>
      set((s) => ({ query: { ...s.query, page: 1, ...value } })),
    reset: () => set({ query: defaults }),
  }));
}
export function params(q: Query) {
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(q))
    if (v !== undefined && v !== "") query.set(k, String(v));
  return query.toString();
}
