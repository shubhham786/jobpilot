import { get, set, newProfile, uid, companyKey, upsertTracker, DEFAULTS } from "./lib/store.js";
import { scoreJob, profileKeywords, bestProfile, tailorCv, canonical } from "./lib/matcher.js";
import { locationPrefs, searchLocations, hasLocationFilter } from "./lib/location.js";
import { PORTALS, PROVIDERS, fillUrl } from "./lib/companies.js";
import { fetchCompany, canFetch } from "./lib/sources.js";
import { $, $$, esc, scoreClass, timeAgo, chips, toast, download, splitList } from "./lib/ui.js";

let S = {};
let editingId = null;
let page = 1;
const PAGE = 40;
const STATUSES = ["Saved", "Applying", "Applied", "Interview", "Offer", "Rejected", "Withdrawn"];

async function loadAll() {
  S = await get(...Object.keys(DEFAULTS));
  if (!S.profiles.find(p => p.id === S.activeProfileId)) S.activeProfileId = S.profiles[0]?.id || null;
}

/* ---------------- tabs ---------------- */
function showTab() {
  let tab = (location.hash || "#jobs").slice(1);
  if (tab === "tailor") tab = "jobs";
  $$(".tab").forEach(s => s.classList.toggle("hidden", s.id !== "tab-" + tab));
  $$("nav a").forEach(a => a.classList.toggle("on", a.dataset.tab === tab));
  ({ jobs: renderJobs, profiles: renderProfiles, companies: renderCompanies, portals: renderPortals, tracker: renderTracker, settings: renderSettings }[tab] || renderJobs)();
}
window.addEventListener("hashchange", showTab);

function header() {
  const lc = S.lastCheck;
  $("#hdrInfo").textContent = lc ? `Checked ${timeAgo(lc.at)} · ${Object.keys(S.jobs).length} matching openings · ${lc.newIds.length} new` : "Not checked yet";
}

/* ---------------- jobs ---------------- */
function fillJobFilters() {
  const fp = $("#fProfile");
  const cur = fp.value;
  fp.innerHTML = `<option value="best">Best-fitting CV per job</option>` + S.profiles.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join("");
  fp.value = cur || "best";
  const companies = [...new Set(Object.values(S.jobs).map(j => j.company))].sort();
  const fc = $("#fCompany"); const cc = fc.value;
  fc.innerHTML = `<option value="">All companies</option>` + companies.map(c => `<option>${esc(c)}</option>`).join("");
  fc.value = cc;
  $("#fMin").value = $("#fMin").dataset.touched ? $("#fMin").value : (S.settings.minScore ?? 40);
}

function computeRows() {
  const pid = $("#fProfile").value;
  const text = $("#fText").value.trim().toLowerCase();
  const comp = $("#fCompany").value;
  const loc = $("#fLoc").value.trim().toLowerCase();
  const min = Number($("#fMin").value);
  const onlyNew = $("#fNew").checked;
  const anyLoc = $("#fAnyLoc").checked;
  const hidden = new Set(S.hidden);
  const kwCache = new Map(S.profiles.map(p => [p.id, profileKeywords(p)]));
  const rows = [];
  for (const j of Object.values(S.jobs)) {
    if (hidden.has(j.id)) continue;
    if (comp && j.company !== comp) continue;
    if (onlyNew && !j.isNew) continue;
    if (loc && !String(j.location).toLowerCase().includes(loc)) continue;
    if (text && !`${j.title} ${j.company} ${j.location} ${(j.skills || []).join(" ")}`.toLowerCase().includes(text)) continue;
    let profile, r;
    if (pid === "best") {
      for (const p of S.profiles) {
        const x = scoreJob(j, p, kwCache.get(p.id));
        if (x.outsideLocation && !anyLoc) continue;
        if (!r || x.score > r.score) { r = x; profile = p; }
      }
    } else {
      profile = S.profiles.find(p => p.id === pid);
      r = scoreJob(j, profile, kwCache.get(pid));
      if (r.outsideLocation && !anyLoc) continue;
    }
    if (!r || r.score < min) continue;
    rows.push({ j, r, profile });
  }
  rows.sort((a, b) => (b.r.score - a.r.score) || (Date.parse(b.j.postedAt || 0) - Date.parse(a.j.postedAt || 0)));
  return rows;
}

