// Functions injected into the page you are viewing (only when you click a button in the popup).
// They must be self-contained: no imports, no outside variables.

// Read the job posting on the current page. Tries structured data first (most job sites,
// including LinkedIn, Naukri, Greenhouse, Lever and Workday pages, publish schema.org JobPosting).
export function extractJobFromPage() {
  const clean = s => String(s || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  let job = null;
  for (const el of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(el.textContent);
      const items = [data, ...(Array.isArray(data) ? data : []), ...(data["@graph"] || [])];
      const jp = items.find(x => x && (x["@type"] === "JobPosting" || (Array.isArray(x["@type"]) && x["@type"].includes("JobPosting"))));
      if (jp) {
        const loc = [].concat(jp.jobLocation || []).map(l => l.address ? [l.address.addressLocality, l.address.addressRegion, l.address.addressCountry?.name || l.address.addressCountry].filter(Boolean).join(", ") : "").filter(Boolean).join(" / ");
        job = {
          title: clean(jp.title), company: clean(jp.hiringOrganization?.name || ""),
          location: loc + (jp.jobLocationType === "TELECOMMUTE" ? " (Remote)" : ""),
          text: clean(jp.description), source: "structured data",
        };
        break;
      }
    } catch (e) { /* ignore bad JSON */ }
  }
  const pick = sels => { for (const s of sels) { const el = document.querySelector(s); if (el && el.innerText.trim()) return el.innerText.trim(); } return ""; };
  const host = location.hostname;
  if (!job || !job.title) {
    const title = pick([".job-details-jobs-unified-top-card__job-title", ".jobs-unified-top-card__job-title", ".styles_jd-header-title__rZwM1", "h1.jd-header-title", "[data-testid='jobsearch-JobInfoHeader-title']", "h1"]) || document.title;
    const company = pick([".job-details-jobs-unified-top-card__company-name", ".jobs-unified-top-card__company-name", ".styles_jd-header-comp-name__MvqAI a", "[data-testid='inlineHeader-companyName']", "[data-company-name]"])
      || document.querySelector('meta[property="og:site_name"]')?.content || host.replace(/^www\./, "");
    const text = pick(["#job-details", ".jobs-description__content", ".styles_JDC__dang-inner-html__h0K4t", "#jobDescriptionText", ".job-description", "[class*='description']", "main", "article"]) || document.body.innerText;
    job = { title: clean(title), company: clean(company), location: "", text: clean(text), source: "page text", ...(job || {}) };
    if (!job.title) job.title = clean(title);
  }
  job.text = job.text.slice(0, 30000);
  job.url = location.href.split("#")[0];
  return job;
}

// Fill an application form from a CV profile. Never clicks submit.
export function fillFormOnPage(personal, coverText) {
  const p = personal || {};
  const rules = [
    ["firstName", /first.?name|given.?name|fname|forename/],
    ["lastName", /last.?name|family.?name|surname|lname/],
    ["fullName", /full.?name|^name$|your name|candidate name|applicant name|^name\b/],
    ["email", /e-?mail/],
    ["phone", /phone|mobile|contact number|\btel\b/],
    ["linkedin", /linkedin/],
    ["github", /github/],
    ["portfolio", /portfolio|website|personal site|blog|url/],
    ["currentCompany", /current (company|employer)|company name|employer|organization/],
    ["currentTitle", /current (title|role|designation)|job title|designation/],
    ["yearsExperience", /years? of (total )?experience|total experience|experience \(years\)|work experience/],
    ["noticePeriod", /notice/],
    ["currentCtc", /current (ctc|salary|compensation)/],
    ["expectedCtc", /expected (ctc|salary|compensation)|salary expectation|desired salary/],
    ["location", /current location|^location|city|where are you based|address/],
  ];
  const auto = { "given-name": "firstName", "family-name": "lastName", name: "fullName", email: "email", tel: "phone", url: "portfolio", organization: "currentCompany", "organization-title": "currentTitle", "address-level2": "location" };
  const labelFor = el => {
    const bits = [el.getAttribute("aria-label"), el.placeholder, el.name, el.id, el.getAttribute("data-qa")];
    if (el.id) { const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`); if (l) bits.unshift(l.innerText); }
    const wrap = el.closest("label"); if (wrap) bits.unshift(wrap.innerText);
    const lb = el.getAttribute("aria-labelledby"); if (lb) lb.split(" ").forEach(id => { const x = document.getElementById(id); if (x) bits.unshift(x.innerText); });
    const field = el.closest(".field, .form-group, .application-question, [class*='field'], [class*='question']");
    if (field) { const t = field.querySelector("label, legend, .label, [class*='label']"); if (t) bits.unshift(t.innerText); }
    return bits.filter(Boolean).join(" | ").toLowerCase().replace(/\s+/g, " ");
  };
  const setValue = (el, value) => {
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value); // works with React-controlled inputs
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true }));
    el.style.outline = "2px solid #16a34a";
    el.style.backgroundColor = "#f0fdf4";
  };
  const filled = [];
  const skipped = [];
  const fields = [...document.querySelectorAll("input, textarea")].filter(el =>
    !el.disabled && !el.readOnly && el.offsetParent !== null &&
    !["hidden", "submit", "button", "checkbox", "radio", "file", "password", "search", "image", "reset"].includes((el.type || "").toLowerCase()));
  for (const el of fields) {
    if (el.value && el.value.trim()) continue; // never overwrite what is already there
    const label = labelFor(el);
    let key = auto[el.autocomplete];
    if (!key) for (const [k, re] of rules) if (re.test(label)) { key = k; break; }
    if (!key && el.type === "email") key = "email";
    if (!key && el.type === "tel") key = "phone";
    if (!key && el.tagName === "TEXTAREA" && /cover letter|why (do you|are you)|additional information/.test(label) && coverText) {
      setValue(el, coverText); filled.push("cover letter"); continue;
    }
    let value = key ? p[key] : "";
    if (key === "firstName" && !value && p.fullName) value = p.fullName.split(" ")[0];
    if (key === "lastName" && !value && p.fullName) value = p.fullName.split(" ").slice(1).join(" ");
    if (key === "fullName" && !value && (p.firstName || p.lastName)) value = [p.firstName, p.lastName].filter(Boolean).join(" ");
    if (value) { setValue(el, value); filled.push(key); }
    else if (label) skipped.push(label.split(" | ")[0].slice(0, 50));
  }
  const files = document.querySelectorAll('input[type="file"]').length;
  // Small banner so it's obvious nothing was submitted.
  const old = document.getElementById("jobpilot-banner"); if (old) old.remove();
  const b = document.createElement("div");
  b.id = "jobpilot-banner";
  b.textContent = `JobPilot filled ${filled.length} field(s). Review everything${files ? ", attach your CV file" : ""}, then click Submit yourself.`;
  Object.assign(b.style, { position: "fixed", top: "12px", right: "12px", zIndex: 2147483647, background: "#111827", color: "#fff", padding: "10px 14px", borderRadius: "8px", font: "13px system-ui", boxShadow: "0 4px 12px rgba(0,0,0,.3)", maxWidth: "320px", cursor: "pointer" });
  b.onclick = () => b.remove();
  document.body.appendChild(b);
  setTimeout(() => b.remove(), 12000);
  return { filled, skipped: skipped.slice(0, 15), fileInputs: files, title: document.title, url: location.href.split("#")[0] };
}
