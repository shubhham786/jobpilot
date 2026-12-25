import { matchLocation, countriesIn, locationPrefs, searchLocations } from "../lib/location.js";
import assert from "node:assert/strict";
const P = (cities, countries, includeRemote = true) => ({ cities, countries, includeRemote });
const cases = [
  // [job location, profile, expected]
  ["Bengaluru", P(["Bangalore"], []), true],
  ["Bangalore, KA, India", P(["Bengaluru"], []), true],
  ["Bengaluru-VTP, India", P(["Bengaluru"], []), true],
  ["Gurgaon, Haryana", P(["Gurugram"], []), true],
  ["Hyderabad, India", P(["Bengaluru"], []), false],
  ["Hyderabad, India", P([], ["India"]), true],
  ["Mumbai", P([], ["India"]), true],
  ["Remote - India", P(["Bengaluru"], ["India"]), true],
  ["Remote - India", P(["Bengaluru"], ["India"], false), false],
  ["Remote - IN", P([], ["India"]), true],
  ["Remote (US only)", P(["Bengaluru"], ["India"]), false],
  ["San Francisco, CA | Seattle, WA", P([], ["Canada"]), false],
  ["Toronto, ON, CA", P([], ["Canada"]), true],
  ["San Francisco, CA", P([], ["USA"]), true],
  ["London, UK", P([], ["United Kingdom"]), true],
  ["London", P([], ["India"]), false],
  ["Remote", P(["Pune"], [], true), true],
  ["Remote", P(["Pune"], [], false), false],
  ["", P(["Pune"], []), false],
  ["Anywhere", P([], []), true],
  ["New York, NY", P([], []), true],
  ["Chicago, IL", P([], ["Israel"]), false],
  ["Tel Aviv, Israel", P([], ["Israel"]), true],
  ["Delhi NCR", P(["New Delhi"], []), true],
  ["Bengaluru, Karnataka, India; San Francisco", P([], ["India"], false), true],
  ["Texas Remote", P(["Bengaluru"], ["India"]), false],
  ["Remote - Georgia; Remote - Texas", P([], ["India"]), false],
  ["US-SF, US-Remote", P(["Bengaluru"], ["India"]), false],
  ["Remote in the US", P(["Bengaluru"], ["India"]), false],
  ["Bengalru", P(["Bengaluru"], []), true],
  ["Bengaluru, India; Delhi, India; India; Mumbai, India", P(["Mumbai"], []), true],
  ["Indiana", P([], ["India"]), false],
  ["Germany (Berlin or Remote)", P([], ["Germany"]), true],
  ["Bellevue, WA, United States; Toronto, ON, Canada", P([], ["Canada"]), true],
  ["Remote - United Kingdom", P(["London"], [], true), true],
];
let fail = 0;
for (const [loc, prof, exp] of cases) {
  const r = matchLocation(loc, prof);
  if (r.ok !== exp) { fail++; console.log("FAIL", JSON.stringify(loc), JSON.stringify(prof), "->", r); }
}
// migration of old single list
const old = locationPrefs({ locations: ["Bengaluru", "India", "Remote"] });
assert.deepEqual(old, { cities: ["Bengaluru"], countries: ["India"], includeRemote: true });
assert.equal(locationPrefs({ locations: ["Pune"] }).includeRemote, false);
assert.deepEqual(searchLocations(P([], ["India"])), ["India"]);
assert.deepEqual(countriesIn("Austin, TX, US").sort(), ["united states"]);
assert(fail === 0, fail + " location cases failed");
console.log(`ALL ${cases.length} LOCATION CASES PASSED`);
