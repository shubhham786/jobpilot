import { get } from "./lib/store.js";
import { MODELS } from "./lib/gemini.js";
import { parsePartial } from "./lib/schema.js";
import { reviewJob } from "./lib/review.js";
import { runBenchmark, summarise } from "./lib/benchmark.js";
import { COLUMNS, summaryCells, resultsMarkdown } from "./lib/report.js";
import { TASKS, SAMPLE_CV } from "./lib/tasks.js";
import { $, $$, esc, scoreClass, toast, download } from "./lib/ui.js";

let apiKey = "", profiles = [], benchRows = [];

/* ---------------- setup ---------------- */
function showTab() {
  const tab = location.hash === "#compare" ? "compare" : "review";
  $("#tab-review").classList.toggle("hidden", tab !== "review");
  $("#tab-compare").classList.toggle("hidden", tab !== "compare");
  $$("nav a[data-tab]").forEach(a => a.classList.toggle("on", a.dataset.tab === tab));
}

function showKey() {
  $("#keySummary").textContent = apiKey ? "Gemini API key: saved" : "Gemini API key: add one to start";
  $("#keyBox").open = !apiKey;
}

function needKey() {
  if (apiKey) return false;
  $("#keyBox").open = true;
  $("#key").focus();
  toast("Add your Gemini API key first");
  return true;
}

async function load() {
  const saved = await chrome.storage.local.get({ geminiKey: "", aiJob: null });
  const s = await get("profiles", "activeProfileId");
  apiKey = saved.geminiKey;
  profiles = [...s.profiles.filter(p => p.cvText?.trim()), { id: "sample", name: "Sample CV (made up)", cvText: SAMPLE_CV }];
  $("#cv").innerHTML = profiles.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("");
  if (profiles.some(p => p.id === s.activeProfileId)) $("#cv").value = s.activeProfileId;
  const options = Object.entries(MODELS).map(([id, m]) => `<option value="${id}">${esc(m.label)}</option>`).join("");
  for (const id of ["#model", "#modelA", "#modelB"]) $(id).innerHTML = options;
  $("#modelB").value = "gemini-3.1-flash-lite";
  if (saved.aiJob) for (const k of ["title", "company", "text"]) $("#" + k).value = saved.aiJob[k] || "";
  $("#form").dataset.location = saved.aiJob?.location || "";
  $("#taskInfo").textContent = `${TASKS.length} made-up jobs with answers worked out by hand. Both models get the same jobs and the same sample CV.`;
  showKey();
  showTab();
}

$("#saveKey").onclick = async () => {
  apiKey = $("#key").value.trim();
  await chrome.storage.local.set({ geminiKey: apiKey });
  $("#key").value = "";
  showKey();
  toast(apiKey ? "Key saved" : "Key removed");
};
window.addEventListener("hashchange", showTab);

/* ---------------- review ---------------- */
const MODE = { remote: "Remote", hybrid: "Hybrid", onsite: "On site", not_stated: "Work mode not stated" };

// Draws a full result, or a half-finished one while it streams. Every field may still be missing.
function renderReview(v, live) {
  const list = (items, quote) => (Array.isArray(items) ? items : []).map(x => `<li><b>${esc(x?.skill)}</b> ${x?.[quote] ? `<q>${esc(x[quote])}</q>` : ""}</li>`).join("");
  const strengths = list(v.strengths, "cv_quote"), gaps = list(v.gaps, "job_quote");
  $("#result").className = live ? "live" : "";
  $("#result").innerHTML = `
    <div class="row">
      ${Number.isInteger(v.fit_score) ? `<div class="score ${scoreClass(v.fit_score)}">${v.fit_score}</div>` : ""}
      <div><div class="verdict">${v.verdict ? esc(v.verdict[0].toUpperCase() + v.verdict.slice(1)) : ""}</div>
      <div class="muted">${v.min_years !== undefined ? (v.min_years ? `${esc(v.min_years)}+ years` : "No minimum years") : ""}${v.work_mode ? ` · ${esc(MODE[v.work_mode] || v.work_mode)}` : ""}</div></div>
    </div>
    ${v.summary ? `<p>${esc(v.summary)}</p>` : ""}
    ${strengths ? `<h3>You have</h3><ul>${strengths}</ul>` : ""}
    ${gaps ? `<h3>You are missing</h3><ul>${gaps}</ul>` : ""}
    ${v.cover_note ? `<h3>Cover note</h3><p>${esc(v.cover_note)}</p>` : ""}`;
}

