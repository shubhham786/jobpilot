import { matchLocation, hasLocationFilter } from "./location.js";
// Keyword-based matching. No AI, no network: everything runs locally.

// Skill dictionary. Each entry: canonical name -> aliases that mean the same thing.
export const SKILLS = {
  // Languages
  "python": [], "java": [], "javascript": ["js"], "typescript": ["ts"], "golang": ["go lang"],
  "rust": [], "c++": ["cpp"], "c#": ["csharp"], "kotlin": [], "swift": [], "scala": [], "ruby": [],
  "php": [], "sql": [], "bash": ["shell scripting"], "html": [], "css": [], "dart": [], "matlab": [],
  // AI / ML / GenAI
  "machine learning": ["ml"], "deep learning": [], "generative ai": ["genai", "gen ai"],
  "llm": ["llms", "large language model", "large language models"], "nlp": ["natural language processing"],
  "computer vision": [], "rag": ["retrieval augmented generation", "retrieval-augmented generation"],
  "prompt engineering": [], "fine-tuning": ["fine tuning", "finetuning"], "agents": ["ai agents", "agentic"],
  "langchain": [], "llamaindex": ["llama index"], "langgraph": [], "mcp": ["model context protocol"],
  "openai api": [], "transformers": ["hugging face", "huggingface"], "pytorch": [], "tensorflow": [],
  "keras": [], "jax": [], "scikit-learn": ["sklearn"], "pandas": [], "numpy": [], "vector database": ["vector databases", "vector db", "vector store", "vector stores"],
  "pinecone": [], "faiss": [], "chromadb": ["chroma"], "embeddings": [], "evals": ["llm evaluation"],
  "mlops": [], "reinforcement learning": ["rlhf"], "statistics": [], "data science": [], "data analysis": [],
  // Data
  "spark": ["pyspark", "apache spark"], "kafka": [], "airflow": [], "dbt": [], "snowflake": [], "databricks": [],
  "bigquery": [], "hadoop": [], "etl": [], "data engineering": [], "data pipelines": ["data pipeline"],
  "postgresql": ["postgres"], "mysql": [], "mongodb": [], "redis": [], "elasticsearch": [], "cassandra": [],
  "dynamodb": [], "tableau": [], "power bi": ["powerbi"], "microsoft excel": ["ms excel", "advanced excel"],
  // Backend / web
  "node.js": ["nodejs", "node js"], "react": ["react.js", "reactjs"], "next.js": ["nextjs"], "angular": [],
  "vue": ["vue.js", "vuejs"], "django": [], "flask": [], "fastapi": [], "spring boot": [], "express.js": ["expressjs"],
  "graphql": [], "rest api": ["rest apis", "restful"], "grpc": [], "microservices": [], "distributed systems": [],
  "system design": [], "react native": [], "flutter": [], "android": [], "ios": [],
  // Cloud / infra
  "aws": ["amazon web services"], "gcp": ["google cloud"], "azure": [], "docker": [], "kubernetes": ["k8s"],
  "terraform": [], "ci/cd": ["cicd", "continuous integration"], "linux": [], "git": [],
  "devops": [], "sre": ["site reliability"], "serverless": [], "observability": [], "cybersecurity": ["application security", "appsec"],
  // Product / general
  "product management": [], "agile": ["scrum"], "a/b testing": ["ab testing", "experimentation"],
  "chrome extension": ["chrome extensions", "browser extension"], "figma": [], "ux": ["user experience"],
};

const STOP = new Set(["and", "or", "of", "the", "a", "an", "for", "in", "at", "to", "with", "-", "&", "/", "i", "ii", "iii", "iv"]);

// Title words that mean the same thing for role matching.
const TITLE_SYNONYMS = [
  [/\bsde\b|\bswe\b/g, "software engineer"],
  [/\bdeveloper\b|\bdev\b|\bprogrammer\b/g, "engineer"],
  [/\bgen\s?ai\b|\bgenerative ai\b|\bllms?\b|\bartificial intelligence\b|\bapplied ai\b/g, "ai"],
  [/\bmachine learning\b|\bml\b/g, "ml"],
  [/\bai\/ml\b|\bml\/ai\b/g, "ai ml"],
  [/\bfront[\s-]?end\b/g, "frontend"], [/\bback[\s-]?end\b/g, "backend"], [/\bfull[\s-]?stack\b/g, "fullstack"],
  [/\bsr\.?\b/g, "senior"], [/\bjr\.?\b/g, "junior"], [/\bmgr\b/g, "manager"],
];
const RELATED = { ai: ["ml"], ml: ["ai"] }; // half credit
const SENIORITY = new Set(["senior", "junior", "staff", "principal", "lead", "head", "intern", "associate"]);

