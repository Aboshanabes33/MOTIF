import { useEffect, useState } from "react";
import { Check, Sparkles, X } from "lucide-react";
import type { Lang, McpStatusPayload, SetupStatus } from "../types";
import { api } from "../api/client";
import { captureAppEvent, initializeClientTelemetry } from "../telemetry";
import { translate } from "../i18n";

interface Props { lang: Lang; status: McpStatusPayload | null; onComplete: () => void; onToast: (message: string) => void; }

// Three short steps: welcome, connect your AI, get ready. Every step can be skipped
// and the last step reached is saved, so a closed window resumes where it stopped.
const STEPS = 3;

export function OnboardingModal({ lang, status, onComplete, onToast }: Props) {
  const ar = lang === "ar";
  const t = (en: string, arText: string) => (ar ? arText : en);
  const clients = status?.clients || [];
  const [step, setStep] = useState(0);
  const [agent, setAgent] = useState("");
  const [busy, setBusy] = useState(false);
  const [telemetry, setTelemetry] = useState<boolean | null>(null);
  const [setup, setSetup] = useState<SetupStatus | null>(null);

  useEffect(() => {
    api.getPrefs().then((prefs) => {
      setTelemetry(Boolean(prefs.telemetryEnabled));
      if (typeof prefs.onboardingStep === "number" && prefs.onboardingStep > 0 && prefs.onboardingStep < STEPS) setStep(prefs.onboardingStep);
      if (prefs.selectedAgent) setAgent(prefs.selectedAgent);
    }).catch(() => {});
  }, []);
  useEffect(() => { captureAppEvent("onboarding_step", { step }); }, [step]);

  const goTo = (next: number) => { setStep(next); api.putPrefs({ onboardingStep: next }).catch(() => {}); };
  const toggleTelemetry = (enabled: boolean) => {
    setTelemetry(enabled);
    api.putPrefs({ telemetryEnabled: enabled }).then(() => initializeClientTelemetry(enabled)).catch(() => {});
  };
  const finish = async (completed: boolean) => {
    await api.putPrefs({ onboardingCompleted: true, ...(agent ? { selectedAgent: agent } : {}) }).catch(() => {});
    captureAppEvent(completed ? "onboarding_completed" : "onboarding_skipped", { agentSelected: Boolean(agent), step, setupReady: Boolean(setup?.ready) });
    onComplete();
  };

  const runSetup = async (consentEngine = false) => {
    setBusy(true);
    try { setSetup(await api.runSetup({ engine: consentEngine })); }
    catch (err) { onToast(err instanceof Error ? err.message : t("Setup could not run. Try again.", "تعذر الإعداد. حاول مرة ثانية.")); }
    finally { setBusy(false); }
  };
  const connect = async () => {
    if (!agent) return;
    setBusy(true);
    try {
      await api.putPrefs({ selectedAgent: agent });
      const result = await api.installMcpClient(agent);
      onToast(t(`MOTIF added to ${result.label}`, `تمت إضافة MOTIF إلى ${result.label}`));
      goTo(2);
      void runSetup(false);
    } catch (err) { onToast(err instanceof Error ? err.message : t("Could not connect", "تعذر الربط")); }
    finally { setBusy(false); }
  };

  const stepLabel = (id: string) => (id === "mcp" ? t("Connection to your AI", "الربط مع الذكاء الاصطناعي") : id === "engine" ? t("Motion engine", "محرّك الرسم") : id);
  const engineNeedsConsent = setup?.steps.some((s) => s.id === "engine" && s.status === "needs_consent");

  return <div className="onboarding-backdrop"><section className="onboarding-card glass" role="dialog" aria-modal="true" aria-labelledby="onboarding-title">
    <button className="btn btn--ghost icon-btn onboarding-close" onClick={() => finish(false)} aria-label={translate(lang, "aria.close")}><X size={16}/></button>
    <div className="onboarding-mark"><Sparkles size={23}/></div>
    <span className="eyebrow">MOTIF · {t(`STEP ${step + 1} OF ${STEPS}`, `الخطوة ${step + 1} من ${STEPS}`)}</span>

    {step === 0 && <>
      <h2 id="onboarding-title">{t("Welcome to MOTIF", "مرحباً بك في MOTIF")}</h2>
      <p>{t("MOTIF helps you turn a recording into a finished, branded video with your own AI.", "MOTIF يساعدك تحوّل تسجيلك إلى فيديو جاهز بهويتك، بالذكاء الاصطناعي اللي تستخدمه.")}</p>
      <small>{t("Your MOTIF plan pays for MOTIF. Your AI provider's subscription and usage are separate and stay with the provider.", "اشتراك MOTIF يدفع مقابل MOTIF. اشتراك واستهلاك مزوّد الذكاء الاصطناعي منفصل ويبقى عند المزوّد.")}</small>
      {telemetry !== null && <label className="privacy-toggle"><span><strong>{t("Share anonymous usage and crash reports", "مشاركة بيانات استخدام وأعطال مجهولة")}: {telemetry ? t("ON", "مفعّلة") : t("OFF", "متوقفة")}</strong><small>{t("Never sends files, paths, project names, transcripts or keys. You can change this later in Settings.", "لا تُرسل ملفات ولا مسارات ولا أسماء مشاريع ولا نصوص ولا مفاتيح. يمكنك تغييرها لاحقاً من الإعدادات.")}</small></span><input type="checkbox" checked={telemetry} onChange={(e) => toggleTelemetry(e.target.checked)}/></label>}
      <button className="btn btn--primary onboarding-submit" onClick={() => goTo(1)}>{t("Continue", "متابعة")}</button>
    </>}

    {step === 1 && <>
      <h2 id="onboarding-title">{t("Connect your AI", "اربط الذكاء الاصطناعي")}</h2>
      <p>{t("Choose the AI app you already use. We connect it for you.", "اختر تطبيق الذكاء الاصطناعي اللي تستخدمه، ونربطه لك تلقائياً.")}</p>
      <div className="onboarding-options">{clients.map((client) => <button key={client.id} className={agent === client.id ? "is-selected" : ""} onClick={() => setAgent(client.id)}><span>{client.label}</span><small>{client.configured ? t("Connected", "متصل") : client.installed ? t("Detected", "مكتشف") : t("Quick setup", "إعداد سريع")}</small>{agent === client.id && <Check size={16}/>}</button>)}</div>
      {clients.length === 0 && <small>{t("No AI app was found yet. You can skip this and connect later from Settings.", "ما لقينا تطبيق ذكاء اصطناعي. تقدر تتخطى وتربطه لاحقاً من الإعدادات.")}</small>}
      <button className="btn btn--primary onboarding-submit" disabled={!agent || busy} onClick={connect}><Sparkles size={16}/>{busy ? t("Connecting…", "جارٍ الربط…") : t("Connect", "ربط")}</button>
      <button className="onboarding-skip" onClick={() => goTo(2)}>{t("Skip for now", "تخطي الآن")}</button>
    </>}

    {step === 2 && <>
      <h2 id="onboarding-title">{t("Getting ready", "نجهّز كل شي")}</h2>
      <p>{t("We prepare what MOTIF needs before your first edit, so nothing interrupts you later.", "نجهّز اللي يحتاجه MOTIF قبل أول مونتاج، عشان ما يوقفك شي بعدين.")}</p>
      <div className="onboarding-options">{(setup?.steps || []).map((s) => <button key={s.id} disabled><span>{stepLabel(s.id)}</span><small>{s.status === "ready" ? t("Ready", "جاهز") : s.status === "failed" ? `${t("Needs attention", "يحتاج انتباه")}: ${s.error || s.missing}` : s.status === "needs_consent" ? t("Waiting for your OK", "ينتظر موافقتك") : s.missing || t("Not done yet", "ما انتهى")}</small>{s.status === "ready" && <Check size={16}/>}</button>)}</div>
      {!setup && <button className="btn btn--primary onboarding-submit" disabled={busy} onClick={() => runSetup(false)}>{busy ? t("Checking…", "جارٍ الفحص…") : t("Check setup", "فحص الإعداد")}</button>}
      {setup && engineNeedsConsent && <button className="btn btn--primary onboarding-submit" disabled={busy} onClick={() => runSetup(true)}>{busy ? t("Downloading…", "جارٍ التنزيل…") : t("Download the motion engine (about 400 MB)", "نزّل محرّك الرسم (حوالي 400 ميقا)")}</button>}
      {setup && !setup.ready && !engineNeedsConsent && <button className="btn btn--primary onboarding-submit" disabled={busy} onClick={() => runSetup(false)}>{busy ? t("Working…", "جارٍ العمل…") : t("Try again", "حاول مرة ثانية")}</button>}
      {setup?.ready && <button className="btn btn--primary onboarding-submit" onClick={() => finish(true)}><Sparkles size={16}/>{t("Start your first edit", "ابدأ أول مونتاج")}</button>}
      <button className="onboarding-skip" onClick={() => finish(false)}>{t("I'll finish this later", "أكمل لاحقاً")}</button>
    </>}
  </section></div>;
}
