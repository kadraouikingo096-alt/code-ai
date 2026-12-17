// build-brain.js — builds ersoub's NEW BRAIN (brain.jsonl) starting from an EMPTY library.
//   node build-brain.js [path-to-pkl-md]      (default ./pkl_library.md)
// Layers are added one by one into the empty brain:
//   1) CORE_PKL        every line/bullet/table row/code block of the PKL master file
//   2) CURRENT_BRAIN   what the previous brain already knew: qa.json, ersoub-facts.json, lexicon.json
//   3) BRIDGE          Arabic <-> English term pairs so Arabic questions can reach English reference records
// Record schema follows section 8.1 of the PKL file (id, source_archive, domain, language, title, tags, sha256, content ...).
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const here = __dirname, read = f => fs.readFileSync(path.join(here, f), "utf8");
const BRAIN = [];                                   // <- the new brain starts EMPTY
const seen = new Set();
const sha = t => crypto.createHash("sha256").update(t, "utf8").digest("hex");
const TODAY = new Date().toISOString().slice(0, 10);
function add(r) {
  const body = String(r.content || "").replace(/\s+/g, " ").trim(); if (!body) return false;
  const h = sha(body + "|" + (r.kind || "")); if (seen.has(h)) return false; seen.add(h);
  BRAIN.push(Object.assign({ id: "", source_archive: "", domain: "general", language: "multi", title: "", version: "1.0.0", updated_at: TODAY, reliability_tier: 2, sha256: h, tags: [], kind: "text", content: "" }, r, { id: `pkl-${(r.source_archive || "x").toLowerCase()}-${String(BRAIN.length + 1).padStart(6, "0")}` }));
  return true;
}
const layer = {};
// ---------- layer 1: CORE_PKL ----------
const DOMAIN = { "0": "protocol", "1": "protocol", "2": "reasoning", "3": "science", "4": "languages", "5": "programming", "6": "gamedev_media", "7": "ai_agents", "8": "archive", "9": "protocol" };
(function core() {
  const file = (process.argv[2] && !process.argv[2].startsWith("--")) ? process.argv[2] : path.join(here, "pkl_library.md");
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  let h2 = "", h3 = "", h4 = "", inCode = false, code = [], codeLang = "", tableHead = null, last = null, n0 = BRAIN.length;
  const dom = () => DOMAIN[(h2.match(/^(\d+)\./) || [])[1]] || "general";
  const ctx = () => (h4 || h3 || h2).replace(/\*\*/g, "");
  const push = (kind, content, extra) => { const ok = add(Object.assign({ source_archive: "CORE_PKL", source_path: path.basename(file) + " > " + [h2, h3, h4].filter(Boolean).join(" > "), domain: dom(), title: ctx(), kind, content, reliability_tier: 1, tags: ["pkl", dom()] }, extra || {})); return ok ? BRAIN[BRAIN.length - 1] : null; };
  for (const raw of lines) {
    const ln = raw.replace(/\s+$/, "");
    if (/^```/.test(ln)) { if (inCode) { push("code", code.join("\n"), { tags: ["pkl", dom(), "code", codeLang].filter(Boolean) }); code = []; inCode = false; } else { inCode = true; codeLang = ln.replace(/```/, "").trim(); } continue; }
    if (inCode) { code.push(raw); continue; }
    let m;
    if ((m = ln.match(/^## (.*)/))) { h2 = m[1]; h3 = h4 = ""; tableHead = null; last = null; continue; }
    if ((m = ln.match(/^### (.*)/))) { h3 = m[1]; h4 = ""; tableHead = null; last = null; continue; }
    if ((m = ln.match(/^#### (.*)/))) { h4 = m[1]; last = null; continue; }
    if (!ln.trim() || /^---+$/.test(ln.trim()) || /^# /.test(ln)) { if (!ln.trim()) tableHead = tableHead && tableHead.open ? tableHead : null; continue; }
    if (/^\|/.test(ln)) {
      const cells = ln.split("|").slice(1, -1).map(s => s.trim());
      if (cells.every(c => /^:?-+:?$/.test(c))) { if (tableHead) tableHead.open = true; continue; }
      if (!tableHead || !tableHead.open) { tableHead = { cols: cells, open: false }; continue; }
      const key = cells[0].replace(/\*\*/g, "");
      push("row", cells.map((c, i) => `${tableHead.cols[i] || ""}: ${c}`).join(" | "), { title: key || ctx() }); continue;
    }
    if (/^>/.test(ln)) { push("text", ln.replace(/^>\s*/, "").replace(/\*\*/g, "")); continue; }
    if ((m = ln.match(/^- (.*)/))) { last = push("bullet", m[1], { title: (m[1].match(/^\*\*(.+?)\*\*/) || [])[1] || ctx() }); continue; }
    if (/^\s{2,}[-*] /.test(ln) && last) { last.content += " " + ln.trim().replace(/^[-*]\s*/, "; "); continue; }
    if ((m = ln.match(/^\d+\. (.*)/))) { push("step", m[1], {}); continue; }
    if (/^\s*\$\$/.test(ln) || ln.trim().length) { push("text", ln.trim()); }
  }
  layer.CORE_PKL = BRAIN.length - n0;
})();
// ---------- layer 2: CURRENT_BRAIN ----------
(function current() {
  let n0 = BRAIN.length;
  try { for (const e of JSON.parse(read("qa.json"))) add({ source_archive: "CURRENT_BRAIN", source_path: "qa.json", domain: "qa", language: "ar", kind: "qa", title: e.q[0], tags: e.q.slice(1, 8), content: e.a[0], reliability_tier: 2 }); } catch (e) {}
  layer.qa = BRAIN.length - n0; n0 = BRAIN.length;
  try { for (const [q, a] of JSON.parse(read("ersoub-facts.json"))) add({ source_archive: "CURRENT_BRAIN", source_path: "ersoub-facts.json", domain: "qa", language: "ar", kind: "qa", title: q.replace(/؟$/, ""), content: a, reliability_tier: 2 }); } catch (e) {}
  layer.facts = BRAIN.length - n0; n0 = BRAIN.length;
  try {
    const lx = JSON.parse(read("lexicon.json"));
    for (const e of [].concat(lx.ai || [], lx.prog || [])) add({ source_archive: "CURRENT_BRAIN", source_path: "lexicon.json", domain: "programming", language: "ar", kind: "gloss", title: e.ar[0], tags: [].concat(e.ar.slice(1), e.en || []), content: e.def, reliability_tier: 2 });
    layer.glossary = BRAIN.length - n0; n0 = BRAIN.length;
    for (const l of lx.devlangs || []) add({ source_archive: "CURRENT_BRAIN", source_path: "lexicon.json > devlangs", domain: "programming", kind: "lang", title: l.name, tags: [l.id].concat(l.al || []), content: `${l.name} — ${l.domain}. Runtime: ${l.runtime}. Typing: ${l.typ}. Packages: ${l.pm}. Hello World:\n${l.hello}`, reliability_tier: 2 });
    layer.languages = BRAIN.length - n0; n0 = BRAIN.length;
    for (const t of lx.devtemplates || []) add({ source_archive: "CURRENT_BRAIN", source_path: "lexicon.json > devtemplates", domain: "programming", kind: "template", title: t.title, tags: [t.id].concat(t.tags || []), content: `${t.desc} Requirements: ${t.req}`, reliability_tier: 2 });
    layer.templates = BRAIN.length - n0; n0 = BRAIN.length;
    for (const [k, v] of Object.entries(lx.devguide || {})) add({ source_archive: "CURRENT_BRAIN", source_path: "lexicon.json > devguide", domain: "programming", language: "ar", kind: "guide", title: "Developer Studio " + k, tags: ["developer studio"], content: v, reliability_tier: 2 });
    layer.guide = BRAIN.length - n0;
  } catch (e) {}
})();
// ---------- layer 3: BRIDGE (Arabic words -> English terms used inside the PKL records) ----------
const B = [
  ["معادلة تربيعية|المعادلة التربيعية|الصيغة التربيعية|حل المعادلة من الدرجة الثانية|معادلة من الدرجة الثانية|المعادلة من الدرجة الثانية|معادلات الدرجة الثانية|معادلة الدرجة الثانية", "quadratic"], ["المميز|مميز المعادلة", "discriminant"],
  ["اللوغاريتم|لوغاريتم|قوانين اللوغاريتمات", "logarithm,log"], ["الجبر الخطي", "linear,algebra,matrix"], ["الجداء السلمي|الضرب النقطي|الجداء النقطي", "dot,product"],
  ["ضرب المصفوفات|جداء المصفوفات", "matrix,multiplication"], ["القيم الذاتية|المتجهات الذاتية|القيمة الذاتية", "eigenvalues,eigenvectors"],
  ["المشتقة|المشتق|الاشتقاق|التفاضل", "derivative"], ["قاعدة السلسلة", "chain,rule"], ["التكامل بالتجزئة", "integration,parts"], ["النظرية الاساسية للتفاضل والتكامل|النظرية الاساسية في التكامل", "fundamental,theorem"],
  ["نظرية بايز|قاعدة بايز|مبرهنة بايز|قانون بايز|صيغة بايز|بايز", "bayes"], ["التباين|الانحراف", "variance,expectation"], ["التوقع الرياضي|القيمة المتوقعة", "expectation"], ["التوزيع الطبيعي|توزيع غاوس|منحنى الجرس", "normal,distribution"],
  ["نظرية المصافحة|مبرهنة المصافحة", "handshaking,lemma"], ["صيغة اويلر|معادلة اويلر|الرسوم المستوية", "euler,planar"], ["قوانين دي مورغان|دي مورغان", "morgan"],
  ["قانون نيوتن الثاني|قانون نيوتن|القوة والتسارع|الميكانيكا الكلاسيكية", "mechanics,classical"], ["الطاقة الحركية", "kinetic"], ["طاقة الوضع|الطاقة الكامنة", "mechanics"], ["قانون الجذب العام|قانون الجاذبية|الجاذبية|ثابت الجاذبية", "gravitation"],
  ["الديناميكا الحرارية|الثرموديناميك|الديناميكا الحرارية الاول|القانون الاول للديناميكا الحرارية", "thermodynamics"], ["قانون الغاز المثالي|الغازات المثالية|معادلة الغاز", "ideal,gas"], ["الانتروبيا|الإنتروبيا|الاعتلاج", "entropy"],
  ["قانون اوم|قانون أوم", "ohm"], ["القدرة الكهربائية|قانون القدرة", "ohm,power"], ["قانون كولوم|قانون كولون", "coulomb"], ["سرعة الضوء", "speed,light"], ["الكهرومغناطيسية|الكهرومغناطيس", "electromagnetism"],
  ["طاقة الفوتون|طاقة الضوء|ثابت بلانك", "photon,energy"], ["تكافؤ الكتلة والطاقة|معادلة اينشتاين|الطاقة والكتلة", "mass-energy,equivalence"], ["مبدأ عدم اليقين|مبدا هايزنبرغ|عدم اليقين", "heisenberg,uncertainty"],
  ["المجموعات الدورية|مجموعات الجدول الدوري|الجدول الدوري|الفلزات القلوية|الغازات النبيلة|الهالوجينات", "periodic,groups"], ["الروابط الكيميائية|الرابطة الايونية|الرابطة التساهمية|الرابطة الفلزية|الرابطة الهيدروجينية", "bonding,ionic,covalent"],
  ["الحسابات الكيميائية|عدد افوجادرو|عدد أفوجادرو|المول", "stoichiometry,avogadro"], ["الاس الهيدروجيني|الحموضة|الأس الهيدروجيني|الاحماض والقواعد", "acids,bases,ph"], ["المجموعات الوظيفية|الكيمياء العضوية", "organic,functional,groups"],
  ["العقيدة المركزية|الدوجما المركزية|الدنا والبروتين|النسخ والترجمة الوراثية", "central,dogma"], ["بنية الخلية|الخلية|الخلايا", "cell,structure,prokaryotes,eukaryotes"], ["التنفس الخلوي", "cellular,respiration"], ["اجهزة جسم الانسان|أجهزة الجسم|اجهزة الجسم", "organ,systems"],
  ["طبقات الارض|بنية الارض|تركيب الارض", "earth,structure"], ["طبقات الغلاف الجوي|الغلاف الجوي", "atmosphere,layers"], ["المجموعة الشمسية|ترتيب الكواكب|الكواكب", "solar,system,order"], ["الوحدة الفلكية|السنة الضوئية|الفرسخ الفلكي|وحدات الفلك", "units,light-year,parsec"],
  ["الجدول المبعثر|جدول التجزئة|جداول التجزئة", "hash,table"], ["البحث الثنائي", "binary,search"], ["الترتيب بالدمج|فرز الدمج", "merge,sort"], ["الترتيب السريع|الفرز السريع", "quick,sort"], ["البحث بالعرض|البحث بالعمق|عبور الرسوم", "bfs,dfs,graph,traversal"],
  ["خوارزمية ديكسترا|ديكسترا", "dijkstra"], ["الشجرة البادئية|شجرة البادئات", "trie,prefix"], ["نموذج اوسي|نموذج osi|طبقات الشبكة|طبقات الاتصال", "osi,model,layers"], ["خصائص acid|خصائص اسيد|ACID", "acid,atomicity"], ["نظرية cap|مبرهنة cap|CAP", "cap,theorem"],
  ["فهرسة قواعد البيانات|الفهارس|الفهرسة", "indexing,b-tree"], ["مبادئ الامن|الامن السيبراني|أمن المعلومات|الحماية", "security,principles"], ["تعقيد الخوارزميات|الزمن المعقد|تعقيد الزمن", "algorithm,structure,time"],
  ["العصور التاريخية|مراحل التاريخ", "historical,eras"], ["العرض والطلب|الاقتصاد", "economics,supply,demand"], ["الناتج المحلي الاجمالي|الناتج المحلي", "gdp"], ["التضخم", "inflation"], ["الفائدة المركبة", "compound,interest"], ["التحيزات المعرفية|التحيز المعرفي", "cognitive,biases"], ["مبادئ التصميم|التصميم البصري|مبادئ التصميم المرئي", "visual,design,principles"],
  ["عائلات اللغات|العائلات اللغوية|اللغات الحية", "language,families"], ["قواعد اللغة العربية|اللغة العربية|الجذر الثلاثي|التشكيل", "arabic,rtl,morphology,diacritics"], ["بروتوكول الترجمة|الترجمة الاحترافية|الترجمة", "translation,protocol"], ["مسرد المصطلحات|قاموس المصطلحات", "glossary"],
  ["اختيار لغة البرمجة|مقارنة لغات البرمجة|اي لغة برمجة", "language,selection,matrix"], ["مبادئ سوليد|مبادئ solid|SOLID", "solid"], ["هرم الاختبار|هرم الاختبارات|الاختبارات", "testing,pyramid"], ["سير عمل غيت|git|جيت", "git,workflow"], ["البحث النصي الكامل|fts5|بحث fts", "fts5,full-text"],
  ["محركات الالعاب|محرك الالعاب|جودو|يونيتي|انريال", "engine,godot,unity,unreal"], ["حلقة اللعبة|الخطوة الزمنية الثابتة", "game,loop,fixed,timestep"], ["ذكاء الالعاب|الذكاء الاصطناعي في الالعاب|اللاعب غير الحقيقي", "game,ai,fsm,pathfinding"], ["تحسين الاداء|اداء الالعاب", "performance,checklist"],
  ["معدل الاطارات|معدلات الاطارات|عدد الاطارات|الاطارات في الثانية|الفريمات|معدل الفريمات|fps", "frame,rates,fps"], ["قص الفيديو|قص فيديو|اقتطاع الفيديو|قطع الفيديو|تقطيع الفيديو|استخراج الصوت من الفيديو|ضغط الفيديو|تحويل الصور الى فيديو", "ffmpeg,trim,extract,compress,image,sequence"], ["اللغات السامية|العائلة السامية|اللغات الافروآسيوية|الافرو اسيوية", "afroasiatic,semitic"], ["الترميز|الكودك|ترميز الفيديو|صيغ الفيديو", "codecs,containers"], ["اوامر ffmpeg|ffmpeg|فف ام بي اي جي", "ffmpeg"], ["صيغ الصور|انواع الصور", "formats,png,jpeg,svg"], ["نماذج الالوان|الوان rgb", "color,models"], ["صياغة طلب الصور|كتابة برومبت الصور|برومبت الصور", "prompt,formula,image"],
  ["الانتباه|آلية الانتباه|الانتباه في المحولات", "attention,softmax"], ["درجة الحرارة|تعيين العشوائية|العينات", "temperature,top_p,top_k,sampling"], ["الاسترجاع المعزز|رag|راغ|RAG", "rag,retrieval,augmented"], ["الوكلاء الاذكياء|وكيل ذكاء اصطناعي|وكلاء الذكاء الاصطناعي", "agent,react,loop"], ["انواع الذاكرة|ذاكرة الوكيل", "memory,tiers"],
  ["المكتبة المعرفية|بروتوكول المكتبة|بي كي ال|PKL", "permanent,knowledge,library,protocol"], ["التحقق من الاجابات|بوابة التحقق", "verification,gate"], ["موثوقية المصادر|مصادر موثوقة", "source,reliability"], ["الاستنتاج|الاستدلال", "reasoning,modes,deductive,inductive"]
];
(function bridge() { let n = 0; for (const [ar, en] of B) if (add({ source_archive: "BRIDGE", source_path: "build-brain.js", domain: "bridge", kind: "bridge", title: ar.split("|")[0], tags: ar.split("|"), content: en, language: "multi", reliability_tier: 1 })) n++; layer.BRIDGE = n; })();
// ---------- layer 4 (optional): NEW_ARCHIVE / OPENCODE_ARCHIVE folders ----------
//   node build-brain.js pkl_library.md --add NEW_ARCHIVE ./my_notes --add OPENCODE_ARCHIVE ./opencode
// every .md/.txt/.py/.js/.ts/.rs/.go/.cpp/.h/.sql/.json/.yaml/.sh file becomes records (paragraphs / code files), de-duplicated by SHA-256
(function archives() {
  const a = process.argv.slice(2), EXT = new Set([".md", ".txt", ".py", ".js", ".ts", ".rs", ".go", ".cpp", ".h", ".sql", ".json", ".yaml", ".yml", ".sh"]);
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === "node_modules" || e.name.startsWith(".") ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]);
  for (let i = 0; i < a.length; i++) if (a[i] === "--add" && a[i + 1] && a[i + 2]) {
    const label = a[i + 1].toUpperCase(), dir = a[i + 2]; let n = 0;
    if (!fs.existsSync(dir)) { console.log("[SKIP] missing folder", dir); continue; }
    for (const f of walk(dir)) {
      const ext = path.extname(f).toLowerCase(); if (!EXT.has(ext)) continue;
      const text = fs.readFileSync(f, "utf8").trim(); if (!text || text.length > 2e6) continue;
      const rel = path.relative(dir, f), isCode = ![".md", ".txt"].includes(ext);
      const parts = isCode ? [text] : text.split(/\n{2,}/);
      for (const part of parts) if (add({ source_archive: label, source_path: rel, domain: "archive", kind: isCode ? "code" : "text", title: path.basename(f), tags: [label.toLowerCase(), ext.slice(1)], content: part, language: "multi", reliability_tier: 2 })) n++;
    }
    layer[label] = (layer[label] || 0) + n;
  }
})();
fs.writeFileSync(path.join(here, "brain.jsonl"), BRAIN.map(r => JSON.stringify(r)).join("\n") + "\n");
console.log("new brain built from empty:", BRAIN.length, "records", layer, (fs.statSync(path.join(here, "brain.jsonl")).size / 1024).toFixed(1) + " KB");
