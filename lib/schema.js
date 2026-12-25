// The JSON shape every AI reply must follow, and the code that checks it.
// Gemini is given the schema too, but the reply is always checked here before anything is shown as a result.

export const REVIEW_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["verdict", "fit_score", "summary", "min_years", "work_mode", "strengths", "gaps", "cover_note"],
  properties: {
    verdict: { type: "string", enum: ["apply", "maybe", "skip"], description: "apply if fit_score is 65 or more, maybe if 40 to 64, skip if below 40" },
    fit_score: { type: "integer", minimum: 0, maximum: 100, description: "How well the CV fits this job" },
    summary: { type: "string", minLength: 20, maxLength: 400, description: "One or two plain sentences that explain the verdict" },
    min_years: { type: "integer", minimum: 0, maximum: 40, description: "Minimum total years of experience required for this exact opening, in whole years. Preferred years do not count. 0 if none are required." },
    work_mode: { type: "string", enum: ["remote", "hybrid", "onsite", "not_stated"] },
    strengths: {
      type: "array", minItems: 0, maxItems: 5, description: "What the CV already has that this job asks for",
      items: {
        type: "object", additionalProperties: false, required: ["skill", "cv_quote"],
        properties: {
          skill: { type: "string", minLength: 1, maxLength: 60 },
          cv_quote: { type: "string", minLength: 2, maxLength: 200, description: "Words copied exactly from the CV that prove it" },
        },
      },
    },
    gaps: {
      type: "array", minItems: 0, maxItems: 6, description: "What the job asks for that the CV does not show, most important first",
      items: {
        type: "object", additionalProperties: false, required: ["skill", "job_quote"],
        properties: {
          skill: { type: "string", minLength: 1, maxLength: 60 },
          job_quote: { type: "string", minLength: 2, maxLength: 200, description: "Words copied exactly from the job posting that ask for it" },
        },
      },
    },
    cover_note: { type: "string", minLength: 40, maxLength: 900, description: "Short cover note using only facts in the CV" },
  },
};

const typeOf = v => (Array.isArray(v) ? "array" : v === null ? "null" : Number.isInteger(v) ? "integer" : typeof v);

// Checks a value against the schema and returns a list of plain-language problems (empty = valid).
export function validateSchema(value, schema, path = "reply") {
  const t = typeOf(value);
  const okType = t === schema.type || (schema.type === "number" && t === "integer");
  if (!okType) return [`${path} must be ${schema.type}, but it is ${t}`];
  const errors = [];
  if (schema.enum && !schema.enum.includes(value)) errors.push(`${path} is ${JSON.stringify(value)}, but it must be one of: ${schema.enum.join(", ")}`);
  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) errors.push(`${path} is ${value}, but the minimum is ${schema.minimum}`);
    if (schema.maximum !== undefined && value > schema.maximum) errors.push(`${path} is ${value}, but the maximum is ${schema.maximum}`);
  }
  if (typeof value === "string") {
    if (value.trim().length < (schema.minLength ?? 0)) errors.push(`${path} is too short (minimum ${schema.minLength} characters)`);
    if (value.length > (schema.maxLength ?? Infinity)) errors.push(`${path} has ${value.length} characters, but the maximum is ${schema.maxLength}`);
  }
  if (t === "array") {
    if (value.length < (schema.minItems ?? 0)) errors.push(`${path} needs at least ${schema.minItems} items`);
    if (value.length > (schema.maxItems ?? Infinity)) errors.push(`${path} has ${value.length} items, but the maximum is ${schema.maxItems}`);
    value.forEach((v, i) => errors.push(...validateSchema(v, schema.items, `${path}[${i}]`)));
  }
  if (t === "object") {
    for (const k of schema.required || []) if (!Object.hasOwn(value, k)) errors.push(`${path}.${k} is missing`);
    for (const [k, v] of Object.entries(value)) {
      if (Object.hasOwn(schema.properties, k)) errors.push(...validateSchema(v, schema.properties[k], `${path}.${k}`));
      else if (schema.additionalProperties === false) errors.push(`${path}.${k} is not in the schema`);
    }
  }
  return errors;
}

// Compare quotes without caring about capitals, spacing or curly quotes.
const plain = s => String(s).toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[‐-―]/g, "-").replace(/\s+/g, " ").trim().replace(/[.,;:]+$/, "");

export const verdictFor = score => (score >= 65 ? "apply" : score >= 40 ? "maybe" : "skip");

// Rules a schema can't express: quotes must be real, and the verdict must agree with the score.
export function validateFacts(r, { cv, posting }) {
  const errors = [];
  const cvText = plain(cv), jobText = plain(posting);
  r.strengths.forEach((s, i) => { if (!cvText.includes(plain(s.cv_quote))) errors.push(`reply.strengths[${i}].cv_quote ${JSON.stringify(s.cv_quote)} is not in the CV. Copy the words exactly, as one unbroken piece.`); });
  r.gaps.forEach((g, i) => { if (!jobText.includes(plain(g.job_quote))) errors.push(`reply.gaps[${i}].job_quote ${JSON.stringify(g.job_quote)} is not in the job posting. Copy the words exactly, as one unbroken piece.`); });
  const want = verdictFor(r.fit_score);
  if (r.verdict !== want) errors.push(`reply.verdict is "${r.verdict}", but a fit_score of ${r.fit_score} means "${want}"`);
  return errors;
}

// Text in, checked result out: { ok, value, errors }.
export function checkReply(text, sources) {
  let value;
  try { value = JSON.parse(text); }
  catch (e) { return { ok: false, value: null, errors: [`The reply is not valid JSON: ${e.message}`] }; }
  let errors = validateSchema(value, REVIEW_SCHEMA);
  if (!errors.length) errors = validateFacts(value, sources);
  return { ok: !errors.length, value, errors };
}

// Reads JSON that is still arriving, by closing whatever is open. Only for the live preview, never as a result.
export function parsePartial(text) {
  let s = text;
  for (let tries = 0; tries < 40 && s; tries++) {
    const stack = []; let inStr = false, escd = false;
    for (const c of s) {
      if (inStr) { if (escd) escd = false; else if (c === "\\") escd = true; else if (c === '"') inStr = false; }
      else if (c === '"') inStr = true;
      else if (c === "{") stack.push("}"); else if (c === "[") stack.push("]");
      else if (c === "}" || c === "]") stack.pop();
    }
    const base = escd ? s.slice(0, -1) : s;
    try { return JSON.parse((inStr ? base + '"' : base.replace(/[\s,]+$/, "")) + stack.reverse().join("")); } catch { /* cut back and try again */ }
    const cut = Math.max(s.lastIndexOf(","), s.lastIndexOf("{"), s.lastIndexOf("["));
    if (cut < 0) return null;
    // Drop the unfinished part, but keep an opening bracket unless it was already the last character.
    s = s.slice(0, s[cut] === "," || cut === s.length - 1 ? cut : cut + 1);
  }
  return null;
}