function renderJobs() {
  header();
  fillJobFilters();
  $("#fMinV").textContent = $("#fMin").value;
  if (!S.profiles.length) {
    $("#jobList").innerHTML = `<div class="card">👋 First, <a href="#profiles">create a CV profile</a>. Then click <b>Check now</b> to scan ${S.companies.filter(canFetch).length} company job boards.</div>`;
    $("#jobCount").textContent = ""; return;
  }
  if (!Object.keys(S.jobs).length) {
    $("#jobList").innerHTML = `<div class="card">No openings yet. Click <b>Check now</b> (top right) to scan company job boards. The first scan takes about a minute.</div>`;
    $("#jobCount").textContent = ""; return;
  }
  const rows = computeRows();
  const tracked = new Map(S.tracker.map(t => [t.url, t.status]));
  $("#jobCount").textContent = `${rows.length} openings match your filters${S.lastCheck ? ` · ${S.lastCheck.newIds.length} new in the last check` : ""}`;
  const shown = rows.slice(0, page * PAGE);
  $("#jobList").innerHTML = shown.map(({ j, r, profile }) => `
    <div class="card jobcard" data-id="${esc(j.id)}">
      <div class="score ${scoreClass(r.score)}" title="Skills ${r.matched.length}/${(j.skills || []).length} · title fit ${r.titleFit}% · location ${r.locationOk ? "ok" : "no"}">${r.score}</div>
      <div class="grow">
        <div class="title"><a href="${esc(j.url)}" target="_blank">${esc(j.title)}</a>
          ${j.isNew ? '<span class="badge-new">NEW</span>' : ""}
          ${tracked.get(j.url) ? `<span class="chip">${esc(tracked.get(j.url))}</span>` : ""}
          ${r.excluded ? `<span class="chip miss">excluded word: ${esc(r.excluded)}</span>` : ""}</div>
        <div class="muted small">${esc(j.company)} · <span title="${esc(r.locationWhy)}" style="${r.outsideLocation ? "color:var(--bad)" : ""}">📍 ${esc(j.location || "Location not given")}</span>${j.postedAt ? " · posted " + timeAgo(j.postedAt) : ""} · best CV: <b>${esc(profile.name)}</b></div>
        <div class="small" style="margin-top:4px">${chips(r.matched, "ok", 10)}${chips(r.missing, "miss", 6)}</div>
      </div>
      <div class="actions">
        <button class="small primary" data-act="apply">Apply</button>
        <button class="small" data-act="tailor">Tailor CV</button>
        <button class="small" data-act="save">Save</button>
        <button class="small" data-act="hide" title="Hide this job">Hide</button>
      </div>
    </div>`).join("") || `<div class="card muted">Nothing matches these filters. Try lowering the min score.</div>`;
  $("#more").classList.toggle("hidden", rows.length <= shown.length);
}

["#fProfile", "#fCompany", "#fNew", "#fAnyLoc"].forEach(s => $(s).addEventListener("change", () => { page = 1; renderJobs(); }));
["#fText", "#fLoc"].forEach(s => $(s).addEventListener("input", () => { page = 1; renderJobs(); }));
$("#fMin").addEventListener("input", e => { e.target.dataset.touched = 1; page = 1; renderJobs(); });
$("#more").onclick = () => { page++; renderJobs(); };

