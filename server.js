// وكيل بحث (ويكيبيديا + الإنترنت) ككود مستقل بدون n8n.  التشغيل:  node server.js   (يحتاج Node 18+)
// يستمع على http://localhost:8787/ ويتبع نفس عقد التطبيق: POST {agent,messages,lang} -> {text}
const http = require("http");
const fs = require("fs");
const path = require("path");
const PORT = process.env.PORT || 8787;
const COMPANY = process.env.COMPANY || "eaurasmal";   // change from Render > Environment without touching the code
const SUPABASE_URL = (() => { const u = String(process.env.SUPABASE_URL || "").trim(); if (!u) return ""; try { return new URL(u.startsWith("http") ? u : "https://" + u).origin; } catch (e) { return ""; } })(); // keeps only https://xxxx.supabase.co even if a path like /rest/v1/ was pasted
const SUPABASE_ANON_KEY = String(process.env.SUPABASE_ANON_KEY || "").trim(); // public anon key (safe for browsers)
const ACCESS_KEY = process.env.ACCESS_KEY || ""; // optional: if set, the page must send it (not needed for personal use)
const UA = { "User-Agent": "ersoub-agent/2.0 (AI and software assistant)" };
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
const NEED_MODEL = {
  ar: "هذا الطلب يحتاج إلى كتابة أكواد أو شرح أعمق مما أستطيعه الآن. جرّب وصفاً أبسط، أو اطلب لعبة جاهزة مثل «اصنع لي لعبة الثعبان»، أو اسألني عن معلومة محددة.",
  en: "This request needs more code writing or deeper explanation than I can do right now. Try a simpler description, ask for a ready-made game like “make me a snake game”, or ask for a specific fact.",
  fr: "Cette demande nécessite plus de code ou d'explications que ce que je peux faire pour l'instant. Essaie une description plus simple, un jeu prêt à l'emploi comme « fais un jeu de serpent », ou une question précise.",
  zh: "这个请求需要比我目前能做到的更多代码或更深入的解释。请换个简单点的说法，或要一个现成的游戏（例如“做一个贪吃蛇游戏”），或问一个具体的问题。"
};
function prepare(b) {
  const uiLang = ["ar", "en", "fr", "zh"].includes(b.lang) ? b.lang : "ar";
  const msgs = Array.isArray(b.messages) ? b.messages : [];
  let q = "";
  for (let i = msgs.length - 1; i >= 0; i--) if (msgs[i] && msgs[i].role === "user") { q = String(msgs[i].content || ""); break; }
  const k = q.lastIndexOf("Student message:\n"); if (k >= 0) q = q.slice(k + 17);
  q = q.split("\n\n[Attached")[0].trim().slice(0, 300);
  let fixed = "";
  { const fx = fixKb(q); if (fx) { fixed = fx; q = fx; } }
  const lang = detectLang(q, uiLang);   // the language of the user's message controls the reply
  const wl = detectWide(q, lang);       // wikipedia language (may be one of ~55 more)
  let query = q.replace(/[؟?!.،,:;"«»()\[\]？！。，、：；]/g, " ");
  if (lang === "zh") query = query.replace(/什么是|是什么|谁是|请解释|解释一下|介绍一下|请问|的/g, "");
  else { const s = new Set(STOP[lang]); query = query.split(/\s+/).filter(w => w && !s.has(w.toLowerCase())).join(" "); }
  return { lang, wl, q, query: query.trim() || q, fixed };
}
// Retry idea adapted from the Pi project (packages/ai/src/utils/retry.ts), MIT License, Copyright (c) 2026 Earendil Inc.:
// transient failures (429, 5xx, timeouts) are retried with exponential backoff; other errors (404 ...) are not.
const RETRY_STATUS = new Set([429, 500, 502, 503, 504, 520, 524, 525]);
async function getJson(url) {
  for (let n = 0; n < 3; n++) {
    let wait = 350 * 2 ** n + Math.floor(Math.random() * 150);
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(8000) });
      if (r.ok) return await r.json();
      if (!RETRY_STATUS.has(r.status)) return null;
      const ra = Number(r.headers.get("retry-after")); if (ra > 0 && ra <= 2) wait = ra * 1000;
    } catch (e) { /* timeout or network error: retry */ }
    if (n < 2) await new Promise(res => setTimeout(res, wait));
  }
  return null;
}

