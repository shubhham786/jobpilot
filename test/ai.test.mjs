import test from "node:test";
import assert from "node:assert/strict";
import { checkReply, parsePartial } from "../lib/schema.js";
import { reviewJob, hideContacts } from "../lib/review.js";

const cv = "Backend developer with 3 years of experience in Java.";
const job = { title: "Engineer", text: "You need Java and Kafka." };
const good = {
  verdict: "apply", fit_score: 80, summary: "A good fit because the CV shows Java.", min_years: 0, work_mode: "not_stated",
  strengths: [{ skill: "Java", cv_quote: "experience in Java" }], gaps: [{ skill: "Kafka", job_quote: "Java and Kafka" }],
  cover_note: "I have three years of Java experience and I would like to apply for this role.",
};
const src = { cv, posting: job.text };
const errs = change => checkReply(JSON.stringify({ ...good, ...change }), src).errors.join("\n");

test("a correct reply passes", () => assert.deepEqual(checkReply(JSON.stringify(good), src).errors, []));

test("text that is not JSON fails", () => assert.match(checkReply("Sure! {", src).errors[0], /not valid JSON/));

test("null and arrays fail without crashing", () => {
  assert.equal(checkReply("null", src).ok, false);
  assert.equal(checkReply("[]", src).ok, false);
});

test("wrong types, missing, extra and out-of-range fields fail", () => {
  assert.match(errs({ fit_score: "80" }), /must be integer/);
  assert.match(errs({ fit_score: 120 }), /maximum is 100/);
  assert.match(errs({ verdict: "yes" }), /must be one of/);
  assert.match(errs({ mood: "happy" }), /not in the schema/);
  assert.match(errs({ summary: undefined }), /summary is missing/);
  assert.match(errs({ gaps: [{ skill: "Kafka" }] }), /gaps\[0\]\.job_quote is missing/);
});

test("made-up quotes and a verdict that disagrees with the score fail", () => {
  assert.match(errs({ strengths: [{ skill: "Go", cv_quote: "expert in Go" }] }), /not in the CV/);
  assert.match(errs({ gaps: [{ skill: "AWS", job_quote: "AWS needed" }] }), /not in the job posting/);
  assert.match(errs({ verdict: "skip" }), /means "apply"/);
});

test("every cut of a streamed reply previews without crashing", () => {
  const text = JSON.stringify(good, null, 1);
  for (let i = 1; i <= text.length; i++) assert.ok(parsePartial(text.slice(0, i)), `nothing at ${i}`);
  assert.deepEqual(parsePartial(text), good);
  assert.equal(parsePartial('{"verdict":"app').verdict, "app");
});

function fake(replies) {
  const seen = [];
  const call = async o => {
    seen.push(structuredClone(o.contents));
    return { text: replies.shift(), firstMs: 1, totalMs: 2, tokens: { input: 10, output: 5 } };
  };
  return { call, seen };
}

test("a failed reply is retried once, with the error message", async () => {
  const { call, seen } = fake([JSON.stringify({ ...good, verdict: "yes" }), JSON.stringify(good)]);
  const r = await reviewJob({ model: "gemini-3.5-flash-lite", cv, job, call });
  assert.equal(r.ok, true);
  assert.equal(r.attempts.length, 2);
  assert.equal(seen[1].length, 3);
  assert.match(seen[1][2].parts[0].text, /must be one of: apply, maybe, skip/);
});

test("it stops after one retry and hands back", async () => {
  const { call, seen } = fake(["no", "no", "no"]);
  const r = await reviewJob({ model: "gemini-3.5-flash-lite", cv, job, call });
  assert.equal(r.ok, false);
  assert.equal(r.value, null);
  assert.equal(seen.length, 2);
});

test("contact details are hidden, years are kept", () => {
  assert.equal(hideContacts("a.b@c.com +91 98765 43210 https://x.y/z 2019 - 2023, 3 years"), "[email] [phone] [link] 2019 - 2023, 3 years");
});
