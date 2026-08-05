import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  History, cloneSnapshot, sameSnapshot, DEFAULT_LIMIT,
  saveGraph, loadGraph, clearSavedGraph, AUTOSAVE_KEY, debounce,
} from '../js/history.js';

const snap = (n, edges = [], vertices) => ({ n, edges, vertices });

// A minimal in-memory localStorage stand-in.
function fakeStorage(overrides = {}) {
  const data = new Map();
  return {
    getItem: k => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: k => data.delete(k),
    _data: data,
    ...overrides,
  };
}

// ── cloneSnapshot ────────────────────────────────────────────────────────────

describe('cloneSnapshot', () => {
  it('copies edges so mutation does not leak', () => {
    const original = snap(3, [[0, 1], [1, 2]]);
    const copy = cloneSnapshot(original);
    copy.edges[0][0] = 99;
    expect(original.edges[0][0]).toBe(0);
  });

  it('copies vertices so mutation does not leak', () => {
    const original = snap(1, [], [{ x: 1, y: 2, label: 'a' }]);
    const copy = cloneSnapshot(original);
    copy.vertices[0].x = 50;
    expect(original.vertices[0].x).toBe(1);
  });

  it('leaves vertices undefined when absent', () => {
    expect(cloneSnapshot(snap(2, [[0, 1]])).vertices).toBeUndefined();
  });
});

// ── sameSnapshot ─────────────────────────────────────────────────────────────

describe('sameSnapshot', () => {
  it('matches identical graphs', () => {
    expect(sameSnapshot(snap(3, [[0, 1]]), snap(3, [[0, 1]]))).toBe(true);
  });

  it('detects a changed vertex count', () => {
    expect(sameSnapshot(snap(3, []), snap(4, []))).toBe(false);
  });

  it('detects a changed edge count', () => {
    expect(sameSnapshot(snap(3, [[0, 1]]), snap(3, [[0, 1], [1, 2]]))).toBe(false);
  });

  it('detects a rewired edge', () => {
    expect(sameSnapshot(snap(3, [[0, 1]]), snap(3, [[0, 2]]))).toBe(false);
  });

  it('ignores sub-pixel vertex movement', () => {
    const a = snap(1, [], [{ x: 10, y: 10 }]);
    const b = snap(1, [], [{ x: 10.3, y: 10.2 }]);
    expect(sameSnapshot(a, b)).toBe(true);
  });

  it('registers a real drag', () => {
    const a = snap(1, [], [{ x: 10, y: 10 }]);
    const b = snap(1, [], [{ x: 40, y: 10 }]);
    expect(sameSnapshot(a, b)).toBe(false);
  });

  it('detects a relabelled vertex', () => {
    const a = snap(1, [], [{ x: 0, y: 0, label: '1' }]);
    const b = snap(1, [], [{ x: 0, y: 0, label: '2' }]);
    expect(sameSnapshot(a, b)).toBe(false);
  });

  it('returns false when either side is missing', () => {
    expect(sameSnapshot(null, snap(1))).toBe(false);
    expect(sameSnapshot(snap(1), null)).toBe(false);
  });
});

// ── History ──────────────────────────────────────────────────────────────────

