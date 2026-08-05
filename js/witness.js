// ── Witness-returning graph algorithms ───────────────────────────────────────
// The analysis panel used to report scalars only ("Max clique = 4") and throw
// away the structure that proved them. These variants return the actual vertex
// sets and paths so the result can be painted onto the drawing.
//
// Every function takes (n, adj) with a 0-indexed undirected adjacency list and
// returns null when the answer is not defined or the graph exceeds the size cap
// for that (exponential) computation.

export const LIMITS = {
  exact: 25,        // clique / independent set / vertex cover
  hamiltonian: 15,  // Hamiltonian cycle & path
  distance: 300,    // BFS-based all-pairs work
};

function adjMatrix(n, adj) {
  return Array.from({ length: n }, (_, i) => {
    const row = new Uint8Array(n);
    adj[i].forEach(j => { row[j] = 1; });
    return row;
  });
}

/** BFS from `start`, returning distances and parents. */
export function bfsTree(n, adj, start) {
  const dist = new Int32Array(n).fill(-1);
  const parent = new Int32Array(n).fill(-1);
  dist[start] = 0;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const v = queue[head];
    for (const u of adj[v]) {
      if (dist[u] === -1) { dist[u] = dist[v] + 1; parent[u] = v; queue.push(u); }
    }
  }
  return { dist, parent };
}

function walkUp(parent, from, to) {
  const path = [];
  let cur = from;
  while (cur !== -1) {
    path.push(cur);
    if (cur === to) break;
    cur = parent[cur];
  }
  return path;
}

/** Connected components, each a sorted array of vertices. */
export function components(n, adj) {
  const seen = new Uint8Array(n);
  const out = [];
  for (let s = 0; s < n; s++) {
    if (seen[s]) continue;
    const comp = [];
    const queue = [s];
    seen[s] = 1;
    for (let head = 0; head < queue.length; head++) {
      const v = queue[head];
      comp.push(v);
      for (const u of adj[v]) if (!seen[u]) { seen[u] = 1; queue.push(u); }
    }
    out.push(comp.sort((a, b) => a - b));
  }
  return out;
}

/**
 * Two-colour the graph. Returns { left, right } or null when not bipartite.
 * Works per-component so disconnected bipartite graphs are handled.
 */
export function bipartition(n, adj) {
  const color = new Int8Array(n).fill(-1);
  for (let s = 0; s < n; s++) {
    if (color[s] !== -1) continue;
    color[s] = 0;
    const queue = [s];
    for (let head = 0; head < queue.length; head++) {
      const v = queue[head];
      for (const u of adj[v]) {
        if (color[u] === -1) { color[u] = 1 - color[v]; queue.push(u); }
        else if (color[u] === color[v]) return null;
      }
    }
  }
  const left = [], right = [];
  for (let v = 0; v < n; v++) (color[v] === 1 ? right : left).push(v);
  return { left, right };
}

/**
 * Greedy colouring in vertex order — mirrors the greedy chromatic number the
 * analysis panel reports, so the painted colours match the stated count.
 * @returns {{ colors: number[], k: number }} colors are 1-indexed
 */
export function greedyColoring(n, adj) {
  const colors = new Array(n).fill(0);
  for (let v = 0; v < n; v++) {
    const used = new Set();
    for (const u of adj[v]) if (colors[u] > 0) used.add(colors[u]);
    let c = 1;
    while (used.has(c)) c++;
    colors[v] = c;
  }
  return { colors, k: n > 0 ? Math.max(...colors) : 0 };
}

