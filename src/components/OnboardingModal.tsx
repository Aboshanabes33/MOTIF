import { useEffect, useState } from "react";
import { Check, Sparkles, X } from "lucide-react";
import type { Lang, McpStatusPayload } from "../types";
import { api } from "../api/client";
import { captureAppEvent, initializeClientTelemetry } from "../telemetry";
import { translate } from "../i18n";

interface Props { lang: Lang; status: McpStatusPayload | null; onComplete: () => void; onToast: (message: string) => void; }
export function OnboardingModal({ lang, status, onComplete, onToast }: Props) {
  const ar = lang === "ar";
  const clients = status?.clients || [];
  const [agent, setAgent] = useState("");
  const [busy, setBusy] = useState(false);
  const [telemetry, setTelemetry] = useState<boolean | null>(null);
  useEffect(() => { api.getPrefs().then((prefs) => setTelemetry(Boolean(prefs.telemetryEnabled))).catch(() => {}); }, []);
  const toggleTelemetry = (enabled: boolean) => {
    setTelemetry(enabled);
    api.putPrefs({ telemetryEnabled: enabled }).then(() => initializeClientTelemetry(enabled)).catch(() => {});
  };
  const done = async () => { await api.putPrefs({ onboardingCompleted: true, ...(agent ? { selectedAgent: agent } : {}) }).catch(() => {}); captureAppEvent("onboarding_completed", { agentSelected: Boolean(agent) }); onComplete(); };
  const connect = async () => {
    if (!agent) return;
    setBusy(true);
    try { const result = await api.installMcpClient(agent); onToast(ar ? `تمت إضافة MOTIF إلى ${result.label}` : `MOTIF added to ${result.label}`); await done(); }
    catch (err) { onToast(err instanceof Error ? err.message : (ar ? "تعذر الربط" : "Could not connect")); }
    finally { setBusy(false); }
  };
  return <div className="onboarding-backdrop"><section className="onboarding-card glass" role="dialog" aria-modal="true" aria-labelledby="onboarding-title"><button className="btn btn--ghost icon-btn onboarding-close" onClick={done} aria-label={translate(lang, "aria.close")}><X size={16}/></button><div className="onboarding-mark"><Sparkles size={23}/></div><span className="eyebrow">MOTIF · {ar ? "الخطوة ١ من ١" : "QUICK SETUP"}</span><h2 id="onboarding-title">{ar ? "مرحباً بك في MOTIF" : "Welcome to MOTIF"}</h2><p>{ar ? "اختر وكيل الذكاء الاصطناعي الذي تستخدمه، وسنجهز الاتصال لك تلقائياً." : "Choose the AI agent you use and we'll set up the connection for you automatically."}</p><div className="onboarding-options">{clients.map((client) => <button key={client.id} className={agent === client.id ? "is-selected" : ""} onClick={() => setAgent(client.id)}><span>{client.label}</span><small>{client.configured ? (ar ? "متصل" : "Connected") : client.installed ? (ar ? "مكتشف" : "Detected") : (ar ? "إعداد سريع" : "Quick setup")}</small>{agent === client.id && <Check size={16}/>}</button>)}</div>{telemetry !== null && <label className="privacy-toggle"><span><strong>{ar ? "مشاركة بيانات استخدام وأعطال مجهولة" : "Share anonymous usage and crash reports"}: {telemetry ? (ar ? "مفعّلة" : "ON") : (ar ? "متوقفة" : "OFF")}</strong><small>{ar ? "لا تُرسل ملفات ولا مسارات ولا أسماء مشاريع ولا نصوص ولا مفاتيح. يمكنك تغييرها لاحقاً من الإعدادات." : "Never sends files, paths, project names, transcripts or keys. You can change this later in Settings."}</small></span><input type="checkbox" checked={telemetry} onChange={(e) => toggleTelemetry(e.target.checked)}/></label>}<button className="btn btn--primary onboarding-submit" disabled={!agent || busy} onClick={connect}><Sparkles size={16}/>{busy ? (ar ? "جارٍ الإعداد…" : "Setting up…") : (ar ? "إضافة MCP تلقائياً" : "Add MCP automatically")}</button><button className="onboarding-skip" onClick={done}>{ar ? "سأفعل ذلك لاحقاً" : "I'll do this later"}</button><small>{ar ? "لن تحتاج إلى نسخ أي كود." : "No code copying required."}</small></section></div>;
}
