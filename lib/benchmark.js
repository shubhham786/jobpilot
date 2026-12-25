// Runs the same task set on each model and builds the results table.
import { reviewJob } from "./review.js";
import { TASKS, SAMPLE_CV } from "./tasks.js";

const has = (list, words) => words.some(w => list.some(x => x.skill.toLowerCase().includes(w)));

// A task succeeds when the reply is valid AND the answers match the ones worked out by hand in tasks.js.
export function gradeTask(task, value) {
  const wrong = [];
  const e = task.expect;
  if (!e.verdict.includes(value.verdict)) wrong.push(`verdict ${value.verdict}, expected ${e.verdict.join(" or ")}`);
  if (value.min_years !== e.min_years) wrong.push(`min_years ${value.min_years}, expected ${e.min_years}`);
  if (value.work_mode !== e.work_mode) wrong.push(`work_mode ${value.work_mode}, expected ${e.work_mode}`);
  if (e.gap && !has(value.gaps, e.gap)) wrong.push(`gaps do not mention ${e.gap[0]}`);
  return wrong;
}

async function runTask(apiKey, model, task) {
  try {
    const r = await reviewJob({ apiKey, model, cv: SAMPLE_CV, job: task.job });
    const wrong = r.ok ? gradeTask(task, r.value) : ["no valid reply after the retry"];
    return { task: task.id, model, success: !wrong.length, wrong, validFirst: r.attempts[0].ok, validFinal: r.ok, firstMs: r.firstMs, totalMs: r.totalMs, tokens: r.tokens, cost: r.cost, attempts: r.attempts };
  } catch (e) {
    return { task: task.id, model, error: e.message };
  }
}

// All models get a task at the same moment, so they are compared under the same conditions.
export async function runBenchmark({ apiKey, models, tasks = TASKS, rounds = 1, onRow, pauseMs = 0 }) {
  const rows = [];
  for (const task of Array(rounds).fill(tasks).flat()) {
    await Promise.all(models.map(async model => {
      const row = await runTask(apiKey, model, task);
      rows.push(row);
      onRow?.(row, rows);
    }));
    if (pauseMs) await new Promise(r => setTimeout(r, pauseMs));
  }
  return rows;
}

// One line per model. Calls that never reached the model (busy or network) are counted apart, not as wrong answers.
export function summarise(rows) {
  return [...new Set(rows.map(r => r.model))].map(model => {
    const all = rows.filter(r => r.model === model), done = all.filter(r => !r.error);
    const avg = f => (done.length ? done.reduce((a, r) => a + f(r), 0) / done.length : 0);
    return {
      model, tasks: done.length, notRun: all.length - done.length,
      success: done.filter(r => r.success).length, validFirst: done.filter(r => r.validFirst).length, validFinal: done.filter(r => r.validFinal).length,
      firstMs: avg(r => r.firstMs), totalMs: avg(r => r.totalMs), cost: avg(r => r.cost) * 1000,
    };
  });
}
