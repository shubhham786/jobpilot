// Default watch list. "api" companies were checked live on 12 Dec 2026 and returned openings.
// "link" companies have no public job feed, so the extension opens their careers search instead.
// {q} is replaced by the search role, {l} by the location.

const gh = (name, slug, group) => ({ name, provider: "greenhouse", slug, group });
const lv = (name, slug, group) => ({ name, provider: "lever", slug, group });
const ab = (name, slug, group) => ({ name, provider: "ashby", slug, group });
const wk = (name, slug, group) => ({ name, provider: "workable", slug, group });
const sr = (name, slug, group) => ({ name, provider: "smartrecruiters", slug, group });
const link = (name, url, group) => ({ name, provider: "link", url, group });

export const DEFAULT_COMPANIES = [
  // AI labs and AI-first companies
  gh("Anthropic", "anthropic", "AI labs"),
  ab("OpenAI", "openai", "AI labs"),
  ab("Perplexity", "perplexity", "AI labs"),
  ab("Cohere", "cohere", "AI labs"),
  wk("Hugging Face", "huggingface", "AI labs"),
  gh("Databricks", "databricks", "AI labs"),
  gh("Scale AI", "scaleai", "AI labs"),
  gh("Together AI", "togetherai", "AI labs"),
  ab("ElevenLabs", "elevenlabs", "AI labs"),
  ab("Sarvam AI", "sarvam", "AI labs"),
  ab("Cognition", "cognition", "AI labs"),
  ab("LangChain", "langchain", "AI labs"),
  ab("Harvey", "harvey", "AI labs"),
  ab("Sierra", "sierra", "AI labs"),
  ab("Decagon", "decagon", "AI labs"),
  ab("Writer", "writer", "AI labs"),
  ab("Modal", "modal", "AI labs"),
  ab("Pinecone", "pinecone", "AI labs"),
  ab("LlamaIndex", "llamaindex", "AI labs"),
  ab("Physical Intelligence", "physicalintelligence", "AI labs"),
  link("Mistral AI", "https://mistral.ai/careers", "AI labs"),

  // Big tech (no public feed, careers search links)
  link("Google", "https://www.google.com/about/careers/applications/jobs/results/?q={q}&location={l}", "Big tech"),
  link("Microsoft", "https://jobs.careers.microsoft.com/global/en/search?q={q}&lc={l}", "Big tech"),
  link("Amazon", "https://www.amazon.jobs/en/search?base_query={q}&loc_query={l}", "Big tech"),
  link("Meta", "https://www.metacareers.com/jobs?q={q}", "Big tech"),
  link("Apple", "https://jobs.apple.com/en-in/search?search={q}", "Big tech"),
  link("NVIDIA", "https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite?q={q}", "Big tech"),
  link("Uber", "https://www.uber.com/us/en/careers/list/?query={q}", "Big tech"),
  link("Atlassian", "https://www.atlassian.com/company/careers/all-jobs?search={q}", "Big tech"),

  // India product companies
  sr("Swiggy", "Swiggy", "India"),
  lv("Meesho", "meesho", "India"),
  lv("Paytm", "paytm", "India"),
  lv("CRED", "cred", "India"),
  gh("Groww", "groww", "India"),
  gh("InMobi", "inmobi", "India"),
  gh("Druva", "druva", "India"),
  link("Flipkart", "https://www.flipkartcareers.com/#!/joblist", "India"),
  link("Razorpay", "https://razorpay.com/jobs/", "India"),
  link("Zerodha", "https://zerodha.com/careers/", "India"),
  link("PhonePe", "https://www.phonepe.com/careers/job-openings/", "India"),
  link("Zomato", "https://www.zomato.com/careers", "India"),

  // Global startups and scale-ups
  gh("Stripe", "stripe", "Startups"),
  gh("Figma", "figma", "Startups"),
  ab("Notion", "notion", "Startups"),
  ab("Linear", "linear", "Startups"),
  ab("Replit", "replit", "Startups"),
  ab("Ramp", "ramp", "Startups"),
  ab("Supabase", "supabase", "Startups"),
  ab("PostHog", "posthog", "Startups"),
  gh("Vercel", "vercel", "Startups"),
  gh("Cloudflare", "cloudflare", "Startups"),
  gh("Datadog", "datadog", "Startups"),
  gh("MongoDB", "mongodb", "Startups"),
  gh("Elastic", "elastic", "Startups"),
  gh("GitLab", "gitlab", "Startups"),
  gh("Coinbase", "coinbase", "Startups"),
  gh("Airbnb", "airbnb", "Startups"),
  gh("Reddit", "reddit", "Startups"),
  gh("Pinterest", "pinterest", "Startups"),
  gh("Dropbox", "dropbox", "Startups"),
  gh("Twilio", "twilio", "Startups"),
  gh("Okta", "okta", "Startups"),
  gh("Rubrik", "rubrik", "Startups"),
  gh("Brex", "brex", "Startups"),
  gh("Waymo", "waymo", "Startups"),
  lv("Palantir", "palantir", "Startups"),
].map(c => ({ ...c, enabled: true }));

export const PROVIDERS = {
  greenhouse: "Greenhouse", lever: "Lever", ashby: "Ashby", workable: "Workable",
  smartrecruiters: "SmartRecruiters", link: "Careers page link",
};

// Job portals: one-click prefilled searches. You browse them yourself; nothing is scraped.
export const PORTALS = [
  { name: "LinkedIn", url: "https://www.linkedin.com/jobs/search/?keywords={q}&location={l}&f_TPR=r604800" },
  { name: "Naukri", url: "https://www.naukri.com/{qs}-jobs-in-{ls}" },
  { name: "Indeed", url: "https://in.indeed.com/jobs?q={q}&l={l}&fromage=7" },
  { name: "Glassdoor", url: "https://www.glassdoor.co.in/Job/jobs.htm?sc.keyword={q}&locKeyword={l}" },
  { name: "Wellfound", url: "https://wellfound.com/jobs?query={q}" },
  { name: "Instahyre", url: "https://www.google.com/search?q=site%3Ainstahyre.com+{q}+{l}" },
  { name: "Google Jobs", url: "https://www.google.com/search?q={q}+jobs+{l}&ibp=htl;jobs" },
  { name: "Cutshort", url: "https://www.google.com/search?q=site%3Acutshort.io+{q}+{l}" },
];

export function fillUrl(template, role, location) {
  const slug = s => String(s || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return template
    .replaceAll("{q}", encodeURIComponent(role || ""))
    .replaceAll("{l}", encodeURIComponent(location || ""))
    .replaceAll("{qs}", slug(role))
    .replaceAll("{ls}", slug(location || "india"));
}
