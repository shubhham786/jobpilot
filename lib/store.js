// Thin wrapper around chrome.storage.local with defaults.
import { DEFAULT_COMPANIES } from "./companies.js";

export const DEFAULTS = {
  profiles: [],
  activeProfileId: null,
  companies: DEFAULT_COMPANIES,
  jobs: {},          // id -> compact job (no full description, just skills found)
  seen: {},          // companyKey -> [job ids seen before], used for "new since last check"
  lastCheck: null,   // { at, newIds:[], status:{ companyKey:{ok,count,matches,error} } }
  tracker: [],       // saved / applied jobs
  hidden: [],        // job ids you dismissed
  settings: { dailyHour: 9, notify: true, minScore: 40 },
};

export async function get(...keys) {
  const want = Object.fromEntries(keys.map(k => [k, structuredClone(DEFAULTS[k])]));
  return chrome.storage.local.get(want);
}

export async function set(obj) {
  return chrome.storage.local.set(obj);
}

export function companyKey(c) {
  return `${c.provider}:${c.slug || c.name}`;
}

export function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function newProfile(name = "My CV") {
  return {
    id: uid(), name, cvText: "", summary: "", targetRoles: [], locations: [],
    customKeywords: [], removedKeywords: [], excludeWords: [],
    personal: { fullName: "", firstName: "", lastName: "", email: "", phone: "", location: "", linkedin: "", github: "", portfolio: "", currentCompany: "", currentTitle: "", yearsExperience: "", noticePeriod: "", currentCtc: "", expectedCtc: "" },
    createdAt: Date.now(),
  };
}

// Add or update a tracker entry without creating duplicates (same URL, or same company + title).
export async function upsertTracker(entry) {
  const { tracker } = await get("tracker");
  const norm = u => String(u || "").split("?")[0].split("#")[0].replace(/\/$/, "").toLowerCase();
  const key = e => `${String(e.company || "").toLowerCase()}|${String(e.title || "").toLowerCase()}`;
  const i = tracker.findIndex(t => (entry.url && norm(t.url) === norm(entry.url)) || key(t) === key(entry));
  const now = Date.now();
  if (i >= 0) {
    const merged = { ...tracker[i], ...Object.fromEntries(Object.entries(entry).filter(([, v]) => v !== undefined && v !== "")) };
    if (entry.status === "Applied" && !tracker[i].appliedAt) merged.appliedAt = now;
    tracker[i] = merged;
  } else {
    tracker.unshift({ id: uid(), status: "Saved", savedAt: now, notes: "", ...entry, ...(entry.status === "Applied" ? { appliedAt: now } : {}) });
  }
  await set({ tracker });
  return { duplicate: i >= 0, tracker };
}