$("#jobList").addEventListener("click", async e => {
  const b = e.target.closest("button[data-act]"); if (!b) return;
  const id = b.closest("[data-id]").dataset.id;
  const j = S.jobs[id];
  const pid = $("#fProfile").value;
  const best = pid === "best" ? bestProfile(j, S.profiles) : { profile: S.profiles.find(p => p.id === pid) };
  const r = scoreJob(j, best.profile);
  if (b.dataset.act === "apply") {
    await upsertTracker({ title: j.title, company: j.company, location: j.location, url: j.url, skills: j.skills, score: r.score, profileId: best.profile.id, status: "Applying" });
    await set({ activeProfileId: best.profile.id }); // so the popup's "Fill form" uses this CV
    chrome.tabs.create({ url: j.applyUrl || j.url });
    toast(`Opened the application. Use the JobPilot popup → “Fill application form” (CV: ${best.profile.name}).`, 4500);
    await loadAll(); renderJobs();
  } else if (b.dataset.act === "save") {
    const { duplicate } = await upsertTracker({ title: j.title, company: j.company, location: j.location, url: j.url, skills: j.skills, score: r.score, profileId: best.profile.id });
    toast(duplicate ? "Already in tracker" : "Saved to tracker");
    await loadAll(); renderJobs();
  } else if (b.dataset.act === "hide") {
    S.hidden.push(id); await set({ hidden: S.hidden }); renderJobs();
  } else if (b.dataset.act === "tailor") {
    openTailor(j, best.profile.id);
  }
});

