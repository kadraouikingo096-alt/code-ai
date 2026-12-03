# Kora AI — فصل موصل النماذج اللغوية

تم نقل الاتصال بالنماذج اللغوية إلى ملف مستقل اسمه `llm-client.js`. الخادم الرئيسي `server.js` لا ينفذ طلبات النموذج بنفسه؛ بل يستدعي الموصل المنفصل.

## محتويات الحزمة
- `server.js`: خادم Kora وبقية وظائفه الحالية.
- `llm-client.js`: وحدة مستقلة للاتصال بمزوّد يدعم OpenAI Chat Completions API.
- `.env.example`: نموذج لمتغيرات الإعداد.
- `.gitignore`: يمنع إضافة ملف `.env` إلى Git بالخطأ.
- `test-connector.js` و`test-server.js`: اختبارات محلية بسيطة.

## إعداد الاتصال
1. ثبّت Node.js 18 أو أحدث.
2. عيّن متغيرات البيئة التالية في جهازك أو منصة الاستضافة:
   - `LLM_URL`: رابط Chat Completions الكامل لدى المزوّد، وينتهي عادةً بـ `/v1/chat/completions`.
   - `LLM_MODEL`: معرّف النموذج كما يحدده المزوّد.
   - `LLM_KEY`: مفتاح API إذا كان المزوّد يتطلبه.
3. شغّل الخادم من هذا المجلد بالأمر: `node server.js`.

لا يقرأ Node.js ملف `.env` تلقائياً في هذه الحزمة؛ لذلك انسخ `.env.example` إلى `.env` ثم عيّن المتغيرات في بيئة التشغيل، أو أدخلها في إعدادات الاستضافة. في PowerShell مثلاً:

```powershell
$env:LLM_URL="https://YOUR-PROVIDER/v1/chat/completions"
$env:LLM_MODEL="YOUR_MODEL_ID"
$env:LLM_KEY="YOUR_API_KEY"
node server.js
```

**مهم:** لا ترفع ملف `.env` أو مفتاح API إلى GitHub، ولا تضع المفتاح في `index.html` أو أي شفرة تعمل في المتصفح. احتفظ به في الخادم فقط.

## استخدام الموصل منفرداً
يمكن استدعاء `llm-client.js` من مشروع Node.js آخر:

```js
const { createOpenAICompatibleClient } = require("./llm-client");
const llm = createOpenAICompatibleClient();

const answer = await llm.chat({
  system: "You are a helpful assistant.",
  messages: [{ role: "user", content: "Hello" }]
});

console.log(answer);
```

يُعيد `chat()` نص الإجابة، أو `null` إذا لم يكن الاتصال مضبوطاً أو فشل الطلب. يدعم الموصل مفتاح Bearer اختيارياً، وسجل المحادثة، ووقت انتظار محدوداً، ولا يرسل الطلبات المتدفقة.

## السلوك عند عدم ضبط الاتصال
إذا لم تُضبط `LLM_URL` و`LLM_MODEL`، يعمل Kora في وضع البحث والوظائف المحلية المتاحة. وجود الملفات وحده لا يعني أن Kora متصل فعلياً؛ يلزم إدخال إعدادات صحيحة لدى مزوّد متوافق.

## التحقق
بعد تثبيت Node.js، نفّذ:

```bash
node test-connector.js
node test-server.js
```

هذه الاختبارات تتحقق محلياً من إعداد الموصل ودمجه في الخادم باستخدام استجابة تجريبية، ولا تختبر صلاحية مفتاحك أو توفر مزوّدك على الإنترنت.
