// Runs a full check: fetch every enabled company feed, find skills in each opening,
// keep openings that match at least one CV profile, and work out which ones are new.
import { fetchCompany, canFetch } from "./sources.js";
import { extractSkills, scoreJob, profileKeywords, titleScore } from "./matcher.js";
import { get, set, companyKey } from "./store.js";

const MAX_JOBS = 2500;

async function pool(items, limit, fn) {
  const out = [];
  let i = 0;
  const workers = Array.from({ length: limit }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx]);
    }
  });
  await Promise.all(workers);
  return out;
}

export async function runCheck({ onProgress } = {}) {
  const { profiles, companies, jobs: oldJobs, seen, settings } = await get("profiles", "companies", "jobs", "seen", "settings");
  if (!profiles.length) return { error: "Create a CV profile first." };

  const minScore = settings.minScore ?? 40;
  const extra = [...new Set(profiles.flatMap(p => p.customKeywords || []))];
  const kwByProfile = profiles.map(p => profileKeywords(p));
  const targets = companies.filter(c => c.enabled && canFetch(c));
  const status = {};
  const newIds = [];
  const jobs = {};
  const now = Date.now();
  let done = 0;

  await pool(targets, 6, async c => {
    const key = companyKey(c);
    try {
      const list = await fetchCompany(c);
      const before = new Set(seen[key] || []);
      const firstScan = !seen[key];
      let matches = 0;
      for (const j of list) {
        const skills = extractSkills(j.title + " " + j.text, extra);
        const compact = { id: j.id, company: j.company, title: j.title, location: j.location, url: j.url, applyUrl: j.applyUrl, postedAt: j.postedAt, skills };
        // only profiles whose country/city filter this job fits
        const fits = profiles.map((p, i) => ({ p, r: scoreJob(compact, p, kwByProfile[i]) })).filter(x => !x.r.outsideLocation);
        if (!fits.length) continue;
        const best = Math.max(...fits.map(x => x.r.score));
        const titleFitAny = fits.some(x => titleScore(j.title, x.p.targetRoles || []) >= 0.5);
        if (best < minScore && !titleFitAny) continue;
        compact.best = best;
        compact.firstSeen = oldJobs[j.id]?.firstSeen || now;
        if (!before.has(j.id)) { newIds.push(j.id); compact.isNew = true; }
        if (firstScan) compact.firstScan = true;
        jobs[j.id] = compact;
        matches++;
      }
      seen[key] = list.map(j => j.id);
      status[key] = { ok: true, count: list.length, matches, firstScan };
    } catch (e) {
      status[key] = { ok: false, error: String(e.message || e) };
      // keep the old openings for this company if the fetch failed
      for (const [id, j] of Object.entries(oldJobs)) if (j.company === c.name) jobs[id] = { ...j, isNew: false };
    }
    done++;
    onProgress?.(done, targets.length, c.name);
  });

  // keep the best matches only, so storage stays small
  const kept = Object.values(jobs).sort((a, b) => b.best - a.best).slice(0, MAX_JOBS);
  const finalJobs = Object.fromEntries(kept.map(j => [j.id, j]));
  const keptNew = newIds.filter(id => finalJobs[id]);
  const lastCheck = { at: now, newIds: keptNew, status };
  await set({ jobs: finalJobs, seen, lastCheck });

  const newGood = keptNew.map(id => finalJobs[id]).filter(j => j.best >= minScore && !j.firstScan);
  return { total: kept.length, newCount: keptNew.length, newGood, status, lastCheck };
}
