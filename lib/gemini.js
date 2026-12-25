// One streamed call to the Gemini API.
// Prices are US dollars per 1 million tokens (paid tier, checked 25 Dec 2026). Output includes thinking tokens.
export const MODELS = {
  "gemini-3.5-flash-lite": { label: "Gemini 3.5 Flash-Lite", input: 0.30, output: 2.50 },
  "gemini-3.1-flash-lite": { label: "Gemini 3.1 Flash-Lite", input: 0.25, output: 1.50 },
  "gemini-3.8-flash": { label: "Gemini 3.8 Flash (often busy)", input: 0.75, output: 3.75 },
};

export function costOf(model, tokens) {
  const p = MODELS[model];
  return p ? (tokens.input * p.input + tokens.output * p.output) / 1e6 : 0;
}

const BUSY = new Set([429, 500, 503]);
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Turns an error from Gemini into an Error that says whether, and when, to try again.
function geminiError(err, status) {
  const e = new Error(`Gemini error ${status}: ${err.message || "no details"}`);
  e.busy = BUSY.has(status);
  e.waitSeconds = parseFloat((err.details || []).find(d => d.retryDelay)?.retryDelay) || 0;
  return e;
}

// onText(fullTextSoFar) runs every time more of the reply arrives.
// A busy server is tried again here. That is separate from the one retry for a reply that fails the check.
export async function streamGemini(options) {
  for (let attempt = 1; ; attempt++) {
    try { return await streamOnce(options); }
    catch (e) {
      if (e.name === "TimeoutError") throw new Error("Gemini did not finish within 60 seconds. Please try again.");
      if (!e.busy || attempt === 4) throw e;
      const wait = Math.min(e.waitSeconds || 3 * attempt, 60);
      options.onNote?.(`Gemini is busy. Trying again in ${Math.ceil(wait)}s.`);
      await sleep(wait * 1000);
    }
  }
}

async function streamOnce({ apiKey, model, system, contents, schema, onText }) {
  const started = performance.now();
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`, {
    method: "POST",
    signal: AbortSignal.timeout(60000),
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents,
      generationConfig: { responseMimeType: "application/json", responseJsonSchema: schema, thinkingConfig: { thinkingLevel: "low" } },
    }),
  });
  if (!res.ok) throw geminiError((await res.json().catch(() => ({}))).error || {}, res.status);

  let text = "", buffer = "", firstMs = null, usage = {}, finish = "";
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  for (;;) {
    const { done, value } = await reader.read();
    buffer += done ? "\n" : value;
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const chunk = JSON.parse(line.slice(5));
      if (chunk.error) throw geminiError(chunk.error, chunk.error.code); // Gemini can also fail halfway through
      usage = chunk.usageMetadata || usage;
      const cand = chunk.candidates?.[0];
      finish = cand?.finishReason || finish;
      const piece = (cand?.content?.parts || []).filter(p => !p.thought).map(p => p.text || "").join("");
      if (piece) { firstMs ??= performance.now() - started; text += piece; onText?.(text); }
    }
    if (done) break;
  }
  if (!text) throw new Error(`Gemini returned an empty reply (${finish || "no reason given"}). Please try again.`);
  return {
    text, firstMs: Math.round(firstMs), totalMs: Math.round(performance.now() - started),
    tokens: { input: usage.promptTokenCount || 0, output: (usage.candidatesTokenCount || 0) + (usage.thoughtsTokenCount || 0) },
  };
}
