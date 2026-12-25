// Service worker: daily check alarm, notifications, and the "check now" message.
import { runCheck } from "./lib/checker.js";
import { get } from "./lib/store.js";

const ALARM = "jobpilot-daily";

async function schedule() {
  const { settings } = await get("settings");
  const hour = Number(settings.dailyHour ?? 9);
  const next = new Date();
  next.setHours(hour, 0, 0, 0);
  if (next.getTime() <= Date.now()) next.setDate(next.getDate() + 1);
  await chrome.alarms.clear(ALARM);
  chrome.alarms.create(ALARM, { when: next.getTime(), periodInMinutes: 24 * 60 });
  return next.getTime();
}

let running = null;
async function check(source) {
  if (running) return running; // never run two checks at once
  running = (async () => {
    chrome.action.setBadgeText({ text: "…" });
    chrome.action.setBadgeBackgroundColor({ color: "#6b7280" });
    try {
      const res = await runCheck({
        onProgress: (d, t, name) => chrome.runtime.sendMessage({ type: "progress", done: d, total: t, name }).catch(() => {}),
      });
      if (res.error) { chrome.action.setBadgeText({ text: "" }); return res; }
      const n = res.newGood.length;
      chrome.action.setBadgeText({ text: n ? String(n) : "" });
      chrome.action.setBadgeBackgroundColor({ color: "#16a34a" });
      const { settings } = await get("settings");
      if (n && settings.notify !== false) {
        const top = res.newGood.sort((a, b) => b.best - a.best).slice(0, 3).map(j => `${j.best}% · ${j.title} @ ${j.company}`).join("\n");
        chrome.notifications.create("jobpilot-new", {
          type: "basic", iconUrl: "icons/icon128.png",
          title: `${n} new matching job${n > 1 ? "s" : ""}`, message: top, priority: 1,
        });
      }
      return { ...res, source };
    } catch (e) {
      chrome.action.setBadgeText({ text: "!" });
      chrome.action.setBadgeBackgroundColor({ color: "#dc2626" });
      return { error: String(e) };
    } finally {
      running = null;
    }
  })();
  return running;
}

chrome.runtime.onInstalled.addListener(async details => {
  await schedule();
  if (details.reason === "install") chrome.tabs.create({ url: "dashboard.html#profiles" });
});
chrome.runtime.onStartup.addListener(schedule);

chrome.alarms.onAlarm.addListener(a => { if (a.name === ALARM) check("daily"); });

chrome.notifications.onClicked.addListener(() => {
  chrome.tabs.create({ url: "dashboard.html#jobs" });
  chrome.action.setBadgeText({ text: "" });
});

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg.type === "runCheck") { check("manual").then(reply); return true; }
  if (msg.type === "reschedule") { schedule().then(when => reply({ when })); return true; }
  if (msg.type === "nextAlarm") { chrome.alarms.get(ALARM).then(a => reply({ when: a?.scheduledTime || null })); return true; }
  if (msg.type === "clearBadge") { chrome.action.setBadgeText({ text: "" }); reply({}); }
});
