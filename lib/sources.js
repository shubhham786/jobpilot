// Fetch openings from public job-board feeds and normalise them to one shape:
// { id, company, title, location, url, applyUrl, postedAt, text }

import { stripHtml } from "./matcher.js";

async function getJson(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

const fetchers = {
  async greenhouse(c) {
    const j = await getJson(`https://boards-api.greenhouse.io/v1/boards/${c.slug}/jobs?content=true`);
    return j.jobs.map(x => ({
      id: `gh:${c.slug}:${x.id}`, company: c.name, title: x.title,
      location: x.location?.name || "", url: x.absolute_url, applyUrl: x.absolute_url,
      postedAt: x.first_published || x.updated_at, text: stripHtml(x.content),
    }));
  },
  async lever(c) {
    const j = await getJson(`https://api.lever.co/v0/postings/${c.slug}?mode=json`);
    return j.map(x => ({
      id: `lv:${c.slug}:${x.id}`, company: c.name, title: x.text,
      location: (x.categories?.allLocations || [x.categories?.location]).filter(Boolean).join(", ") + (x.workplaceType === "remote" ? " (Remote)" : ""),
      url: x.hostedUrl, applyUrl: x.applyUrl || x.hostedUrl,
      postedAt: x.createdAt ? new Date(x.createdAt).toISOString() : null,
      text: [x.descriptionPlain, ...(x.lists || []).map(l => l.text + " " + stripHtml(l.content)), x.additionalPlain].join(" "),
    }));
  },
  async ashby(c) {
    const j = await getJson(`https://api.ashbyhq.com/posting-api/job-board/${c.slug}`);
    return j.jobs.filter(x => x.isListed !== false).map(x => ({
      id: `ab:${c.slug}:${x.id}`, company: c.name, title: x.title,
      location: [x.location, ...(x.secondaryLocations || []).map(s => s.location)].filter(Boolean).join(", ") + (x.isRemote ? " (Remote)" : ""),
      url: x.jobUrl, applyUrl: x.applyUrl || x.jobUrl, postedAt: x.publishedAt,
      text: x.descriptionPlain || stripHtml(x.descriptionHtml),
    }));
  },
  async workable(c) {
    const j = await getJson(`https://apply.workable.com/api/v1/widget/accounts/${c.slug}`);
    return (j.jobs || []).map(x => ({
      id: `wk:${c.slug}:${x.shortcode}`, company: c.name, title: x.title,
      location: [x.city, x.country].filter(Boolean).join(", ") + (x.telecommuting ? " (Remote)" : ""),
      url: x.url, applyUrl: x.application_url || x.url, postedAt: x.published_on,
      text: [x.department, x.function, x.industry].filter(Boolean).join(" "), // feed has no description
    }));
  },
  async smartrecruiters(c) {
    const all = [];
    for (let offset = 0; offset < 1000; offset += 100) {
      const j = await getJson(`https://api.smartrecruiters.com/v1/companies/${c.slug}/postings?limit=100&offset=${offset}`);
      all.push(...(j.content || []));
      if (all.length >= j.totalFound || !(j.content || []).length) break;
    }
    return all.map(x => ({
      id: `sr:${c.slug}:${x.id}`, company: c.name, title: x.name,
      location: x.location?.fullLocation || x.location?.city || "",
      url: `https://jobs.smartrecruiters.com/${c.slug}/${x.id}`, applyUrl: `https://jobs.smartrecruiters.com/${c.slug}/${x.id}`,
      postedAt: x.releasedDate,
      text: [x.function?.label, x.department?.label, x.experienceLevel?.label].filter(Boolean).join(" "),
    }));
  },
};

export async function fetchCompany(company) {
  const f = fetchers[company.provider];
  if (!f) throw new Error("No public feed (careers link only)");
  return f(company);
}

export function canFetch(company) {
  return !!fetchers[company.provider];
}