/** Maximum clique as a vertex list (branch & bound). null when n > LIMITS.exact. */
export function maxCliqueSet(n, adj) {
  if (n === 0) return [];
  if (n > LIMITS.exact) return null;
  const amat = adjMatrix(n, adj);
  let best = [];

  function expand(candidates, current) {
    if (candidates.length === 0) {
      if (current.length > best.length) best = [...current];
      return;
    }
    for (let i = 0; i < candidates.length; i++) {
      // Bound: even taking every remaining candidate cannot beat `best`.
      if (current.length + candidates.length - i <= best.length) return;
      const v = candidates[i];
      current.push(v);
      expand(candidates.slice(i + 1).filter(u => amat[v][u]), current);
      current.pop();
    }
  }

  expand([...Array(n).keys()], []);
  if (best.length === 0 && n > 0) best = [0];
  return best.sort((a, b) => a - b);
}

/** Maximum independent set as a vertex list. null when n > LIMITS.exact. */
export function maxIndependentSet(n, adj) {
  if (n === 0) return [];
  if (n > LIMITS.exact) return null;
  const amat = adjMatrix(n, adj);
  let best = [];

  function expand(candidates, current) {
    if (current.length + candidates.length <= best.length) return;
    if (candidates.length === 0) {
      if (current.length > best.length) best = [...current];
      return;
    }
    const v = candidates[0];
    const rest = candidates.slice(1);
    // Branch 1: take v, drop its neighbours.
    current.push(v);
    expand(rest.filter(u => !amat[v][u]), current);
    current.pop();
    // Branch 2: skip v.
    expand(rest, current);
  }

  expand([...Array(n).keys()], []);
  return best.sort((a, b) => a - b);
}

/** Minimum vertex cover = complement of a maximum independent set. */
export function minVertexCoverSet(n, adj) {
  const mis = maxIndependentSet(n, adj);
  if (mis === null) return null;
  const inMis = new Uint8Array(n);
  mis.forEach(v => { inMis[v] = 1; });
  const cover = [];
  for (let v = 0; v < n; v++) if (!inMis[v]) cover.push(v);
  return cover;
}

/**
 * Maximum matching as a list of [u, v] pairs (augmenting-path search).
 * Pairs are normalised so u < v and sorted, making the output stable.
 */
export function maxMatchingPairs(n, adj) {
  const match = new Int32Array(n).fill(-1);

  function augment(v, visited) {
    for (const u of adj[v]) {
      if (visited[u]) continue;
      visited[u] = 1;
      if (match[u] === -1 || augment(match[u], visited)) {
        match[v] = u; match[u] = v;
        return true;
      }
    }
    return false;
  }

  for (let v = 0; v < n; v++) {
    if (match[v] === -1) {
      const visited = new Uint8Array(n);
      visited[v] = 1;
      augment(v, visited);
    }
  }

  const pairs = [];
  for (let v = 0; v < n; v++) {
    const u = match[v];
    if (u > v) pairs.push([v, u]);
  }
  return pairs;
}

/**
 * Hamiltonian cycle as a vertex sequence (first vertex not repeated at the end).
 * null when none exists or n is outside [3, LIMITS.hamiltonian].
 */
export function hamiltonianCycleVerts(n, adj) {
  if (n < 3 || n > LIMITS.hamiltonian) return null;
  const amat = adjMatrix(n, adj);
  const visited = new Uint8Array(n);
  const path = [0];
  visited[0] = 1;

  function backtrack(v) {
    if (path.length === n) return amat[v][0] === 1;
    for (let u = 0; u < n; u++) {
      if (!visited[u] && amat[v][u]) {
        visited[u] = 1; path.push(u);
        if (backtrack(u)) return true;
        path.pop(); visited[u] = 0;
      }
    }
    return false;
  }

  return backtrack(0) ? [...path] : null;
}

/**
 * Hamiltonian path as a vertex sequence.
 * null when none exists or n is outside [2, LIMITS.hamiltonian].
 */
