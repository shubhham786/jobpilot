import { get, set, upsertTracker } from "./lib/store.js";
import { scoreJob, extractSkills, bestProfile, profileKeywords } from "./lib/matcher.js";
import { PORTALS, fillUrl } from "./lib/companies.js";
import { searchLocations, locationPrefs, hasLocationFilter } from "./lib/location.js";
import { extractJobFromPage, fillFormOnPage } from "./lib/pagescripts.js";
import { $, esc, scoreClass, timeAgo, chips, toast } from "./lib/ui.js";

let state = {};

async function load() {
  state = await get("profiles", "activeProfileId", "jobs", "lastCheck", "hidden");
  const sel = $("#profile");
  sel.innerHTML = state.profiles.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join("");
  if (!state.profiles.find(p => p.id === state.activeProfileId)) state.activeProfileId = state.profiles[0]?.id || null;
  sel.value = state.activeProfileId || "";
  $("#noProfile").classList.toggle("hidden", state.profiles.length > 0);
  sel.classList.toggle("hidden", !state.profiles.length);
  renderTop();
  renderPortals();
}

const active = () => state.profiles.find(p => p.id === state.activeProfileId);

function renderTop() {
  const p = active();
  const lc = state.lastCheck;
  $("#checkInfo").textContent = lc ? `Last checked ${timeAgo(lc.at)} · ${lc.newIds.length} new openings` : "Not checked yet. Click “Check now”.";
  if (!p) { $("#top").innerHTML = ""; return; }
  const hidden = new Set(state.hidden);
  const kw = profileKeywords(p);
  const rows = Object.values(state.jobs).filter(j => !hidden.has(j.id))
    .map(j => ({ j, r: scoreJob(j, p, kw) }))
    .filter(x => x.r.score >= 30 && !x.r.outsideLocation)
    .sort((a, b) => (b.r.score - a.r.score) || ((b.j.isNew ? 1 : 0) - (a.j.isNew ? 1 : 0)))
    .slice(0, 5);
  $("#top").innerHTML = rows.length ? rows.map(({ j, r }) => `
    <div class="job">
      <div class="score ${scoreClass(r.score)}">${r.score}</div>
      <div class="grow">
        <div class="title"><a href="${esc(j.url)}" target="_blank">${esc(j.title)}</a> ${j.isNew ? '<span class="badge-new">NEW</span>' : ""}</div>
        <div class="muted small">${esc(j.company)} · ${esc(j.location || "—")}</div>
        <div>${chips(r.matched, "ok", 5)}</div>
      </div>
    </div>`).join("") : `<div class="muted small">No matches yet.</div>`;
}

function renderPortals() {
  const p = active();
  const role = p?.targetRoles?.[0] || "";
  const loc = p ? searchLocations(p)[0] : "";
  $("#portalRole").textContent = role ? `“${role}”${loc ? " in " + loc : ""}` : "(add a target role to your profile)";
  $("#portals").innerHTML = PORTALS.map((x, i) => `<button data-i="${i}">${esc(x.name)}</button>`).join("");
  $("#portals").onclick = e => {
    const b = e.target.closest("button"); if (!b) return;
    chrome.tabs.create({ url: fillUrl(PORTALS[b.dataset.i].url, role, loc) });
  };
}

async function currentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function runInPage(func, args = []) {
  const tab = await currentTab();
  if (!tab || !/^https?:/.test(tab.url || "")) throw new Error("Open a job page (http/https) first.");
  const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func, args });
  return res.result;
}

$("#profile").onchange = async e => {
  state.activeProfileId = e.target.value;
  await set({ activeProfileId: state.activeProfileId });
  renderTop(); renderPortals();
};

