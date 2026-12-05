import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Film, Play, RefreshCw, Wand2 } from "lucide-react";
import type { Brand, Lang, VideoAgentStatus, VideoCatalog, VideoJobPlan, VideoRunOutcome } from "../types";
import { api } from "../api/client";
import { captureAppEvent } from "../telemetry";

interface VideoAgentViewProps {
  lang: Lang;
  onToast: (msg: string) => void;
}

const errText = (e: VideoRunOutcome["error"]) => (typeof e === "string" ? e : e?.message || "");

export function VideoAgentView({ lang, onToast }: VideoAgentViewProps) {
  const ar = lang === "ar";
  const t = (en: string, arText: string) => (ar ? arText : en);
  const [status, setStatus] = useState<VideoAgentStatus | null>(null);
  const [catalog, setCatalog] = useState<VideoCatalog | null>(null);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [input, setInput] = useState("");
  const [request, setRequest] = useState("");
  const [brandId, setBrandId] = useState("");
  const [style, setStyle] = useState("");
  const [plan, setPlan] = useState<VideoJobPlan | null>(null);
  const [outcome, setOutcome] = useState<VideoRunOutcome | null>(null);
  const [busy, setBusy] = useState<"" | "plan" | "run" | "tools">("");
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      const [st, cat, ws] = await Promise.all([api.getVideoStatus(), api.getVideoCatalog(), api.getWorkspace()]);
      setStatus(st);
      setCatalog(cat);
      setBrands(ws.brands);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Video agent unavailable");
    }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const payload = useMemo(() => ({ request, input: input.trim(), brandId: brandId || undefined, style: style || undefined }), [request, input, brandId, style]);
  const canGo = Boolean(payload.input && payload.request.trim());

  const doPlan = async () => {
    setBusy("plan"); setOutcome(null);
    try { setPlan(await api.planVideo(payload)); setError(""); }
    catch (err) { setError(err instanceof Error ? err.message : "Plan failed"); }
    finally { setBusy(""); }
  };
  const doRun = async () => {
    setBusy("run"); setOutcome(null);
    try {
      const res = await api.runVideo(payload);
      setOutcome(res);
      captureAppEvent("video_agent_run", { ok: Boolean(res.ok) });
      if (res.ok) onToast(t("Video saved", "تم حفظ الفيديو"));
      refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Run failed"); }
    finally { setBusy(""); }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="content-card glass" style={{ padding: "16px 18px", display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Film size={16} color="var(--accent)" />
          <strong style={{ fontSize: 14 }}>{t("Video agent", "وكيل الفيديو")}</strong>
          <button className="btn btn--ghost icon-btn" onClick={refresh} aria-label={t("Refresh", "تحديث")}><RefreshCw size={14} /></button>
        </div>
        <p className="inspector-body" style={{ margin: 0 }}>
          {t("Describe the edit in plain words. MOTIF plans it, shows what it understood, then renders a new file. Your original is never changed.", "اوصف التعديل بكلماتك. يخطط MOTIF ويعرض ما فهمه ثم ينتج ملفًا جديدًا. الأصل لا يتغير أبدًا.")}
        </p>
        <span className={`pill-badge ${status?.ready ? "pill-badge--accent" : ""}`}>
          {status?.ready ? t("Video tools ready", "أدوات الفيديو جاهزة") : t("Video tools download on first run (FFmpeg, one time)", "أدوات الفيديو تُنزَّل عند أول تشغيل (FFmpeg، مرة واحدة)")}
        </span>
        {status && <span className="inspector-body" style={{ fontFamily: "var(--font-mono)", fontSize: 11 }}>{status.outDir}</span>}
      </div>

      {error && <div className="error-banner"><AlertTriangle size={14} /> {error}</div>}

      <div className="content-card" style={{ padding: "16px 18px", display: "flex", flexDirection: "column", gap: 12 }}>
        <label className="field"><span className="field-label">{t("Source video (full path)", "الفيديو (المسار الكامل)")}</span>
          <input className="input" value={input} onChange={(e) => setInput(e.target.value)} placeholder={ar ? "C:\\Videos\\clip.mp4" : "/Users/me/clip.mp4"} dir="ltr" /></label>
        <label className="field"><span className="field-label">{t("What should it do?", "ماذا تريد؟")}</span>
          <input className="input" value={request} onChange={(e) => setRequest(e.target.value)} placeholder={t('trim 5 to 20, make it vertical, add a title "Launch day", even out the sound', 'قص من 5 إلى 20، اجعله عموديًا، أضف عنوانًا "يوم الإطلاق"، وازن الصوت')} /></label>
        <div className="two-col-grid">
          <label className="field"><span className="field-label">{t("Brand (colors and name)", "العلامة (الألوان والاسم)")}</span>
            <select className="input" value={brandId} onChange={(e) => setBrandId(e.target.value)}>
              <option value="">{t("None", "بدون")}</option>
              {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select></label>
          <label className="field"><span className="field-label">{t("Style", "النمط")}</span>
            <select className="input" value={style} onChange={(e) => setStyle(e.target.value)}>
              <option value="">{t("Automatic", "تلقائي")}</option>
              {catalog?.styles.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select></label>
        </div>
        {style && catalog && <p className="inspector-body" style={{ margin: 0 }}>{catalog.styles.find((s) => s.id === style)?.description}</p>}
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn" disabled={!canGo || busy !== ""} onClick={doPlan}><Wand2 size={14} /> {t("Plan", "خطّط")}</button>
          <button className="btn btn--primary" disabled={!canGo || busy !== ""} onClick={doRun}><Play size={14} /> {busy === "run" ? t("Working…", "جارٍ العمل…") : t("Run", "نفّذ")}</button>
        </div>
      </div>

      {(plan || outcome) && (
        <div className="content-card run-result" style={{ padding: "16px 18px", display: "flex", flexDirection: "column", gap: 8 }}>
          {[...(outcome?.understood || plan?.understood || [])].map((u) => <span key={u} className="pill-badge pill-badge--accent">{u}</span>)}
          {[...(outcome?.notes || plan?.notes || [])].map((n) => <p key={n} className="inspector-body" style={{ margin: 0 }}>{n}</p>)}
          {plan?.job && <div className="code-block" style={{ fontSize: 11 }}>{plan.job.steps.map((s) => s.workflow).join(" → ")} · {plan.job.style}</div>}
          {outcome && !outcome.ok && errText(outcome.error) && <div className="error-banner"><AlertTriangle size={14} /> {errText(outcome.error)}</div>}
          {outcome?.result && (
            <>
              <div className="code-block" dir="ltr">{outcome.result.output}</div>
              {outcome.result.checks.map((c) => (
                <span key={c.id} className={`pill-badge ${c.ok ? "pill-badge--accent" : ""}`}>{c.ok ? <CheckCircle2 size={11} /> : <AlertTriangle size={11} />} {c.id}: {c.detail}</span>
              ))}
              {outcome.result.warnings.map((w) => <p key={w} className="inspector-body" style={{ margin: 0 }}>{w}</p>)}
            </>
          )}
        </div>
      )}

      {status && status.outputs.length > 0 && (
        <div className="content-card" style={{ padding: "16px 18px" }}>
          <strong style={{ fontSize: 13 }}>{t("Recent results", "آخر النتائج")}</strong>
          {status.outputs.slice(0, 8).map((o) => <div key={o.path} className="inspector-body" dir="ltr" style={{ fontFamily: "var(--font-mono)", fontSize: 11 }}>{o.name}</div>)}
        </div>
      )}
    </div>
  );
}