// ---------- language of the message (language-lock) ----------
function detectLang(s, fallback) {
  const zh = (s.match(/[一-鿿]/g) || []).length;
  const words = s.split(/[\s　]+/).filter(Boolean);
  let ar = 0, la = 0;
  for (const w of words) { if (/[؀-ۿ]/.test(w)) ar++; else if (/[A-Za-zÀ-ÿ]/.test(w)) la++; }
  if (zh > 0 && ar === 0) return "zh";
  if (ar > 0 && (ar >= la || /[\u0600-\u06FF]/.test(words[0] || ""))) return "ar";
  if (la === 0) return fallback;
  const fr = (s.match(/[àâçéèêëîïôùûüÿœ]|\b(le|la|les|des|est|que|qui|pour|une|un|je|tu|il|nous|vous|quoi|comment|pourquoi|bonjour|bonsoir|merci|salut|c'est|d'accord|avec|dans|sur|pas|mon|ma|mes|quel|quelle|où|ça)\b/gi) || []).length;
  const en = (s.match(/\b(the|is|are|what|how|why|who|you|and|of|to|in|for|hello|hi|thanks|please|can|do|does|an|i|my|me|it|this|that|with|about)\b/gi) || []).length;
  let en2 = 0; if (ENSET.size) for (const w of s.toLowerCase().split(/[^a-z']+/)) if (w.length >= 3 && ENSET.has(w)) en2++;
  if (fr > en + en2) return "fr";
  if (en + en2 > fr) return "en";
  return fallback === "fr" ? "fr" : "en";
}
// ---------- Arabic typed on an English keyboard ("gl djydv" = "لم يتغير") ----------
const KBMAP = { q: "ض", w: "ص", e: "ث", r: "ق", t: "ف", y: "غ", u: "ع", i: "ه", o: "خ", p: "ح", "[": "ج", "]": "د", a: "ش", s: "س", d: "ي", f: "ب", g: "ل", h: "ا", j: "ت", k: "ن", l: "م", ";": "ك", "'": "ط", z: "ئ", x: "ء", c: "ؤ", v: "ر", b: "لا", n: "ى", m: "ة", ",": "و", ".": "ز", "/": "ظ", "`": "ذ" };
const AR_COMMON = new Set(["هل", "ما", "من", "في", "لا", "نعم", "انا", "أنا", "كيف", "اريد", "أريد", "مرحبا", "شكرا", "السلام", "عليكم", "هذا", "هذه", "ماذا", "لماذا", "متى", "اين", "أين", "على", "الى", "إلى", "عن", "مع", "كل", "الله", "اشرح", "اعطني", "لم", "ليس", "يمكن", "يمكنك", "اسم", "اسمك", "صح", "خطأ", "يتغير", "قبل", "بعد", "جدا", "حسنا", "تمام", "وداعا", "مساء", "صباح", "الخير", "النور", "احسنت", "ممتاز", "ارسوب", "اهلا", "أهلا", "اشكرك", "ساعدني", "ماهو", "ما هو", "ماهي", "اصنع", "اكتب", "ترجم", "احسب", "علمني", "فهمت", "افهم", "مشكلة", "الان", "اليوم", "غدا"]);
function fixKb(s) {
  if (!s || s.length < 3 || s.length > 300 || !/^[\x20-\x7E]+$/.test(s) || !/[A-Za-z]{2}/.test(s)) return "";
  const d = [...s.toLowerCase()].map(c => (KBMAP[c] !== undefined ? KBMAP[c] : c)).join("");
  const toks = d.split(/\s+/).map(t => t.replace(/[؟،.!,;:]/g, ""));
  const hit = toks.filter(t => AR_COMMON.has(t)).length;
  return hit >= 1 && (hit >= 2 || toks.length <= 3) ? d : "";
}
const FIXED_PREFIX = d => "فهمت أنك تقصد: «" + d + "»\n\n";

// ---------- phrase banks: a different variant each time ----------
const PH = {
  greet: {
    ar: ["مرحباً بك! 👋 أنا **ersoub**، قام بتطويري استوديو " + COMPANY + ". كيف أساعدك اليوم؟", "أهلاً وسهلاً 🌸 أنا **ersoub**، قام بتطويري استوديو " + COMPANY + ". ماذا نتعلم اليوم؟", "أهلاً بك 😊 أنا **ersoub**، قام بتطويري استوديو " + COMPANY + ". هل لديك درس أو سؤال؟", "مرحباً 🌟 أنا **ersoub**، قام بتطويري استوديو " + COMPANY + ". اسألني عن أي موضوع، أو أعطني مسألة لأحلّها."],
    en: ["Hello! 👋 I'm **ersoub**, developed by the " + COMPANY + " studio. How can I help you today?", "Hi there 😊 I'm **ersoub**, developed by the " + COMPANY + " studio. What shall we learn today?", "Welcome! 🌟 I'm **ersoub**, developed by the " + COMPANY + " studio. Do you have a lesson or a question?", "Hello 🌸 I'm **ersoub**, developed by the " + COMPANY + " studio. Ask me about any topic, or give me a problem to solve."],
    fr: ["Bonjour ! 👋 Je suis **ersoub**, développé par le studio " + COMPANY + ". Comment puis-je t'aider aujourd'hui ?", "Salut 😊 Je suis **ersoub**, développé par le studio " + COMPANY + ". Qu'allons-nous apprendre aujourd'hui ?", "Bienvenue ! 🌷 Je suis **ersoub**, développé par le studio " + COMPANY + ". Une leçon ou une question ?"],
    zh: ["你好！👋 我是 **ersoub**，由 " + COMPANY + " 工作室开发。今天我能帮你什么？", "欢迎！😊 我是 **ersoub**，由 " + COMPANY + " 工作室开发。今天我们学点什么？", "你好 🌟 我是 **ersoub**，由 " + COMPANY + " 工作室开发。有功课或问题吗？"]
  },
  salam: { ar: ["وعليكم السلام ورحمة الله وبركاته 🌟 كيف أساعدك اليوم؟", "وعليكم السلام ورحمة الله 🌸 أنا **ersoub**، تفضّل بسؤالك."], en: ["Peace be upon you too 🌟 How can I help today?"], fr: ["Et sur vous la paix 🌟 Comment puis-je vous aider ?"], zh: ["也祝你平安 🌟 今天我能帮你什么？"] },
  morning: { ar: ["صباح النور ☀️ يوم موفّق إن شاء الله. بماذا أساعدك؟", "صباح الخير والسرور 🌸 ماذا نتعلم اليوم؟"], en: ["Good morning ☀️ Hope your day goes well. What can I help with?", "Good morning 🌸 What shall we learn today?"], fr: ["Bonjour ☀️ Belle journée à toi. Je peux t'aider ?", "Bonjour 🌸 Qu'allons-nous apprendre aujourd'hui ?"], zh: ["早上好 ☀️ 祝你今天顺利。需要我帮什么？", "早上好 🌸 今天我们学点什么？"] },
  evening: { ar: ["مساء النور 🌙 كيف أساعدك؟", "مساء الخير والسرور 🌟 تفضّل بسؤالك."], en: ["Good evening 🌙 How can I help?", "Good evening 🌟 Go ahead and ask."], fr: ["Bonsoir 🌙 Comment puis-je t'aider ?", "Bonsoir 🌟 Je t'écoute."], zh: ["晚上好 🌙 需要我帮什么？", "晚上好 🌟 请说。"] },
  thanks: { ar: ["العفو، سعيد بمساعدتك 😊", "على الرحب والسعة 🌸", "في أي وقت 🤝", "لا شكر على واجب، بالتوفيق 🌟"], en: ["You're welcome! 😊", "Happy to help 🌟", "Anytime 🤝", "Glad I could help. Good luck 🌸"], fr: ["Avec plaisir ! 😊", "De rien 🌷", "Content d'avoir pu t'aider 🌟"], zh: ["不客气！😊", "很高兴能帮到你 🌟", "随时欢迎 🤝"] },
  praise: { ar: ["شكراً لك، كلامك يشجعني 😊", "يسعدني ذلك 🌟 هل نتابع؟", "أشكرك 🌸 وأنت أيضاً تتقدم بشكل جيد."], en: ["Thank you, that means a lot 😊", "Glad you liked it 🌟 Shall we continue?", "Thanks 🌸 You're doing well too."], fr: ["Merci, ça me fait plaisir 😊", "Content que ça te plaise 🌟 On continue ?"], zh: ["谢谢你的鼓励 😊", "很高兴你喜欢 🌟 我们继续吗？"] },
  bye: { ar: ["بالتوفيق 🌟 إلى اللقاء.", "في أمان الله 👋 أتمنى لك يوماً جميلاً 🌸", "إلى اللقاء، وعد متى شئت 😊"], en: ["Good luck! 🌟 See you soon.", "Take care 👋 Have a great day 🌸", "Goodbye, come back anytime 😊"], fr: ["Bonne chance ! 🌟 À bientôt.", "Prends soin de toi 👋 Belle journée 🌸"], zh: ["祝你好运 🌟 再见。", "保重 👋 祝你有美好的一天 🌸"] },
  ack: { ar: ["تمام 👍 هل لديك سؤال آخر؟", "حسناً 😊 أنا جاهز متى أردت.", "ممتاز، تفضّل بما بعده."], en: ["Okay 👍 Any other question?", "Alright 😊 I'm ready whenever you are.", "Great, what's next?"], fr: ["D'accord 👍 Une autre question ?", "Très bien 😊 Je suis prêt quand tu veux."], zh: ["好的 👍 还有其他问题吗？", "没问题 😊 随时可以继续。"] },
  confused: { ar: ["لا بأس، هكذا نتعلم 💪 اكتب لي الجزء الذي لم تفهمه وسأشرحه بكلمات أبسط.", "خطوة خطوة 🌱 أخبرني أين توقفت وأعيد الشرح بمثال أسهل.", "لا تقلق 🌟 قل لي أي كلمة أو سطر صعب عليك ونبدأ منه."], en: ["No worries, that's how we learn 💪 Tell me the part that's unclear and I'll explain it more simply.", "One step at a time 🌱 Tell me where you got stuck and I'll try an easier example.", "Don't worry 🌟 Point me to the hard word or line and we'll start there."], fr: ["Pas de souci, c'est comme ça qu'on apprend 💪 Dis-moi quelle partie n'est pas claire et je l'expliquerai plus simplement.", "Une étape à la fois 🌱 Dis-moi où tu bloques."], zh: ["没关系，学习就是这样 💪 告诉我哪部分不清楚，我会用更简单的话解释。", "一步一步来 🌱 告诉我卡在哪里，我换个更简单的例子。"] },
  none: {
    ar: ["لا أعرف هذا بشكل مؤكد، ولا أريد أن أخمّن. جرّب صياغة أخرى أو كلمات أدق 🔎", "لم أجد جواباً موثوقاً لهذا السؤال في ويكيبيديا أو الإنترنت. جرّب سؤالاً أوضح أو مصدراً رسمياً.", "لست متأكداً من الجواب، وأفضّل ألا أخترع معلومة. هل يمكنك توضيح قصدك أكثر؟"],
    en: ["I'm not sure about that, and I don't want to guess. Try rephrasing with more specific words 🔎", "I couldn't find a reliable answer on Wikipedia or the web. An official source may help here.", "I'd rather not make something up. Could you tell me a bit more about what you mean?"],
    fr: ["Je ne suis pas certain, et je préfère ne pas deviner. Essaie une autre formulation 🔎", "Je n'ai pas trouvé de réponse fiable sur Wikipédia ni sur le web. Une source officielle peut aider.", "Je préfère ne rien inventer. Peux-tu préciser ce que tu veux dire ?"],
    zh: ["我不太确定，不想随便猜测。请换一种更具体的问法 🔎", "在维基百科和网络上没有找到可靠的答案。官方来源也许能帮到你。", "我不想编造信息。你能再说明一下吗？"]
  }
};
const RE = {
  salam: /^(السلام\s*عليكم|سلام\s*عليكم)/i,
  morning: /^(صباح\s*(الخير|النور)|good\s*morning|早上好|早安)/i,
  evening: /^(مساء\s*(الخير|النور)|good\s*evening|bonsoir|晚上好)/i,
  thanks: /^(شكرا|شكراً|اشكرك|أشكرك|جزاك\s*الله|مشكور|يعطيك\s*العافية|thanks|thank\s*you|thx|merci|谢谢|多谢|感谢)/i,
  praise: /^(احسنت|أحسنت|ممتاز|رائع|برافو|great|good\s*job|well\s*done|awesome|bravo|très\s*bien|génial|很棒|真棒|太好了)/i,
  bye: /^(مع\s*السلامة|وداعا|وداعاً|الى\s*اللقاء|إلى\s*اللقاء|في\s*أمان\s*الله|في\s*امان\s*الله|تصبح\s*على\s*خير|bye|goodbye|see\s*you|good\s*night|au\s*revoir|à\s*bientôt|a\s*bientot|bonne\s*nuit|再见|晚安)/i,
  ack: /^(تمام|حسنا|حسناً|اوكي|اوك|حاضر|طيب|ok|okay|alright|d'accord|好的|行吧|好吧)(\s|$|[!.,؟?،])/i,
  confused: /(لم\s*افهم|لم\s*أفهم|لا\s*افهم|لا\s*أفهم|ما\s*فهمت|صعب|i\s*don'?t\s*understand|i'?m\s*confused|too\s*hard|je\s*ne\s*comprends\s*pas|c'est\s*difficile|我不懂|听不懂|看不懂|太难了)/i
};
function smalltalk(q, lang) {
  const t = q.replace(/[؟?!.،,]/g, " ").replace(/\s+/g, " ").trim();
  if (!t || t.length > 60) return null;
  for (const k of ["salam", "morning", "evening", "thanks", "praise", "bye", "ack", "confused"]) {
    if (RE[k].test(t)) { const bank = PH[k][lang] || PH[k].ar; return pick(bank, "st" + k + lang); }
  }
  return null;
}

// ---------- ~55 more languages: detected by script / common words, answered from that language's Wikipedia ----------
const SW = {
  es: "el la los las de que qué es un una por para con cómo como quién quien cuál cual dónde donde porque hola gracias muy pero también",
  de: "der die das und ist ein eine nicht ich du was wie warum wer wo mit für von zu auf hallo danke sehr auch",
  it: "il lo la gli le di che è un una per con come cosa chi perché perche dove ciao grazie molto anche",
  pt: "o a os as de que é um uma para com como qual quem onde porque olá obrigado não muito também",
  nl: "de het een en is van wat hoe waarom wie waar niet ik je met voor hallo bedankt ook",
  sv: "och är en ett det att som vad hur varför vem var inte jag du med för hej tack",
  da: "og er en et det at som hvad hvordan hvorfor hvem hvor ikke jeg du med for hej tak",
  no: "og er en et det at som hva hvordan hvorfor hvem hvor ikke jeg du med for hei takk noe",
  fi: "ja on ei että mikä miten miksi kuka missä minä sinä kanssa hei kiitos",
  pl: "i jest nie to co jak dlaczego kto gdzie ja ty z dla że się cześć dziękuję",
  cs: "a je není to co jak proč kdo kde já ty s pro že se ahoj děkuji",
  sk: "a je nie to čo ako prečo kto kde ja ty s pre že sa ahoj ďakujem",
  ro: "și este nu un o ce cum cine unde eu tu cu pentru că bună mulțumesc",
  hu: "és van nem egy az mi hogyan miért ki hol én te val vel szia köszönöm",
  tr: "ve bir bu ne nedir nasıl neden kim nerede ben sen ile için değil mi merhaba teşekkürler",
  id: "dan yang adalah apa bagaimana mengapa siapa dimana saya kamu dengan untuk tidak halo terima kasih",
  ms: "dan yang ialah apa bagaimana mengapa siapa saya awak dengan untuk tidak boleh terima kasih",
  tl: "ang ng sa na ay ako ikaw ano paano bakit sino saan hindi kumusta salamat",
  sw: "na ni ya wa kwa nini vipi nani wapi mimi wewe sio habari asante",
  ca: "el la els les de que és un una per amb com què qui on jo tu hola gràcies",
  hr: "sam si je i da ne što kako zašto tko gdje ja ti za bok hvala",
  sl: "in je ni to kaj kako zakaj kdo kje jaz ti z za živjo hvala",
  lt: "ir yra ne tai kas kaip kodėl kur aš tu su labas ačiū",
  lv: "un ir nav tas kas kā kāpēc kurš kur es tu ar sveiki paldies",
  et: "ja on ei see mis kuidas miks kes kus mina sina koos tere aitäh",
  af: "en is nie wat hoe hoekom wie waar ek jy met vir hallo dankie",
  sq: "dhe është nuk një çfarë si pse kush ku unë ti me për përshëndetje faleminderit",
  cy: "a yn y yr mae ydy beth sut pam pwy ble fi ti gyda helo diolch",
  ga: "agus is ní an cad conas cén fáth cé mé tú le do dia duit go raibh maith agat",
  is: "og er ekki það hvað hvernig af hverju hver hvar ég þú með halló takk",
  mt: "u hija huwa mhux dak kif għaliex min fejn jien int bonġu grazzi",
  eu: "eta da ez bat zer nola zergatik nor non ni zu kaixo eskerrik asko",
  gl: "o a os as de que é un unha para con como quen onde eu ti ola grazas",
  en: "the is are what how why who you and of to in for hello hi thanks please can do does this that with about",
  fr: "le la les des est que qui pour une un je tu il nous vous quoi comment pourquoi bonjour merci salut avec dans sur pas"
};
const SWSET = {}; for (const k of ["en", "fr"].concat(Object.keys(SW).filter(k => k !== "en" && k !== "fr"))) SWSET[k] = new Set(SW[k].split(" "));
const SCRIPTS = [
  ["ko", /[가-힯ᄀ-ᇿ]/], ["ja", /[぀-ヿ]/], ["el", /[Ͱ-Ͽ]/], ["he", /[֐-׿]/],
  ["hi", /[ऀ-ॿ]/], ["bn", /[ঀ-৿]/], ["pa", /[਀-੿]/], ["gu", /[઀-૿]/], ["ta", /[஀-௿]/],
  ["te", /[ఀ-౿]/], ["kn", /[ಀ-೿]/], ["ml", /[ഀ-ൿ]/], ["si", /[඀-෿]/], ["th", /[฀-๿]/],
  ["lo", /[຀-໿]/], ["my", /[က-႟]/], ["ka", /[Ⴀ-ჿ]/], ["am", /[ሀ-፿]/], ["km", /[ក-៿]/], ["hy", /[԰-֏]/]
];
function detectWide(s, lang4) {
  for (const [code, re] of SCRIPTS) if (re.test(s)) return code;
  if (/[Ѐ-ӿ]/.test(s)) {
    if (/[їєґі]/i.test(s)) return "uk"; if (/ў/i.test(s)) return "be"; if (/[ђљњћџ]/i.test(s)) return "sr"; if (/[әөүқңһ]/i.test(s)) return "kk"; return "ru";
  }
  if (/[؀-ۿ]/.test(s)) { if (/[ښډړ]/.test(s)) return "ps"; if (/[ٹڈڑںے]/.test(s)) return "ur"; if (/[پچژگ]/.test(s)) return "fa"; return lang4; }
  if (/[一-鿿]/.test(s)) return lang4;
  if (/[ơưđ]|[ạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữự]/i.test(s)) return "vi";
  if (/[őű]/i.test(s)) return "hu"; if (/[řěů]/i.test(s)) return "cs"; if (/[ğışİ]/.test(s)) return "tr"; if (/[łąęśźżń]/i.test(s)) return "pl"; if (/[șț]/i.test(s)) return "ro";
  const words = s.toLowerCase().split(/[^\p{L}']+/u).filter(Boolean);
  if (!words.length) return lang4;
  if (/^(mi|ki|hol|miért|hogyan)\s+(az|a|van|volt|ez)?\b/i.test(s.trim()) && /[áéíóöőúüű]/i.test(s)) return "hu";
  let best = "", bs = 0, second = 0;
  for (const k in SWSET) { let n = 0; for (const w of words) if (SWSET[k].has(w)) n++; if (n > bs) { second = bs; bs = n; best = k; } else if (n > second) second = n; }
  if (!best || bs === 0) return lang4;
  if (bs < 2 && words.length > 3) return lang4;
  return (best === "en" || best === "fr") ? lang4 : best;
}
const LANGX = {
  es: { greet: "¡Hola! 👋 Soy **ersoub**, desarrollado por el estudio " + COMPANY + ". ¿En qué puedo ayudarte hoy?", thanks: ["¡De nada! 😊", "Con mucho gusto 🌟"], bye: ["¡Hasta luego! 👋", "Cuídate, vuelve cuando quieras 🌸"], none: "No estoy seguro de eso y prefiero no inventar. Prueba con otras palabras 🔎", open: "En resumen: ", gate: false, hi: /^(hola|buenas|buenos días|buenas tardes|buenas noches)/i, thx: /^(gracias|muchas gracias)/i, by: /^(adiós|adios|hasta luego|hasta pronto|chao)/i },
  de: { greet: "Hallo! 👋 Ich bin **ersoub**, entwickelt vom Studio " + COMPANY + ". Wie kann ich dir heute helfen?", thanks: ["Gern geschehen! 😊", "Immer gerne 🌟"], bye: ["Auf Wiedersehen! 👋", "Bis bald 🌸"], none: "Da bin ich nicht sicher, und ich möchte nichts erfinden. Versuche es mit anderen Worten 🔎", open: "Kurz gesagt: ", gate: false, hi: /^(hallo|guten (morgen|tag|abend)|servus|moin)/i, thx: /^(danke|vielen dank)/i, by: /^(tschüss|tschuss|auf wiedersehen|bis bald)/i },
  it: { greet: "Ciao! 👋 Sono **ersoub**, sviluppato dallo studio " + COMPANY + ". Come posso aiutarti oggi?", thanks: ["Prego! 😊", "Con piacere 🌟"], bye: ["Arrivederci! 👋", "A presto 🌸"], none: "Non ne sono sicuro e preferisco non inventare. Prova con altre parole 🔎", open: "In breve: ", gate: false, hi: /^(ciao|buongiorno|buonasera|salve)/i, thx: /^(grazie|mille grazie)/i, by: /^(arrivederci|a presto|addio)/i },
  pt: { greet: "Olá! 👋 Eu sou o **ersoub**, desenvolvido pelo estúdio " + COMPANY + ". Como posso ajudar hoje?", thanks: ["De nada! 😊", "Com prazer 🌟"], bye: ["Até logo! 👋", "Até breve 🌸"], none: "Não tenho certeza e prefiro não inventar. Tente com outras palavras 🔎", open: "Em resumo: ", gate: false, hi: /^(olá|ola|oi|bom dia|boa tarde|boa noite)/i, thx: /^(obrigado|obrigada|valeu)/i, by: /^(tchau|adeus|até logo|ate logo)/i },
  ru: { greet: "Здравствуйте! 👋 Я **ersoub**, разработан студией " + COMPANY + ". Чем могу помочь сегодня?", thanks: ["Пожалуйста! 😊", "Всегда рад помочь 🌟"], bye: ["До свидания! 👋", "До встречи 🌸"], none: "Я не уверен и не хочу гадать. Попробуйте переформулировать вопрос 🔎", open: "Кратко: ", gate: false, hi: /^(привет|здравствуй|здравствуйте|добрый день|доброе утро|добрый вечер)/i, thx: /^(спасибо|благодарю)/i, by: /^(до свидания|пока|до встречи)/i },
  tr: { greet: "Merhaba! 👋 Ben **ersoub**, " + COMPANY + " stüdyosu tarafından geliştirildim. Bugün sana nasıl yardımcı olabilirim?", thanks: ["Rica ederim! 😊", "Her zaman 🌟"], bye: ["Hoşça kal! 👋", "Görüşürüz 🌸"], none: "Emin değilim ve tahmin etmek istemiyorum. Soruyu başka kelimelerle dene 🔎", open: "Kısaca: ", gate: false, hi: /^(merhaba|selam|günaydın|iyi akşamlar)/i, thx: /^(teşekkürler|teşekkür ederim|sağ ol|sağol)/i, by: /^(hoşça kal|güle güle|görüşürüz)/i },
  ja: { greet: "こんにちは！👋 私は **ersoub** です。" + COMPANY + " スタジオが開発しました。今日は何をお手伝いしましょうか？", thanks: ["どういたしまして！😊", "いつでもどうぞ 🌟"], bye: ["さようなら！👋", "またね 🌸"], none: "確かな答えが見つかりませんでした。推測はしたくありません。別の言葉で試してください 🔎", open: "要点：", gate: false, hi: /^(こんにちは|こんばんは|おはよう|はじめまして)/, thx: /^(ありがとう|どうも)/, by: /^(さようなら|またね|じゃあね)/ },
  ko: { greet: "안녕하세요! 👋 저는 **ersoub**입니다. " + COMPANY + " 스튜디오에서 개발했습니다. 오늘 무엇을 도와드릴까요?", thanks: ["천만에요! 😊", "언제든지요 🌟"], bye: ["안녕히 가세요! 👋", "또 만나요 🌸"], none: "확실하지 않아서 추측하고 싶지 않습니다. 다른 표현으로 다시 물어봐 주세요 🔎", open: "요약하면: ", gate: false, hi: /^(안녕|반갑)/, thx: /^(감사합니다|고마워|고맙습니다)/, by: /^(안녕히|잘 가|또 봐)/ },
  hi: { greet: "नमस्ते! 👋 मैं **ersoub** हूँ, जिसे " + COMPANY + " स्टूडियो ने बनाया है। आज मैं आपकी कैसे मदद कर सकता हूँ?", thanks: ["आपका स्वागत है! 😊", "कभी भी 🌟"], bye: ["फिर मिलेंगे! 👋", "अलविदा 🌸"], none: "मुझे इसका पक्का जवाब नहीं पता, और मैं अंदाज़ा नहीं लगाना चाहता। कृपया दूसरे शब्दों में पूछें 🔎", open: "संक्षेप में: ", gate: false, hi: /^(नमस्ते|नमस्कार|हैलो|हेलो)/, thx: /^(धन्यवाद|शुक्रिया)/, by: /^(अलविदा|फिर मिलेंगे|टाटा)/ },
  id: { greet: "Halo! 👋 Saya **ersoub**, dikembangkan oleh studio " + COMPANY + ". Apa yang bisa saya bantu hari ini?", thanks: ["Sama-sama! 😊", "Dengan senang hati 🌟"], bye: ["Sampai jumpa! 👋", "Sampai nanti 🌸"], none: "Saya tidak yakin dan tidak mau menebak. Coba gunakan kata lain 🔎", open: "Singkatnya: ", gate: false, hi: /^(halo|hai|selamat (pagi|siang|sore))/i, thx: /^(terima kasih|makasih)/i, by: /^(sampai jumpa|dadah|selamat tinggal)/i },
  nl: { greet: "Hallo! 👋 Ik ben **ersoub**, ontwikkeld door studio " + COMPANY + ". Waarmee kan ik je vandaag helpen?", thanks: ["Graag gedaan! 😊", "Altijd 🌟"], bye: ["Tot ziens! 👋", "Tot snel 🌸"], none: "Ik weet het niet zeker en wil niet gokken. Probeer het met andere woorden 🔎", open: "Kort gezegd: ", gate: false, hi: /^(hallo|hoi|goedemorgen|goedemiddag|goedenavond)/i, thx: /^(dank je|bedankt|dankjewel|dank u)/i, by: /^(tot ziens|doei)/i },
  pl: { greet: "Cześć! 👋 Jestem **ersoub**, stworzony przez studio " + COMPANY + ". W czym mogę dziś pomóc?", thanks: ["Proszę bardzo! 😊", "Zawsze chętnie 🌟"], bye: ["Do widzenia! 👋", "Do zobaczenia 🌸"], none: "Nie jestem pewien i nie chcę zgadywać. Spróbuj innymi słowami 🔎", open: "W skrócie: ", gate: false, hi: /^(cześć|czesc|witaj|dzień dobry|dobry wieczór)/i, thx: /^(dziękuję|dziekuje|dzięki)/i, by: /^(do widzenia|pa pa|na razie)/i },
  vi: { greet: "Xin chào! 👋 Tôi là **ersoub**, được phát triển bởi studio " + COMPANY + ". Hôm nay tôi có thể giúp gì cho bạn?", thanks: ["Không có gì! 😊", "Rất vui được giúp 🌟"], bye: ["Tạm biệt! 👋", "Hẹn gặp lại 🌸"], none: "Tôi không chắc và không muốn đoán bừa. Hãy thử diễn đạt khác 🔎", open: "Tóm lại: ", gate: false, hi: /^(xin chào|chào|alo)/i, thx: /^(cảm ơn|cám ơn)/i, by: /^(tạm biệt|hẹn gặp lại)/i },
  th: { greet: "สวัสดี! 👋 ฉันคือ **ersoub** พัฒนาโดยสตูดิโอ " + COMPANY + " วันนี้ให้ช่วยอะไรดี?", thanks: ["ยินดีเสมอ 😊", "ไม่เป็นไร 🌟"], bye: ["แล้วพบกันใหม่ 👋", "ลาก่อน 🌸"], none: "ฉันไม่แน่ใจและไม่อยากเดา ลองถามด้วยคำอื่นดูนะ 🔎", open: "สรุปสั้น ๆ: ", gate: false, hi: /^(สวัสดี)/, thx: /^(ขอบคุณ)/, by: /^(ลาก่อน|แล้วพบกัน)/ },
  fa: { greet: "سلام! 👋 من **ersoub** هستم و استودیو " + COMPANY + " مرا ساخته است. امروز چطور می‌توانم کمکتان کنم؟", thanks: ["خواهش می‌کنم! 😊", "همیشه در خدمتم 🌟"], bye: ["خداحافظ! 👋", "به امید دیدار 🌸"], none: "مطمئن نیستم و نمی‌خواهم حدس بزنم. لطفاً با کلمات دیگری بپرسید 🔎", open: "به طور خلاصه: ", gate: true, hi: /^(سلام|درود)/, thx: /^(ممنون|متشکرم|مرسی|سپاس)/, by: /^(خداحافظ|بدرود)/ },
  ur: { greet: "السلام علیکم! 👋 میں **ersoub** ہوں، جسے اسٹوڈیو " + COMPANY + " نے بنایا ہے۔ آج میں آپ کی کیسے مدد کر سکتا ہوں؟", thanks: ["کوئی بات نہیں! 😊", "ہمیشہ حاضر ہوں 🌟"], bye: ["خدا حافظ! 👋", "پھر ملیں گے 🌸"], none: "مجھے یقین نہیں ہے اور میں اندازہ نہیں لگانا چاہتا۔ براہِ کرم دوسرے الفاظ میں پوچھیں 🔎", open: "مختصراً: ", gate: true, hi: /^(السلام علیکم|ہیلو|آداب)/, thx: /^(شکریہ|مہربانی)/, by: /^(خدا حافظ|الوداع)/ },
  bn: { greet: "হ্যালো! 👋 আমি **ersoub**, স্টুডিও " + COMPANY + " আমাকে তৈরি করেছে। আজ আপনাকে কীভাবে সাহায্য করতে পারি?", thanks: ["আপনাকে স্বাগতম! 😊", "সবসময় 🌟"], bye: ["বিদায়! 👋", "আবার দেখা হবে 🌸"], none: "আমি নিশ্চিত নই এবং অনুমান করতে চাই না। অন্য শব্দে জিজ্ঞাসা করুন 🔎", open: "সংক্ষেপে: ", gate: false, hi: /^(হ্যালো|নমস্কার|আসসালামু)/, thx: /^(ধন্যবাদ)/, by: /^(বিদায়|আবার দেখা হবে)/ },
  sv: { greet: "Hej! 👋 Jag är **ersoub**, utvecklad av studion " + COMPANY + ". Hur kan jag hjälpa dig idag?", thanks: ["Varsågod! 😊", "Alltid 🌟"], bye: ["Hej då! 👋", "Vi ses 🌸"], none: "Jag är inte säker och vill inte gissa. Försök med andra ord 🔎", open: "Kort sagt: ", gate: false, hi: /^(hej|tjena|god morgon|god kväll)/i, thx: /^(tack)/i, by: /^(hej då|vi ses)/i },
  el: { greet: "Γεια σου! 👋 Είμαι το **ersoub**, δημιουργήθηκα από το στούντιο " + COMPANY + ". Πώς μπορώ να βοηθήσω σήμερα;", thanks: ["Παρακαλώ! 😊", "Πάντα 🌟"], bye: ["Αντίο! 👋", "Τα λέμε 🌸"], none: "Δεν είμαι σίγουρος και δεν θέλω να μαντέψω. Δοκίμασε με άλλες λέξεις 🔎", open: "Με λίγα λόγια: ", gate: false, hi: /^(γεια|γειά|καλημέρα|καλησπέρα)/i, thx: /^(ευχαριστώ)/i, by: /^(αντίο|τα λέμε)/i },
  he: { greet: "שלום! 👋 אני **ersoub**, פותחתי על ידי סטודיו " + COMPANY + ". איך אפשר לעזור לך היום?", thanks: ["בבקשה! 😊", "תמיד 🌟"], bye: ["להתראות! 👋", "נתראה 🌸"], none: "אני לא בטוח ולא רוצה לנחש. נסו לנסח אחרת 🔎", open: "בקצרה: ", gate: false, hi: /^(שלום|היי|בוקר טוב|ערב טוב)/, thx: /^(תודה)/, by: /^(להתראות|ביי)/ },
};
function foreignTalk(q, wl) {
  const t = q.replace(/[؟?!.،,¿¡。！？]/g, " ").replace(/\s+/g, " ").trim();
  if (!t || t.length > 40) return null;
  for (const key of ["by", "thx", "hi"]) {
    for (const k in LANGX) {
      const L = LANGX[k]; if (L.gate && wl !== k) continue;
      if (L[key].test(t)) return key === "hi" ? L.greet : pick(key === "thx" ? L.thanks : L.bye, "fx" + key + k);
    }
  }
  return null;
}
const NONE_WIDE = "I couldn't find a reliable answer in this language's Wikipedia. Try another phrasing, or ask in Arabic, English, French or Chinese. (My own phrases are in those four languages; for other languages I answer from Wikipedia.)";
const HELLO = /^(مرحبا|مرحباً|اهلا|أهلا|أهلاً|اهلين|هلا|سلام|السلام عليكم|صباح الخير|مساء الخير|شكرا|شكراً|hello|hi|hey|thanks|thank you|good (morning|evening)|bonjour|salut|merci|coucou|你好|您好|谢谢)(\s|$|[!.,؟?،])/i;
const SMALLTALK = /(كيف حالك|كيف الحال|شلونك|اخبارك|أخبارك|how are you|what'?s up|ça va|comment (vas-tu|allez-vous)|你好吗)/i;
const IDENT = /^(من\s*(انت|أنت|أنتَ|انتي)(?![\u0600-\u06FF])|من\s*هو\s*ersoub|ما\s*(اسمك|إسمك)|ما\s*هو\s*اسمك|ماذا\s*(تستطيع|تفعل|تقدر)|ماذا\s*يمكنك|ما\s*(هي\s*)?(مهامك|وظيفتك)|عرّف\s*بنفسك|عرف\s*بنفسك|who\s*are\s*you|what\s*(is\s*your\s*name|are\s*you|can\s*you\s*do)|your\s*name|qui\s*es-tu|tu\s*es\s*qui|comment\s*t'appelles-tu|que\s*(peux|sais)-tu\s*faire|你是谁|你叫什么|你能做什么)/i;
const WHOAMI = {
  ar: "أنا **ersoub**، مساعد دراسة عربي قام بتطويري استوديو " + COMPANY + ". 🎓\n\n- أحسب المسائل البسيطة مباشرة، مثل 15+27.\n- أبحث لك عن المواضيع في ويكيبيديا والإنترنت.\n- وعندما يُربط بي نموذج لغوي أشرح الدروس وأساعد في الدراسة بعمق أكبر.\n\nاسألني عن موضوع محدد وسأبدأ.",
  en: "I'm **ersoub**, a study assistant developed by the " + COMPANY + " studio. 🎓\n\n- I solve simple math instantly, e.g. 15+27.\n- I look topics up on Wikipedia and the web.\n- When a language model is connected, I explain lessons in more depth.\n\nAsk me about a specific topic to begin.",
  fr: "Je suis **ersoub**, un assistant d'étude développé par le studio " + COMPANY + ". 🎓\n\n- Je résous les calculs simples, par ex. 15+27.\n- Je cherche les sujets sur Wikipédia et le web.\n- Avec un modèle de langage connecté, j'explique les cours plus en profondeur.\n\nPose-moi une question sur un sujet précis.",
  zh: "我是 **ersoub**，由 " + COMPANY + " 工作室开发的学习助手。🎓\n\n- 简单计算直接得出，如 15+27。\n- 在维基百科和网络上查找话题。\n- 连接语言模型后，可以更深入地讲解课程。\n\n请问一个具体的话题。"
};


const HOW = /(كيف\s*(حالك|الحال|حالكم)|شلونك|اخبارك|أخبارك|how\s*are\s*you|how'?s\s*it\s*going|ça\s*va|comment\s*(vas-tu|allez-vous|ça\s*va)|你好吗|你怎么样)/i;
const HOW_R = {
  ar: "أنا بخير، شكراً لسؤالك! 😊 وبما أنني ذكاء اصطناعي فليس لدي مشاعر مثل البشر، لكنني جاهز تماماً لمساعدتك.\nوأنت، كيف حالك اليوم؟ وهل لديك درس أو واجب أو فكرة تريد أن نعمل عليها معاً؟",
  en: "I'm doing well, thanks for asking! 😊 Since I'm an AI I don't have feelings like humans do, but I'm fully ready to help you.\nAnd you, how are you today? Do you have a lesson, homework or an idea you'd like us to work on together?",
  fr: "Je vais bien, merci de demander ! 😊 Comme je suis une IA, je n'ai pas de sentiments comme les humains, mais je suis tout à fait prêt à t'aider.\nEt toi, comment vas-tu aujourd'hui ? As-tu un cours, un devoir ou une idée sur lesquels travailler ensemble ?",
  zh: "我很好，谢谢你的关心！😊 因为我是 AI，没有像人类那样的情感，但我已经完全准备好帮助你。\n你今天怎么样？有没有想一起完成的功课、作业或想法？"
};
const GREET = {
  ar: "مرحباً بك! 👋 أنا **ersoub**، قام بتطويري استوديو " + COMPANY + ". كيف أساعدك اليوم؟",
  en: "Hello! 👋 I'm **ersoub**, developed by the " + COMPANY + " studio. How can I help you today?",
  fr: "Bonjour ! 👋 Je suis **ersoub**, développé par le studio " + COMPANY + ". Comment puis-je t'aider aujourd'hui ?",
  zh: "你好！👋 我是 **ersoub**，由 " + COMPANY + " 工作室开发。今天我能帮你什么？"
};
const IDENT2 = /(تعرف(ني|نا)\s*(ب)?نفسك|عرف(ني|نا)\s*(ب)?نفسك|قدم\s*نفسك|قدّم\s*نفسك|من\s*(انت|أنت)(?![\u0600-\u06FF])|ما\s*اسمك|introduce\s*yourself|who\s*are\s*you|tell\s*me\s*about\s*yourself|présente-toi|qui\s*es-tu|你是谁|介绍一下你自己)/i;
function canned(b) {
  const _p = prepare(b), _q = _p.q.trim();
  if (_q.length <= 80 && IDENT2.test(_q)) return WHOAMI[_p.lang];
  if (_q.length <= 60 && IDENT.test(_q.replace(/[؟?!.،,]/g, " ").trim())) return WHOAMI[_p.lang];
  if (_q.length <= 50 && HOW.test(_q)) return HOW_R[_p.lang];
  { const ft = foreignTalk(_q, _p.wl); if (ft) return ft; }
  { const st = smalltalk(_q, _p.lang); if (st) return st; }
  if (_q.length <= 40 && (HELLO.test(_q) || SMALLTALK.test(_q))) return pick(PH.greet[_p.lang] || PH.greet.ar, "greet" + _p.lang);
  return null;
}
// Arabic-friendly normalisation used to check that a search hit really matches the question
function nz(x) {
  return String(x || "").toLowerCase().replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
}
function relevant(query, text) {
  const hay = nz(text);
  const toks = nz(query).split(/\s+/).map(w => w.replace(/^(ال|و|ب|ل)(?=.{3,})/, "")).filter(w => w.length >= 3);
  if (!toks.length) return false;
  return toks.some(w => hay.includes(w));
}
// ---- behind-the-curtain verification: the user never sees Wikipedia, titles or sources ----
function stems(x) { return nz(x).replace(/[()\[\]،,.:؛؟?!"«»]/g, " ").split(/\s+/).map(w => w.replace(/^(ال|و|ب|ل)(?=.{3,})/, "")).filter(w => w.length >= 3); }
// the page title must be (almost) fully contained in the question: "الجاذبية" fits "ما هي الجاذبية", a film title does not fit "حالك"
function titleFits(query, title) {
  const qt = stems(query), tt = stems(String(title).replace(/\(.*?\)/g, " "));
  if (!tt.length || !qt.length) return false;
  return tt.every(w => qt.some(q => q.includes(w) || w.includes(q)));
}
// a second, independent source agrees if it shares at least 2 salient words with the first
function agrees(a, b) {
  const sa = new Set(stems(a).filter(w => w.length >= 4)), sb = stems(b).filter(w => w.length >= 4);
  let n = 0; for (const w of new Set(sb)) if (sa.has(w)) n++;
  return n >= 2;
}
// ---- light text-quality filter (idea from FineWeb/C4/Gopher heuristics): drop junk before showing an extract ----
// ---- LaTeX -> readable text. Symbol tables are taken from the Pi project (packages/tui/src/latex.ts), MIT License, Copyright (c) 2026 Earendil Inc. ----
const TEX = {"sym":{"alpha":"α","beta":"β","gamma":"γ","delta":"δ","epsilon":"ϵ","varepsilon":"ε","zeta":"ζ","eta":"η","theta":"θ","vartheta":"ϑ","iota":"ι","kappa":"κ","varkappa":"ϰ","lambda":"λ","mu":"μ","nu":"ν","xi":"ξ","pi":"π","varpi":"ϖ","rho":"ρ","varrho":"ϱ","sigma":"σ","varsigma":"ς","tau":"τ","upsilon":"υ","phi":"ϕ","varphi":"φ","chi":"χ","psi":"ψ","omega":"ω","Gamma":"Γ","Delta":"Δ","Theta":"Θ","Lambda":"Λ","Xi":"Ξ","Pi":"Π","Sigma":"Σ","Upsilon":"Υ","Phi":"Φ","Psi":"Ψ","Omega":"Ω","pm":"±","mp":"∓","times":"×","div":"÷","cdot":"·","ast":"∗","star":"⋆","circ":"∘","bullet":"•","oplus":"⊕","ominus":"⊖","otimes":"⊗","oslash":"⊘","odot":"⊙","bigcirc":"○","dagger":"†","ddagger":"‡","amalg":"⨿","uplus":"⊎","sqcap":"⊓","sqcup":"⊔","bowtie":"⋈","Join":"⋈","ltimes":"⋉","rtimes":"⋊","leftouterjoin":"⟕","rightouterjoin":"⟖","fullouterjoin":"⟗","triangleleft":"◁","triangleright":"▷","wr":"≀","cap":"∩","cup":"∪","bigcap":"⋂","bigcup":"⋃","bigwedge":"⋀","bigvee":"⋁","bigsqcup":"⨆","biguplus":"⨄","bigoplus":"⨁","bigotimes":"⨂","bigodot":"⨀","setminus":"∖","in":"∈","notin":"∉","ni":"∋","subset":"⊂","supset":"⊃","subseteq":"⊆","supseteq":"⊇","sqsubset":"⊏","sqsupset":"⊐","sqsubseteq":"⊑","sqsupseteq":"⊒","prec":"≺","preceq":"≼","succ":"≻","succeq":"≽","ll":"≪","gg":"≫","le":"≤","leq":"≤","leqslant":"≤","ge":"≥","geq":"≥","geqslant":"≥","ne":"≠","neq":"≠","equiv":"≡","approx":"≈","sim":"∼","simeq":"≃","cong":"≅","asymp":"≍","doteq":"≐","propto":"∝","parallel":"∥","perp":"⊥","mid":"∣","vdash":"⊢","dashv":"⊣","models":"⊨","Vdash":"⊩","Vvdash":"⊪","nvdash":"⊬","nvDash":"⊭","forall":"∀","exists":"∃","nexists":"∄","neg":"¬","land":"∧","wedge":"∧","lor":"∨","vee":"∨","to":"→","rightarrow":"→","longrightarrow":"→","leftarrow":"←","longleftarrow":"←","gets":"←","leftrightarrow":"↔","longleftrightarrow":"↔","hookleftarrow":"↩","hookrightarrow":"↪","twoheadleftarrow":"↞","twoheadrightarrow":"↠","leftharpoonup":"↼","leftharpoondown":"↽","rightharpoonup":"⇀","rightharpoondown":"⇁","rightleftharpoons":"⇌","leftrightharpoons":"⇋","nearrow":"↗","searrow":"↘","swarrow":"↙","nwarrow":"↖","rightsquigarrow":"⇝","leadsto":"⇝","Rightarrow":"⇒","Longrightarrow":"⇒","Leftarrow":"⇐","Longleftarrow":"⇐","Leftrightarrow":"⇔","Longleftrightarrow":"⇔","implies":"⇒","iff":"⇔","mapsto":"↦","longmapsto":"↦","uparrow":"↑","downarrow":"↓","partial":"∂","nabla":"∇","int":"∫","iint":"∬","iiint":"∭","oint":"∮","sum":"∑","prod":"∏","coprod":"∐","infty":"∞","emptyset":"∅","varnothing":"∅","angle":"∠","therefore":"∴","because":"∵","aleph":"ℵ","beth":"ℶ","gimel":"ℷ","daleth":"ℸ","top":"⊤","bot":"⊥","triangle":"△","square":"□","lozenge":"◊","checkmark":"✓","complement":"∁","wp":"℘","prime":"′","ldots":"…","dots":"…","cdots":"⋯","vdots":"⋮","ddots":"⋱","ell":"ℓ","hbar":"ℏ","Im":"ℑ","Re":"ℜ","langle":"⟨","rangle":"⟩","vert":"|","lvert":"|","rvert":"|","Vert":"‖","lVert":"‖","rVert":"‖","lbrace":"{","rbrace":"}","backslash":"\\","lfloor":"⌊","rfloor":"⌋","lceil":"⌈","rceil":"⌉","colon":":"},"sup":{"0":"⁰","1":"¹","2":"²","3":"³","4":"⁴","5":"⁵","6":"⁶","7":"⁷","8":"⁸","9":"⁹","+":"⁺","-":"⁻","=":"⁼","(":"⁽",")":"⁾","a":"ᵃ","b":"ᵇ","c":"ᶜ","d":"ᵈ","e":"ᵉ","f":"ᶠ","g":"ᵍ","h":"ʰ","i":"ⁱ","j":"ʲ","k":"ᵏ","l":"ˡ","m":"ᵐ","n":"ⁿ","o":"ᵒ","p":"ᵖ","r":"ʳ","s":"ˢ","t":"ᵗ","u":"ᵘ","v":"ᵛ","w":"ʷ","x":"ˣ","y":"ʸ","z":"ᶻ"},"sub":{"0":"₀","1":"₁","2":"₂","3":"₃","4":"₄","5":"₅","6":"₆","7":"₇","8":"₈","9":"₉","+":"₊","-":"₋","=":"₌","(":"₍",")":"₎","a":"ₐ","e":"ₑ","h":"ₕ","i":"ᵢ","j":"ⱼ","k":"ₖ","l":"ₗ","m":"ₘ","n":"ₙ","o":"ₒ","p":"ₚ","r":"ᵣ","s":"ₛ","t":"ₜ","u":"ᵤ","v":"ᵥ","x":"ₓ"},"bb":{"C":"ℂ","H":"ℍ","N":"ℕ","P":"ℙ","Q":"ℚ","R":"ℝ","Z":"ℤ"},"ops":["arccos","arcsin","arctan","arg","cos","cosh","cot","coth","csc","deg","det","dim","exp","gcd","hom","inf","ker","lg","lim","liminf","limsup","ln","log","max","min","Pr","sec","sin","sinh","sup","tan","tanh"]};
const TEX_OPS = new Set(TEX.ops);
function texScript(v, kind) { const tb = TEX[kind]; let o = ""; for (const ch of v) { if (!tb[ch]) return (kind === "sup" ? "^(" : "_(") + v + ")"; o += tb[ch]; } return o; }
function texToText(src) {
  let s = String(src).replace(/\\(displaystyle|textstyle|scriptstyle|left|right|bigg?|Bigg?)(?![a-zA-Z])/g, "").replace(/\\[,;:! ]/g, " ").replace(/\\(quad|qquad)(?![a-zA-Z])/g, " ");
  s = s.replace(/\\(?:text|mathrm|mathbf|mathit|operatorname|mbox)\s*\{([^{}]*)\}/g, "$1").replace(/\\mathbb\s*\{([^{}]*)\}/g, (m, a) => [...a].map(c => TEX.bb[c] || c).join(""));
  const arg = a => (/^[\w.]+$/.test(a.trim()) ? a.trim() : "(" + a.trim() + ")");
  s = s.replace(/\s+([_^])/g, "$1");
  s = s.replace(/\[\{([^{}]*)\}\]/g, "[$1]");
  for (let i = 0; i < 12; i++) {
    const before = s;
    s = s.replace(/\^\s*\{([^{}]*)\}/g, (m, v) => texScript(v, "sup")).replace(/_\s*\{([^{}]*)\}/g, (m, v) => texScript(v, "sub"))
      .replace(/\^([A-Za-z0-9+\-])/g, (m, v) => texScript(v, "sup")).replace(/_([A-Za-z0-9])/g, (m, v) => texScript(v, "sub"))
      .replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (m, a, b) => arg(a) + "/" + arg(b))
      .replace(/\\sqrt\s*\[([^\]]*)\]\s*\{([^{}]*)\}/g, (m, n, x) => (texScript(n, "sup").startsWith("^") ? "" : texScript(n, "sup")) + "√(" + x + ")")
      .replace(/\\sqrt\s*\{([^{}]*)\}/g, (m, x) => "√" + arg(x)).replace(/\\sqrt\s*([A-Za-z0-9])/g, "√$1")
      .replace(/(^|[\s+\-=(,])\{([^{}]*)\}/g, "$1$2");
    if (s === before) break;
  }
  s = s.replace(/\\([a-zA-Z]+)/g, (m, c) => TEX.sym[c] !== undefined ? TEX.sym[c] : (TEX_OPS.has(c) ? c : ""));
  return s.replace(/\\([{}%&#$_])/g, "$1").replace(/[{}]/g, "").replace(/\s+/g, " ").trim();
}
// Wikipedia extracts often contain "{\displaystyle ...}" blocks: convert each one
function fixMath(text) {
  let s = String(text), out = "", i = 0;
  for (;;) {
    const k = s.indexOf("{\\displaystyle", i); if (k < 0) { out += s.slice(i); break; }
    let d = 0, j = k; for (; j < s.length; j++) { if (s[j] === "{") d++; else if (s[j] === "}") { d--; if (d === 0) break; } }
    if (d !== 0) { out += s.slice(i); break; }
    out += s.slice(i, k) + texToText(s.slice(k + 1, j)); i = j + 1;
  }
  return out;
}
function cleanExtract(ex) {
  ex = fixMath(ex);
  const seen = new Set(), keep = [];
  for (let line of String(ex).split(/\n+/)) {
    line = line.replace(/\{\{[^}]*\}\}|\[\d+\]|<[^>]+>/g, "").replace(/\s+/g, " ").trim();
    if (!line) continue;
    const letters = (line.match(/\p{L}/gu) || []).length;
    if (letters / line.length < 0.5) continue;            // mostly symbols/numbers
    if (/lorem ipsum|javascript|cookies?\b/i.test(line)) continue; // web boilerplate
    const key = line.toLowerCase();
    if (seen.has(key)) continue;                          // repeated line
    seen.add(key); keep.push(line);
  }
  return keep.join(" ") || String(ex);
}
// privacy (idea from FineWeb's PII step): never send emails, IPs or long numbers to Wikipedia/DuckDuckGo
function scrubPII(t) {
  return String(t).replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, " ").replace(/\b\d{1,3}(\.\d{1,3}){3}\b/g, " ")
    .replace(/https?:\/\/\S+/g, " ").replace(/\d{9,}/g, " ").replace(/\s+/g, " ").trim();
}
// Gopher/C4-style sanity check: reject extracts that are too short, too repetitive or not real prose
function qualityOk(ex) {
  const t = String(ex).replace(/\s+/g, " ").trim();
  const cjk = (t.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g) || []).length > t.length * 0.3;
  const words = t.split(" ").filter(Boolean);
  if (!cjk) {
    if (words.length < 8) return false;
    if (new Set(words.map(w => w.toLowerCase())).size / words.length < 0.35) return false;   // heavy repetition
    const avg = t.replace(/\s/g, "").length / words.length;
    if (avg < 2 || avg > 18) return false;                                                  // gibberish / glued text
  } else if (t.length < 20) return false;
  const lines = String(ex).split(/\n+/).filter(x => x.trim());
  if (lines.length > 3 && new Set(lines).size / lines.length < 0.7) return false;           // duplicate lines
  return true;
}
function brief(ex, max = 380) {
  ex = cleanExtract(ex);
  const parts = ex.replace(/\s+/g, " ").match(/[^.؟?!۔。]+[.؟?!۔。]?/g) || [ex];
  let out = ""; for (const p of parts) { if ((out + p).length > max && out) break; out += p; if (out.length >= 160) break; }
  return out.trim() || ex.slice(0, max);
}
// ---- compose: builds a varied, natural answer from a verified extract (templates + slots, no language model) ----
const OPEN = {
  ar: { def: ["إليك التعريف: ", "باختصار، ", "بحسب المصادر، ", "الجواب: ", "ببساطة، "], how: ["الجواب باختصار: ", "يمكن تفسير ذلك هكذا: ", "السبب أو الطريقة باختصار: "], gen: ["وجدت لك هذا: ", "إليك ما يلزم: ", "المعلومة المتحقق منها: "] },
  en: { def: ["In short, ", "Here is the definition: ", "According to the sources, "], how: ["Briefly: ", "Here is how it works: "], gen: ["Here is what I found: ", "Verified answer: "] },
  fr: { def: ["En bref, ", "Voici la définition : ", "D'après les sources, "], how: ["En résumé : ", "Voici l'explication : "], gen: ["Voici ce que j'ai trouvé : ", "Réponse vérifiée : "] },
  zh: { def: ["简而言之，", "定义如下：", "根据资料，"], how: ["简要说明：", "原因如下："], gen: ["我找到的信息：", "已核实的答案："] }
};
const CLOSE = {
  ar: ["هل تريد أن أشرح أكثر أو أعطيك مثالاً؟", "إن أحببت فعّل «وضع الدراسة» لشرح أوسع.", "اسألني عن أي جزء لم يتضح لك.", "هل أبسّطها أكثر؟", ""],
  en: ["Want me to explain more or give an example?", "Ask me about any part that is unclear.", ""],
  fr: ["Veux-tu plus d'explications ou un exemple ?", "Demande-moi ce qui n'est pas clair.", ""],
  zh: ["需要我再解释或举个例子吗？", "不清楚的地方可以继续问我。", ""]
};
const lastPick = {};
function pick(arr, key) { let i = Math.floor(Math.random() * arr.length); if (arr.length > 1 && i === lastPick[key]) i = (i + 1) % arr.length; lastPick[key] = i; return arr[i]; }
function sentences(t) { return (String(t).replace(/\s+/g, " ").match(/[^.؟?!۔。]+[.؟?!۔。]?/g) || [t]).map(x => x.trim()).filter(x => x.length > 8); }
function compose(query, title, extract, lang, study) {
  const L2 = OPEN[lang] ? lang : "ar", ss = sentences(extract);
  if (!ss.length) return brief(extract);
  const kind = /^(كيف|لماذا|لم\b|how|why|pourquoi|comment|为什么|怎么)/i.test(query) ? "how" : /^(ما|من|ماذا|what|who|qu['’]est|qui|什么|谁)/i.test(query) ? "def" : "gen";
  const first = ss[0].length > 280 ? brief(ss[0], 280) : ss[0];
  let body = first;
  const more = []; let len = first.length;
  for (let i = 1; i < ss.length && more.length < (study ? 4 : 2); i++) { if (len + ss[i].length > (study ? 900 : 520)) break; more.push(ss[i]); len += ss[i].length; }
  let out = pick(OPEN[L2][kind], "o" + L2 + kind) + body;
  if (more.length) {
    if (study) out += "\n\n" + (L2 === "ar" ? "نقاط للمراجعة:" : L2 === "fr" ? "À retenir :" : L2 === "zh" ? "复习要点：" : "Key points:") + "\n" + more.map(x => "• " + x).join("\n");
    else out += " " + more.join(" ");
  }
  const c = pick(CLOSE[L2], "c" + L2); if (c) out += "\n\n" + c;
  return out;
}
// returns { text, learn, silent, meta } — text is the short, verified answer the mini brain says as its own
async function answerFull(b) {
  const agent = String(b.agent || "tutor");
  if (agent !== "tutor") return { text: agent === "test" ? "ok" : "n/a" };
  const { lang, wl, query: query0, q: rawQ } = prepare(b);
  const query = scrubPII(query0) || query0;
  const FOREIGN = !["ar", "en", "fr", "zh"].includes(wl);
  { const c = canned(b); if (c) return { text: c, silent: true }; }
  const [s, d] = await Promise.all([
    getJson(`https://${wl}.wikipedia.org/w/api.php?action=query&list=search&srlimit=3&format=json&utf8=1&srsearch=${encodeURIComponent(query)}`),
    getJson(`https://api.duckduckgo.com/?format=json&no_html=1&skip_disambig=1&q=${encodeURIComponent(query)}`)
  ]);
  const ddg = d && (d.AbstractText || "").trim() || "";
  const hits = (s && s.query && s.query.search) || [];
  for (const hit of hits) {
    const w = await getJson(`https://${wl}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(hit.title)}`);
    const ex = w && typeof w.extract === "string" ? w.extract.trim() : "";
    if (!ex || ex.length < 40 || !qualityOk(ex) || (w.type && /disambiguation/i.test(w.type))) continue;
    if (!relevant(query, hit.title + " " + ex.slice(0, 300))) continue;   // some keyword of the question must appear in the page
    const fit = titleFits(query, w.title || hit.title);
    const second = ddg ? agrees(ex.slice(0, 400), ddg) : false;
    if (!fit && !second) continue;                                  // not verified -> never shown
    const u = w.content_urls && w.content_urls.desktop && w.content_urls.desktop.page;
    return { text: FOREIGN ? (LANGX[wl] ? LANGX[wl].open : "") + brief(ex, 520) : compose(rawQ, w.title || hit.title, ex, lang, String(b.mode || "") === "study"), learn: !FOREIGN, silent: true, meta: { title: w.title || hit.title, url: u || "", checks: { titleFit: fit, secondSource: second } } };
  }
  if (ddg && titleFits(query, d.Heading || "") && relevant(query, (d.Heading || "") + " " + ddg.slice(0, 200)))
    return { text: compose(rawQ, d.Heading || "", ddg, lang, String(b.mode || "") === "study"), learn: true, silent: true, meta: { title: d.Heading || "", url: d.AbstractURL || "", checks: { titleFit: true } } };
  return { text: FOREIGN ? (LANGX[wl] ? LANGX[wl].none : NONE_WIDE) : pick(PH.none[lang] || PH.none.ar, "none" + lang), silent: true, none: true, lang };
}
async function answer(b) { return (await answerFull(b)).text; }

// ================= local generators (no language model needed) =================
const COLORS = [
  [/أحمر|احمر|red|rouge|红/i, "#e11d48"], [/أزرق|ازرق|blue|bleu|蓝/i, "#2563eb"], [/أخضر|اخضر|green|vert|绿/i, "#16a34a"],
  [/أصفر|اصفر|yellow|jaune|黄/i, "#eab308"], [/برتقالي|orange|橙/i, "#f97316"], [/بنفسجي|violet|purple|紫/i, "#7c3aed"],
  [/وردي|pink|rose|粉/i, "#ec4899"], [/أسود|اسود|black|noir|黑/i, "#111827"], [/أبيض|ابيض|white|blanc|白/i, "#f8fafc"],
  [/ذهبي|gold|doré|dore|金/i, "#d4a017"], [/رمادي|gray|grey|gris|灰/i, "#6b7280"], [/تركواز|فيروزي|turquoise|cyan|青/i, "#0891b2"]
];
const SHAPES = [
  ["star", /نجمة|نجوم|star|étoile|etoile|星/i], ["heart", /قلب|heart|cœur|coeur|心/i], ["triangle", /مثلث|triangle|三角/i],
  ["square", /مربع|square|carré|carre|方/i], ["hex", /سداسي|hexagon|hexagone|六边/i], ["moon", /هلال|قمر|moon|lune|月/i],
  ["sun", /شمس|sun|soleil|太阳/i], ["circle", /دائرة|دايرة|circle|cercle|圆/i], ["bolt", /برق|صاعقة|bolt|éclair|eclair|闪电/i]
];
function xmlEsc(x) { return String(x).replace(/[<>&"']/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" }[c])); }
function shade(hex, k) { const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255; const f = v => Math.max(0, Math.min(255, Math.round(v * k))); return "#" + [f(r), f(g), f(b)].map(v => v.toString(16).padStart(2, "0")).join(""); }
function starPts(cx, cy, R, r, n = 5) { const p = []; for (let i = 0; i < n * 2; i++) { const a = Math.PI * i / n - Math.PI / 2, rr = i % 2 ? r : R; p.push((cx + rr * Math.cos(a)).toFixed(1) + "," + (cy + rr * Math.sin(a)).toFixed(1)); } return p.join(" "); }
function shapeSvg(kind, cx, cy, s, fill) {
  switch (kind) {
    case "star": return `<polygon points="${starPts(cx, cy, s, s * 0.42)}" fill="${fill}"/>`;
    case "heart": return `<path d="M${cx} ${cy + s * 0.8} C${cx - s * 1.5} ${cy - s * 0.1} ${cx - s * 0.6} ${cy - s * 1.1} ${cx} ${cy - s * 0.35} C${cx + s * 0.6} ${cy - s * 1.1} ${cx + s * 1.5} ${cy - s * 0.1} ${cx} ${cy + s * 0.8}Z" fill="${fill}"/>`;
    case "triangle": return `<polygon points="${cx},${cy - s} ${cx + s * 0.95},${cy + s * 0.75} ${cx - s * 0.95},${cy + s * 0.75}" fill="${fill}"/>`;
    case "square": return `<rect x="${cx - s * 0.8}" y="${cy - s * 0.8}" width="${s * 1.6}" height="${s * 1.6}" rx="${s * 0.18}" fill="${fill}"/>`;
    case "hex": return `<polygon points="${starPts(cx, cy, s, s, 3).split(" ").filter((_, i) => i % 1 === 0).join(" ")}" fill="none"/><polygon points="${[0, 1, 2, 3, 4, 5].map(i => (cx + s * Math.cos(Math.PI / 3 * i)).toFixed(1) + "," + (cy + s * Math.sin(Math.PI / 3 * i)).toFixed(1)).join(" ")}" fill="${fill}"/>`;
    case "moon": return `<path d="M${cx + s * 0.35} ${cy - s} A${s} ${s} 0 1 0 ${cx + s * 0.35} ${cy + s} A${s * 0.78} ${s * 0.78} 0 1 1 ${cx + s * 0.35} ${cy - s}Z" fill="${fill}"/>`;
    case "sun": { let r = ""; for (let i = 0; i < 12; i++) { const a = Math.PI / 6 * i; r += `<line x1="${(cx + s * 0.75 * Math.cos(a)).toFixed(1)}" y1="${(cy + s * 0.75 * Math.sin(a)).toFixed(1)}" x2="${(cx + s * 1.05 * Math.cos(a)).toFixed(1)}" y2="${(cy + s * 1.05 * Math.sin(a)).toFixed(1)}" stroke="${fill}" stroke-width="${s * 0.1}" stroke-linecap="round"/>`; } return r + `<circle cx="${cx}" cy="${cy}" r="${s * 0.55}" fill="${fill}"/>`; }
    case "bolt": return `<polygon points="${cx + s * 0.2},${cy - s} ${cx - s * 0.6},${cy + s * 0.1} ${cx - s * 0.05},${cy + s * 0.1} ${cx - s * 0.25},${cy + s} ${cx + s * 0.65},${cy - s * 0.2} ${cx + s * 0.08},${cy - s * 0.2}" fill="${fill}"/>`;
    default: return `<circle cx="${cx}" cy="${cy}" r="${s * 0.9}" fill="${fill}"/>`;
  }
}
function pickText(q) {
  let m = q.match(/["“”«»']([^"“”«»']{1,30})["“”«»']/); if (m) return m[1].trim();
  m = q.match(/(?:باسم|بإسم|اسمه|اسمها|اسم|بكلمة|كلمة|يكتب|مكتوب عليه|named|called|saying|nommé|appelé|écrit|名为|叫|写着)\s*[:：]?\s*([^\s,،.؟?!:]{1,20}(?:\s[^\s,،.؟?!:]{1,20})?)/i);
  return m ? m[1].trim() : "";
}
function localImage(q, lang) {
  const cols = []; for (const [re, c] of COLORS) { const m = q.match(re); if (m) cols.push([m.index, c]); }
  cols.sort((a, b) => a[0] - b[0]);
  { const lc = lexColors(q); if (lc.length) { cols.length = 0; lc.forEach((h, i) => cols.push([i, h])); } }
  const main = cols[0] ? cols[0][1] : "#2563eb", acc = cols[1] ? cols[1][1] : (main === "#f8fafc" ? "#111827" : "#ffffff");
  const kind = (SHAPES.find(([, re]) => re.test(q)) || ["circle"])[0];
  const text = pickText(q);
  const poster = /ملصق|بوستر|poster|affiche|海报/i.test(q);
  const W = 400, H = poster ? 560 : 400, cx = W / 2, cy = poster ? 230 : (text ? 165 : 200), s = poster ? 120 : 95;
  const dark = shade(main, 0.62), light = shade(main, 1.18);
  const fs = text ? Math.max(22, Math.min(54, Math.floor(330 / Math.max(3, text.length) * 1.7))) : 0;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></linearGradient>
<filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#000" flood-opacity=".35"/></filter></defs>
<rect width="${W}" height="${H}" rx="${poster ? 24 : 56}" fill="url(#g)"/>
<circle cx="${W * 0.88}" cy="${H * 0.1}" r="${W * 0.28}" fill="${acc}" opacity=".10"/><circle cx="${W * 0.08}" cy="${H * 0.95}" r="${W * 0.34}" fill="${acc}" opacity=".08"/>
<g filter="url(#sh)">${shapeSvg(kind, cx, cy, s, acc)}</g>
${text ? `<text x="${cx}" y="${poster ? 470 : 330}" text-anchor="middle" font-family="Tahoma,Arial,sans-serif" font-size="${fs}" font-weight="700" fill="${acc}">${xmlEsc(text)}</text>` : ""}
${poster && !text ? `<text x="${cx}" y="480" text-anchor="middle" font-family="Tahoma,Arial,sans-serif" font-size="34" font-weight="700" fill="${acc}">ersoub</text>` : ""}
</svg>`;
  const cap = { ar: "تفضّل التصميم، يمكنك تحميله بصيغة SVG أو PNG. جرّب تغيير اللون أو الشكل أو الاسم، مثل: «شعار أحمر نجمة باسم رُمح».", en: "Here is your design — download it as SVG or PNG. Try another colour, shape or name, e.g. “a red star logo named Rumh”.", fr: "Voici ton design, téléchargeable en SVG ou PNG. Essaie une autre couleur, forme ou nom, ex. « logo étoile rouge nommé Rumh ».", zh: "这是你的设计，可下载为 SVG 或 PNG。可以换颜色、形状或名字，例如“红色星星标志，名叫 Rumh”。" }[lang];
  return cap + "\n\n```svg\n" + svg + "\n```";
}
const L = {
  ar: { dir: "rtl", score: "النقاط", best: "الأفضل", restart: "إعادة", over: "انتهت اللعبة", guess: "خمّن الرقم من 1 إلى 100", go: "تخمين", high: "أقل من ذلك ⬇", low: "أكبر من ذلك ⬆", win: "أحسنت! الرقم هو", tries: "المحاولات", time: "الوقت", tap: "اضغط على الأهداف!", snake: "لعبة الثعبان", g: "تخمين الرقم", c: "اصطياد الأهداف" },
  en: { dir: "ltr", score: "Score", best: "Best", restart: "Restart", over: "Game over", guess: "Guess the number from 1 to 100", go: "Guess", high: "Lower ⬇", low: "Higher ⬆", win: "Well done! The number is", tries: "Tries", time: "Time", tap: "Tap the targets!", snake: "Snake", g: "Guess the number", c: "Catch the targets" },
  fr: { dir: "ltr", score: "Score", best: "Record", restart: "Rejouer", over: "Partie terminée", guess: "Devine le nombre de 1 à 100", go: "Deviner", high: "Plus petit ⬇", low: "Plus grand ⬆", win: "Bravo ! Le nombre est", tries: "Essais", time: "Temps", tap: "Touche les cibles !", snake: "Serpent", g: "Devine le nombre", c: "Attrape les cibles" },
  zh: { dir: "ltr", score: "得分", best: "最高", restart: "重来", over: "游戏结束", guess: "猜一个 1 到 100 的数字", go: "猜", high: "小一点 ⬇", low: "大一点 ⬆", win: "答对了！数字是", tries: "次数", time: "时间", tap: "点击目标！", snake: "贪吃蛇", g: "猜数字", c: "抓目标" }
};
function gameHtml(name, lang) {
  const t = L[lang], base = `<!doctype html><html lang="${lang}" dir="${t.dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:#0f172a;color:#fff;font-family:Tahoma,Arial,sans-serif;text-align:center;-webkit-user-select:none;user-select:none}button{background:#2563eb;color:#fff;border:0;border-radius:12px;padding:10px 18px;font-size:16px;cursor:pointer}button:active{transform:scale(.96)}h2{margin:0;font-size:20px}#hud{font-size:16px;opacity:.9}</style></head><body>`;
  if (name === "snake") return base + `<h2>${t.snake}</h2><div id="hud">${t.score}: <b id="sc">0</b> · ${t.best}: <b id="bs">0</b></div><canvas id="c" width="320" height="320" style="background:#020617;border-radius:12px;max-width:92vw;touch-action:none"></canvas><div><button id="u">⬆</button></div><div style="display:flex;gap:10px"><button id="l">⬅</button><button id="d">⬇</button><button id="r">➡</button></div><button id="rs">${t.restart}</button><script>
var c=document.getElementById("c"),x=c.getContext("2d"),N=16,S=20,sn,dr,nd,fd,sc,bs=0,iv,dead;
function init(){sn=[{x:8,y:8},{x:7,y:8},{x:6,y:8}];dr={x:1,y:0};nd=dr;sc=0;dead=false;food();document.getElementById("sc").textContent=0;clearInterval(iv);iv=setInterval(step,120);draw()}
function food(){do{fd={x:Math.floor(Math.random()*N),y:Math.floor(Math.random()*N)}}while(sn.some(function(p){return p.x==fd.x&&p.y==fd.y}))}
function step(){if(dead)return;dr=nd;var h={x:sn[0].x+dr.x,y:sn[0].y+dr.y};if(h.x<0||h.y<0||h.x>=N||h.y>=N||sn.some(function(p){return p.x==h.x&&p.y==h.y})){dead=true;clearInterval(iv);if(sc>bs){bs=sc;document.getElementById("bs").textContent=bs}draw();return}sn.unshift(h);if(h.x==fd.x&&h.y==fd.y){sc++;document.getElementById("sc").textContent=sc;food()}else sn.pop();draw()}
function draw(){x.fillStyle="#020617";x.fillRect(0,0,320,320);x.fillStyle="#ef4444";x.beginPath();x.arc(fd.x*S+10,fd.y*S+10,8,0,7);x.fill();sn.forEach(function(p,i){x.fillStyle=i?"#22c55e":"#86efac";x.fillRect(p.x*S+1,p.y*S+1,S-2,S-2)});if(dead){x.fillStyle="rgba(0,0,0,.6)";x.fillRect(0,0,320,320);x.fillStyle="#fff";x.font="bold 26px Tahoma";x.textAlign="center";x.fillText("${t.over}",160,165)}}
function go(a,b){if(a!=-dr.x||b!=-dr.y)nd={x:a,y:b}}
document.onkeydown=function(e){var k=e.key;if(k=="ArrowUp")go(0,-1);if(k=="ArrowDown")go(0,1);if(k=="ArrowLeft")go(-1,0);if(k=="ArrowRight")go(1,0);if(k.indexOf("Arrow")==0)e.preventDefault()};
document.getElementById("u").onclick=function(){go(0,-1)};document.getElementById("d").onclick=function(){go(0,1)};document.getElementById("l").onclick=function(){go(-1,0)};document.getElementById("r").onclick=function(){go(1,0)};document.getElementById("rs").onclick=init;
var tx,ty;c.addEventListener("touchstart",function(e){tx=e.touches[0].clientX;ty=e.touches[0].clientY});c.addEventListener("touchend",function(e){var a=e.changedTouches[0].clientX-tx,b=e.changedTouches[0].clientY-ty;if(Math.abs(a)>Math.abs(b))go(a>0?1:-1,0);else go(0,b>0?1:-1)});
init();</script></body></html>`;
  if (name === "guess") return base + `<h2>${t.g}</h2><div id="hud">${t.guess}</div><input id="n" type="number" min="1" max="100" style="font-size:20px;padding:8px;border-radius:10px;border:0;width:140px;text-align:center"><div><button id="b">${t.go}</button> <button id="rs">${t.restart}</button></div><div id="m" style="font-size:20px;min-height:30px"></div><div id="hud2">${t.tries}: <b id="t">0</b></div><script>
var s,t;function init(){s=1+Math.floor(Math.random()*100);t=0;document.getElementById("t").textContent=0;document.getElementById("m").textContent="";document.getElementById("n").value=""}
function go(){var v=parseInt(document.getElementById("n").value,10);if(!(v>=1&&v<=100))return;t++;document.getElementById("t").textContent=t;var m=document.getElementById("m");if(v==s)m.textContent="🎉 ${t.win} "+s;else m.textContent=v>s?"${t.high}":"${t.low}";document.getElementById("n").select()}
document.getElementById("b").onclick=go;document.getElementById("rs").onclick=init;document.getElementById("n").onkeydown=function(e){if(e.key=="Enter")go()};init();</script></body></html>`;
  return base + `<h2>${t.c}</h2><div id="hud">${t.time}: <b id="tm">30</b> · ${t.score}: <b id="sc">0</b> · ${t.best}: <b id="bs">0</b></div><div id="f" style="position:relative;width:min(92vw,360px);height:360px;background:#020617;border-radius:12px;overflow:hidden;touch-action:manipulation"></div><div id="msg">${t.tap}</div><button id="rs">${t.restart}</button><script>
var f=document.getElementById("f"),sc,tm,bs=0,iv,sp,on;
function put(){f.innerHTML="";if(!on)return;var d=document.createElement("div"),z=34+Math.random()*26;d.style.cssText="position:absolute;border-radius:50%;background:radial-gradient(circle,#fde047,#f97316);cursor:pointer;width:"+z+"px;height:"+z+"px;left:"+Math.random()*(f.clientWidth-z)+"px;top:"+Math.random()*(f.clientHeight-z)+"px";d.onpointerdown=function(e){e.preventDefault();sc++;document.getElementById("sc").textContent=sc;put()};f.appendChild(d)}
function init(){sc=0;tm=30;on=true;document.getElementById("sc").textContent=0;document.getElementById("tm").textContent=30;document.getElementById("msg").textContent="${t.tap}";clearInterval(iv);clearInterval(sp);iv=setInterval(function(){tm--;document.getElementById("tm").textContent=tm;if(tm<=0){on=false;clearInterval(iv);clearInterval(sp);f.innerHTML="";if(sc>bs){bs=sc;document.getElementById("bs").textContent=bs}document.getElementById("msg").textContent="${t.over} — ${t.score}: "+sc}},1000);sp=setInterval(put,900);put()}
document.getElementById("rs").onclick=init;init();</script></body></html>`;
}
const GAME_KEYS = [["snake", /ثعبان|سنيك|snake|serpent|贪吃蛇/i], ["guess", /تخمين|خمن|خمّن|اخمن|guess|devin|猜/i], ["catch", /اصطياد|صيد|اصطد|التقاط|catch|attrap|clique|点击|抓/i]];
function localGame(q, lang) {
  const g = GAME_KEYS.find(([, re]) => re.test(q));
  const n = { ar: ["ثعبان", "تخمين الرقم", "اصطياد الأهداف"], en: ["Snake", "Guess the number", "Catch the targets"], fr: ["Serpent", "Devine le nombre", "Attrape les cibles"], zh: ["贪吃蛇", "猜数字", "抓目标"] }[lang];
  if (!g) return { text: { ar: `الألعاب الجاهزة عندي الآن: **${n.join("، ")}**. اكتب مثلاً: «اصنع لعبة ثعبان». أما ابتكار لعبة جديدة بالكامل فيحتاج نموذجاً لغوياً.`, en: `Ready-made games right now: **${n.join(", ")}**. Try: “make a snake game”. Inventing a brand-new game needs a language model.`, fr: `Jeux prêts pour l’instant : **${n.join(", ")}**. Essaie : « fais un jeu de serpent ». Inventer un jeu entièrement nouveau demande un modèle de langage.`, zh: `现成的游戏有：**${n.join("、")}**。例如说“做一个贪吃蛇游戏”。全新游戏需要语言模型。` }[lang], silent: true };
  const intro = { ar: "تفضّل اللعبة، اضغط زر التشغيل لتلعب. 🎮", en: "Here is your game — press Play to start. 🎮", fr: "Voici ton jeu — appuie sur Lancer pour jouer. 🎮", zh: "游戏来了，点击运行即可开始玩。🎮" }[lang];
  return { text: intro + "\n\n```html\n" + gameHtml(g[0], lang) + "\n```", silent: true };
}
const IMG_INTENT = /^(ارسم|صمم|اصنع|أنشئ|انشئ|اعمل|اريد|أريد|اعطني|أعطني|draw|design|make|create|dessine|crée|cree|fais|画|设计|做)[\s\S]{0,80}(شعار|ملصق|بوستر|أيقونة|ايقونة|صورة|رسم|logo|poster|icon|image|picture|affiche|logo|标志|海报|图标|图片)/i;
const GAME_INTENT = /(لعبة|العاب|ألعاب|game|jeu|游戏)/i;

// ---- lexicon.json: extra words/letters (glossary, colors, scene objects, code snippets). Optional: server runs without it. ----
let LEX = { ai: [], prog: [], colors: [], objects: [], styles: [], codeLangs: [], codeTasks: [], snippets: {}, letters: {}, enCommon: [] };
try { LEX = Object.assign(LEX, JSON.parse(fs.readFileSync(path.join(__dirname, "lexicon.json"), "utf8"))); } catch (e) { /* missing file is fine */ }
const LXL = LEX.letters || {};
function lxNorm(t) {
  let o = "";
  for (const ch of String(t)) {
    if (LXL.drop && LXL.drop.includes(ch)) continue;
    o += (LXL.digits && LXL.digits[ch]) || (LXL.ligatures && LXL.ligatures[ch]) || (LXL.letters && LXL.letters[ch]) || ch;
  }
  return o;
}

// English words from the lexicon (used to recognise English text); words shared with French are skipped
const ENSET = new Set((LEX.enCommon || []).map(w => String(w).toLowerCase()).filter(w => w.length >= 3 && !/^(son|plus|sur|dans|pas|mon|ton|est|les|des|une|que|qui|pour|avec|nous|vous|tout|bien|mais|dont|puis|sans|sous|fait|elle|lui|moi|toi|ces|ses|nos|vos|leur|dit|vie|pere|mere|roi|ami)$/.test(w)));
// ---- Q&A file: many questions with several varied answers (edit qa.json to add more) ----
const QA_FILE = path.join(__dirname, "qa.json");
let QA = [];
function qaNorm(t) {
  return lxNorm(String(t || "")).toLowerCase().replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
    .replace(/[^\p{L}\p{N}\s+]/gu, " ").replace(/\s+/g, " ").trim();
}
const QA_STOP = new Set(["ما", "هو", "هي", "ماهو", "ماهي", "يا", "لي", "لك", "في", "هل"]);
function qaTok(t) { return qaNorm(t).split(" ").filter(w => w && !QA_STOP.has(w)).map(w => w.length > 3 && w.startsWith("ال") ? w.slice(2) : w); }
try {
  QA = JSON.parse(fs.readFileSync(QA_FILE, "utf8")).map(e => ({ a: e.a, qs: e.q.map(qaTok).filter(x => x.length), last: -1, raw: e.q.slice() }));
} catch (e) { QA = []; }
// ---- "did you mean" suggestions ----
// fuzzyMatch is adapted from the Pi project (packages/tui/src/fuzzy.ts), MIT License, Copyright (c) 2026 Earendil Inc.
function fuzzyScorePositions(t, pos) {
  let score = 0, last = -1, run = 0;
  for (const i of pos) {
    if (last === i - 1) { run++; score -= run * 5; } else { run = 0; if (last >= 0) score += (i - last - 1) * 2; }
    if (i === 0 || /[\s\-_./:]/.test(t[i - 1])) score -= 10;
    score += i * 0.1; last = i;
  }
  return score;
}
function fuzzyMatch(query, text) {
  const q = query.toLowerCase(), t = text.toLowerCase();
  if (!q.length) return { matches: true, score: 0 };
  if (q.length > t.length) return { matches: false, score: 0 };
  const pos = []; let last = -1;
  for (let k = 0; k < q.length; k++) { const i = t.indexOf(q[k], last + 1); if (i === -1) return { matches: false, score: 0 }; pos.push(i); last = i; }
  let score = fuzzyScorePositions(t, pos);
  for (let st = t.indexOf(q); st !== -1; st = t.indexOf(q, st + 1)) { for (let k = 0; k < pos.length; k++) pos[k] = st + k; score = Math.min(score, fuzzyScorePositions(t, pos)); }
  if (q === t) score -= 100;
  return { matches: true, score };
}
function bigrams(x) { const t = " " + x + " ", m = new Map(); for (let i = 0; i < t.length - 1; i++) { const g = t.slice(i, i + 2); m.set(g, (m.get(g) || 0) + 1); } return m; }
function dice(a, b) { let n = 0, A = 0, B = 0; for (const v of a.values()) A += v; for (const v of b.values()) B += v; for (const [g, v] of a) if (b.has(g)) n += Math.min(v, b.get(g)); return A + B ? (2 * n) / (A + B) : 0; }
function qaSuggest(q, max = 3) {
  const Qn = qaNorm(q); if (Qn.length < 4) return [];
  const A = bigrams(Qn), seen = new Set(), sc = [];
  for (const e of QA) for (const raw of e.raw || []) {
    if (raw.length < 8 || seen.has(raw)) continue;
    const Pn = qaNorm(raw); let s0 = dice(A, bigrams(Pn));
    const f = fuzzyMatch(Qn, Pn); if (f.matches) s0 = Math.max(s0, 0.55 + 0.4 * Math.min(1, Qn.length / Pn.length));   // partial typing: "عاصمة فرن"
    if (s0 >= 0.55) { seen.add(raw); sc.push([s0, raw]); }
  }
  return sc.sort((a, b) => b[0] - a[0]).slice(0, max).map(x => x[1]);
}
function qaFind(q) {
  const Q = qaTok(q); if (!Q.length || Q.length > 12) return null;
  const qs = new Set(Q); let best = null, bs = 0;
  for (const e of QA) for (const P of e.qs) {
    let c = 0; for (const w of P) if (qs.has(w)) c++;
    const sc = c / Math.max(P.length, Q.length);
    if (sc > bs) { bs = sc; best = e; }
  }
  if (!best || bs < 0.75) return null;
  let i = Math.floor(Math.random() * best.a.length);
  if (best.a.length > 1 && i === best.last) i = (i + 1) % best.a.length;
  best.last = i; return best.a[i];
}
// ================= lexicon features =================
const aNorm = s => String(s).toLowerCase().replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");
// -- glossary: "ما هو التوكن" / "what is a variable" / bare term
const GLOSS = [];
for (const e of [].concat(LEX.ai || [], LEX.prog || [])) {
  const names = [].concat(e.ar || [], e.en || []).map(x => qaNorm(x)).filter(Boolean);
  GLOSS.push({ names, e });
}
const GLOSS_ASK = /^(?:(?:ماذا|ما\s*هو|ما\s*هي|ما\s*هما|ماهو|ماهي|ما)\s*(?:معني|مفهوم|المقصود\s*ب|تعريف)?|(?:معني|مفهوم|تعريف|عرف|اشرح(?:\s*لي)?|وضح)|what\s*(?:is|are|does)|define|meaning\s*of|explain)\s*/;
function glossFind(q, lang) {
  if (lang !== "ar" || !GLOSS.length) return null;
  let t = qaNorm(q); if (!t || t.length > 60) return null;
  const asked = GLOSS_ASK.test(t);
  t = t.replace(GLOSS_ASK, "").replace(/^(?:a|an|the)\s+/, "").replace(/\s+(?:mean|means|يعني)$/, "").trim();
  if (!t) return null;
  const cand = new Set([t]); if (t.startsWith("ال")) cand.add(t.slice(2)); else cand.add("ال" + t);
  const fmt = e => { const nm = (e.ar && e.ar[0]) || e.en; return `**${nm}**${e.en ? " (" + (Array.isArray(e.en) ? e.en[0] : e.en) + ")" : ""}\n\n${e.def}`; };
  for (const g of GLOSS) for (const n of g.names) if (cand.has(n)) return fmt(g.e);                    // exact name first
  if (asked && t.length >= 4) for (const g of GLOSS) for (const n of g.names) if (n.length >= 4 && n.startsWith(t) && t.length >= n.length - 2) return fmt(g.e);
  return null;
}
// -- colours (49 names in ar/en/fr) and scene objects
const LXC = [];
for (const c of LEX.colors || []) {
  for (const n of [].concat(c.ar || [], c.en || [], c.fr || [])) {
    const a = aNorm(n); LXC.push([a, c.hex]);
    if (/^[\u0600-\u06FF]+$/.test(a)) {                         // feminine forms: احمر -> حمراء, برتقالي -> برتقاليه
      if (a.startsWith("ا") && a.length >= 4 && a.length <= 6) LXC.push([a.slice(1) + "اء", c.hex]);
      if (a.endsWith("ي")) LXC.push([a + "ه", c.hex]);
    }
  }
}
function lexColors(q) {
  const t = " " + aNorm(q).replace(/[^\p{L}\p{N}\s#]/gu, " ") + " ";
  const hits = [];
  for (const [n, hex] of LXC) {
    let i = 0;
    while ((i = t.indexOf(n, i)) >= 0) {
      const pre = t.slice(Math.max(0, i - 3), i), post = t[i + n.length];
      const okPre = !/[\p{L}]$/u.test(t[i - 1] || " ") || /(^|\s)(?:ال|وال|بال|ب|و|ل)$/u.test(pre);
      const okPost = !/[\p{L}]/u.test(post || " ") || (/[ةهيينتا]/.test(post) && false);
      if ((okPre || /^[ا-ي]/.test(n) && /[\s]/.test(t[i - 1] || " ")) && okPost) hits.push([i, n.length, hex]);
      i += n.length;
    }
  }
  hits.sort((a, b) => b[1] - a[1]);
  const keep = [];
  for (const h of hits) if (!keep.some(k => h[0] < k[0] + k[1] && k[0] < h[0] + h[1])) keep.push(h);
  keep.sort((a, b) => a[0] - b[0]);
  return keep.map(k => k[2]);
}
const OBJ = (LEX.objects || []).map(o => ({ id: o.id, names: [].concat(o.ar || [], o.en || [], o.fr || []).map(aNorm) }));
function sceneObjects(q) {
  const t = " " + aNorm(q).replace(/[^\p{L}\p{N}\s]/gu, " ") + " ";
  const hits = [];
  for (const o of OBJ) for (const n of o.names) {
    let i = 0;
    while ((i = t.indexOf(n, i)) >= 0) {
      const before = t[i - 1] || " ", after = t[i + n.length] || " ";
      const preOk = !/\p{L}/u.test(before) || /(?:^|\s)(?:ال|وال|بال|و|ب|ل|لل)$/u.test(t.slice(Math.max(0, i - 3), i)) || /[\s]/.test(before);
      const postOk = !/\p{L}/u.test(after) || (n.length >= 3 && /^(?:ات|ان|ين|ون|ه|ها|ا|s|es)(?![\p{L}])/u.test(t.slice(i + n.length, i + n.length + 3)));
      if (preOk && postOk) { hits.push([i, o.id]); break; }
      i += n.length;
    }
  }
  hits.sort((a, b) => a[0] - b[0]);
  const seen = new Set(), out = [];
  for (const h of hits) if (!seen.has(h[1])) { seen.add(h[1]); out.push(h[1]); }
  return out;
}
function sceneStyle(q) {
  const t = " " + aNorm(q).replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ") + " ";
  for (const s of LEX.styles || []) for (const n0 of [].concat(s.ar || [], s.en || [], s.fr || [])) {
    const n = aNorm(n0);
    if (t.includes(" " + n) || t.includes(" و" + n) || t.includes(" ال" + n) || t.includes(" وال" + n) || t.includes(" ب" + n)) return s.id;
  }
  return "";
}
function sceneSvg(objs, style, cols) {
  const W = 480, H = 320, gy = 232, uid = Math.random().toString(36).slice(2, 7);
  const set = new Set(objs);
  const night = style === "night" || style === "neon" || (set.has("moon") && !set.has("sun") && style !== "minimal" && style !== "sunset");
  const acc = cols[0] || "";
  const skyTop = style === "minimal" ? "#f1f5f9" : style === "neon" ? "#050816" : style === "sunset" ? "#7c2d92" : night ? "#0b1d4a" : "#38bdf8";
  const skyBot = style === "minimal" ? "#f8fafc" : style === "neon" ? "#150a3a" : style === "sunset" ? "#fb923c" : night ? "#1e3a8a" : "#bae6fd";
  const sea = set.has("sea") || set.has("fish"), flat = style === "minimal";
  const grassC = night || style === "neon" ? "#14532d" : flat ? "#cbd5e1" : "#22c55e";
  const seaC = night || style === "neon" ? "#1e3a8a" : "#0ea5e9";
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs><linearGradient id="sk${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${skyTop}"/><stop offset="1" stop-color="${skyBot}"/></linearGradient><filter id="gl${uid}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs><rect width="${W}" height="${H}" rx="24" fill="url(#sk${uid})"/>`;
  const skyIds = ["sun", "moon", "cloud", "bird", "stars", "rainbow", "rocket"], landIds = ["mountain", "palm", "tree", "house", "flower", "car", "heart", "grass"];
  const sky = objs.filter(o => skyIds.includes(o)), land = objs.filter(o => landIds.includes(o));
  const skyX = [90, 370, 235, 150, 320, 60, 420];
  const g = [];
  if (night) { for (let i = 0; i < 26; i++) g.push(`<circle cx="${(i * 97 + 31) % W}" cy="${(i * 53 + 17) % 150}" r="${i % 3 ? 1 : 1.8}" fill="#fff" opacity=".85"/>`); }
  sky.forEach((o, i) => {
    const x = skyX[i % skyX.length], y = 55 + (i % 3) * 22;
    if (o === "sun") g.push(`<g transform="translate(${x - 0} ${y})"><circle r="30" fill="#fde047"/>${[...Array(12)].map((_, k) => { const a = Math.PI / 6 * k; return `<line x1="${(38 * Math.cos(a)).toFixed(1)}" y1="${(38 * Math.sin(a)).toFixed(1)}" x2="${(52 * Math.cos(a)).toFixed(1)}" y2="${(52 * Math.sin(a)).toFixed(1)}" stroke="#fde047" stroke-width="4" stroke-linecap="round"/>`; }).join("")}</g>`);
    else if (o === "moon") g.push(`<path d="M${x + 10} ${y - 30} A32 32 0 1 0 ${x + 10} ${y + 30} A24 24 0 1 1 ${x + 10} ${y - 30}Z" fill="#fef9c3"/>`);
    else if (o === "cloud") g.push(`<g fill="${night ? "#cbd5e1" : "#fff"}" opacity=".95"><circle cx="${x}" cy="${y}" r="20"/><circle cx="${x + 24}" cy="${y - 8}" r="25"/><circle cx="${x + 50}" cy="${y}" r="19"/><rect x="${x - 18}" y="${y}" width="86" height="20" rx="10"/></g>`);
    else if (o === "bird") g.push([0, 1, 2].map(k => `<path d="M${x + k * 34 - 12} ${y + k * 8} q6 -9 12 0 q6 -9 12 0" fill="none" stroke="${night ? "#e2e8f0" : "#1e293b"}" stroke-width="2.4" stroke-linecap="round"/>`).join(""));
    else if (o === "stars") g.push([[60, 40], [150, 28], [250, 60], [340, 30], [430, 70], [200, 110]].map(([a, b]) => `<polygon points="${starPts(a, b, 9, 4)}" fill="#fde047"/>`).join(""));
    else if (o === "rainbow") g.push(["#ef4444", "#f97316", "#facc15", "#22c55e", "#3b82f6", "#8b5cf6"].map((c, k) => `<path d="M${130 + k * 9} ${gy} A${110 - k * 9} ${110 - k * 9} 0 0 1 ${350 - k * 9} ${gy}" fill="none" stroke="${c}" stroke-width="9" opacity=".9"/>`).join(""));
    else if (o === "rocket") g.push(`<g transform="translate(${x} ${y + 20}) rotate(35)"><path d="M0 -42 C16 -24 16 6 12 22 L-12 22 C-16 6 -16 -24 0 -42Z" fill="#e2e8f0"/><circle cy="-12" r="7" fill="#38bdf8"/><path d="M-12 8 L-26 26 L-12 22Z M12 8 L26 26 L12 22Z" fill="${acc || "#ef4444"}"/><path d="M-7 22 L0 46 L7 22Z" fill="#f97316"/></g>`);
  });
  if (set.has("sun") === false && style === "sunset") g.push(`<circle cx="240" cy="${gy - 6}" r="44" fill="#fde047" opacity=".9"/>`);
  // back layer: mountains
  const mountains = land.filter(o => o === "mountain");
  const front = land.filter(o => o !== "mountain");
  const nm = mountains.length;
  mountains.forEach((_, i) => { const x = (i + 1) * W / (nm + 1) + (nm === 1 ? 70 : 0); g.push(`<polygon points="${x - 120},${gy} ${x},${gy - 130} ${x + 120},${gy}" fill="${night ? "#334155" : flat ? "#94a3b8" : "#78716c"}"/><polygon points="${x - 26},${gy - 100} ${x},${gy - 130} ${x + 26},${gy - 100} ${x + 10},${gy - 108} ${x},${gy - 98} ${x - 12},${gy - 108}" fill="#f8fafc"/>`); });
  // ground / sea
  if (sea) g.push(`<rect y="${gy}" width="${W}" height="${H - gy}" fill="${seaC}"/>` + [0, 1, 2, 3, 4, 5].map(k => `<path d="M${k * 90 - 20} ${gy + 14 + (k % 2) * 22} q15 -10 30 0 t30 0" fill="none" stroke="#e0f2fe" stroke-width="2" opacity=".7"/>`).join(""));
  else g.push(`<rect y="${gy}" width="${W}" height="${H - gy}" fill="${grassC}"/>`);
  if (sea && front.length) g.push(`<ellipse cx="${W / 2}" cy="${gy + 6}" rx="${70 + front.length * 40}" ry="14" fill="${night ? "#a8a29e" : "#fde68a"}"/>`);
  const nf = front.length;
  front.forEach((o, i) => {
    const x = nf === 1 ? W / 2 : 70 + i * (W - 140) / (nf - 1), y = gy + (sea ? 4 : 18);
    if (o === "tree") g.push(`<rect x="${x - 7}" y="${y - 54}" width="14" height="54" fill="#92400e"/><circle cx="${x}" cy="${y - 78}" r="32" fill="#16a34a"/><circle cx="${x - 22}" cy="${y - 60}" r="20" fill="#15803d"/><circle cx="${x + 22}" cy="${y - 60}" r="20" fill="#15803d"/>`);
    if (o === "palm") g.push(`<path d="M${x} ${y} Q${x + 14} ${y - 50} ${x + 6} ${y - 92}" fill="none" stroke="#a16207" stroke-width="10" stroke-linecap="round"/>` + [-70, -35, 0, 35, 70].map(a => `<ellipse cx="${x + 6}" cy="${y - 100}" rx="34" ry="8" fill="#16a34a" transform="rotate(${a - 90} ${x + 6} ${y - 96}) translate(26 0)"/>`).join("") + `<circle cx="${x + 2}" cy="${y - 90}" r="5" fill="#7c2d12"/><circle cx="${x + 11}" cy="${y - 88}" r="5" fill="#7c2d12"/>`);
    if (o === "house") g.push(`<rect x="${x - 42}" y="${y - 58}" width="84" height="58" fill="${acc || "#f59e0b"}"/><polygon points="${x - 52},${y - 58} ${x},${y - 100} ${x + 52},${y - 58}" fill="#b91c1c"/><rect x="${x - 10}" y="${y - 34}" width="20" height="34" fill="#78350f"/><rect x="${x + 18}" y="${y - 46}" width="16" height="16" fill="#bae6fd"/><rect x="${x - 34}" y="${y - 46}" width="16" height="16" fill="#bae6fd"/>`);
    if (o === "flower") g.push(`<line x1="${x}" y1="${y}" x2="${x}" y2="${y - 38}" stroke="#15803d" stroke-width="4"/>` + [0, 1, 2, 3, 4, 5].map(k => `<circle cx="${(x + 11 * Math.cos(k * Math.PI / 3)).toFixed(1)}" cy="${(y - 46 + 11 * Math.sin(k * Math.PI / 3)).toFixed(1)}" r="8" fill="${acc || "#ec4899"}"/>`).join("") + `<circle cx="${x}" cy="${y - 46}" r="7" fill="#facc15"/>`);
    if (o === "car") g.push(`<rect x="${x - 50}" y="${y - 28}" width="100" height="24" rx="8" fill="${acc || "#ef4444"}"/><path d="M${x - 30} ${y - 28} L${x - 20} ${y - 48} L${x + 22} ${y - 48} L${x + 34} ${y - 28}Z" fill="${acc || "#ef4444"}"/><path d="M${x - 24} ${y - 30} L${x - 16} ${y - 44} L${x - 2} ${y - 44} L${x - 2} ${y - 30}Z M${x + 2} ${y - 30} L${x + 2} ${y - 44} L${x + 18} ${y - 44} L${x + 26} ${y - 30}Z" fill="#bae6fd"/><circle cx="${x - 28}" cy="${y - 4}" r="11" fill="#111827"/><circle cx="${x + 28}" cy="${y - 4}" r="11" fill="#111827"/><circle cx="${x - 28}" cy="${y - 4}" r="4" fill="#9ca3af"/><circle cx="${x + 28}" cy="${y - 4}" r="4" fill="#9ca3af"/>`);
    if (o === "heart") g.push(`<g transform="translate(0 ${-30})">${shapeSvg("heart", x, y - 20, 22, acc || "#ef4444")}</g>`);
    if (o === "grass") g.push([...Array(9)].map((_, k) => `<path d="M${x - 40 + k * 10} ${y} q-3 -16 ${k % 2 ? 6 : -6} -24" fill="none" stroke="#15803d" stroke-width="3" stroke-linecap="round"/>`).join(""));
  });
  if (set.has("boat")) g.push(`<g transform="translate(${set.has("rocket") ? 120 : 300} ${gy + 26})"><path d="M-46 0 L46 0 L32 22 L-32 22Z" fill="${acc || "#b45309"}"/><line x1="0" y1="0" x2="0" y2="-62" stroke="#475569" stroke-width="4"/><polygon points="4,-60 4,-8 44,-8" fill="#f8fafc"/><polygon points="-4,-52 -4,-8 -30,-8" fill="#e2e8f0"/></g>`);
  if (set.has("fish")) [[110, gy + 52, 1], [230, gy + 70, -1], [380, gy + 46, 1]].slice(0, 3).forEach(([x, y, d]) => g.push(`<g transform="translate(${x} ${y}) scale(${d} 1)"><ellipse rx="18" ry="10" fill="${acc || "#f97316"}"/><polygon points="-16,0 -30,-10 -30,10" fill="${acc || "#f97316"}"/><circle cx="9" cy="-2" r="2.4" fill="#111"/></g>`));
  s += `<g${style === "neon" ? ' filter="url(#gl${uid})"' : ""}>` + g.join("") + "</g></svg>";
  return s;
}
const SCENE_CAP = { ar: "تفضّل المشهد، يمكنك تحميله بصيغة SVG أو PNG. جرّب مثلاً: «ارسم بيتاً وشجرة وشمساً» أو «منظر ليلي فيه قمر ونجوم وبيت».", en: "Here is your scene — download it as SVG or PNG. Try: “draw a house, a tree and a sun”.", fr: "Voici ta scène — télécharge-la en SVG ou PNG. Essaie : « dessine une maison, un arbre et un soleil ».", zh: "这是你的场景，可下载为 SVG 或 PNG。试试：“画一座房子、一棵树和一个太阳”。" };
function sceneImage(q, lang) {
  const objs = sceneObjects(q); if (!objs.length) return null;
  const poster = /ملصق|بوستر|شعار|logo|poster|affiche|海报/i.test(q);
  const shapesOnly = objs.every(o => ["sun", "moon", "heart", "stars"].includes(o)) && SHAPES.some(([, re]) => re.test(q)) && !/منظر|مشهد|scene|landscape|paysage|风景/i.test(q);
  if (poster || (shapesOnly && objs.length === 1)) return null;
  return (SCENE_CAP[lang] || SCENE_CAP.ar) + "\n\n```svg\n" + sceneSvg(objs.slice(0, 7), sceneStyle(q), lexColors(q)) + "\n```";
}
const SCENE_VERB = /^(ارسم|ارسمي|صمم|اصنع|اعمل|draw|design|make|paint|dessine|fais|画)/i;
// -- code snippets
const LXRE = s => new RegExp("(?:^|[^\\p{L}\\p{N}+#])(?:ب|ل|و|فى|في)?(?:ال)?(?:" + aNorm(s) + ")(?![\\p{L}\\p{N}+#])", "iu");
const CLANG = (LEX.codeLangs || []).map(l => { try { return { id: l.id, re: LXRE(l.re) }; } catch (e) { return null; } }).filter(Boolean);
const CTASK = (LEX.codeTasks || []).map(t => { try { return { id: t.id, re: LXRE(t.re) }; } catch (e) { return null; } }).filter(Boolean);
const TASK_ORDER = ["factorial", "fibonacci", "prime", "reverse", "sort", "fileread", "create", "select", "page", "button", "loop", "hello", "function"];
const CODE_VERB = /(?:^|[^\p{L}])(?:ال|ب|ل)?(?:اكتب|اكتبي|اعطني|أعطني|اعطيني|اريد|أريد|مثال|امثله|أمثلة|كود|اكواد|برنامج|سكربت|سكريبت|برمج|كيف|write|code|example|script|program|snippet|how\s+(?:to|do)|show\s+me|écris|ecris|exemple|programme|comment)(?![\p{L}])/iu;
const CODE_WORD = /(?:^|[^\p{L}])(?:ال|ب|ل)?(?:كود|اكواد|برنامج|سكربت|سكريبت|code|script|program|snippet|programme)(?![\p{L}])/iu;
const LANG_NAME = { python: "Python", javascript: "JavaScript", cpp: "C++", java: "Java", csharp: "C#", php: "PHP", html: "HTML", css: "CSS", sql: "SQL", bash: "Bash" };
const FENCE = { python: "python", javascript: "javascript", cpp: "cpp", java: "java", csharp: "csharp", php: "php", html: "html", css: "css", sql: "sql", bash: "bash" };
const TASK_AR = { hello: "طباعة «Hello, World!»", loop: "حلقة تكرار من 1 إلى 10", function: "دالة تجمع رقمين", sort: "ترتيب قائمة أرقام", factorial: "حساب المضروب", fibonacci: "متتالية فيبوناتشي", prime: "اختبار العدد الأولي", reverse: "عكس نص", fileread: "قراءة ملف نصي", page: "صفحة ويب بسيطة", button: "زر يستجيب للضغط", select: "استعلام SELECT", create: "إنشاء جدول" };
const CODE_INTRO = { ar: (t, l) => `تفضّل مثال **${TASK_AR[t] || t}** بلغة **${LANG_NAME[l]}**:`, en: (t, l) => `Here is an example (${t}) in ${LANG_NAME[l]}:`, fr: (t, l) => `Voici un exemple (${t}) en ${LANG_NAME[l]} :`, zh: (t, l) => `这是 ${LANG_NAME[l]} 示例（${t}）：` };
function codeAnswer(q, lang, forced) {
  if (!LEX.snippets || !Object.keys(LEX.snippets).length) return null;
  const t = qaNorm(q).replace(/\+/g, "+"), tq = " " + aNorm(q).replace(/[؟?!،,.]/g, " ").replace(/\s+/g, " ").trim() + " ";
  const cl = CLANG.find(l => l.re.test(tq)); let tk = null;
  for (const id of TASK_ORDER) { const c = CTASK.find(x => x.id === id); if (c && c.re.test(tq)) { tk = id; break; } }
  const verb = CODE_VERB.test(q);
  if (!forced && !(verb && (cl || (tk && CODE_WORD.test(q))))) return null;
  if (!cl && !tk) return null;
  let lid = cl ? cl.id : (tk === "page" || tk === "button" ? "html" : (tk === "select" || tk === "create") ? "sql" : "python");
  if (!tk) {
    const have = Object.keys(LEX.snippets).filter(k => LEX.snippets[k][lid]).map(k => TASK_AR[k] || k);
    return lang === "ar" ? `أعرف أمثلة جاهزة بلغة **${LANG_NAME[lid]}** لـ: ${have.join("، ")}.\nاكتب مثلاً: «اكتب كود ${have[0]} بـ${LANG_NAME[lid]}».` : `I have ready examples in ${LANG_NAME[lid]} for: ${have.join(", ")}.`;
  }
  const sn = LEX.snippets[tk] || {};
  if (!sn[lid]) {
    const alt = Object.keys(sn).filter(k => !["html", "css", "sql", "bash"].includes(k) || k === lid).map(k => LANG_NAME[k]);
    return lang === "ar" ? `هذا المثال غير متوفر عندي بلغة **${LANG_NAME[lid]}**، لكنه متوفر بـ: ${alt.join("، ")}.` : `That example is not available in ${LANG_NAME[lid]}; available in: ${alt.join(", ")}.`;
  }
  return (CODE_INTRO[lang] || CODE_INTRO.ar)(tk, lid) + "\n\n```" + FENCE[lid] + "\n" + sn[lid] + "\n```";
}
// ================= Developer Studio catalogue (79 languages, 15 templates) =================
const DL = LEX.devlangs || [], DT = LEX.devtemplates || [];
const DL_AMBIG = new Set(["c", "r", "v", "go", "move", "ada", "apex", "swift", "crystal", "scratch", "pascal", "julia", "ruby", "dart", "odin", "racket"]);
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const DLN = DL.map(l => {
  const names = new Set([l.id, l.name.toLowerCase()]);
  l.name.toLowerCase().split(/\s*[\/()]\s*/).filter(Boolean).forEach(x => names.add(x.trim()));
  (l.al || []).forEach(x => names.add(x));
  const arr = [...names].map(n => aNorm(n).replace(/[’']/g, "")).filter(Boolean).sort((a, b) => b.length - a.length);
  return { l, ambig: DL_AMBIG.has(l.id), res: arr.map(n => new RegExp("(?:^|[^\\p{L}\\p{N}+#])(?:ب|ل|و|فى|في)?(?:ال)?" + escRe(n) + "(?![\\p{L}\\p{N}+#])", "iu")) };
});
const DCAT = [
  ["game-gpu", /(العاب|لعبه|games?|gpu|رسوميات|shader|تظليل)/], ["web", /(ويب|web|مواقع|موقع|صفحات)/], ["mobile", /(هواتف|هاتف|موبايل|mobile|اندرويد|android|ايفون|ios|تطبيقات الجوال)/],
  ["data-ai", /(ذكاء|ai\b|بيانات|data|تعلم الي|machine|علمي|احصاء)/], ["systems", /(انظمه|systems?|مدمجه|embedded|اداء)/], ["smart-contracts", /(عقود ذكيه|بلوكتشين|blockchain|smart contract|ايثريوم)/],
  ["database-query", /(قواعد بيانات|database|استعلام|query)/], ["education", /(تعليم|اطفال|مبتدئ|education|beginner)/], ["config-markup", /(اعدادات|تنسيق|config|markup|توثيق)/],
  ["functional", /(وظيفيه|functional)/], ["enterprise", /(مؤسس|بنوك|بنكيه|enterprise|شركات كبرى)/], ["scripting", /(سكربت|سكريبت|اتمته|script|automation)/], ["general", /(عامه|general)/]
];
const DCAT_AR = { "game-gpu": "الألعاب والرسوميات", web: "الويب", mobile: "الهواتف", "data-ai": "الذكاء الاصطناعي والبيانات", systems: "الأنظمة", "smart-contracts": "العقود الذكية", "database-query": "قواعد البيانات", education: "التعليم", "config-markup": "الإعدادات والتنسيق", functional: "البرمجة الوظيفية", enterprise: "أنظمة المؤسسات", scripting: "الأتمتة والسكربتات", general: "الأغراض العامة" };
const TPL_KEY = [
  ["game-html5-canvas", /(canvas|html5|متصفح|صائد|نجوم)/], ["game-python-pygame", /(pygame|بايجيم)/], ["game-godot-player", /(godot|جودو|gdscript)/], ["game-unity-player", /(unity|يونيتي)/], ["game-cpp-sfml", /sfml/],
  ["video-ffmpeg-still", /(ken burns|تقريب|صوره الي فيديو|image to video|still)/], ["video-ffmpeg-slideshow", /(slideshow|شرايح|crossfade|xfade)/], ["video-ffmpeg-vertical", /(reels|shorts|عمودي|vertical|9:16)/],
  ["image-python-pillow", /(pillow|ملصق|بطاقه|poster)/], ["image-javascript-svg", /(svg|رسوم متجهيه|vector)/], ["web-landing-page", /(هبوط|landing)/], ["api-node-http", /(node|نود|rest)/], ["api-python-fastapi", /(fastapi|فاست)/],
  ["ai-python-rag-starter", /(rag|tf-?idf|محرك بحث|نصي محلي)/], ["cli-node-tool", /(cli|سطر الاوامر|سطر اوامر|terminal)/]
];
const FENCE_EXT = { html: "html", js: "javascript", py: "python", gd: "gdscript", cs: "csharp", cpp: "cpp" };
function devAnswer(q, lang) {
  if (!DL.length) return null;
  const ar = lang === "ar", tq = " " + aNorm(q).replace(/[؟?!،,]/g, " ").replace(/\s+/g, " ").trim() + " ";
  const explicitLang = /(^|\s)(لغه|لغات|language|languages|programming|بلغه|بلغات)(\s|$)/.test(tq);
  // 1) languages mentioned in the question
  const compareQ0 = /(الفرق بين|مقارنه|قارن|\bvs\b|versus|compare|difference)/.test(tq);
  const found = [];
  for (const d of DLN) { if (d.res.some(re => re.test(tq)) && (!d.ambig || explicitLang || compareQ0 || /(^|\s)(in|بلغه|بـ)\s/.test(tq))) found.push(d.l); }
  const helloQ = /(hello\s*,?\s*world|هلو\s*و?ورلد|هالو\s*ورلد|مرحبا\s*يا\s*عالم|اول\s*برنامج|first program)/.test(tq);
  const compareQ = /(الفرق بين|مقارنه|قارن|\bvs\b|versus|compare|difference|الافضل بين)/.test(tq);
  const fmtLang = l => `**${l.name}** — ${l.domain}\n- ${ar ? "طريقة التشغيل" : "Runtime"}: ${l.runtime}\n- ${ar ? "أنماط البرمجة" : "Paradigms"}: ${l.par.join("، ")}\n- ${ar ? "الأنواع" : "Typing"}: ${l.typ}\n- ${ar ? "مدير الحزم" : "Package manager"}: ${l.pm}\n- ${ar ? "امتداد الملف" : "File extension"}: .${l.ext}`;
  const hasTask = CTASK.some(c => c.re.test(tq) && c.id !== "hello");
  if (found.length >= 2 && compareQ) return (ar ? "مقارنة سريعة:\n\n" : "Quick comparison:\n\n") + found.slice(0, 3).map(fmtLang).join("\n\n");
  if (found.length && helloQ) { const l = found[0]; return (ar ? `مثال Hello World بلغة **${l.name}**:` : `Hello World in **${l.name}**:`) + "\n\n```" + (FENCE[l.id] || l.id.replace(/[^a-z]/g, "")) + "\n" + l.hello + "\n```"; }
  if (found.length && !hasTask && !CODE_VERB.test(q) && (explicitLang || tq.trim().split(" ").length <= 5 || /(ما هي|ما هو|what is|about|عن|اخبرني|معلومات|tell me|شرح)/.test(tq))) {
    const l = found[0];
    return fmtLang(l) + "\n\n" + (ar ? "مثال بسيط:" : "Example:") + "\n\n```" + (FENCE[l.id] || l.id.replace(/[^a-z]/g, "")) + "\n" + l.hello + "\n```";
  }
  // 2) count / lists by field
  if (/(كم|how many|عدد)/.test(tq) && /(لغه|language)/.test(tq) && /(برمج|programming|code)/.test(tq)) return ar ? `عندي معلومات عن **${DL.length}** لغة وتقنية برمجية، موزعة على ${Object.keys(DCAT_AR).length} مجالاً: ` + Object.values(DCAT_AR).join("، ") + ".\nاسأل مثلاً: «ما هي لغات الألعاب؟» أو «ما هي لغة Rust؟»." : `I know ${DL.length} programming languages and technologies.`;
  if (/(لغات|لغه|languages?|افضل لغه|best language)/.test(tq) && /(برمج|programming|ل|for|في|مجال|code)/.test(tq)) {
    for (const [c, re] of DCAT) if (re.test(tq)) {
      const ls = DL.filter(l => l.cat === c); if (!ls.length) continue;
      return ar ? `لغات **${DCAT_AR[c]}** (${ls.length}):\n` + ls.map(l => `- **${l.name}** — ${l.domain}`).join("\n") + "\n\nاكتب «ما هي لغة X؟» لتفاصيل أي منها." : `Languages (${c}):\n` + ls.map(l => `- ${l.name}: ${l.domain}`).join("\n");
    }
  }
  // 2b) Developer Studio tool itself (start_here guide)
  const G = LEX.devguide || {};
  const dsQ = /(developer\s*studio|ديفلوبر\s*ستوديو|استوديو المطور|استوديو المطورين|developerstudio)/.test(tq);
  const wantScaffold = /(scaffold|مشروع متكامل|هيكل مشروع|منشئ المشاريع|مجلد مشروع)/.test(tq);
  const tplHit = TPL_KEY.filter(([, re]) => re.test(tq)).map(([id]) => id);
  if (G.about && dsQ) return /(اوامر|commands?|كيف اشغل|كيف استخدم|تشغيل|how to (run|use)|usage)/.test(tq) ? G.cmds : G.about;
  if (G.doctor && /(--doctor|فاحص البيئه|doctor)/.test(tq) && !/(دكتور|طبيب)/.test(tq)) return G.doctor;
  if (wantScaffold && tplHit.length) {
    const t = DT.find(x => x.id === (tplHit.find(id => DT.find(y => y.id === id && y.code)) || tplHit[0]));
    if (t && t.code) {
      const isNode = /\.js$/.test(t.file), isPy = /\.py$/.test(t.file), nm = t.id;
      const files = { [t.file]: t.code, "README.md": `# ${t.title}\n\n${t.desc}\n\n## ${ar ? "المتطلبات" : "Requirements"}\n${t.req}\n`, ".gitignore": isNode ? "node_modules/\n.env\n" : isPy ? "__pycache__/\n*.pyc\n.venv/\n.env\n" : ".DS_Store\n" };
      if (isNode) files["package.json"] = JSON.stringify({ name: nm, version: "1.0.0", private: true, scripts: { start: "node " + t.file } }, null, 2);
      if (isPy) files["requirements.txt"] = /fastapi/i.test(t.req) ? "fastapi\nuvicorn\n" : /pillow/i.test(t.req) ? "Pillow\n" : /pygame/i.test(t.req) ? "pygame\n" : "# standard library only\n";
      const fen = e => ({ js: "javascript", py: "python", html: "html", json: "json", md: "markdown", txt: "text" }[e] || "");
      const tick = "```";
      return (ar ? `مشروع **${nm}** (أنشئ المجلد ${nm}/ وضع فيه هذه الملفات):\n\n` : `Project **${nm}** (create the folder ${nm}/ with these files):\n\n`) + Object.entries(files).map(([f, c]) => `**${f}**\n${tick}${fen(f.split(".").pop())}\n${c}\n${tick}`).join("\n\n");
    }
  }
  if (G.scaffold && wantScaffold) return G.scaffold;
  // 3) templates
  const tplIntent = /(قالب|قوالب|templates?|مشروع جاهز|ابدا مشروع|scaffold|starter|اعطني|اكتب|اريد|هات|اصنع|اعمل|سوي|كود)/.test(tq);
  if (/(قوالب|templates|ماذا عندك من قوالب|الاقوالب)/.test(tq) && !TPL_KEY.some(([, re]) => re.test(tq))) {
    const by = {}; DT.forEach(t => (by[t.cat] = by[t.cat] || []).push(t));
    return (ar ? `عندي **${DT.length}** قالباً جاهزاً:\n\n` : `${DT.length} templates:\n\n`) + Object.keys(by).map(c => `**${c}**\n` + by[c].map(t => `- ${t.title}`).join("\n")).join("\n\n") + (ar ? "\n\nاطلب أحدها بوصفه، مثل: «قالب خادم API بـ Node» أو «قالب صفحة هبوط»." : "");
  }
  if (tplIntent) {
    const hits = TPL_KEY.filter(([, re]) => re.test(tq)).map(([id]) => id);
    let pick = null;
    if (hits.length === 1) pick = hits[0];
    else if (hits.length > 1) { const pref = hits.find(id => DT.find(t => t.id === id && t.code)); pick = pref || hits[0]; }
    else if (/(لعبه|game)/.test(tq) && /(قالب|template|متصفح|ويب)/.test(tq)) pick = "game-html5-canvas";
    if (pick && (hits.length || /(قالب|template)/.test(tq))) {
      const t = DT.find(x => x.id === pick); if (!t) return null;
      const head = `**${t.title}**\n${t.desc}\n- ${ar ? "اللغة" : "Language"}: ${t.lang}\n- ${ar ? "الملف" : "File"}: ${t.file}\n- ${ar ? "المتطلبات" : "Requirements"}: ${t.req}`;
      if (!t.code) return head + "\n\n" + (ar ? "هذا القالب موجود في فهرسي بوصفه ومتطلباته، لكن كوده الكامل لم يُرفق بعد. ارفع ملف القالب وأضيفه." : "Full code for this template is not bundled yet.");
      return head + "\n\n```" + (FENCE_EXT[t.file.split(".").pop()] || "") + "\n" + t.code + "\n```";
    }
  }
  return null;
}
// ================= NEW BRAIN (brain.jsonl, built by build-brain.js from the PKL file + the old brain) =================
const BR = { recs: [], df: new Map(), bridge: [], vocab: new Set() };
const BR_STOP = new Set(["ما", "هو", "هي", "ماذا", "من", "في", "على", "الى", "عن", "هل", "كيف", "لماذا", "اشرح", "لي", "اخبرني", "قل", "عرف", "تعريف", "معني", "مفهوم", "ممكن", "لو", "سمحت", "رجاء", "هذا", "هذه", "ذلك", "و", "او", "ب", "ك", "ل",
  "what", "is", "are", "the", "a", "an", "of", "for", "to", "in", "on", "how", "do", "does", "explain", "tell", "me", "about", "please", "give", "show", "and", "or", "with", "can", "you", "my", "i"]);
function brTok(s) { return qaNorm(s).replace(/[^\p{L}\p{N}_+#'.-]+/gu, " ").split(/\s+/).map(w => w.replace(/^['.-]+|['.-]+$/g, "").replace(/^(?:وال|بال|لل|ال)(?=.{2,})/, "")).filter(w => w && !BR_STOP.has(w)); }
(function loadBrain() {
  let txt = ""; try { txt = fs.readFileSync(path.join(__dirname, "brain.jsonl"), "utf8"); } catch (e) { return; }
  for (const ln of txt.split("\n")) {
    if (!ln.trim()) continue; let r; try { r = JSON.parse(ln); } catch (e) { continue; }
    if (r.kind === "bridge") { BR.bridge.push({ ar: (r.tags || []).map(x => brTok(x).join(" ")).filter(Boolean), en: String(r.content).split(",").map(x => x.trim().toLowerCase()), name: r.title }); continue; }
    r._t = new Set(brTok([r.title, (r.tags || []).join(" "), r.content].join(" "))); r._k = new Set(brTok([r.title, (r.tags || []).join(" "), String(r.content).split(":")[0].slice(0, 60)].join(" ")));   // title, tags and the label before the first colon
    BR.recs.push(r); for (const t of r._t) { BR.df.set(t, (BR.df.get(t) || 0) + 1); BR.vocab.add(t); }
  }
})();
function brainClean(t) {
  return String(t).replace(/\$\$?([^$]+)\$\$?/g, (m, x) => texToText(x)).replace(/\*\*/g, "").replace(/\s{2,}/g, " ").trim();
}
function brainFind(q, lang) {
  if (!BR.recs.length) return null;
  let toks = brTok(q); if (!toks.length || toks.length > 14) return null;
  const terms = new Set(), names = [];
  const joined = " " + toks.join(" ") + " ";
  for (const b of BR.bridge) for (const p of b.ar) if (p && joined.includes(" " + p + " ")) { b.en.forEach(e => terms.add(e)); names.push(b.name); const ps = new Set(p.split(" ")); toks = toks.filter(t => !ps.has(t)); break; }
  let unknown = 0;
  if (!names.length) for (const t of toks) { if (BR.vocab.has(t)) terms.add(t); else unknown++; }   // when a bridge phrase matched, leftover words (e.g. "صيغة") are ignored
  if (!terms.size || unknown > ((toks.length >= 4 || names.length) ? 1 : 0)) return null;
  const N = BR.recs.length, idf = t => Math.log(1 + N / (BR.df.get(t) || N));
  const known = [...terms].filter(t => BR.vocab.has(t)); if (!known.length) return null;
  const total = known.reduce((s, t) => s + idf(t), 0);
  const scored = [];
  for (const r of BR.recs) {
    let m = 0, kt = 0; for (const t of known) if (r._t.has(t)) { const w = idf(t); m += w; if (r._k.has(t)) kt += w * 0.5; }
    if (m / total >= 0.6 && m >= 3 && (r.source_archive === "CORE_PKL" || known.some(t => r._k.has(t)))) scored.push([m + kt, r]);   // at least one matched word must be in the record's title/tags/label (stops false hits from body text)
  }
  if (!scored.length) return null;
  scored.sort((a, b) => b[0] - a[0]);
  const top = scored[0][0];
  let pick = scored.filter(s => s[0] >= top * 0.85).slice(0, 2).map(s => s[1]);
  if (pick[0].source_archive === "CORE_PKL" && pick[0].kind !== "code" && pick[0].source_path) {   // a PKL hit shows its whole small section (e.g. all 5 RAG steps), not one line
    const sec = BR.recs.filter(x => x.source_path === pick[0].source_path && x.kind !== "code");
    if (sec.length > 1 && sec.length <= 10 && sec.reduce((n, x) => n + x.content.length, 0) <= 1600) pick = sec;
  }
  const ar = lang === "ar";
  const head = names.length ? `**${names[0]}**\n` : "";
  return head + pick.map(r => (r.kind === "code" ? "```\n" + r.content + "\n```" : (r.title && !/^qa|gloss$/.test(r.kind) && r.title !== r.content.slice(0, r.title.length) ? `**${brainClean(r.title)}**\n` : "") + brainClean(r.content))).join("\n\n") + (ar ? "\n\n_(من المكتبة المعرفية الدائمة)_" : "\n\n_(from the permanent knowledge library)_");
}
// ================= spelling tolerance: "مرغبا" -> "مرحبا", "غيف حالك" -> "كيف حالك", "helo" -> "hello" =================
// Weighted edit distance: look-alike / sound-alike letters and neighbouring keys are cheap to swap, other edits cost 1.
const SP_COST = new Map();
(function () {
  const setC = (g, c) => { for (const a of g) for (const b of g) if (a !== b && !(SP_COST.has(a + b) && SP_COST.get(a + b) <= c)) SP_COST.set(a + b, c); };
  [["ا", "أ", "إ", "آ", "ء"], ["ه", "ة"], ["ي", "ى", "ئ"], ["و", "ؤ"]].forEach(g => setC(g, 0.2));
  [["ح", "خ", "ج", "ه", "ع", "غ"], ["ك", "ق", "غ"], ["س", "ص", "ث", "ش"], ["ت", "ط", "ث"], ["د", "ذ", "ض"], ["ز", "ذ", "ظ", "ر"], ["ض", "ظ", "ص"], ["ب", "ت", "ث", "ن", "ي"], ["م", "ن"]].forEach(g => setC(g, 0.4));
  const rows = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];                       // keyboard neighbours (Latin)
  rows.forEach((row, r) => [...row].forEach((ch, i) => {
    for (const [dr, di] of [[0, -1], [0, 1], [-1, 0], [-1, 1], [1, -1], [1, 0]]) { const rr = rows[r + dr]; const c2 = rr && rr[i + di]; if (c2 && !SP_COST.has(ch + c2)) SP_COST.set(ch + c2, 0.5); }
  }));
})();
function spDist(a, b) {
  const n = a.length, m = b.length; if (Math.abs(n - m) > 1) return 9;
  let prev2 = null, prev = Array.from({ length: m + 1 }, (_, j) => j * 0.85);
  for (let i = 1; i <= n; i++) {
    const cur = [i * 0.85];
    for (let j = 1; j <= m; j++) {
      const sub = a[i - 1] === b[j - 1] ? 0 : (SP_COST.get(a[i - 1] + b[j - 1]) ?? 1);
      let v = Math.min(prev[j] + 0.85, cur[j - 1] + 0.85, prev[j - 1] + sub);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 0.6);   // swapped neighbours
      cur[j] = v;
    }
    prev2 = prev; prev = cur;
  }
  return prev[m];
}
let SPV = null;                                   // vocabulary: normalised word -> how often it appears in the brain
function spVocab() {
  if (SPV) return SPV; SPV = new Map();
  const add = w => { w = String(w).toLowerCase(); if (w.length >= 3 && w.length <= 18 && /^[\p{L}']+$/u.test(w)) SPV.set(w, (SPV.get(w) || 0) + 1); };
  const addAr = x => String(x).split(/\s+/).forEach(w => { const t = spNorm(w); add(t); add(t.replace(/^(?:وال|بال|لل|ال)(?=.{3,})/, "")); });
  "مرحبا اهلا اهلين هلا سلام السلام عليكم كيف حالك حال شكرا جزيلا وداعا صباح مساء الخير النور من انت اسمك ما هي هو ماذا لماذا متى اين كم اشرح اكتب ارسم صورة لعبة كود برنامج عاصمة تعريف معني فرق بين اعطني اريد ساعدني مساعدة هل يمكن ممكن عربي انجليزي فرنسي رياضيات فيزياء كيمياء تاريخ جغرافيا بايثون جافا سكريبت موقع تطبيق خوارزمية قاعدة بيانات".split(" ").forEach(addAr);
  "hello hi hey thanks thank you please how are what is who the a an of for explain write draw image game code program capital meaning difference between give help can could would should python java javascript website application algorithm database goodbye bye good morning evening night".split(" ").forEach(add);
  for (const e of QA) for (const r of e.raw || []) addAr(r.replace(/[؟?!.،,]/g, " "));
  for (const w of BR.vocab) add(w);
  for (const w of ENSET) add(w);
  for (const g of GLOSS) for (const n of g.names) addAr(n);
  return SPV;
}
const spNorm = w => String(w).toLowerCase().replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
function spellFix(text) {
  const V = spVocab(); let changed = false;
  const out = String(text).replace(/[\p{L}']+/gu, tok => {
    if (tok.length < 3 || tok.length > 18) return tok;
    const t = spNorm(tok), pm = t.match(/^(?:وال|بال|لل|ال|و|ب|ل)(?=.{3,})/), pre = pm ? pm[0] : "", core = t.slice(pre.length);
    if (V.has(t) || V.has(core)) return tok;
    const limit = core.length <= 3 ? 0.5 : core.length === 4 ? 0.9 : 1.0;
    let best = null, bd = 9, second = 9;
    for (const [w, f] of V) {
      for (const [x, y, p] of [[t, w, ""], [core, w, pre]]) {
        if (Math.abs(x.length - y.length) > 1) continue;
        const d = spDist(x, y) - Math.min(0.1, f / 1000);          // frequent words win ties
        if (d < bd) { second = bd; bd = d; best = p + w; } else if (d < second && p + w !== best) second = d;
      }
    }
    if (best && bd <= limit && second - bd >= 0.25 && /[؀-ۿ]/.test(tok) === /[؀-ۿ]/.test(best)) { changed = true; return best; }
    return tok;
  });
  return { text: out, changed };
}
async function replyCore0(b, stage) {
  const agent = String(b.agent || "tutor");
  if (agent === "test") return { text: "ok" };
  { const pp = prepare(b);   // developer catalogue first for "hello world in X" and "template ..." (before greetings and game generators)
    if (String(b.mode || "") !== "image" && pp.q.length <= 200 && /(hello\s*,?\s*world|هلو\s*و?ورلد|هالو\s*ورلد|قالب|قوالب|templates?\b|developer\s*studio|developerstudio|استوديو المطور|scaffold|فاحص البيئ)/i.test(pp.q)) { const da = devAnswer(pp.q, pp.lang); if (da) return { text: da, silent: true }; } }
  { const c = canned(b); if (c) return { text: c, silent: true }; }  // greetings / "who are you": instant
  const p = prepare(b), mode = String(b.mode || "");
  if (mode === "image" || (p.q.length <= 160 && (IMG_INTENT.test(p.q) || (SCENE_VERB.test(p.q) && sceneObjects(p.q).length)))) {
    const sc = p.q.length <= 200 && sceneImage(p.q, p.lang);
    return { text: sc || localImage(p.q, p.lang), silent: true };
  }
  const asksToCreateGame = p.q.length <= 160 && GAME_INTENT.test(p.q) && /^(اصنع|اعمل|أنشئ|انشئ|اريد|أريد|اعطني|أعطني|صمم|make|create|build|fais|crée|cree|做|写)/i.test(p.q);
  if (asksToCreateGame) return localGame(p.q, p.lang);
  if (mode !== "image") { const r = p.q.length <= 120 && qaFind(p.q); if (r) return { text: r, silent: true }; }
  { const gl = glossFind(p.q, p.lang); if (gl) return { text: gl, silent: true }; }
  { const da = p.q.length <= 200 && mode !== "image" && devAnswer(p.q, p.lang); if (da) return { text: da, silent: true }; }
  { const ca = p.q.length <= 200 && codeAnswer(p.q, p.lang, mode === "code"); if (ca) return { text: ca, silent: true }; }
  if (mode === "code") return { text: NEED_MODEL[p.lang] || NEED_MODEL.ar, silent: true };
  { const bf = p.q.length <= 160 && brainFind(p.q, p.lang); if (bf) return { text: bf, silent: true }; }   // new brain (PKL library) before web search
  if (stage === "local") return null;     // local layers only (used to try the spell-corrected question first)
  const r = await answerFull(b);        // search + verification
  if (r && r.none && r.lang === "ar") { const sg = qaSuggest(p.q); if (sg.length) r.text += "\n\nهل تقصد أحد هذه الأسئلة؟\n" + sg.map(x => "• " + x).join("\n"); }
  return r;
}
// 1) local layers with the original text, 2) local layers with a spell-corrected text, 3) web search with the original text
async function replyCore(b) {
  let r = await replyCore0(b, "local"); if (r) return r;
  try {
    const q0 = prepare(b).q, sf = q0.length <= 120 ? spellFix(q0) : { changed: false };
    if (sf.changed) {
      const b2 = Object.assign({}, b, { messages: [{ role: "user", content: sf.text }] });
      const r2 = await replyCore0(b2, "local");
      if (r2 && typeof r2.text === "string") { if (q0.split(/\s+/).length >= 3) r2.text = (prepare(b).lang === "ar" ? "فهمتُ سؤالك هكذا: «" : "I understood: “") + sf.text + (prepare(b).lang === "ar" ? "»\n\n" : "”\n\n") + r2.text; return r2; }
    }
  } catch (e) { /* spelling help is optional */ }
  return replyCore0(b, "full");
}
async function replyFull(b) {
  const out = await replyCore(b);
  try { const fx = prepare(b).fixed; if (fx && out && typeof out.text === "string" && String(b.agent || "") !== "test") out.text = FIXED_PREFIX(fx) + out.text; } catch (e) {}
  return out;
}
async function reply(b) { return (await replyFull(b)).text; }
const hits = new Map(), hitsS = new Map();
function limited(ip) {
  const now = Date.now(), a = (hits.get(ip) || []).filter(x => now - x < 60000);
  a.push(now); hits.set(ip, a); if (hits.size > 5000) hits.clear();
  return a.length > (Number(process.env.RATE_LIMIT) || 40);
}
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, Authorization" };
const PAGE = path.join(__dirname, "index.html");
const server = http.createServer((req, res) => {
  if (req.method === "HEAD") req.method = "GET";   // crawlers and uptime checkers may probe with HEAD (Node drops the body)
  const url = (req.url || "/").split("?")[0];
  if (req.method === "OPTIONS") { res.writeHead(204, CORS); return res.end(); }
  if (req.method === "GET" && url === "/config") { res.writeHead(200, { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-cache" }); return res.end(JSON.stringify({ url: SUPABASE_URL, key: SUPABASE_ANON_KEY })); }
  if (req.method === "GET" && (url === "/favicon.svg" || url === "/favicon.png" || url === "/favicon.ico")) {
    const f = url === "/favicon.svg" ? "favicon.svg" : "favicon.png";
    return fs.readFile(path.join(__dirname, f), (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { "Content-Type": f.endsWith("svg") ? "image/svg+xml" : "image/png", "Cache-Control": "public, max-age=86400" }); res.end(d); });
  }
  if (req.method === "GET" && url === "/google6cc46c5302f33d8a.html") { res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); return res.end("google-site-verification: google6cc46c5302f33d8a.html"); }
  if (req.method === "GET" && (url === "/robots.txt" || url === "/sitemap.xml")) {
    const base = process.env.SITE_URL || ("https://" + String(req.headers.host || "ersoub-ai-app.onrender.com"));
    if (url === "/robots.txt") { res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" }); return res.end("User-agent: *\nAllow: /\nDisallow: /api\nSitemap: " + base + "/sitemap.xml\n"); }
    res.writeHead(200, { "Content-Type": "application/xml; charset=utf-8" });
    return res.end('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>' + base + '/</loc></url></urlset>');
  }
  if (req.method === "GET" && url === "/health") { res.writeHead(200, { ...CORS, "Content-Type": "application/json" }); return res.end(JSON.stringify({ ok: true, qa: QA.length, focus: ["ai-ml", "software-engineering", "game-development", "systems-architecture", "scientific-research", "writing-translation", "data-analysis"] })); }
  if (req.method === "GET" && (url === "/" || url === "/index.html")) {
    fs.readFile(PAGE, (e, d) => { if (e) { res.writeHead(404); return res.end("index.html missing"); } res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" }); res.end(d); });
    return;
  }
  if (req.method === "GET" && url === "/suggest") {
    const ip0 = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
    const now = Date.now(), a = (hitsS.get(ip0) || []).filter(x => now - x < 60000); a.push(now); hitsS.set(ip0, a); if (hitsS.size > 5000) hitsS.clear();
    if (a.length > 120) { res.writeHead(429, CORS); return res.end(); }
    let q = ""; try { q = new URL(req.url, "http://x").searchParams.get("q") || ""; } catch (e) {}
    res.writeHead(200, { ...CORS, "Content-Type": "application/json; charset=utf-8" }); return res.end(JSON.stringify(qaSuggest(q.slice(0, 80), 5)));
  }
  if (req.method !== "POST" || url !== "/api") { res.writeHead(404, CORS); return res.end(); }
  const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
  if (limited(ip)) { res.writeHead(429, CORS); return res.end(); }
  if (ACCESS_KEY && req.headers.authorization !== "Bearer " + ACCESS_KEY) { res.writeHead(401, CORS); return res.end(); }
  let raw = ""; req.on("data", c => { raw += c; if (raw.length > 4e6) req.destroy(); });
  req.on("end", async () => {
    let b = {}; try { b = JSON.parse(raw); } catch (e) {}
    const out = await replyFull(b).catch(() => ({ text: "n/a" }));
    res.writeHead(200, { ...CORS, "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(out));
  });
});
if (require.main === module) server.listen(PORT, () => console.log("ersoub on http://localhost:" + PORT + "  (search mode: Wikipedia + web)"));
module.exports = { reply, replyFull, answer, answerFull, prepare, server };
