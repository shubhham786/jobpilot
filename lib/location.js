// Location matching for messy job-feed text such as
// "Bengaluru", "Bangalore, KA, India", "Remote - India", "San Francisco, CA | Seattle, WA", "IN".

// Country name -> aliases (lowercase). Two-letter codes are only matched as whole words.
export const COUNTRIES = {
  "india": ["in", "ind", "bharat"],
  "united states": ["us", "usa", "u.s.", "u.s.a.", "united states of america", "america"],
  "united kingdom": ["uk", "gb", "great britain", "england", "scotland", "britain"],
  "canada": ["ca"], "germany": ["de", "deutschland"], "france": ["fr"], "netherlands": ["nl", "holland"],
  "ireland": ["ie"], "spain": ["es"], "italy": ["it"], "switzerland": ["ch"], "sweden": ["se"], "poland": ["pl"],
  "singapore": ["sg"], "japan": ["jp"], "south korea": ["korea", "kr"], "australia": ["au"], "new zealand": ["nz"],
  "united arab emirates": ["uae", "ae", "dubai"], "israel": ["il"], "brazil": ["br"], "mexico": ["mx"],
  "portugal": ["pt"], "denmark": ["dk"], "norway": ["no"], "finland": ["fi"], "belgium": ["be"], "austria": ["at"],
  "china": ["cn"], "hong kong": ["hk"], "taiwan": ["tw"], "indonesia": ["id"], "philippines": ["ph"], "vietnam": ["vn"],
};

// City -> [country, ...aliases]. Lets "Bengaluru" alone count as India.
export const CITIES = {
  "bengaluru": ["india", "bangalore", "blr", "bengaluru urban", "bengalru", "banglore"],
  "mumbai": ["india", "bombay", "navi mumbai", "thane"],
  "delhi": ["india", "new delhi", "delhi ncr", "ncr"],
  "gurugram": ["india", "gurgaon"],
  "noida": ["india", "greater noida"],
  "hyderabad": ["india", "secunderabad"],
  "chennai": ["india", "madras"],
  "pune": ["india"], "kolkata": ["india", "calcutta"], "ahmedabad": ["india"], "jaipur": ["india"],
  "kochi": ["india", "cochin"], "chandigarh": ["india"], "indore": ["india"], "coimbatore": ["india"],
  "thiruvananthapuram": ["india", "trivandrum"], "mysuru": ["india", "mysore"], "lucknow": ["india"],
  "san francisco": ["united states", "sf", "bay area", "sf bay area"], "new york": ["united states", "nyc", "new york city"],
  "seattle": ["united states"], "boston": ["united states"], "austin": ["united states"], "los angeles": ["united states"],
  "chicago": ["united states"], "mountain view": ["united states"], "palo alto": ["united states"], "sunnyvale": ["united states"],
  "san jose": ["united states"], "menlo park": ["united states"], "washington": ["united states", "washington dc"],
  "denver": ["united states"], "atlanta": ["united states"],
  "london": ["united kingdom"], "manchester": ["united kingdom"], "cambridge": ["united kingdom"], "edinburgh": ["united kingdom"],
  "dublin": ["ireland"], "paris": ["france"], "berlin": ["germany"], "munich": ["germany"], "amsterdam": ["netherlands"],
  "zurich": ["switzerland"], "toronto": ["canada"], "vancouver": ["canada"], "montreal": ["canada"],
  "tokyo": ["japan"], "seoul": ["south korea"], "sydney": ["australia"], "melbourne": ["australia"],
  "tel aviv": ["israel"], "sao paulo": ["brazil", "são paulo"], "warsaw": ["poland"], "stockholm": ["sweden"],
  "madrid": ["spain"], "barcelona": ["spain"], "lisbon": ["portugal"], "copenhagen": ["denmark"],
};

const REMOTE_RE = /\b(remote|anywhere|distributed|work from home|wfh|telecommute)\b/i;

function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
function hasWord(text, word) {
  return new RegExp(`(^|[^a-z])${esc(word)}([^a-z]|$)`, "i").test(text);
}

export function canonicalCountry(name) {
  const n = String(name || "").trim().toLowerCase();
  if (!n) return "";
  if (COUNTRIES[n]) return n;
  for (const [c, al] of Object.entries(COUNTRIES)) if (al.includes(n)) return c;
  return n;
}

export function canonicalCity(name) {
  const n = String(name || "").trim().toLowerCase();
  if (!n) return "";
  if (CITIES[n]) return n;
  for (const [c, al] of Object.entries(CITIES)) if (al.slice(1).includes(n)) return c;
  return n;
}

function cityNames(city) {
  const c = canonicalCity(city);
  return [c, ...((CITIES[c] || []).slice(1))];
}