$("#scorePage").onclick = async () => {
  const out = $("#pageResult");
  if (!state.profiles.length) { out.textContent = "Create a CV profile first."; return; }
  out.textContent = "Reading the job on this page…";
  try {
    const job = await runInPage(extractJobFromPage);
    const extra = [...new Set(state.profiles.flatMap(p => p.customKeywords || []))];
    job.skills = extractSkills(job.title + " " + job.text, extra);
    const mine = active();
    const r = scoreJob(job, mine);
    const best = bestProfile(job, state.profiles);
    const { duplicate } = await upsertTracker({
      title: job.title, company: job.company, location: job.location, url: job.url,
      skills: job.skills, score: r.score, profileId: mine.id,
    });
    out.innerHTML = `
      <div class="job" style="margin-top:6px">
        <div class="score ${scoreClass(r.score)}">${r.score}</div>
        <div class="grow">
          <div class="title">${esc(job.title)}</div>
          <div class="muted">${esc(job.company)} ${job.location ? "· " + esc(job.location) : ""} · read from ${esc(job.source)}</div>
          ${hasLocationFilter(mine) ? `<div>📍 ${r.locationOk ? `<span style="color:var(--good)">In your locations (${esc(r.locationWhy)})</span>` : `<span style="color:var(--bad)">Outside your locations</span>`}</div>` : ""}
          <div><b>You have:</b> ${chips(r.matched, "ok", 12) || '<span class="muted">none found</span>'}</div>
          <div><b>Missing:</b> ${chips(r.missing, "miss", 12) || '<span class="muted">nothing</span>'}</div>
          ${best && best.profile.id !== mine.id ? `<div style="margin-top:4px">💡 Your <b>${esc(best.profile.name)}</b> CV fits better (${best.result.score}).</div>` : ""}
          <div class="muted" style="margin-top:4px">${duplicate ? "Already in your tracker (updated)." : "Saved to your tracker."}</div>
          <div class="row" style="margin-top:6px"><button class="small" id="tailorBtn">Make a CV for this job</button></div>
        </div>
      </div>`;
    $("#tailorBtn").onclick = async () => {
      await chrome.storage.local.set({ pendingTailor: { job: { ...job, text: undefined }, profileId: (best?.profile || mine).id } });
      chrome.tabs.create({ url: "dashboard.html#tailor" });
    };
  } catch (e) {
    out.textContent = "Couldn't read this page: " + e.message;
  }
};

// Read the job here, because only the popup may access the page, then stream the review in a full tab.
$("#aiReview").onclick = async () => {
  try {
    const { title, company, location, text, url } = await runInPage(extractJobFromPage);
    await chrome.storage.local.set({ aiJob: { title, company, location, text, url } });
    chrome.tabs.create({ url: "ai.html#review" });
  } catch (e) {
    $("#pageResult").textContent = "Couldn't read this page: " + e.message;
  }
};

$("#fillForm").onclick = async () => {
  const out = $("#pageResult");
  const p = active();
  if (!p) { out.textContent = "Create a CV profile first."; return; }
  const filledAny = Object.values(p.personal || {}).some(Boolean);
  if (!filledAny) { out.innerHTML = `Add your personal details (name, email, phone…) in the <b>${esc(p.name)}</b> profile first.`; return; }
  try {
    const cover = p.coverLetter || "";
    const r = await runInPage(fillFormOnPage, [p.personal, cover]);
    out.innerHTML = `<b>Filled ${r.filled.length} field(s):</b> ${chips(r.filled, "ok", 20) || "none matched"}
      ${r.skipped.length ? `<div class="muted">Left for you: ${esc(r.skipped.join(", "))}</div>` : ""}
      ${r.fileInputs ? `<div>📎 Attach your CV file yourself.</div>` : ""}
      <div style="margin-top:4px"><b>Nothing was submitted.</b> Review the form, click Submit, then press “Mark applied”.</div>`;
  } catch (e) {
    out.textContent = "Couldn't fill this page: " + e.message;
  }
};

$("#markApplied").onclick = async () => {
  const out = $("#pageResult");
  try {
    const tab = await currentTab();
    let job;
    try { job = await runInPage(extractJobFromPage); } catch { job = { title: tab.title, company: new URL(tab.url).hostname, url: tab.url }; }
    // application pages often add /apply or /application to the job URL
    const url = String(job.url || tab.url).replace(/\/(apply|application)\/?$/, "");
    const { duplicate } = await upsertTracker({ title: job.title, company: job.company, location: job.location, url, status: "Applied", profileId: state.activeProfileId });
    out.innerHTML = `✅ Marked <b>${esc(job.title)}</b> as Applied${duplicate ? " (updated existing entry)" : ""}.`;
  } catch (e) {
    out.textContent = "Couldn't mark this page: " + e.message;
  }
};

$("#checkNow").onclick = async () => {
  const btn = $("#checkNow");
  btn.disabled = true; btn.textContent = "Checking…";
  $("#prog").classList.remove("hidden");
  const res = await chrome.runtime.sendMessage({ type: "runCheck" });
  btn.disabled = false; btn.textContent = "Check now";
  $("#prog").classList.add("hidden");
  if (res?.error) toast(res.error);
  else toast(`Done: ${res.total} matching openings, ${res.newCount} new`);
  await load();
};

chrome.runtime.onMessage.addListener(m => {
  if (m.type === "progress") {
    $("#prog").classList.remove("hidden");
    $("#prog > div").style.width = `${Math.round((m.done / m.total) * 100)}%`;
    $("#checkInfo").textContent = `Checking ${m.name}… (${m.done}/${m.total})`;
  }
});

$("#openDash").onclick = () => chrome.tabs.create({ url: "dashboard.html#jobs" });
$("#createProfile").onclick = () => chrome.tabs.create({ url: "dashboard.html#profiles" });

chrome.runtime.sendMessage({ type: "clearBadge" });
load();
