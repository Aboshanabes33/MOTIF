# تثبيت MOTIF على macOS · Install MOTIF on macOS

التطبيق متاح بصيغتين. اختر النسخة المطابقة لمعالج جهازك:

- **Apple Silicon (M1 وما بعده / arm64):** [MOTIF-0.1.0-mac-arm64.zip](https://github.com/Aboshanabes33/MOTIF/releases/download/v0.1.0-mac/MOTIF-0.1.0-mac-arm64.zip)
- **Intel (x64):** [MOTIF-0.1.0-mac-x64.zip](https://github.com/Aboshanabes33/MOTIF/releases/download/v0.1.0-mac/MOTIF-0.1.0-mac-x64.zip)

لمعرفة المعالج: من قائمة  اختر **حول هذا الـ Mac / About This Mac**. ظهور M1 أو M2 أو M3 أو M4 يعني Apple Silicon؛ ظهور Intel يعني x64.

## خطوات التثبيت

1. حمّل الملف المناسب من روابط GitHub الرسمية أعلاه.
2. افتح **Downloads / التنزيلات** وانقر مرتين على ملف ZIP.
3. اسحب `MOTIF.app` إلى مجلد **Applications / التطبيقات**.
4. افتح التطبيق. إذا منع macOS تشغيله لأنه لا يستطيع التحقق من المطوّر، اضغط **Done**.
5. افتح **System Settings → Privacy & Security**، انزل إلى رسالة MOTIF، واختر **Open Anyway**. أكّد اختيارك وافتح التطبيق مرة ثانية.

قد يظهر هذا التحذير لأن الإصدار غير موثّق من Apple. تجاوز التحذير فقط إذا كان الملف من رابط MOTIF الرسمي أعلاه. لا تعطّل Gatekeeper أو أدوات الحماية. إذا بقي التطبيق محظوراً أو ظهرت رسالة «التطبيق تالف»، لا تنفذ أوامر Terminal عشوائية؛ تواصل مع صاحب المشروع عبر [GitHub](https://github.com/Aboshanabes33).

# Install MOTIF on macOS (English)

Choose the build that matches your processor: Apple Silicon (M1 or later) uses **arm64**; Intel Macs use **x64**. Open ** → About This Mac** to check.

1. Download the ZIP from one of the official links above.
2. Open Downloads and double-click the ZIP to unpack it.
3. Drag `MOTIF.app` into **Applications**.
4. Open MOTIF. If macOS cannot verify the developer, click **Done**.
5. Open **System Settings → Privacy & Security**, scroll to the MOTIF message, select **Open Anyway**, confirm, then open the app again.

This warning may appear because the app is not notarized by Apple. Bypass it only for the official download above. Do not disable Gatekeeper or run arbitrary Terminal commands. If macOS continues to block the app or says it is damaged, contact the creator through [GitHub](https://github.com/Aboshanabes33).