function esc(s) { return s.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&"); }

const regexCache = new Map();
function termRegex(term) {
  if (!regexCache.has(term)) {
    regexCache.set(term, new RegExp(`(?<![a-z0-9+#.])${esc(term.toLowerCase())}(?![a-z0-9+#])`, "i"));
  }
  return regexCache.get(term);
}

export function stripHtml(html) {
  if (!html) return "";
  return String(html)
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
    .replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Find dictionary skills (plus any extra custom keywords) inside a block of text.
export function extractSkills(text, extraKeywords = []) {
  const t = " " + String(text || "").toLowerCase() + " ";
  const found = new Set();
  for (const [skill, aliases] of Object.entries(SKILLS)) {
    if ([skill, ...aliases].some(a => termRegex(a).test(t))) found.add(skill);
  }
  for (const k of extraKeywords) {
    const kw = String(k).trim().toLowerCase();
    if (kw && termRegex(kw).test(t)) found.add(canonical(kw));
  }
  return [...found];
}

// Map an alias to its canonical skill name ("genai" -> "generative ai").
export function canonical(word) {
  const w = String(word).trim().toLowerCase();
  if (SKILLS[w]) return w;
  for (const [skill, aliases] of Object.entries(SKILLS)) if (aliases.includes(w)) return skill;
  return w;
}

export function profileKeywords(profile) {
  const fromCv = extractSkills(profile.cvText || "", profile.customKeywords || []);
  const custom = (profile.customKeywords || []).map(canonical).filter(Boolean);
  const removed = new Set((profile.removedKeywords || []).map(canonical));
  return [...new Set([...fromCv, ...custom])].filter(k => !removed.has(k));
}

export function titleTokens(title) {
  let t = " " + String(title || "").toLowerCase().replace(/[(),|:]/g, " ") + " ";
  for (const [re, rep] of TITLE_SYNONYMS) t = t.replace(re, rep);
  return t.split(/[\s,/–-]+/).filter(w => w && !STOP.has(w));
}

// How well does a job title fit one of the target roles? 0..1
export function titleScore(jobTitle, targetRoles = []) {
  const jt = new Set(titleTokens(jobTitle));
  let best = 0;
  for (const role of targetRoles) {
    const rt = titleTokens(role).filter(w => !SENIORITY.has(w));
    if (!rt.length) continue;
    let hit = 0;
    for (const w of rt) {
      if (jt.has(w)) hit += 1;
      else if ((RELATED[w] || []).some(r => jt.has(r))) hit += 0.5;
    }
    best = Math.max(best, hit / rt.length);
  }
  return best;
}

// Kept for older code paths: true if the job location fits a simple list of places.
export function locationMatches(jobLocation, locations = []) {
  return matchLocation(jobLocation, { locations }).ok;
}

// Score one job against one CV profile. job = {title, location, skills[], excludeHit?}
export function scoreJob(job, profile, kw = profileKeywords(profile)) {
  const mine = new Set(kw);
  const jobSkills = job.skills || [];
  const matched = jobSkills.filter(s => mine.has(s));
  const missing = jobSkills.filter(s => !mine.has(s));
  const ts = titleScore(job.title, profile.targetRoles || []);
  const lm = matchLocation(job.location, profile);
  const loc = lm.ok ? 1 : 0;
  let score;
  if (jobSkills.length) {
    // Coverage of what the job asks for, softened so 6+ matches is already strong.
    const coverage = Math.min(1, matched.length / Math.min(jobSkills.length, 8));
    score = 0.45 * coverage + 0.4 * ts + 0.15 * loc;
  } else {
    score = 0.8 * ts + 0.2 * loc; // no description available (title only)
  }
  const ex = (profile.excludeWords || []).map(w => w.trim().toLowerCase()).filter(Boolean);
  const excluded = ex.find(w => termRegex(w).test(String(job.title).toLowerCase()));
  if (excluded) score *= 0.3;
  return {
    score: Math.round(score * 100),
    matched, missing,
    titleFit: Math.round(ts * 100),
    locationOk: lm.ok,
    locationWhy: lm.why,
    // true when this profile has a country/city filter and the job is somewhere else
    outsideLocation: !lm.ok && hasLocationFilter(profile),
    excluded: excluded || null,
  };
}

// Pick the profile that fits a job best.
export function bestProfile(job, profiles) {
  let best = null;
  for (const p of profiles) {
    const r = scoreJob(job, p);
    const better = !best || (r.outsideLocation === best.result.outsideLocation ? r.score > best.result.score : !r.outsideLocation);
    if (better) best = { profile: p, result: r };
  }
  return best;
}

// Build a job-specific version of a CV (keyword based, honest: it only reorders and highlights).
export function tailorCv(profile, job, result) {
  const kw = profileKeywords(profile);
  const matched = result.matched;
  const rest = kw.filter(k => !matched.includes(k));
  const lines = [];
  const p = profile.personal || {};
  if (p.fullName) lines.push(p.fullName.toUpperCase());
  const contact = [p.email, p.phone, p.location, p.linkedin, p.github, p.portfolio].filter(Boolean).join(" | ");
  if (contact) lines.push(contact);
  lines.push("");
  lines.push(`TARGET ROLE: ${job.title} at ${job.company}`);
  lines.push("");
  lines.push("SUMMARY");
  const top = matched.slice(0, 5).join(", ");
  lines.push(`${profile.summary || (profile.targetRoles || [])[0] || "Engineer"}${top ? ` with hands-on experience in ${top}.` : "."}`);
  lines.push("");
  lines.push("KEY SKILLS (most relevant to this role first)");
  lines.push([...matched, ...rest].join(" · "));
  lines.push("");
  lines.push("EXPERIENCE & PROJECTS");
  lines.push((profile.cvText || "").trim());
  const note = [];
  note.push("");
  note.push("------------------------------------------------------------");
  note.push("NOTE TO SELF (delete before sending)");
  note.push(`Match score: ${result.score}/100. Matched: ${matched.join(", ") || "none"}.`);
  if (result.missing.length) note.push(`This posting also asks for: ${result.missing.join(", ")}. Add them only if you really have them.`);
  return lines.join("\n") + "\n" + note.join("\n");
}
