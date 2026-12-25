// Turns benchmark rows into the Markdown table that goes in the repository.
import { summarise } from "./benchmark.js";

const pct = (n, of) => (of ? `${n}/${of} (${Math.round((n / of) * 100)}%)` : "not run");
const sec = ms => `${(ms / 1000).toFixed(1)} s`;

export const COLUMNS = ["Model", "Success", "Valid JSON, first try", "Valid JSON, after retry", "First text", "Full reply", "Cost per 1,000 reviews"];

export function summaryCells(s) {
  return [s.model + (s.notRun ? ` (${s.notRun} not run)` : ""), pct(s.success, s.tasks), pct(s.validFirst, s.tasks), pct(s.validFinal, s.tasks), sec(s.firstMs), sec(s.totalMs), `$${s.cost.toFixed(2)}`];
}

const line = cells => `| ${cells.map(c => String(c).replace(/\|/g, "\\|").replace(/\n/g, " ")).join(" | ")} |`;

export function resultsMarkdown(rows, date, rounds = 1) {
  const out = ["# Results: same tasks, two models", "", `Run on ${date.toISOString().slice(0, 10)}. Each model did each task ${rounds === 1 ? "once" : `${rounds} times`}, with thinking level "low". Tasks 9 to 12 were added after both models passed all of the first eight.`, "",
    line(COLUMNS), line(COLUMNS.map(() => "---")), ...summarise(rows).map(s => line(summaryCells(s))), "",
    "- **Success**: the reply is valid and the verdict, years, work mode and main gap match the answers worked out by hand in `lib/tasks.js`.",
    "- **Valid JSON**: the reply parses, follows the schema, quotes only words that are really in the CV or posting, and the verdict agrees with the score.",
    "- **First text / Full reply**: average time until text starts to appear, and until the result is ready, including a retry if there was one.",
    "- **Cost**: from the token counts Gemini reports and its paid prices. On the free tier it is $0.", "",
    "## Every task", "", line(["Task", "Model", "Success", "Valid first try", "Time", "What went wrong"]), line(Array(6).fill("---"))];
  for (const r of rows) {
    if (r.error) { out.push(line([r.task, r.model, "not run", "", "", r.error])); continue; }
    const why = [...r.attempts.filter(a => !a.ok).map(a => `Try ${a.n} failed: ${a.errors.join("; ")}`), ...r.wrong].join(". ");
    out.push(line([r.task, r.model, r.success ? "yes" : "no", r.validFirst ? "yes" : "no", sec(r.totalMs), why]));
  }
  return out.join("\n") + "\n";
}