/* ---------------- tailor ---------------- */
let tailorJob = null;
function openTailor(job, profileId) {
  if (!S.profiles.length) { toast("Create a CV profile first"); return; }
  tailorJob = job;
  $("#tailorTitle").textContent = `CV for ${job.title} @ ${job.company}`;
  $("#tailorBase").innerHTML = S.profiles.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join("");
  $("#tailorBase").value = profileId || S.profiles[0].id;
  refreshTailor();
  $("#tailorDlg").showModal();
}
function refreshTailor() {
  const p = S.profiles.find(x => x.id === $("#tailorBase").value);
  const r = scoreJob(tailorJob, p);
  $("#tailorScore").innerHTML = ` &nbsp;Score with this CV: <b>${r.score}</b>`;
  $("#tailorText").value = tailorCv(p, tailorJob, r);
}
$("#tailorBase").onchange = refreshTailor;
$("#tailorClose").onclick = () => $("#tailorDlg").close();
$("#tailorCopy").onclick = async () => { await navigator.clipboard.writeText($("#tailorText").value); toast("Copied"); };
$("#tailorDl").onclick = () => download(`CV - ${tailorJob.company} - ${tailorJob.title}.txt`.replace(/[\\/:*?"<>|]/g, " "), $("#tailorText").value);
$("#tailorSave").onclick = async () => {
  const base = S.profiles.find(x => x.id === $("#tailorBase").value);
  const r = scoreJob(tailorJob, base);
  const np = structuredClone(base);
  np.id = uid();
  np.name = `${tailorJob.company} – ${tailorJob.title}`.slice(0, 60);
  np.cvText = $("#tailorText").value.split("\n------------------------------------------------------------")[0];
  np.targetRoles = [tailorJob.title, ...(base.targetRoles || [])].slice(0, 6);
  np.createdFrom = { jobId: tailorJob.id || null, url: tailorJob.url, base: base.id, score: r.score };
  np.createdAt = Date.now();
  S.profiles.push(np);
  await set({ profiles: S.profiles });
  toast(`Saved new CV profile “${np.name}”`);
  $("#tailorDlg").close();
};

/* ---------------- profiles ---------------- */
const PERSONAL = [
  ["fullName", "Full name"], ["firstName", "First name"], ["lastName", "Last name"], ["email", "Email"], ["phone", "Phone"],
  ["location", "Current city"], ["linkedin", "LinkedIn URL"], ["github", "GitHub URL"], ["portfolio", "Portfolio / website"],
  ["currentCompany", "Current company"], ["currentTitle", "Current title"], ["yearsExperience", "Years of experience"],
  ["noticePeriod", "Notice period"], ["currentCtc", "Current CTC"], ["expectedCtc", "Expected CTC"],
];
$("#pPersonal").innerHTML = PERSONAL.map(([k, l]) => `<div><label>${l}</label><input data-k="${k}"></div>`).join("");

function renderProfiles() {
  header();
  if (!S.profiles.length) { S.profiles.push(newProfile("My main CV")); editingId = S.profiles[0].id; }
  if (!S.profiles.find(p => p.id === editingId)) editingId = S.activeProfileId || S.profiles[0].id;
  $("#plist").innerHTML = S.profiles.map(p => `
    <div class="item ${p.id === editingId ? "on" : ""}" data-id="${p.id}">
      <div><b>${esc(p.name)}</b> ${p.id === S.activeProfileId ? '<span class="chip ok">active</span>' : ""}</div>
      <div class="muted small">${esc((p.targetRoles || []).join(", ") || "no roles yet")}</div>
      <div class="muted small">📍 ${esc(hasLocationFilter(p) ? [...locationPrefs(p).cities, ...locationPrefs(p).countries].join(", ") + (locationPrefs(p).includeRemote ? " + remote" : "") : "any location")}</div>
      ${p.createdFrom ? `<div class="muted small">made for a job · score ${p.createdFrom.score}</div>` : ""}
    </div>`).join("");
  const p = S.profiles.find(x => x.id === editingId);
  $("#pName").value = p.name;
  $("#pRoles").value = (p.targetRoles || []).join(", ");
  const lp = locationPrefs(p);
  $("#pCities").value = lp.cities.join(", ");
  $("#pCountries").value = lp.countries.join(", ");
  $("#pRemote").checked = lp.includeRemote;
  $("#pCv").value = p.cvText || "";
  $("#pExtra").value = (p.customKeywords || []).join(", ");
  $("#pExclude").value = (p.excludeWords || []).join(", ");
  $("#pSummary").value = p.summary || "";
  $("#pCover").value = p.coverLetter || "";
  $$("#pPersonal input").forEach(i => i.value = p.personal?.[i.dataset.k] || "");
  $("#pFileInfo").textContent = "";
  renderKw();
}

function readEditor() {
  const p = S.profiles.find(x => x.id === editingId);
  p.name = $("#pName").value.trim() || "Untitled CV";
  p.targetRoles = splitList($("#pRoles").value);
  p.cities = splitList($("#pCities").value);
  p.countries = splitList($("#pCountries").value);
  p.includeRemote = $("#pRemote").checked;
  p.locations = [...p.cities, ...p.countries, ...(p.includeRemote ? ["Remote"] : [])]; // summary for older code
  p.cvText = $("#pCv").value;
  p.customKeywords = splitList($("#pExtra").value);
  p.excludeWords = splitList($("#pExclude").value);
  p.summary = $("#pSummary").value.trim();
  p.coverLetter = $("#pCover").value;
  p.personal = Object.fromEntries($$("#pPersonal input").map(i => [i.dataset.k, i.value.trim()]));
  return p;
}

function renderKw() {
  const p = readEditor();
  const kw = profileKeywords(p);
  $("#pKw").innerHTML = kw.length ? kw.map(k => `<span class="chip ok x" data-k="${esc(k)}" title="Click to remove">${esc(k)}</span>`).join("")
    + ((p.removedKeywords || []).length ? `<div class="muted small">Removed: ${p.removedKeywords.map(k => `<a href="#" data-restore="${esc(k)}">${esc(k)}</a>`).join(", ")}</div>` : "")
    : `<span class="muted small">Paste your CV above and keywords appear here.</span>`;
}
let kwTimer;
["#pCv", "#pExtra"].forEach(s => $(s).addEventListener("input", () => { clearTimeout(kwTimer); kwTimer = setTimeout(renderKw, 300); }));
$("#pKw").addEventListener("click", e => {
  const p = S.profiles.find(x => x.id === editingId);
  if (e.target.dataset.k) { p.removedKeywords = [...new Set([...(p.removedKeywords || []), e.target.dataset.k])]; renderKw(); }
  if (e.target.dataset.restore) { e.preventDefault(); p.removedKeywords = (p.removedKeywords || []).filter(k => k !== canonical(e.target.dataset.restore)); renderKw(); }
});

$("#plist").addEventListener("click", e => {
  const it = e.target.closest(".item"); if (!it) return;
  readEditor(); editingId = it.dataset.id; renderProfiles();
});
$("#addProfile").onclick = () => { readEditor(); const p = newProfile("New CV"); const cur = S.profiles.find(x => x.id === editingId); if (cur) p.personal = { ...cur.personal }; S.profiles.push(p); editingId = p.id; renderProfiles(); $("#pName").select(); };
$("#pDup").onclick = () => { const p = structuredClone(readEditor()); p.id = uid(); p.name += " (copy)"; delete p.createdFrom; S.profiles.push(p); editingId = p.id; renderProfiles(); };
$("#pDel").onclick = async () => {
  if (!confirm("Delete this CV profile?")) return;
  S.profiles = S.profiles.filter(x => x.id !== editingId);
  if (S.activeProfileId === editingId) S.activeProfileId = S.profiles[0]?.id || null;
  editingId = null;
  await set({ profiles: S.profiles, activeProfileId: S.activeProfileId });
  renderProfiles();
};
$("#pActive").onclick = async () => { readEditor(); S.activeProfileId = editingId; await set({ profiles: S.profiles, activeProfileId: editingId }); renderProfiles(); toast("Active CV set (used by the popup)"); };
$("#pSave").onclick = async () => {
  readEditor();
  if (!S.activeProfileId) S.activeProfileId = editingId;
  await set({ profiles: S.profiles, activeProfileId: S.activeProfileId });
  renderProfiles();
  toast("Saved. Scores update instantly; click “Check now” to pull new openings for new roles.");
};

$("#pFile").onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  $("#pFileInfo").textContent = "Reading…";
  try {
    let text;
    if (/\.pdf$/i.test(f.name)) {
      const lib = window.pdfjsLib;
      lib.GlobalWorkerOptions.workerSrc = "vendor/pdf.worker.min.js";
      const pdf = await lib.getDocument({ data: await f.arrayBuffer(), isEvalSupported: false }).promise;
      const pages = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const c = await (await pdf.getPage(i)).getTextContent();
        let line = "", lastY = null; const out = [];
        for (const it of c.items) {
          const y = it.transform?.[5];
          if (lastY !== null && Math.abs(y - lastY) > 2) { out.push(line); line = ""; }
          line += it.str + (it.hasEOL ? "\n" : ""); lastY = y;
        }
        out.push(line); pages.push(out.join("\n"));
      }
      text = pages.join("\n\n").replace(/\n{3,}/g, "\n\n");
    } else {
      text = await f.text();
    }
    $("#pCv").value = text.trim();
    const p = readEditor();
    if (!p.personal.email) { const m = text.match(/[\w.+-]+@[\w-]+\.[\w.]+/); if (m) $('#pPersonal input[data-k="email"]').value = m[0]; }
    if (!p.personal.phone) { const m = text.match(/(\+?\d[\d\s-]{8,14}\d)/); if (m) $('#pPersonal input[data-k="phone"]').value = m[1].trim(); }
    if (!p.personal.linkedin) { const m = text.match(/(https?:\/\/)?(www\.)?linkedin\.com\/in\/[\w-]+/i); if (m) $('#pPersonal input[data-k="linkedin"]').value = m[0].startsWith("http") ? m[0] : "https://" + m[0]; }
    if (!p.personal.github) { const m = text.match(/(https?:\/\/)?(www\.)?github\.com\/[\w-]+/i); if (m) $('#pPersonal input[data-k="github"]').value = m[0].startsWith("http") ? m[0] : "https://" + m[0]; }
    renderKw();
    $("#pFileInfo").textContent = `Loaded ${f.name}. Check the text, then Save.`;
  } catch (err) {
    $("#pFileInfo").textContent = "Couldn't read that file: " + err.message;
  }
};

/* ---------------- companies ---------------- */
function renderCompanies() {
  header();
  const st = S.lastCheck?.status || {};
  const p = S.profiles.find(x => x.id === S.activeProfileId);
  const role = p?.targetRoles?.[0] || "", loc = p ? searchLocations(p)[0] : "";
  const groups = [...new Set(S.companies.map(c => c.group || "Other"))];
  const feedCount = S.companies.filter(c => canFetch(c) && c.enabled).length;
  $("#coSummary").textContent = `${feedCount} checked automatically · ${S.companies.filter(c => !canFetch(c)).length} careers-page links`;
  $("#coList").innerHTML = groups.map(g => `<div class="group"><h3>${esc(g)}</h3>` + S.companies.map((c, i) => ({ c, i })).filter(x => (x.c.group || "Other") === g).map(({ c, i }) => {
    const s = st[companyKey(c)];
    const stTxt = !canFetch(c) ? `<span class="muted">careers page (no public feed)</span>`
      : !s ? `<span class="muted">not checked yet</span>`
      : s.ok ? `<span class="ok">✓ ${s.count} openings, ${s.matches} match you</span>` : `<span class="err">✗ ${esc(s.error)}</span>`;
    const open = canFetch(c) ? "" : `<button class="small" data-open="${i}">Open careers search</button>`;
    return `<div class="co"><input type="checkbox" data-en="${i}" ${c.enabled ? "checked" : ""} ${canFetch(c) ? "" : "disabled"} style="width:auto">
      <b>${esc(c.name)}</b><span class="muted small">${esc(PROVIDERS[c.provider])}</span><span class="small">${stTxt}</span>
      <span class="row">${open}<button class="small danger" data-del="${i}">Remove</button></span></div>`;
  }).join("") + `</div>`).join("");
  $("#coList").onclick = async e => {
    const t = e.target;
    if (t.dataset.open) chrome.tabs.create({ url: fillUrl(S.companies[t.dataset.open].url, role, loc) });
    if (t.dataset.del && confirm(`Remove ${S.companies[t.dataset.del].name}?`)) { S.companies.splice(Number(t.dataset.del), 1); await set({ companies: S.companies }); renderCompanies(); }
  };
  $("#coList").onchange = async e => {
    if (e.target.dataset.en) { S.companies[e.target.dataset.en].enabled = e.target.checked; await set({ companies: S.companies }); renderCompanies(); }
  };
}
$("#nProv").innerHTML = Object.entries(PROVIDERS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
function newCompany() {
  const prov = $("#nProv").value, v = $("#nSlug").value.trim(), name = $("#nName").value.trim();
  if (!name || !v) throw new Error("Enter a name and a board name / URL");
  if (prov === "link") return { name, provider: "link", url: v, group: "My companies", enabled: true };
  const slug = v.replace(/^https?:\/\//, "").replace(/\/$/, "").split("/").pop();
  return { name, provider: prov, slug, group: "My companies", enabled: true };
}
$("#nTest").onclick = async () => {
  try {
    const c = newCompany();
    if (!canFetch(c)) { $("#nResult").textContent = "Careers links can't be tested, they just open in a tab."; return; }
    $("#nResult").textContent = "Testing…";
    const list = await fetchCompany(c);
    $("#nResult").innerHTML = `<span class="ok">✓ Works: ${list.length} openings</span> ${list.slice(0, 3).map(j => esc(j.title)).join(" · ")}`;
  } catch (e) { $("#nResult").innerHTML = `<span class="err">✗ ${esc(e.message)}. Check the board name.</span>`; }
};
$("#nAdd").onclick = async () => {
  try {
    const c = newCompany();
    S.companies.push(c); await set({ companies: S.companies });
    $("#nName").value = $("#nSlug").value = ""; $("#nResult").textContent = `Added ${c.name}.`;
    renderCompanies();
  } catch (e) { $("#nResult").textContent = e.message; }
};

/* ---------------- portals ---------------- */
function renderPortals() {
  header();
  if (!S.profiles.length) { $("#portalGrid").innerHTML = `<a href="#profiles">Create a CV profile</a> with target roles first.`; return; }
  $("#portalGrid").innerHTML = S.profiles.map(p => {
    const roles = (p.targetRoles || []).slice(0, 3);
    const locs = searchLocations(p).filter(Boolean).slice(0, 3);
    if (!roles.length) return `<h3>${esc(p.name)}</h3><p class="muted small">Add target roles to this CV.</p>`;
    return `<h3 style="margin-top:14px">${esc(p.name)}</h3>` + roles.map(r => (locs.length ? locs : [""]).map(l => `
      <div class="row" style="margin:6px 0"><span style="min-width:260px"><b>${esc(r)}</b> ${l ? "· " + esc(l) : ""}</span>
      ${PORTALS.map(x => `<a class="btn small" target="_blank" href="${esc(fillUrl(x.url, r, l))}">${esc(x.name)}</a>`).join("")}</div>`).join("")).join("");
  }).join("");
}

/* ---------------- tracker ---------------- */
function renderTracker() {
  header();
  const counts = Object.fromEntries(STATUSES.map(s => [s, S.tracker.filter(t => t.status === s).length]));
  $("#trStats").innerHTML = ["Saved", "Applied", "Interview", "Offer"].map(s => `<div class="card" style="min-width:120px"><div class="stat">${counts[s]}</div><div class="muted small">${s}</div></div>`).join("")
    + `<div class="card" style="min-width:120px"><div class="stat">${S.tracker.filter(t => t.appliedAt && Date.now() - t.appliedAt < 7 * 864e5).length}</div><div class="muted small">Applied this week</div></div>`;
  const f = $("#trFilter"); const cur = f.value;
  f.innerHTML = `<option value="">All statuses</option>` + STATUSES.map(s => `<option>${s}</option>`).join(""); f.value = cur;
  const rows = S.tracker.filter(t => !f.value || t.status === f.value);
  const pname = id => S.profiles.find(p => p.id === id)?.name || "";
  $("#trBody").innerHTML = rows.map(t => `<tr data-id="${t.id}">
      <td><a href="${esc(t.url)}" target="_blank"><b>${esc(t.title)}</b></a><div class="muted small">${esc(t.company)}${t.location ? " · " + esc(t.location) : ""}${pname(t.profileId) ? " · CV: " + esc(pname(t.profileId)) : ""}</div></td>
      <td>${t.score != null ? `<span class="chip ${t.score >= 65 ? "ok" : ""}">${t.score}</span>` : ""}</td>
      <td><select data-f="status" style="width:120px">${STATUSES.map(s => `<option ${s === t.status ? "selected" : ""}>${s}</option>`).join("")}</select></td>
      <td class="small">${t.savedAt ? new Date(t.savedAt).toLocaleDateString() : ""}</td>
      <td class="small">${t.appliedAt ? new Date(t.appliedAt).toLocaleDateString() : ""}</td>
      <td><input data-f="notes" value="${esc(t.notes || "")}" placeholder="recruiter, follow-up…"></td>
      <td class="row">${t.skills ? `<button class="small" data-act="tailor">Tailor CV</button>` : ""}<button class="small danger" data-act="del">✕</button></td>
    </tr>`).join("") || `<tr><td colspan="7" class="muted">Nothing tracked yet. Save jobs from the Jobs tab, or use the popup on any job page.</td></tr>`;
}
$("#trFilter").onchange = renderTracker;
$("#trBody").addEventListener("change", async e => {
  const id = e.target.closest("tr").dataset.id;
  const t = S.tracker.find(x => x.id === id);
  t[e.target.dataset.f] = e.target.value;
  if (e.target.dataset.f === "status" && e.target.value === "Applied" && !t.appliedAt) t.appliedAt = Date.now();
  await set({ tracker: S.tracker });
  if (e.target.dataset.f === "status") renderTracker();
});
$("#trBody").addEventListener("click", async e => {
  const b = e.target.closest("button[data-act]"); if (!b) return;
  const id = b.closest("tr").dataset.id;
  const t = S.tracker.find(x => x.id === id);
  if (b.dataset.act === "del") { S.tracker = S.tracker.filter(x => x.id !== id); await set({ tracker: S.tracker }); renderTracker(); }
  if (b.dataset.act === "tailor") openTailor(t, t.profileId);
});
$("#trCsv").onclick = () => {
  const cols = ["title", "company", "location", "status", "score", "url", "savedAt", "appliedAt", "notes"];
  const q = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [cols.join(","), ...S.tracker.map(t => cols.map(c => q(/At$/.test(c) && t[c] ? new Date(t[c]).toISOString().slice(0, 10) : t[c])).join(","))].join("\n");
  download("jobpilot-tracker.csv", csv, "text/csv");
};

/* ---------------- settings ---------------- */
$("#sHour").innerHTML = Array.from({ length: 24 }, (_, h) => `<option value="${h}">${String(h).padStart(2, "0")}:00</option>`).join("");
async function renderSettings() {
  header();
  $("#sHour").value = S.settings.dailyHour ?? 9;
  $("#sNotify").checked = S.settings.notify !== false;
  $("#sMin").value = S.settings.minScore ?? 40;
  const { when } = await chrome.runtime.sendMessage({ type: "nextAlarm" });
  $("#sNext").textContent = when ? `Next automatic check: ${new Date(when).toLocaleString()}` : "";
}
$("#sSave").onclick = async () => {
  S.settings = { ...S.settings, dailyHour: Number($("#sHour").value), notify: $("#sNotify").checked, minScore: Number($("#sMin").value) || 0 };
  await set({ settings: S.settings });
  await chrome.runtime.sendMessage({ type: "reschedule" });
  toast("Settings saved"); renderSettings();
};
$("#sExport").onclick = async () => {
  const all = await chrome.storage.local.get(["profiles", "companies", "tracker", "settings", "activeProfileId", "hidden"]);
  download(`jobpilot-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(all, null, 2), "application/json");
};
$("#sImport").onchange = async e => {
  try {
    const data = JSON.parse(await e.target.files[0].text());
    const allowed = ["profiles", "companies", "tracker", "settings", "activeProfileId", "hidden"];
    await chrome.storage.local.set(Object.fromEntries(Object.entries(data).filter(([k]) => allowed.includes(k))));
    await loadAll(); toast("Imported"); showTab();
  } catch (err) { toast("Import failed: " + err.message); }
};
$("#sReset").onclick = async () => {
  if (!confirm("Delete all CV profiles, jobs and tracker data? This can't be undone.")) return;
  await chrome.storage.local.clear(); await loadAll(); toast("Reset done"); showTab();
};

/* ---------------- check now ---------------- */
$("#checkNow").onclick = async () => {
  const b = $("#checkNow");
  if (!S.profiles.length) { location.hash = "#profiles"; toast("Create and save a CV profile first"); return; }
  b.disabled = true; b.textContent = "Checking…";
  $("#prog").classList.remove("hidden");
  const res = await chrome.runtime.sendMessage({ type: "runCheck" });
  b.disabled = false; b.textContent = "Check now";
  $("#prog").classList.add("hidden");
  if (res?.error) toast(res.error, 4000);
  else {
    const failed = Object.values(res.status).filter(s => !s.ok).length;
    toast(`Done: ${res.total} matching openings, ${res.newCount} new${failed ? `, ${failed} companies failed` : ""}`, 4000);
  }
  await loadAll(); showTab();
};
chrome.runtime.onMessage.addListener(m => {
  if (m.type === "progress") {
    $("#prog").classList.remove("hidden");
    $("#prog > div").style.width = `${Math.round((m.done / m.total) * 100)}%`;
    $("#hdrInfo").textContent = `Checking ${m.name}… (${m.done}/${m.total})`;
  }
});

/* ---------------- start ---------------- */
(async () => {
  await loadAll();
  showTab();
  if (location.hash === "#tailor") {
    const { pendingTailor } = await chrome.storage.local.get("pendingTailor");
    if (pendingTailor) { openTailor(pendingTailor.job, pendingTailor.profileId); chrome.storage.local.remove("pendingTailor"); }
    history.replaceState(null, "", "#jobs");
  }
})();