describe('History', () => {
  it('starts with one entry and nothing to undo', () => {
    const h = new History(snap(0));
    expect(h.size).toBe(1);
    expect(h.canUndo).toBe(false);
    expect(h.canRedo).toBe(false);
  });

  it('records new states', () => {
    const h = new History(snap(0));
    expect(h.push(snap(1))).toBe(true);
    expect(h.size).toBe(2);
    expect(h.canUndo).toBe(true);
  });

  it('ignores a push that changes nothing', () => {
    const h = new History(snap(2, [[0, 1]]));
    expect(h.push(snap(2, [[0, 1]]))).toBe(false);
    expect(h.size).toBe(1);
  });

  it('walks back through undo', () => {
    const h = new History(snap(0));
    h.push(snap(1));
    h.push(snap(2));
    expect(h.undo().n).toBe(1);
    expect(h.undo().n).toBe(0);
    expect(h.undo()).toBeNull();
  });

  it('walks forward through redo', () => {
    const h = new History(snap(0));
    h.push(snap(1));
    h.push(snap(2));
    h.undo(); h.undo();
    expect(h.redo().n).toBe(1);
    expect(h.redo().n).toBe(2);
    expect(h.redo()).toBeNull();
  });

  it('drops the redo branch once new work is committed', () => {
    const h = new History(snap(0));
    h.push(snap(1));
    h.push(snap(2));
    h.undo();
    expect(h.canRedo).toBe(true);
    h.push(snap(9));
    expect(h.canRedo).toBe(false);
    expect(h.current.n).toBe(9);
    expect(h.size).toBe(3); // 0, 1, 9
  });

  it('evicts the oldest entry past the limit', () => {
    const h = new History(snap(0), { limit: 3 });
    h.push(snap(1)); h.push(snap(2)); h.push(snap(3));
    expect(h.size).toBe(3);
    expect(h.current.n).toBe(3);
    h.undo(); h.undo();
    expect(h.current.n).toBe(1); // 0 was evicted
    expect(h.canUndo).toBe(false);
  });

  it('defaults to a bounded stack', () => {
    const h = new History(snap(0));
    for (let i = 1; i < DEFAULT_LIMIT + 20; i++) h.push(snap(i));
    expect(h.size).toBe(DEFAULT_LIMIT);
  });

  it('hands back copies, not internal references', () => {
    const h = new History(snap(0));
    h.push(snap(2, [[0, 1]]));
    const undone = h.undo();
    undone.n = 999;
    h.redo();
    expect(h.current.n).toBe(2);
  });

  it('clears everything on reset', () => {
    const h = new History(snap(0));
    h.push(snap(1)); h.push(snap(2));
    h.reset(snap(7));
    expect(h.size).toBe(1);
    expect(h.canUndo).toBe(false);
    expect(h.canRedo).toBe(false);
    expect(h.current.n).toBe(7);
  });

  it('fires onChange for push, undo, redo and reset', () => {
    const onChange = vi.fn();
    const h = new History(snap(0), { onChange });
    h.push(snap(1)); expect(onChange).toHaveBeenCalledTimes(1);
    h.undo();        expect(onChange).toHaveBeenCalledTimes(2);
    h.redo();        expect(onChange).toHaveBeenCalledTimes(3);
    h.reset(snap(0));expect(onChange).toHaveBeenCalledTimes(4);
  });

  it('does not fire onChange for a rejected push', () => {
    const onChange = vi.fn();
    const h = new History(snap(1), { onChange });
    h.push(snap(1));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('survives a generate-then-undo round trip', () => {
    // The scenario that used to lose work: hand-drawn graph, then Generate.
    const handDrawn = snap(3, [[0, 1], [1, 2]], [{ x: 5, y: 5 }, { x: 9, y: 9 }, { x: 1, y: 4 }]);
    const h = new History(handDrawn);
    h.push(snap(5, [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]]));
    const restored = h.undo();
    expect(restored.n).toBe(3);
    expect(restored.vertices[0].x).toBe(5);
  });
});

// ── autosave ─────────────────────────────────────────────────────────────────

describe('saveGraph / loadGraph', () => {
  let store;
  beforeEach(() => { store = fakeStorage(); });

  it('round-trips a graph', () => {
    expect(saveGraph(snap(3, [[0, 1], [1, 2]]), store)).toBe(true);
    const loaded = loadGraph(store);
    expect(loaded.graph.n).toBe(3);
    expect(loaded.graph.edges).toEqual([[0, 1], [1, 2]]);
  });

  it('preserves vertex positions', () => {
    saveGraph(snap(1, [], [{ x: 12, y: 34, label: 'a' }]), store);
    expect(loadGraph(store).graph.vertices[0]).toEqual({ x: 12, y: 34, label: 'a' });
  });

  it('records a timestamp', () => {
    saveGraph(snap(1), store);
    expect(typeof loadGraph(store).savedAt).toBe('number');
  });

  it('returns null when nothing is stored', () => {
    expect(loadGraph(store)).toBeNull();
  });

  it('returns null for corrupt JSON', () => {
    store.setItem(AUTOSAVE_KEY, 'not json{');
    expect(loadGraph(store)).toBeNull();
  });

  it('rejects a payload from an unknown schema version', () => {
    store.setItem(AUTOSAVE_KEY, JSON.stringify({ v: 99, graph: snap(1) }));
    expect(loadGraph(store)).toBeNull();
  });

  it('rejects a structurally invalid graph', () => {
    store.setItem(AUTOSAVE_KEY, JSON.stringify({ v: 1, graph: { n: 'lots' } }));
    expect(loadGraph(store)).toBeNull();
  });

  it('skips graphs too large to be worth persisting', () => {
    expect(saveGraph(snap(50000, []), store)).toBe(false);
    expect(loadGraph(store)).toBeNull();
  });

  it('degrades quietly when storage throws (quota / private mode)', () => {
    const throwing = fakeStorage({
      setItem: () => { throw new Error('QuotaExceededError'); },
    });
    expect(() => saveGraph(snap(2), throwing)).not.toThrow();
    expect(saveGraph(snap(2), throwing)).toBe(false);
  });

  it('degrades quietly when reading throws', () => {
    const throwing = fakeStorage({ getItem: () => { throw new Error('nope'); } });
    expect(loadGraph(throwing)).toBeNull();
  });

  it('returns false without a storage backend', () => {
    expect(saveGraph(snap(1), null)).toBe(false);
    expect(loadGraph(null)).toBeNull();
  });

  it('clears the saved graph', () => {
    saveGraph(snap(2), store);
    clearSavedGraph(store);
    expect(loadGraph(store)).toBeNull();
  });

  it('does not throw when clearing an unavailable store', () => {
    expect(() => clearSavedGraph(null)).not.toThrow();
  });
});

// ── debounce ─────────────────────────────────────────────────────────────────

describe('debounce', () => {
  beforeEach(() => { vi.useFakeTimers(); });

  it('runs once after the quiet period', () => {
    const fn = vi.fn();
    const d = debounce(fn, 100);
    d(); d(); d();
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('passes through the latest arguments', () => {
    const fn = vi.fn();
    const d = debounce(fn, 50);
    d('a'); d('b');
    vi.advanceTimersByTime(50);
    expect(fn).toHaveBeenCalledWith('b');
  });

  it('can be cancelled', () => {
    const fn = vi.fn();
    const d = debounce(fn, 50);
    d(); d.cancel();
    vi.advanceTimersByTime(100);
    expect(fn).not.toHaveBeenCalled();
  });

  it('can be flushed immediately', () => {
    const fn = vi.fn();
    const d = debounce(fn, 5000);
    d('x'); d.flush('y');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith('y');
    vi.advanceTimersByTime(5000);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
