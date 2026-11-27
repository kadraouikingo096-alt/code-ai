// وكيل بحث (ويكيبيديا + الإنترنت) ككود مستقل بدون n8n.  التشغيل:  node server.js   (يحتاج Node 18+)
// يستمع على http://localhost:8787/ ويتبع نفس عقد التطبيق: POST {agent,messages,lang} -> {text}
const http = require("http");
const fs = require("fs");
const path = require("path");
const PORT = process.env.PORT || 8787;
const LLM_URL = process.env.LLM_URL || "";   // e.g. http://localhost:11434/v1/chat/completions (Ollama) or any OpenAI-compatible URL
const LLM_MODEL = process.env.LLM_MODEL || "";
const LLM_KEY = process.env.LLM_KEY || "";
const ACCESS_KEY = process.env.ACCESS_KEY || ""; // optional: if set, the page must send it (not needed for personal use)
const UA = { "User-Agent": "code-ai-agent/1.0 (student helper)" };
const STOP = {
  ar: ["اشرح","لي","عرف","عرّف","لخص","لخّص","ما","هو","هي","هم","من","ماذا","اين","أين","متى","كيف","لماذا","هل","كم","عن","في","معنى","تعريف","اخبرني","أخبرني","حدثني","حدّثني","معلومات","عني","ببساطة"],
  en: ["what","is","are","was","who","whom","where","when","how","why","explain","tell","me","about","define","the","a","an","of","please","does","do","mean"],
  fr: ["qu'est-ce","que","qui","est","sont","quoi","c'est","explique","explique-moi","moi","définis","parle","parle-moi","de","du","des","le","la","les","un","une","l'","d'","où","quand","comment","pourquoi"]
};
const SRC = { ar: "المصدر", en: "Source", fr: "Source", zh: "来源" }, WIKI = { ar: "ويكيبيديا", en: "Wikipedia", fr: "Wikipédia", zh: "维基百科" }, WEB = { ar: "الإنترنت", en: "the web", fr: "le web", zh: "网络" };
const NONE = {
  ar: "لم أجد جواباً موثوقاً لهذا السؤال في ويكيبيديا أو الإنترنت. جرّب صياغة أخرى أو كلمات أدق.",
  en: "I couldn't find a reliable answer on Wikipedia or the web. Try rephrasing with more specific words.",
  fr: "Je n'ai pas trouvé de réponse fiable sur Wikipédia ni sur le web. Essaie une autre formulation.",
  zh: "在维基百科和网络上没有找到可靠的答案，请换一种问法。"
};
function prepare(b) {
  const lang = ["ar", "en", "fr", "zh"].includes(b.lang) ? b.lang : "ar";
  const msgs = Array.isArray(b.messages) ? b.messages : [];
  let q = "";
  for (let i = msgs.length - 1; i >= 0; i--) if (msgs[i] && msgs[i].role === "user") { q = String(msgs[i].content || ""); break; }
  const k = q.lastIndexOf("Student message:\n"); if (k >= 0) q = q.slice(k + 17);
  q = q.split("\n\n[Attached")[0].trim().slice(0, 300);
  let query = q.replace(/[؟?!.،,:;"«»()\[\]？！。，、：；]/g, " ");
  if (lang === "zh") query = query.replace(/什么是|是什么|谁是|请解释|解释一下|介绍一下|请问|的/g, "");
  else { const s = new Set(STOP[lang]); query = query.split(/\s+/).filter(w => w && !s.has(w.toLowerCase())).join(" "); }
  return { lang, q, query: query.trim() || q };
}
async function getJson(url) { try { const r = await fetch(url, { headers: UA }); return r.ok ? await r.json() : null; } catch (e) { return null; } }
async function answer(b) {
  const agent = String(b.agent || "tutor");
  if (agent !== "tutor") return agent === "test" ? "ok" : "n/a";
  const { lang, query } = prepare(b);
  const s = await getJson(`https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srlimit=1&format=json&utf8=1&srsearch=${encodeURIComponent(query)}`);
  const hit = s && s.query && s.query.search && s.query.search[0];
  const w = hit ? await getJson(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(hit.title)}`) : null;
  const ex = w && typeof w.extract === "string" ? w.extract.trim() : "";
  if (ex) { const u = w.content_urls && w.content_urls.desktop && w.content_urls.desktop.page; return `**${w.title || hit.title}**\n\n${ex}${u ? `\n\n${SRC[lang]}: ${WIKI[lang]} — ${u}` : ""}`; }
  const d = await getJson(`https://api.duckduckgo.com/?format=json&no_html=1&skip_disambig=1&q=${encodeURIComponent(query)}`);
  let t = d && (d.AbstractText || "").trim(), u = d && d.AbstractURL || "";
  if (d && !t && Array.isArray(d.RelatedTopics) && d.RelatedTopics[0] && d.RelatedTopics[0].Text) { t = String(d.RelatedTopics[0].Text).trim(); u = d.RelatedTopics[0].FirstURL || ""; }
  return t ? `${t}${u ? `\n\n${SRC[lang]}: ${WEB[lang]} — ${u}` : ""}` : NONE[lang];
}

async function llm(b) {
  if (!LLM_URL || !LLM_MODEL) return null;
  const msgs = (Array.isArray(b.messages) ? b.messages : []).filter(m => m && typeof m.content === "string" && (m.role === "user" || m.role === "assistant")).slice(-24)
    .map(m => ({ role: m.role, content: m.content.slice(0, 60000) }));
  if (!msgs.length) return null;
  try {
    const h = { "Content-Type": "application/json" }; if (LLM_KEY) h.Authorization = "Bearer " + LLM_KEY;
    const r = await fetch(LLM_URL, { method: "POST", headers: h, body: JSON.stringify({ model: LLM_MODEL, messages: msgs, stream: false, temperature: 0.5 }), signal: AbortSignal.timeout(80000) });
    if (!r.ok) return null;
    const j = await r.json();
    const t = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
    return typeof t === "string" && t.trim() ? t.trim() : null;
  } catch (e) { return null; }
}
async function reply(b) {
  const agent = String(b.agent || "tutor");
  if (agent === "test") return "ok";
  const t = await llm(b);               // 1) your own open model (if configured)
  if (t) return t;
  return answer(b);                     // 2) otherwise: Wikipedia / web search agent
}
const hits = new Map();
function limited(ip) {
  const now = Date.now(), a = (hits.get(ip) || []).filter(x => now - x < 60000);
  a.push(now); hits.set(ip, a); if (hits.size > 5000) hits.clear();
  return a.length > 40;
}
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, Authorization" };
const PAGE = path.join(__dirname, "index.html");
const server = http.createServer((req, res) => {
  const url = (req.url || "/").split("?")[0];
  if (req.method === "OPTIONS") { res.writeHead(204, CORS); return res.end(); }
  if (req.method === "GET" && url === "/health") { res.writeHead(200, { ...CORS, "Content-Type": "application/json" }); return res.end(JSON.stringify({ ok: true, llm: !!(LLM_URL && LLM_MODEL) })); }
  if (req.method === "GET" && (url === "/" || url === "/index.html")) {
    fs.readFile(PAGE, (e, d) => { if (e) { res.writeHead(404); return res.end("index.html missing"); } res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" }); res.end(d); });
    return;
  }
  if (req.method !== "POST" || url !== "/api") { res.writeHead(404, CORS); return res.end(); }
  const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
  if (limited(ip)) { res.writeHead(429, CORS); return res.end(); }
  if (ACCESS_KEY && req.headers.authorization !== "Bearer " + ACCESS_KEY) { res.writeHead(401, CORS); return res.end(); }
  let raw = ""; req.on("data", c => { raw += c; if (raw.length > 4e6) req.destroy(); });
  req.on("end", async () => {
    let b = {}; try { b = JSON.parse(raw); } catch (e) {}
    const text = await reply(b).catch(() => "n/a");
    res.writeHead(200, { ...CORS, "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ text }));
  });
});
if (require.main === module) server.listen(PORT, () => console.log("code-ai on http://localhost:" + PORT + (LLM_URL ? "  (model: " + LLM_MODEL + ")" : "  (search mode: Wikipedia + web)")));
module.exports = { reply, answer, prepare, server };
