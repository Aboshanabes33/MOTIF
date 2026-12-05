# MOTIF 0.1.0

**مساحتك الإبداعية في تطبيق واحد — والوكيل الذكي يقدر يشتغل معك.**

MOTIF تطبيق سطح مكتب لتنظيم هويات العلامات التجارية ومشاريع الفيديو واللقطات والملاحظات الصوتية. يتضمن تكاملاً مع MCP حتى تتمكن من ربط وكلاء متوافقين مثل Claude وCodex وCursor بمساحة عمل MOTIF. الواجهة تدعم العربية والإنجليزية.

**MOTIF is a desktop workspace for brand identities, video projects, footage, and creative notes. Its built-in MCP integration lets compatible AI agents such as Claude, Codex, and Cursor work with your MOTIF workspace. The interface supports Arabic and English.**

> **النسخة الحالية:** 0.1.0 · macOS Apple Silicon وIntel · Windows 10/11 x64
> **Current release:** 0.1.0 · macOS Apple Silicon and Intel · Windows 10/11 x64

## حمّل MOTIF · Download

كل روابط التنزيل أدناه تشير إلى ملفات الإصدار الرسمية على GitHub.

| نظام التشغيل | الملف | رابط التنزيل |
|---|---|---|
| macOS · Apple Silicon (M1 وما بعده / arm64) | `MOTIF-0.1.0-mac-arm64.zip` | [تحميل نسخة Mac Apple Silicon](https://github.com/Aboshanabes33/MOTIF/releases/download/v0.1.0-mac/MOTIF-0.1.0-mac-arm64.zip) |
| macOS · Intel (x64) | `MOTIF-0.1.0-mac-x64.zip` | [تحميل نسخة Mac Intel](https://github.com/Aboshanabes33/MOTIF/releases/download/v0.1.0-mac/MOTIF-0.1.0-mac-x64.zip) |
| Windows 10/11 · 64-bit (x64) | `MOTIF-Setup-0.1.0-x64.exe` | [تحميل نسخة Windows](https://github.com/Aboshanabes33/MOTIF/releases/download/v0.1.0/MOTIF-Setup-0.1.0-x64.exe) |

**لا تعرف نوع جهاز Mac؟** افتح قائمة  ثم «حول هذا الـ Mac». إذا ظهر M1 أو M2 أو M3 أو M4 فاختر Apple Silicon (arm64). إذا ظهر Intel فاختر x64.

**Not sure which Mac build you need?** Choose  → About This Mac. M1/M2/M3/M4 means Apple Silicon (arm64); Intel means x64.

## التثبيت والتحذيرات · Install and security prompts

### macOS

1. نزّل نسخة Apple Silicon أو Intel المناسبة لجهازك.
2. افتح مجلد **التنزيلات** وانقر مرتين على ملف ZIP لفك ضغطه.
3. اسحب تطبيق **MOTIF** إلى مجلد **Applications (التطبيقات)**.
4. افتحه. إذا منع macOS تشغيله لأنه لا يستطيع التحقق من المطوّر، اضغط **Done**، ثم افتح **System Settings → Privacy & Security** وانزل إلى رسالة MOTIF واضغط **Open Anyway**. أكّد اختيارك وافتح MOTIF مرة أخرى.
5. لا تستخدم هذا الخيار إلا لملف حملته من رابط GitHub الرسمي أعلاه. لا تعطّل حماية macOS.

If macOS says it cannot verify the developer, click **Done**, then go to **System Settings → Privacy & Security**, scroll to the MOTIF message, and click **Open Anyway**. Confirm and open MOTIF again. Only do this for the official download above; do not disable macOS security.

### Windows 10/11

1. نزّل ملف `.exe` من رابط Windows أعلاه وافتحه من مجلد **التنزيلات**.
2. إذا ظهرت نافذة **Windows protected your PC**، اختر **More info** ثم **Run anyway**.
3. إذا طلب Windows تأكيداً إضافياً، اختر **Yes** بعد التأكد من مصدر الملف.
4. قد يظهر تحذير SmartScreen لأن التطبيق جديد أو غير موقّع رقمياً من Microsoft. أكمل فقط إذا حمّلت الملف من الرابط الرسمي. لا توقف Microsoft Defender أو برنامج الحماية.

If **Windows protected your PC** appears, choose **More info → Run anyway**. If Windows asks for permission, choose **Yes** only after confirming the file came from the official MOTIF link. SmartScreen may warn about a new, unsigned app; do not turn off Microsoft Defender or other antivirus software.

> إذا لم تكن مرتاحاً لتجاوز تحذير النظام، توقف وتواصل مع صاحب المشروع من [ملفه على GitHub](https://github.com/Aboshanabes33). لا تشغّل ملفاً من مصدر آخر.

## ربط Claude أو Codex أو Cursor · Connect an AI agent

لا تحتاج لنسخ ملفات إعداد أو كتابة أوامر يدوياً:

1. ثبّت MOTIF وافتحه.
2. افتح تبويب **MCP Agent** داخل التطبيق.
3. اضغط **Add MCP** واختر Claude Desktop أو Claude Code أو Cursor أو Codex. يحتفظ MOTIF بنسخة احتياطية من ملف الإعداد قبل تعديله.
4. أعد تشغيل تطبيق الوكيل إذا طُلب ذلك. ستظهر مساحة عمل MOTIF للوكيل.

**يمكنك أن تطلب من وكيلك إرشادك** بهذه الرسالة:

> ساعدني في تثبيت وتشغيل MOTIF من مجلد التنزيلات، ثم أرشدني خطوة بخطوة لربطه معك عبر MCP من داخل التطبيق. لا تتجاوز أي تحذير أمني ولا تنفذ أوامر قبل أن تشرحها لي وتطلب موافقتي.

الوكيل يستطيع إرشادك وقد يساعد في الإعداد، لكن التطبيق يجب أن يكون مثبتاً ومفتوحاً، وقد تحتاج أنت إلى الموافقة على نوافذ النظام أو الضغط على أزرار التثبيت. لا توافق على أمر أو تحذير غير واضح لك.

You can ask your AI agent to guide you, but MOTIF must be installed and open first. Your agent may help with setup; operating-system prompts and installation approvals may still require your confirmation. Never approve a command or warning you do not understand.

## ما الذي يتضمنه MOTIF؟ · What’s inside

- مساحة عمل للعلامات التجارية ومشاريع الفيديو واللقطات والملاحظات الصوتية.
- واجهة عربية RTL وإنجليزية LTR.
- تكامل MCP محلي لربط وكلاء الذكاء الاصطناعي المدعومين.
- تبويب **Video Agent** مع مسار عمل موثق للتحرير ومراجعة خطواته.
- تبويب **MCP Agent** لإضافة الوكيل وإدارة الاتصال.

## للمطورين · Development

المتطلبات: Node.js حديث وnpm. هذه الأوامر للمطورين فقط؛ لا يحتاج المستخدم النهائي إليها.

```bash
npm install
npm run dev:full       # خادم API محلي + واجهة Vite
npm test               # الاختبارات
npm run build          # فحص TypeScript وبناء الواجهة
npm run electron:dev   # تشغيل تطبيق Electron محلياً
npm run dist:win       # بناء حزم Windows
```

### بنية المشروع · Repository layout

- `src/` — تطبيق React + TypeScript، الصفحات والواجهة ثنائية اللغة.
- `server/` — خادم التطبيق المحلي وواجهات API وتفاصيل الإصدارات.
- `mcp/` — خادم MCP والأدوات والموارد التي يراها الوكيل.
- `electron/` — غلاف تطبيق سطح المكتب.
- `agent-runtime/video-agent/` — وكيل الفيديو الخاص بـ MOTIF (عقد، أنماط، مخطط، منفّذ).
- `agent-runtime/dependency-manager/` — مدير الاعتماديات (FFmpeg).
- `docs/LINUX.md` — بناء لينكس (AppImage وDEB)، غير مختبر على جهاز لينكس حقيقي.
- `release-page/` — صفحة الهبوط والتنزيل المبسطة للمستخدمين.
- `docs/INSTALL-MAC.md` — ملاحظات تثبيت macOS للمطورين.

## الترخيص والاستخدام التجاري · License and commercial use

هذا المشروع **ليس مرخصاً برخصة MIT**. يخضع لـ [رخصة MOTIF غير التجارية](LICENSE): يسمح بالاستخدام الشخصي غير التجاري وفق شروطها، ويُمنع الاستخدام التجاري وإعادة التوزيع دون إذن كتابي مسبق. للاستفسار عن الترخيص التجاري أو أي استخدام آخر، تواصل مع صاحب المشروع عبر [GitHub](https://github.com/Aboshanabes33).

This project is **not MIT-licensed**. It is covered by the [MOTIF Non-Commercial License](LICENSE): personal, non-commercial use is permitted under its terms. Commercial use and redistribution require prior written permission. For commercial licensing or other permissions, contact the creator through [GitHub](https://github.com/Aboshanabes33).