// Which countries does this location text mention (directly or through a known city)?
const US_STATE_LIKE = new Set(["in", "de", "ca", "il", "id", "at", "no", "it", "be", "ar"]);
const US_STATES = ["alabama", "alaska", "arizona", "arkansas", "california", "colorado", "connecticut", "delaware", "florida",
  "hawaii", "idaho", "illinois", "indiana", "iowa", "kansas", "kentucky", "louisiana", "maine", "maryland", "massachusetts",
  "michigan", "minnesota", "mississippi", "missouri", "montana", "nebraska", "nevada", "new hampshire", "new jersey", "new mexico",
  "north carolina", "north dakota", "ohio", "oklahoma", "oregon", "pennsylvania", "rhode island", "south carolina", "south dakota",
  "tennessee", "texas", "utah", "vermont", "virginia", "west virginia", "wisconsin", "wyoming", "district of columbia", "washington d.c."];
const US_EXTRA = /\bus[- ](remote|sf|ny|nyc|west|east|central|based|only)\b|\b(in|the) us\b|\bus remote\b|\b(west coast|east coast|northeast|southeast) - united states\b/i;

export function countriesIn(text) {
  const t = String(text || "").toLowerCase();
  const found = new Set();
  if (US_STATES.some(st => hasWord(t, st)) || US_EXTRA.test(t)) found.add("united states");
  for (const [city, [country, ...al]] of Object.entries(CITIES)) {
    if ([city, ...al].some(n => hasWord(t, n))) found.add(country);
  }
  for (const [c, al] of Object.entries(COUNTRIES)) {
    if (hasWord(t, c)) { found.add(c); continue; }
    for (const a of al) {
      if (a.length <= 3 && !a.includes(".")) {
        // short codes only count as their own list item: "Remote - IN", "Austin, TX, US", "IN"
        const re = new RegExp(`(^|[,|/(\u2013-]\\s*)${esc(a)}(\\s*($|[,|)/])|\\s+only\\b|-based\\b)`, "i");
        if (!re.test(t)) continue;
        // "San Francisco, CA" is California, not Canada; "Chicago, IL" is Illinois, not Israel
        if (US_STATE_LIKE.has(a) && (found.has("united states") || /\b(usa|united states)\b/.test(t))) continue;
        found.add(c); break;
      } else if (hasWord(t, a)) { found.add(c); break; }
    }
  }
  return [...found];
}

export function isRemote(text) { return REMOTE_RE.test(String(text || "")); }

// Normalise a profile's location settings (also migrates the old single "locations" list).
export function locationPrefs(profile) {
  let cities = profile.cities, countries = profile.countries, includeRemote = profile.includeRemote;
  if (!cities && !countries && Array.isArray(profile.locations)) {
    cities = []; countries = [];
    for (const l of profile.locations) {
      const x = l.trim().toLowerCase();
      if (!x) continue;
      if (x === "remote") { includeRemote = true; continue; }
      if (COUNTRIES[canonicalCountry(x)]) countries.push(l.trim()); else cities.push(l.trim());
    }
  }
  if (typeof includeRemote !== "boolean") {
    includeRemote = Array.isArray(profile.locations) && profile.locations.length
      ? profile.locations.some(l => /remote/i.test(l)) : true;
  }
  return { cities: (cities || []).filter(Boolean), countries: (countries || []).filter(Boolean), includeRemote };
}

export function hasLocationFilter(profile) {
  const p = locationPrefs(profile);
  return p.cities.length > 0 || p.countries.length > 0;
}

// Does a job's location fit the profile? Returns { ok, why }.
//  - no cities and no countries set  -> everything fits
//  - cities set   -> job must be in one of those cities
//  - countries set (no cities) -> job must be anywhere in one of those countries
//  - cities AND countries -> job in those cities, OR (remote allowed) a remote job in those countries
//  - include remote -> remote jobs fit too if they're open to your countries (or say nothing about country)
export function matchLocation(jobLocation, profile) {
  const { cities, countries, includeRemote } = locationPrefs(profile);
  if (!cities.length && !countries.length) return { ok: true, why: "any location" };
  const text = String(jobLocation || "");
  const t = text.toLowerCase();
  if (!t.trim()) return { ok: false, why: "no location given" };

  for (const c of cities) {
    if (cityNames(c).some(n => hasWord(t, n))) return { ok: true, why: canonicalCity(c) };
  }
  const wantCountries = countries.length ? countries.map(canonicalCountry)
    : [...new Set(cities.map(c => (CITIES[canonicalCity(c)] || [])[0]).filter(Boolean))];
  const jobCountries = countriesIn(text);

  if (!cities.length) {
    const hit = wantCountries.find(c => jobCountries.includes(c));
    if (hit) return { ok: true, why: hit };
  }
  if (includeRemote && isRemote(text)) {
    if (!jobCountries.length) return { ok: true, why: "remote" };
    const hit = wantCountries.find(c => jobCountries.includes(c));
    if (hit || !wantCountries.length) return { ok: true, why: `remote (${hit || "any"})` };
  }
  return { ok: false, why: "other location" };
}

// What to type into a portal's location box.
export function searchLocations(profile) {
  const { cities, countries } = locationPrefs(profile);
  if (cities.length) return cities;
  if (countries.length) return countries;
  return [""];
}
