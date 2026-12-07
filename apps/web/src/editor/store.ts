import { create } from 'zustand';
import { uid, isBox, type Scene, type SceneElement, type Content } from '@studio/shared';

const HISTORY_LIMIT = 100;
const COALESCE_MS = 800;

export interface EditorState {
  scene: Scene | null;
  content: Content | null;
  title: string;
  selected: string[];
  past: Scene[];
  future: Scene[];
  /** Increments on every persisted change; autosave watches it. */
  rev: number;
  lastKey?: string;
  lastAt: number;
  editingText: string | null;
  clipboard: SceneElement[];
  load(scene: Scene, content: Content, title: string): void;
  /** Applies a mutation to a cloned scene. Calls sharing `key` within a short window form one undo step. */
  update(mutate: (draft: Scene) => void, key?: string): void;
  replaceScene(scene: Scene): void;
  setContent(c: Content): void;
  setTitle(t: string): void;
  select(ids: string[]): void;
  undo(): void;
  redo(): void;
  setEditingText(id: string | null): void;
  deleteSelected(): void;
  duplicateSelected(): void;
  copy(): void;
  paste(): void;
  reorder(dir: 'up' | 'down' | 'top' | 'bottom'): void;
}

const clone = <T,>(v: T): T => structuredClone(v);

export const useEditor = create<EditorState>((set, get) => ({
  scene: null, content: null, title: '', selected: [], past: [], future: [], rev: 0, lastAt: 0, editingText: null, clipboard: [],
  load: (scene, content, title) => set({ scene, content, title, selected: [], past: [], future: [], rev: 0, lastKey: undefined, editingText: null }),
  update: (mutate, key) => {
    const { scene, past, lastKey, lastAt } = get();
    if (!scene) return;
    const draft = clone(scene);
    mutate(draft);
    const now = Date.now();
    const coalesce = key !== undefined && key === lastKey && (key.startsWith('drag:') || now - lastAt < COALESCE_MS);
    set((s) => ({
      scene: draft,
      past: coalesce ? past : [...past, scene].slice(-HISTORY_LIMIT),
      future: [], rev: s.rev + 1, lastKey: key, lastAt: now,
    }));
  },
  replaceScene: (scene) => { const cur = get().scene; set((s) => ({ scene, past: cur ? [...s.past, cur].slice(-HISTORY_LIMIT) : s.past, future: [], rev: s.rev + 1, selected: [], lastKey: undefined })); },
  setContent: (content) => set((s) => ({ content, rev: s.rev + 1 })),
  setTitle: (title) => set((s) => ({ title, rev: s.rev + 1 })),
  select: (ids) => set({ selected: ids, editingText: null }),
  undo: () => {
    const { past, scene, future } = get();
    if (!past.length || !scene) return;
    const prev = past[past.length - 1];
    set((s) => ({ scene: prev, past: past.slice(0, -1), future: [scene, ...future], rev: s.rev + 1, lastKey: undefined, selected: s.selected.filter((id) => prev.elements.some((e) => e.id === id)) }));
  },
  redo: () => {
    const { past, scene, future } = get();
    if (!future.length || !scene) return;
    const next = future[0];
    set((s) => ({ scene: next, past: [...past, scene], future: future.slice(1), rev: s.rev + 1, lastKey: undefined, selected: s.selected.filter((id) => next.elements.some((e) => e.id === id)) }));
  },
  setEditingText: (id) => set({ editingText: id }),
  deleteSelected: () => {
    const sel = new Set(get().selected);
    if (!sel.size) return;
    get().update((d) => {
      d.elements = d.elements.filter((e) => !sel.has(e.id) || ('locked' in e && e.locked));
      // Connectors attached to deleted elements are removed with them.
      d.elements = d.elements.filter((e) => e.type !== 'connector' || [e.from, e.to].every((a) => !('ref' in a) || d.elements.some((x) => x.id === a.ref)));
    });
    set({ selected: [] });
  },
  duplicateSelected: () => {
    const { scene, selected } = get();
    if (!scene || !selected.length) return;
    const copies = cloneElements(scene.elements.filter((e) => selected.includes(e.id)), 24);
    get().update((d) => { d.elements.push(...copies); });
    set({ selected: copies.map((c) => c.id) });
  },
  copy: () => { const { scene, selected } = get(); if (scene) set({ clipboard: clone(scene.elements.filter((e) => selected.includes(e.id))) }); },
  paste: () => {
    const { clipboard } = get();
    if (!clipboard.length) return;
    const copies = cloneElements(clipboard, 24);
    get().update((d) => { d.elements.push(...copies); });
    set({ selected: copies.map((c) => c.id), clipboard: copies });
  },
  reorder: (dir) => {
    const sel = new Set(get().selected);
    if (!sel.size) return;
    get().update((d) => {
      const picked = d.elements.filter((e) => sel.has(e.id));
      const rest = d.elements.filter((e) => !sel.has(e.id));
      if (dir === 'top') { d.elements = [...rest, ...picked]; return; }
      if (dir === 'bottom') { d.elements = [...picked, ...rest]; return; }
      const els = d.elements;
      const idxs = els.map((e, i) => (sel.has(e.id) ? i : -1)).filter((i) => i >= 0);
      if (dir === 'up') for (const i of idxs.reverse()) { if (i < els.length - 1 && !sel.has(els[i + 1].id)) [els[i], els[i + 1]] = [els[i + 1], els[i]]; }
      else for (const i of idxs) { if (i > 0 && !sel.has(els[i - 1].id)) [els[i], els[i - 1]] = [els[i - 1], els[i]]; }
    });
  },
}));

/** Deep-copies elements with fresh ids, keeping connectors between copied elements attached. */
export function cloneElements(els: SceneElement[], offset: number): SceneElement[] {
  const map = new Map<string, string>();
  const copies = els.map((e) => { const c = clone(e); c.id = uid(e.type); map.set(e.id, c.id); return c; });
  for (const c of copies) {
    if (isBox(c)) { c.x += offset; c.y += offset; c.locked = false; continue; }
    for (const k of ['from', 'to'] as const) {
      const a = c[k];
      if ('ref' in a) { const n = map.get(a.ref); if (n) c[k] = { ref: n }; }
      else c[k] = { x: a.x + offset, y: a.y + offset };
    }
  }
  return copies;
}
// Test hook for automated browser tests (dev builds or WebDriver-controlled browsers only).
if (import.meta.env.DEV || navigator.webdriver) (window as unknown as { __editor: unknown }).__editor = useEditor;
