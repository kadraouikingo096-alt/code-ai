// ersoub self-evaluation (idea from lighteval: many small tasks -> one aggregate score)
// Usage:  node eval-ersoub.js            (starts its own local server on port 3999)
//         node eval-ersoub.js https://ersoub-ai-app.onrender.com   (tests the live site)
const http = require("http"), https = require("https");
const fs = require("fs"), path = require("path");
const target = process.argv[2];
let base = target || "http://localhost:3999", child = null;
function post(body) {
  return new Promise((res, rej) => {
    const u = new URL(base + "/api"), m = u.protocol === "https:" ? https : http, d = JSON.stringify(body);
    const r = m.request(u, { method: "POST", headers: { "content-type": "application/json", "content-length": Buffer.byteLength(d) }, timeout: 30000 }, x => {
      let s = ""; x.on("data", c => s += c); x.on("end", () => { try { res(JSON.parse(s).text || ""); } catch (e) { res(""); } });
    }); r.on("error", rej); r.on("timeout", () => { r.destroy(); rej(new Error("timeout")); }); r.end(d);
  });
}
const ask = q => post({ lang: "ar", messages: [{ role: "user", content: q }] });
const tasks = { greetings: [], thanks: [], bye: [], identity: [], qa: [] };
const G = { es: "hola", de: "Hallo", it: "ciao", pt: "olá", ru: "Привет", tr: "Merhaba", ja: "こんにちは", ko: "안녕하세요", hi: "नमस्ते", id: "Halo", nl: "Hallo", pl: "Cześć", vi: "Xin chào", th: "สวัสดี", he: "שלום", el: "Γεια σου", sv: "Hej" };
for (const k in G) tasks.greetings.push([G[k], /ersoub/i]);
for (const q of ["gracias", "danke", "Спасибо", "Terima kasih", "ขอบคุณ", "תודה", "شكرا", "thanks", "merci", "谢谢"]) tasks.thanks.push([q, /\S/]);
for (const q of ["adiós", "tschüss", "до свидания", "مع السلامة", "bye", "au revoir", "再见"]) tasks.bye.push([q, /\S/]);
for (const q of ["من انت", "who are you", "qui es-tu", "你是谁"]) tasks.identity.push([q, /ersoub/i]);
const SMALLTALK = new Set(["شكرا", "مع السلامة", "صباح الخير", "مساء الخير", "تصبح على خير", "لا افهم"]);  // answered by varied phrase banks, covered above
try { for (const e of JSON.parse(fs.readFileSync(path.join(__dirname, "qa.json"), "utf8"))) if (!SMALLTALK.has(e.q[0])) tasks.qa.push([e.q[0], null, e.a]); } catch (e) {}
(async () => {
  if (!target) { child = require("child_process").spawn(process.execPath, [path.join(__dirname, "server.js")], { env: { ...process.env, PORT: "3999", RATE_LIMIT: "100000" }, stdio: "ignore" }); await new Promise(r => setTimeout(r, 1500)); }
  let tot = 0, ok = 0; const bad = [];
  for (const cat in tasks) {
    let c = 0;
    for (const [q, re, answers] of tasks[cat]) {
      let t = ""; try { t = await ask(q); } catch (e) {}
      if (target) await new Promise(r => setTimeout(r, 1600));   // stay under the live site's 40 requests/minute limit
      const pass = answers ? answers.includes(t) : re.test(t) && !/لم أجد|none/i.test(t);
      if (pass) c++; else bad.push(cat + ": " + q);
    }
    tot += tasks[cat].length; ok += c;
    console.log(cat.padEnd(10), c + "/" + tasks[cat].length);
  }
  console.log("TOTAL".padEnd(10), ok + "/" + tot, "=", (100 * ok / tot).toFixed(1) + "%");
  if (bad.length) console.log("Failed:\n  " + bad.join("\n  "));
  if (child) child.kill(); process.exit(ok === tot ? 0 : 1);
})();
