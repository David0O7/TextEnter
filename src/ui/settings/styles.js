export const SETTINGS_CSS = `
:host, #te-root {
  --bg-app: #090c12;
  --bg-surface: #0f141e;
  --bg-elevated: #151c2a;
  --bg-input: #0a0e16;
  --bg-hover: rgba(148, 163, 184, 0.08);
  --border: rgba(148, 163, 184, 0.14);
  --border-strong: rgba(148, 163, 184, 0.24);
  --text: #e2e8f0;
  --text-muted: #94a3b8;
  --text-dim: #64748b;
  --accent: #6366f1;
  --accent-hover: #4f46e5;
  --accent-soft: rgba(99, 102, 241, 0.14);
  --ok: #22c55e;
  --warn: #f59e0b;
  --danger: #ef4444;
  --radius: 12px;
  --radius-sm: 8px;
  font-family: Inter, 'Segoe UI', system-ui, -apple-system, sans-serif;
  color: var(--text);
}

*, *::before, *::after { box-sizing: border-box; }
h1, h2, h3, p { margin: 0; }
button, input, textarea, select { font-family: inherit; }

#te-root {
  min-height: 100vh;
  background: var(--bg-app);
  padding: 20px 24px 48px;
}

.te-shell {
  max-width: 1400px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* Header */
.te-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 14px;
  padding: 14px 18px;
  background: var(--bg-surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
}
.te-brand { display: flex; flex-direction: column; gap: 3px; }
.te-brand h1 { font-size: 18px; font-weight: 700; letter-spacing: -0.01em; color: #f8fafc; display: flex; align-items: center; gap: 8px; }
.te-brand h1 span { color: #818cf8; }
.te-brand-sub { font-size: 12px; color: var(--text-muted); display: flex; align-items: center; gap: 10px; }
.te-autosave { color: var(--text-dim); font-size: 12px; }
.te-header-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }

/* Buttons */
.te-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 1px solid var(--border-strong);
  background: var(--bg-elevated);
  color: var(--text);
  border-radius: var(--radius-sm);
  padding: 7px 12px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s, transform 0.05s;
}
.te-btn:hover { border-color: var(--accent); background: #1b2436; }
.te-btn:active { transform: translateY(1px); }
.te-btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 600; }
.te-btn.primary:hover { background: var(--accent-hover); border-color: var(--accent-hover); }
.te-btn.primary.dirty { box-shadow: 0 0 0 2px rgba(245, 158, 11, 0.55); }
.te-btn.danger { border-color: rgba(239, 68, 68, 0.4); color: #fca5a5; background: rgba(127, 29, 29, 0.2); }
.te-btn.danger:hover { border-color: var(--danger); background: rgba(127, 29, 29, 0.38); }
.te-btn.sm { padding: 4px 9px; font-size: 11px; }
.te-btn.ghost { background: transparent; border-color: transparent; color: var(--text-muted); }
.te-btn.ghost:hover { background: var(--bg-hover); color: var(--text); border-color: transparent; }

/* Layout */
.te-layout {
  display: grid;
  grid-template-columns: 230px minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

.te-nav {
  background: var(--bg-surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  position: sticky;
  top: 16px;
}

.te-nav-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-muted);
  border-radius: var(--radius-sm);
  padding: 9px 12px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  text-align: left;
  transition: background 0.15s, color 0.15s, border-color 0.15s;
}
.te-nav-btn:hover { background: var(--bg-hover); color: var(--text); }
.te-nav-btn.active {
  background: var(--accent-soft);
  border-color: rgba(99, 102, 241, 0.4);
  color: #fff;
  font-weight: 600;
}
.te-badge {
  font-size: 11px;
  padding: 1px 7px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.14);
  color: var(--text-muted);
}
.te-nav-btn.active .te-badge { background: rgba(99, 102, 241, 0.3); color: #c7d2fe; }

.te-content {
  background: var(--bg-surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 18px;
  min-width: 0;
}

/* Inputs & Form controls */
.te-field {
  display: block;
  width: 100%;
  border: 1px solid var(--border-strong);
  background: var(--bg-input);
  color: var(--text);
  border-radius: var(--radius-sm);
  padding: 8px 11px;
  font-size: 13px;
  outline: none;
  transition: border-color 0.15s, box-shadow 0.15s;
}
.te-field:focus { border-color: var(--accent); box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.2); }
select.te-field { appearance: auto; }
textarea.te-field { resize: vertical; line-height: 1.55; }

.te-label {
  display: block;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
  margin-bottom: 5px;
}

.te-section-title {
  font-size: 14px;
  font-weight: 600;
  color: #f8fafc;
  margin-bottom: 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.te-muted { color: var(--text-muted); font-size: 12px; line-height: 1.55; }

/* Grid helpers */
.te-split { display: grid; grid-template-columns: 330px minmax(0, 1fr); gap: 16px; align-items: start; }
.te-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.te-grid-3 { display: grid; grid-template-columns: 1fr auto auto; gap: 8px; align-items: center; }
.te-stack { display: flex; flex-direction: column; gap: 10px; }
.te-row-gap { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }

.te-panel {
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 14px;
  background: #0c1018;
  min-width: 0;
}

/* Lists & Folder tree */
.te-list {
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  max-height: 540px;
  overflow: auto;
  background: var(--bg-input);
  padding: 4px;
}
.te-folder-head {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  border: 1px solid transparent;
  background: var(--bg-elevated);
  color: var(--text);
  border-radius: 7px;
  padding: 6px 9px;
  margin: 4px 0 2px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  text-align: left;
}
.te-folder-head:hover { border-color: var(--accent); }
.te-folder-head .chev { color: #818cf8; width: 12px; font-size: 10px; }
.te-folder-head .cnt { margin-left: auto; color: var(--text-dim); font-weight: 400; font-size: 11px; }

.te-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text);
  padding: 7px 9px;
  border-radius: 7px;
  cursor: pointer;
  text-align: left;
  transition: background 0.12s;
}
.te-item:hover { background: var(--bg-hover); }
.te-item.active { background: var(--accent-soft); border-color: rgba(99, 102, 241, 0.35); }
.te-item-body { flex: 1; min-width: 0; }
.te-item-title { font-size: 13px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.te-item-sub { font-size: 11px; color: var(--text-muted); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.te-tag-pill {
  display: inline-block;
  font-family: ui-monospace, Menlo, Consolas, monospace;
  font-size: 11px;
  color: #818cf8;
  background: rgba(99, 102, 241, 0.12);
  padding: 0 5px;
  border-radius: 4px;
  margin-right: 5px;
}
.te-droptarget { outline: 2px dashed var(--accent) !important; outline-offset: -2px; }

/* Token chips & preview */
.te-token-bar { display: flex; gap: 6px; flex-wrap: wrap; }
.te-token-btn {
  border: 1px solid var(--border-strong);
  background: var(--bg-elevated);
  color: #c7d2fe;
  border-radius: 6px;
  padding: 3px 8px;
  font-size: 11px;
  cursor: pointer;
}
.te-token-btn:hover { border-color: var(--accent); }

.te-tokparse { display: flex; gap: 6px; flex-wrap: wrap; }
.te-tok {
  display: inline-block;
  border-radius: 6px;
  padding: 2px 8px;
  font-size: 11px;
  border: 1px solid var(--border-strong);
  background: var(--bg-elevated);
  color: #dbeafe;
  font-family: ui-monospace, Menlo, Consolas, monospace;
}
.te-tok.date { border-color: #6366f1; color: #c7d2fe; }
.te-tok.time { border-color: #0891b2; color: #a5f3fc; }
.te-tok.custom { border-color: #d97706; color: #fcd34d; }
.te-tok.func { border-color: #9333ea; color: #e9d5ff; }
.te-tok.builtin { border-color: #16a34a; color: #bbf7d0; }
.te-tok.bad { border-color: #ef4444; color: #fca5a5; }

.te-preview-box {
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: #080b10;
  padding: 12px;
}
.te-preview-text {
  white-space: pre-wrap;
  min-height: 54px;
  color: #e2e8f0;
  font-size: 13px;
  line-height: 1.6;
}

/* Issues & banners */
.te-banner {
  border: 1px solid rgba(245, 158, 11, 0.35);
  background: rgba(245, 158, 11, 0.08);
  border-radius: var(--radius-sm);
  padding: 10px 12px;
  margin-bottom: 12px;
}
.te-banner.danger {
  border-color: rgba(239, 68, 68, 0.35);
  background: rgba(239, 68, 68, 0.08);
}
.te-issue-btn {
  background: none;
  border: 0;
  color: #fdba74;
  font-size: 12px;
  cursor: pointer;
  text-align: left;
  display: block;
  padding: 2px 0;
}
.te-issue-btn:hover { text-decoration: underline; }

/* Autocomplete suggest */
.te-suggest {
  position: absolute;
  z-index: 60;
  min-width: 260px;
  max-width: 380px;
  max-height: 240px;
  overflow: auto;
  border: 1px solid var(--accent);
  border-radius: 10px;
  background: var(--bg-surface);
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.6);
  padding: 4px;
}
.te-suggest button {
  display: block;
  width: 100%;
  text-align: left;
  border: 0;
  background: transparent;
  color: var(--text);
  padding: 7px 9px;
  border-radius: 7px;
  cursor: pointer;
  font-size: 12px;
  font-family: ui-monospace, Menlo, Consolas, monospace;
}
.te-suggest button.active, .te-suggest button:hover { background: var(--bg-elevated); }
.te-suggest button small { display: block; color: var(--text-muted); font-size: 11px; font-family: inherit; }

/* Modals */
.te-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2147483646;
  background: rgba(0, 0, 0, 0.65);
  backdrop-filter: blur(2px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}
.te-modal {
  background: var(--bg-surface);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius);
  padding: 18px;
  max-width: 480px;
  width: 100%;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.6);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* Segmented control */
.te-segmented {
  display: inline-flex;
  background: var(--bg-input);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 3px;
  gap: 3px;
  flex-wrap: wrap;
}
.te-seg-btn {
  border: 0;
  background: transparent;
  color: var(--text-muted);
  padding: 6px 12px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}
.te-seg-btn.active { background: var(--accent); color: #fff; }

/* Help & Ref cards */
.te-ref-card {
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 14px;
  background: #0c1018;
}
.te-ref-title { font-weight: 600; font-size: 13px; color: #f8fafc; margin-bottom: 4px; }
.te-ref-row { display: flex; gap: 10px; padding: 4px 0; align-items: baseline; }
.te-ref-row code {
  flex: 0 0 auto;
  cursor: pointer;
  background: var(--bg-elevated);
  border: 1px solid var(--border-strong);
  padding: 2px 7px;
  border-radius: 6px;
  color: #c7d2fe;
  font-size: 12px;
}
.te-ref-row code:hover { border-color: var(--accent); }
.te-ref-row .d { color: var(--text-muted); font-size: 12px; }

/* Cards & Backups */
.te-card {
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 14px;
  background: #0c1018;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.te-backup-row {
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 9px 12px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  background: var(--bg-input);
}

code {
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  padding: 1px 5px;
  border-radius: 5px;
  color: #c7d2fe;
  font-size: 12px;
}

@media (max-width: 960px) {
  .te-layout { grid-template-columns: 1fr; }
  .te-nav { position: static; flex-direction: row; flex-wrap: wrap; }
  .te-nav-btn { width: auto; }
  .te-split { grid-template-columns: 1fr; }
  .te-grid-2 { grid-template-columns: 1fr; }
}
`;
