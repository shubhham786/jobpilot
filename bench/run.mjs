// Runs the task set from the command line and writes results/. Node 20 or newer.
// Usage: put GEMINI_API_KEY=your-key in a file called .env, then: node bench/run.mjs [rounds] [model model ...]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { runBenchmark } from "../lib/benchmark.js";
import { resultsMarkdown } from "../lib/report.js";

const root = new URL("..", import.meta.url);
let apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  try { apiKey = readFileSync(new URL(".env", root), "utf8").match(/^GEMINI_API_KEY=(.+)$/m)?.[1].trim(); } catch { /* no .env file */ }
}
if (!apiKey) { console.error("No key found. Add GEMINI_API_KEY=your-key to .env"); process.exit(1); }

const args = process.argv.slice(2);
const rounds = /^\d+$/.test(args[0]) ? Number(args.shift()) : 1;
const models = args.length ? args : ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
const rows = await runBenchmark({
  apiKey, models, rounds, pauseMs: 1500,
  onRow: r => console.log(r.model, "|", r.task, "|", r.error || `${r.success ? "success" : "wrong: " + r.wrong.join("; ")} | valid first try: ${r.validFirst} | ${r.totalMs} ms`),
});
mkdirSync(new URL("results/", root), { recursive: true });
writeFileSync(new URL("results/benchmark.md", root), resultsMarkdown(rows, new Date(), rounds));
writeFileSync(new URL("results/benchmark.json", root), JSON.stringify(rows, null, 2));
console.log("Saved results/benchmark.md and results/benchmark.json");
