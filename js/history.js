// ── Undo/redo history + autosave ─────────────────────────────────────────────
// The editor previously had no undo at all: hitting Generate wiped a hand-drawn
// graph irrecoverably, and a refresh lost everything. This keeps a bounded
// snapshot stack and mirrors the current state into localStorage.

export const DEFAULT_LIMIT = 60;

/** Deep-ish clone of a graph snapshot ({ n, edges, vertices? }). */
export function cloneSnapshot(s) {
  return {
    n: s.n,
    edges: s.edges.map(e => [e[0], e[1]]),
    vertices: s.vertices ? s.vertices.map(v => ({ ...v })) : undefined,
  };
}

/** Structural equality, used to avoid pushing no-op states onto the stack. */
export function sameSnapshot(a, b) {
  if (!a || !b) return false;
  if (a.n !== b.n || a.edges.length !== b.edges.length) return false;
  for (let i = 0; i < a.edges.length; i++) {
    if (a.edges[i][0] !== b.edges[i][0] || a.edges[i][1] !== b.edges[i][1]) return false;
  }
  const av = a.vertices, bv = b.vertices;
  if (!av !== !bv) return false;
  if (av && bv) {
    if (av.length !== bv.length) return false;
    for (let i = 0; i < av.length; i++) {
      // Sub-pixel drags shouldn't count as distinct states.
      if (Math.abs((av[i].x ?? 0) - (bv[i].x ?? 0)) > 0.5) return false;
      if (Math.abs((av[i].y ?? 0) - (bv[i].y ?? 0)) > 0.5) return false;
      if (av[i].label !== bv[i].label) return false;
    }
  }
  return true;
}

export class History {
  /**
   * @param {object} initial  first snapshot
   * @param {{ limit?: number, onChange?: (h: History) => void }} opts
   */
  constructor(initial, { limit = DEFAULT_LIMIT, onChange } = {}) {
    this.limit = limit;
    this.onChange = onChange;
    this.stack = [cloneSnapshot(initial)];
    this.index = 0;
  }

  get current() { return this.stack[this.index]; }
  get canUndo() { return this.index > 0; }
  get canRedo() { return this.index < this.stack.length - 1; }
  get size()    { return this.stack.length; }

  #notify() { this.onChange?.(this); }

  /**
   * Record a new state. No-ops when the snapshot is unchanged, so callers can
   * push freely after any interaction.
   * @returns {boolean} whether a new entry was recorded
   */
  push(snapshot) {
    if (sameSnapshot(snapshot, this.current)) return false;
    // Committing after an undo discards the abandoned redo branch.
    this.stack.length = this.index + 1;
    this.stack.push(cloneSnapshot(snapshot));
    if (this.stack.length > this.limit) this.stack.shift();
    this.index = this.stack.length - 1;
    this.#notify();
    return true;
  }

  undo() {
    if (!this.canUndo) return null;
    this.index--;
    this.#notify();
    return cloneSnapshot(this.current);
  }

  redo() {
    if (!this.canRedo) return null;
    this.index++;
    this.#notify();
    return cloneSnapshot(this.current);
  }

  /** Discard all history and restart from `snapshot`. */
  reset(snapshot) {
    this.stack = [cloneSnapshot(snapshot)];
    this.index = 0;
    this.#notify();
  }
}

/* ── Autosave ───────────────────────────────────────────────────────────────
   Survives an accidental refresh. Kept deliberately small and synchronous;
   quota or privacy-mode failures degrade to "no autosave" rather than
   breaking the editor. */

export const AUTOSAVE_KEY = 'wasmtea:graph';
const MAX_AUTOSAVE_VERTICES = 2000;

export function saveGraph(snapshot, storage = globalThis.localStorage) {
  if (!storage) return false;
  if (!snapshot || snapshot.n > MAX_AUTOSAVE_VERTICES) return false;
  try {
    storage.setItem(AUTOSAVE_KEY, JSON.stringify({
      v: 1,
      savedAt: Date.now(),
      graph: cloneSnapshot(snapshot),
    }));
    return true;
  } catch {
    return false;
  }
}

export function loadGraph(storage = globalThis.localStorage) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(AUTOSAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.v !== 1 || !parsed.graph) return null;
    const g = parsed.graph;
    if (typeof g.n !== 'number' || !Array.isArray(g.edges)) return null;
    return { graph: g, savedAt: parsed.savedAt ?? null };
  } catch {
    return null;
  }
}

export function clearSavedGraph(storage = globalThis.localStorage) {
  try { storage?.removeItem(AUTOSAVE_KEY); } catch { /* ignore */ }
}

/** Trailing-edge debounce, used to keep autosave off the interaction path. */
export function debounce(fn, ms) {
  let timer = null;
  const wrapped = (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
  wrapped.cancel = () => clearTimeout(timer);
  wrapped.flush = (...args) => { clearTimeout(timer); fn(...args); };
  return wrapped;
}