function step(cls, html) {
  $("#log").insertAdjacentHTML("beforeend", `<div class="step ${cls}">${html}</div>`);
}

$("#form").onsubmit = async e => {
  e.preventDefault();
  if (needKey()) return;
  const cv = profiles.find(p => p.id === $("#cv").value).cvText;
  const job = { title: $("#title").value, company: $("#company").value, location: $("#form").dataset.location, text: $("#text").value };
  const model = $("#model").value;
  $("#go").disabled = true;
  $("#log").innerHTML = $("#result").innerHTML = "";
  $("#raw").textContent = "";
  $("#raw").classList.remove("hidden");
  try {
    const r = await reviewJob({ apiKey, model, cv, job, breakFirst: $("#breakFirst").checked }, {
      onAttempt: n => step("", n === 1 ? `<b>Try 1:</b> ${esc(MODELS[model].label)} is writing…` : "<b>Try 2:</b> asked again, with the error message included"),
      onNote: m => step("", esc(m)),
      onText: t => {
        $("#raw").textContent = t;
        $("#raw").scrollTop = $("#raw").scrollHeight;
        const v = parsePartial(t);
        if (v && typeof v === "object") renderReview(v, true);
      },
      onCheck: c => step(c.ok ? "good" : "bad", c.ok ? "<b>Check passed:</b> the JSON follows the schema and every quote is real" : `<b>Check failed:</b><ul>${c.errors.map(x => `<li>${esc(x)}</li>`).join("")}</ul>`),
    });
    if (r.ok) renderReview(r.value, false);
    else {
      $("#result").className = "";
      $("#result").innerHTML = "<p><b>No reliable review.</b> Gemini's reply failed the check twice, so it is not shown as a result. Please read this posting yourself or try again.</p>";
    }
    step("", `<span class="muted">First text after ${(r.firstMs / 1000).toFixed(1)} s · finished in ${(r.totalMs / 1000).toFixed(1)} s · ${r.tokens.input + r.tokens.output} tokens · $${r.cost.toFixed(5)} at paid prices</span>`);
  } catch (err) {
    $("#result").innerHTML = "";
    step("bad", `<b>Could not finish:</b> ${esc(err.message)}`);
  }
  $("#go").disabled = false;
};

/* ---------------- compare models ---------------- */
const table = (head, rows) => `<tr>${head.map(h => `<th>${esc(h)}</th>`).join("")}</tr>` + rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("");

$("#runBench").onclick = async () => {
  if (needKey()) return;
  const models = [$("#modelA").value, $("#modelB").value];
  if (models[0] === models[1]) { toast("Choose two different models"); return; }
  $("#runBench").disabled = true;
  $("#saveBench").classList.add("hidden");
  const total = TASKS.length * models.length;
  $("#benchInfo").textContent = `Running ${total} reviews…`;
  benchRows = await runBenchmark({
    apiKey, models, pauseMs: 1500,
    onRow: (_row, rows) => {
      $("#benchInfo").textContent = rows.length < total ? `Finished ${rows.length} of ${total}…` : `Finished ${total} reviews.`;
      $("#summary").innerHTML = table(COLUMNS, summarise(rows).map(summaryCells));
      $("#rows").innerHTML = table(["Task", "Model", "Success", "Valid first try", "Time", "What went wrong"], [...rows].reverse().map(r => r.error
        ? [r.task, r.model, "not run", "", "", r.error]
        : [r.task, r.model, r.success ? "yes" : "no", r.validFirst ? "yes" : "no", `${(r.totalMs / 1000).toFixed(1)} s`, [...r.attempts.flatMap(a => a.errors), ...r.wrong].join("; ")]));
    },
  });
  $("#runBench").disabled = false;
  $("#saveBench").classList.remove("hidden");
};
$("#saveBench").onclick = () => download("benchmark.md", resultsMarkdown(benchRows, new Date()), "text/markdown");

load();
