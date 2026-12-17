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
const tasks = { greetings: [], thanks: [], bye: [], identity: [], qa: [], glossary: [], code: [], images: [], brain: [] };
const G = { es: "hola", de: "Hallo", it: "ciao", pt: "olá", ru: "Привет", tr: "Merhaba", ja: "こんにちは", ko: "안녕하세요", hi: "नमस्ते", id: "Halo", nl: "Hallo", pl: "Cześć", vi: "Xin chào", th: "สวัสดี", he: "שלום", el: "Γεια σου", sv: "Hej" };
for (const k in G) tasks.greetings.push([G[k], /ersoub/i]);
for (const q of ["gracias", "danke", "Спасибо", "Terima kasih", "ขอบคุณ", "תודה", "شكرا", "thanks", "merci", "谢谢"]) tasks.thanks.push([q, /\S/]);
for (const q of ["adiós", "tschüss", "до свидания", "مع السلامة", "bye", "au revoir", "再见"]) tasks.bye.push([q, /\S/]);
for (const q of ["من انت", "who are you", "qui es-tu", "你是谁"]) tasks.identity.push([q, /ersoub/i]);
const SMALLTALK = new Set(["شكرا", "مع السلامة", "صباح الخير", "مساء الخير", "تصبح على خير", "لا افهم"]);  // answered by varied phrase banks, covered above
try { for (const e of JSON.parse(fs.readFileSync(path.join(__dirname, "qa.json"), "utf8"))) if (!SMALLTALK.has(e.q[0])) tasks.qa.push([e.q[0], null, e.a]); } catch (e) {}

// glossary: every term in lexicon.json (ai + prog) must be answered from its own definition
try { const lx = JSON.parse(fs.readFileSync(path.join(__dirname, "lexicon.json"), "utf8"));
  for (const e of [].concat(lx.ai || [], lx.prog || [])) tasks.glossary.push(["ما هو " + (e.ar[0].startsWith("ال") ? e.ar[0] : "ال" + e.ar[0]), null, [`**${e.ar[0]}**${e.en ? " (" + (Array.isArray(e.en) ? e.en[0] : e.en) + ")" : ""}\n\n${e.def}`]]);
} catch (e) {}
// code: language x task
for (const [q, w] of [["اكتب كود فيبوناتشي بايثون", "```python"], ["اكتب كود عدد اولي في جافا", "```java"], ["اعطني كود ترتيب بلغة php", "```php"], ["كيف اقرأ ملف بالسي بلس بلس", "```cpp"], ["اكتب مثال sql انشاء جدول", "CREATE TABLE"], ["كيف اعمل زر في html", "<button"], ["اكتب لي دالة بجافاسكريبت", "```javascript"], ["write a factorial function in python", "def factorial"], ["اكتب كود حلقة تكرار بالسي شارب", "```csharp"], ["اكتب كود عكس نص بجافاسكريبت", "reverse()"], ["اكتب كود hello world بلغة rust", "Hello from Rust"], ["hello world in kotlin", "Hello from Kotlin"], ["ما هي لغة zig", "Zig toolchain"], ["ما هي لغات الألعاب", "GDScript"], ["كم لغة برمجة تعرف", "79"], ["قالب صفحة هبوط", "dir=\"rtl\""], ["قالب خادم API بـ Node", "createServer"], ["اعطني قالب لعبة godot", "Coyote"], ["ما هي قوالبك", "15"], ["الفرق بين rust و go", "Go"], ["اعطني قالب محرك بحث tf-idf", "cosine"], ["ما هو Developer Studio", "79 لغة"], ["أوامر Developer Studio", "--scaffold"], ["ما هو فاحص البيئة doctor", "Node.js وPython"], ["مشروع متكامل لقالب خادم API بـ Node", "package.json"]]) tasks.code.push([q, new RegExp(w.replace(/[`<()\\]/g, m => "\\" + m))]);
// new brain (PKL library): every answer must contain a fact from the library
for (const [q, w] of [["ما هي صيغة المعادلة التربيعية", "b² - 4ac"], ["ما هو قانون بايز", "Bayes"], ["قانون اوم", "V = IR"], ["ما هي طبقات نموذج OSI", "Transport"], ["ما هي طبقات الغلاف الجوي", "Troposphere"], ["ما هي ترتيب الكواكب", "Neptune"], ["ما هي مبادئ SOLID", "Liskov"], ["ما هو RAG", "Hybrid Retrieval"], ["ما هي معدلات الاطارات في الفيديو", "24 fps"], ["ما هي لغات العائلة السامية", "Amharic"], ["ما هو ACID", "Durability"], ["كم سرعة الضوء", "299"]]) tasks.brain.push([q, new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))]);
// images: scenes must contain the right drawings and colours
for (const [q, w] of [["ارسم بيتا وشجرة وشمسا", /<polygon[^>]*#b91c1c/], ["ارسم قارب وسمكة وبحر", /#0ea5e9/], ["ارسم سيارة زرقاء وجبل", /#2563eb/], ["ارسم منظر ليلي فيه قمر", /#0b1d4a/], ["ارسم قوس قزح وغيمة", /#8b5cf6/], ["ارسم شعار نجمة حمراء باسم رمح", /رمح/], ["ارسم صاروخ ونيون", /<filter id="gl/], ["ارسم بيت وغروب", /#7c2d92/]]) tasks.images.push([q, w]);
let QAQ = []; try { QAQ = [].concat(...JSON.parse(fs.readFileSync(path.join(__dirname, "qa.json"), "utf8")).map(e => e.q)); } catch (e) {}   // terms that qa.json already answers by hand
(async () => {
  if (!target) { child = require("child_process").spawn(process.execPath, [path.join(__dirname, "server.js")], { env: { ...process.env, PORT: "3999", RATE_LIMIT: "100000" }, stdio: "ignore" }); await new Promise(r => setTimeout(r, 1500)); }
  let tot = 0, ok = 0; const bad = [];
  for (const cat in tasks) {
    let c = 0;
    for (const [q, re, answers] of tasks[cat]) {
      let t = ""; try { t = await ask(q); } catch (e) {}
      if (target) await new Promise(r => setTimeout(r, 1600));   // stay under the live site's 40 requests/minute limit
      const pass = answers ? (answers.includes(t) || (cat === "glossary" && QAQ.some(x => x.includes(q.replace(/^ما هو /, "").replace(/^ال/, ""))) && t.length > 20)) : re.test(t) && !/لم أجد|couldn.t find/i.test(t);
      if (pass) c++; else bad.push(cat + ": " + q);
    }
    tot += tasks[cat].length; ok += c;
    console.log(cat.padEnd(10), c + "/" + tasks[cat].length);
  }
  console.log("TOTAL".padEnd(10), ok + "/" + tot, "=", (100 * ok / tot).toFixed(1) + "%");
  if (bad.length) console.log("Failed:\n  " + bad.join("\n  "));
  if (child) child.kill(); process.exit(ok === tot ? 0 : 1);
})();
