// ── Shared UI primitives ─────────────────────────────────────────────────────
// Toasts (replacing alert()), an accessible dropdown menu, and theme handling.

/* ── Toasts ─────────────────────────────────────────────────────────────────
   alert() blocks the whole tab and reads as a system-level failure. These are
   inline, dismissible, and stack. */

const GLYPHS = { info: 'ℹ', ok: '✓', error: '✕', warn: '⚠' };

function toastRegion() {
  let region = document.getElementById('toast-region');
  if (!region) {
    region = document.createElement('div');
    region.id = 'toast-region';
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    document.body.appendChild(region);
  }
  return region;
}

/**
 * Show a transient message.
 * @param {string} msg
 * @param {{ kind?: 'info'|'ok'|'error'|'warn', timeout?: number, action?: {label: string, onClick: () => void} }} opts
 * @returns {() => void} dismiss function
 */
export function toast(msg, opts = {}) {
  const { kind = 'info', timeout = kind === 'error' ? 6000 : 3500, action } = opts;

  const el = document.createElement('div');
  el.className = `toast ${kind}`;

  const glyph = document.createElement('span');
  glyph.className = 'glyph';
  glyph.textContent = GLYPHS[kind] ?? GLYPHS.info;
  el.appendChild(glyph);

  const body = document.createElement('span');
  body.className = 'msg';
  body.textContent = msg;
  el.appendChild(body);

  if (action) {
    const btn = document.createElement('button');
    btn.className = 'close';
    btn.style.cssText = 'color:var(--primary);font-weight:600;font-size:0.8rem;text-decoration:underline';
    btn.textContent = action.label;
    btn.addEventListener('click', () => { action.onClick(); dismiss(); });
    el.appendChild(btn);
  }

  const close = document.createElement('button');
  close.className = 'close';
  close.setAttribute('aria-label', 'Dismiss');
  close.textContent = '×';
  el.appendChild(close);

  let done = false;
  function dismiss() {
    if (done) return;
    done = true;
    clearTimeout(timer);
    el.classList.add('leaving');
    el.addEventListener('animationend', () => el.remove(), { once: true });
    // Fallback if animations are disabled (prefers-reduced-motion)
    setTimeout(() => el.remove(), 300);
  }
  close.addEventListener('click', dismiss);

  toastRegion().appendChild(el);
  const timer = timeout > 0 ? setTimeout(dismiss, timeout) : null;
  return dismiss;
}

/* ── Accessible dropdown menu ────────────────────────────────────────────────
   The previous Save menu was a bare <div> soup: no roles, no tab stop, no
   arrow keys, unreachable without a mouse. */

/**
 * Wire a trigger button + menu element into a keyboard-navigable menu.
 * @param {HTMLElement} trigger
 * @param {HTMLElement} menu   container whose children carry .menu-item
 * @param {(item: HTMLElement) => void} onSelect
 */
export function attachMenu(trigger, menu, onSelect) {
  trigger.setAttribute('aria-haspopup', 'menu');
  trigger.setAttribute('aria-expanded', 'false');
  menu.setAttribute('role', 'menu');
  menu.querySelectorAll('.menu-item').forEach(el => {
    el.setAttribute('role', 'menuitem');
    el.tabIndex = -1;
  });

  const items = () => [...menu.querySelectorAll('.menu-item')];

  function open() {
    menu.classList.add('open');
    trigger.setAttribute('aria-expanded', 'true');
    items()[0]?.focus();
  }
  function close(refocus = false) {
    menu.classList.remove('open');
    trigger.setAttribute('aria-expanded', 'false');
    if (refocus) trigger.focus();
  }
  const isOpen = () => menu.classList.contains('open');

  trigger.addEventListener('click', e => {
    e.stopPropagation();
    isOpen() ? close() : open();
  });

  trigger.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
  });

  menu.addEventListener('keydown', e => {
    const list = items();
    const idx = list.indexOf(document.activeElement);
    if (e.key === 'ArrowDown')      { e.preventDefault(); list[(idx + 1) % list.length]?.focus(); }
    else if (e.key === 'ArrowUp')   { e.preventDefault(); list[(idx - 1 + list.length) % list.length]?.focus(); }
    else if (e.key === 'Home')      { e.preventDefault(); list[0]?.focus(); }
    else if (e.key === 'End')       { e.preventDefault(); list[list.length - 1]?.focus(); }
    else if (e.key === 'Escape')    { e.preventDefault(); close(true); }
    else if (e.key === 'Tab')       { close(); }
  });

  menu.addEventListener('click', e => {
    const item = e.target.closest('.menu-item');
    if (!item) return;
    onSelect(item);
    close(true);
  });

  document.addEventListener('click', () => { if (isOpen()) close(); });

  return { open, close, isOpen };
}

/* ── Theme ──────────────────────────────────────────────────────────────────
   Defaults to the OS preference; an explicit choice persists. */

const THEME_KEY = 'wasmtea:theme';

export function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === 'light' || saved === 'dark') {
    document.documentElement.setAttribute('data-theme', saved);
  }
}

export function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme')
    ?? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem(THEME_KEY, next);
  return next;
}

/**
 * Build the shared header nav so every page presents the same navigation.
 * @param {string} current  page id: 'editor' | 'conjecture'
 */
export function navHTML(current) {
  const link = (id, href, label) =>
    `<a class="nav-link" href="${href}"${id === current ? ' aria-current="page"' : ''}>${label}</a>`;
  return `
    <nav class="app-nav" aria-label="Main">
      ${link('editor', 'graph.html', 'Editor')}
      ${link('conjecture', 'conjecture.html', 'Conjectures')}
    </nav>`;
}

/** Format a number with thin thousands separators. */
export function fmtInt(n) {
  return Number(n).toLocaleString();
}