export function hamiltonianPathVerts(n, adj) {
  if (n < 2 || n > LIMITS.hamiltonian) return null;
  const amat = adjMatrix(n, adj);
  const visited = new Uint8Array(n);
  const path = [];

  function backtrack(v) {
    if (path.length === n) return true;
    for (let u = 0; u < n; u++) {
      if (!visited[u] && amat[v][u]) {
        visited[u] = 1; path.push(u);
        if (backtrack(u)) return true;
        path.pop(); visited[u] = 0;
      }
    }
    return false;
  }

  for (let s = 0; s < n; s++) {
    visited.fill(0); path.length = 0;
    visited[s] = 1; path.push(s);
    if (backtrack(s)) return [...path];
  }
  return null;
}

/**
 * A path realising the diameter, as a vertex sequence.
 * null when disconnected, empty, or n > LIMITS.distance.
 */
export function diametralPath(n, adj) {
  if (n === 0 || n > LIMITS.distance) return null;
  let best = null, bestLen = -1;
  for (let s = 0; s < n; s++) {
    const { dist, parent } = bfsTree(n, adj, s);
    for (let t = 0; t < n; t++) {
      if (dist[t] === -1) return null; // disconnected
      if (dist[t] > bestLen) { bestLen = dist[t]; best = { s, t, parent }; }
    }
  }
  if (!best) return null;
  return walkUp(best.parent, best.t, best.s).reverse();
}

/**
 * The shortest cycle, as a vertex sequence (no repeated closing vertex).
 * null when the graph is acyclic or n > LIMITS.distance.
 */
export function girthCycle(n, adj) {
  if (n === 0 || n > LIMITS.distance) return null;
  let bestLen = Infinity, bestCycle = null;

  for (let s = 0; s < n; s++) {
    if (bestLen === 3) break;
    const dist = new Int32Array(n).fill(-1);
    const parent = new Int32Array(n).fill(-1);
    dist[s] = 0;
    const queue = [s];
    for (let head = 0; head < queue.length; head++) {
      const v = queue[head];
      for (const u of adj[v]) {
        if (dist[u] === -1) {
          dist[u] = dist[v] + 1; parent[u] = v; queue.push(u);
        } else if (parent[v] !== u) {
          const len = dist[v] + dist[u] + 1;
          if (len < bestLen) {
            const left = walkUp(parent, v, s);
            const right = walkUp(parent, u, s);
            // Splice the two root-paths, dropping the duplicated meeting point.
            const cycle = [...left, ...right.reverse().slice(1)];
            if (new Set(cycle).size === cycle.length) { bestLen = len; bestCycle = cycle; }
          }
        }
      }
    }
  }
  return bestCycle;
}

/**
 * Compute every witness the analysis panel can paint, respecting size caps.
 * Each entry is null when unavailable, so callers can gate their UI on it.
 */
export function computeWitnesses(n, adj, { connected } = {}) {
  const isConnected = connected ?? components(n, adj).length <= 1;
  return {
    components: components(n, adj),
    bipartition: bipartition(n, adj),
    coloring: greedyColoring(n, adj),
    clique: maxCliqueSet(n, adj),
    independentSet: maxIndependentSet(n, adj),
    vertexCover: minVertexCoverSet(n, adj),
    matching: maxMatchingPairs(n, adj),
    hamiltonianCycle: hamiltonianCycleVerts(n, adj),
    hamiltonianPath: hamiltonianPathVerts(n, adj),
    diametralPath: isConnected ? diametralPath(n, adj) : null,
    girthCycle: girthCycle(n, adj),
  };
}

/** Consecutive vertex pairs along a path; `close` wraps the last back to first. */
export function pathEdges(path, close = false) {
  if (!path || path.length < 2) return [];
  const edges = [];
  for (let i = 0; i + 1 < path.length; i++) edges.push([path[i], path[i + 1]]);
  if (close) edges.push([path[path.length - 1], path[0]]);
  return edges;
}

/** All edges induced by a vertex set, as [u, v] pairs with u < v. */
export function inducedEdges(vertices, adj) {
  const inSet = new Set(vertices);
  const edges = [];
  for (const v of vertices) {
    for (const u of adj[v]) if (inSet.has(u) && u > v) edges.push([v, u]);
  }
  return edges;
}
