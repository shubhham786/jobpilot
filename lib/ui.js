export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export function scoreClass(n) { return n >= 65 ? "s-hi" : n >= 45 ? "s-mid" : "s-lo"; }

export function timeAgo(t) {
  if (!t) return "";
  const d = typeof t === "number" ? t : Date.parse(t);
  if (!d) return "";
  const s = (Date.now() - d) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 60) return `${Math.floor(s / 86400)}d ago`;
  return new Date(d).toLocaleDateString();
}

export function chips(list, cls, max = 8) {
  const shown = list.slice(0, max).map(k => `<span class="chip ${cls}">${esc(k)}</span>`).join("");
  return shown + (list.length > max ? `<span class="muted small">+${list.length - max}</span>` : "");
}

export function toast(msg, ms = 2200) {
  document.querySelectorAll(".toast").forEach(x => x.remove());
  const t = document.createElement("div");
  t.className = "toast"; t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}

export function download(filename, text, type = "text/plain") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function splitList(s) {
  return String(s || "").split(/[,\n]/).map(x => x.trim()).filter(Boolean);
}
