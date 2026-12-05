import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check, Globe, Play, Upload } from "lucide-react";
import type { Lang, McpClientTarget, MotionStyle } from "../types";
import { api } from "../api/client";
import { captureAppEvent, initializeClientTelemetry } from "../telemetry";
import { isAuthConfigured } from "../auth/AuthGate";
import { MOTION_STYLES, motionLabel } from "./motion";
import { COLOR_PRESETS, GOALS, PRE_STEPS, POST_STEPS, ROLES, SOURCES, brandPayload, canContinue, cleanAnswers, mergeSuggestion, normalizeHex, type Answers, type Draft, type Phase } from "./logic";
import claudeIcon from "./icons/claude.svg";
import claudeCodeIcon from "./icons/claude-code.svg";
import cursorIcon from "./icons/cursor.svg";
import windsurfIcon from "./icons/windsurf.svg";
import codexIcon from "./icons/codex.svg";
import vscodeIcon from "./icons/vscode.svg";
import xIcon from "./icons/x.svg";
import instagramIcon from "./icons/instagram.svg";
import tiktokIcon from "./icons/tiktok.svg";
import youtubeIcon from "./icons/youtube.svg";

const CLIENT_ICONS: Record<string, string> = { "claude-desktop": claudeIcon, "claude-code": claudeCodeIcon, cursor: cursorIcon, windsurf: windsurfIcon, codex: codexIcon, vscode: vscodeIcon };
const SOURCE_ICONS: Record<string, string> = { x: xIcon, instagram: instagramIcon, tiktok: tiktokIcon, youtube: youtubeIcon };
const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const LOGO_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,/i;
const COUNTRY_CODES = "SA AE KW QA BH OM JO LB EG IQ SY YE PS LY TN DZ MA SD SO DJ MR KM TR IR PK IN BD LK NP AF ID MY SG TH VN PH CN JP KR TW HK AU NZ US CA MX BR AR CL CO PE VE EC UY PY BO CR PA DO CU GT HN SV NI GB IE FR DE ES PT IT NL BE LU CH AT SE NO DK FI IS PL CZ SK HU RO BG GR HR RS SI UA RU BY LT LV EE GE AM AZ KZ UZ ZA NG KE ET GH TZ UG DZ SN CI CM".split(" ");

const TXT = {
  en: {
    step: "Step {n} of {total}", back: "Back", next: "Continue", skip: "Skip", lang: "العربية",
    welcome: "Welcome to MOTIF", welcomeText: "Turn a recording into a finished, branded video with the AI you already use. Everything starts on your computer.",
    video: "Product video", videoSoon: "Video coming soon", start: "Get started",
    goalsTitle: "What do you want from MOTIF?", goalsText: "Pick all that apply. You can skip this.",
    goals: { shorts: "Short videos for social", long: "Long videos and interviews", captions: "Captions and clean audio", brand: "A consistent brand look", agent: "Let my AI assistant edit for me" },
    roleTitle: "Who are you?", roleText: "This only helps us shape what we show you.",
    roles: { creator: "Creator", marketer: "Marketer", founder: "Founder", agency: "Agency or studio", student: "Student", other: "Something else" },
    countryTitle: "Where are you based?", countryText: "Optional.", countryPh: "Choose a country",
    brandTitle: "Your first Brand", brandText: "Only the name is required. Everything else you can change later.",
    name: "Brand name", tagline: "Tagline", website: "Website", fill: "Fill from website", filling: "Reading the website…",
    fillNote: "Only when you click. MOTIF reads the page on this computer and nothing is saved until you continue.",
    colors: "Colors", presets: "Palettes", custom: "Custom colors", logo: "Logo", upload: "Upload logo", logoNote: "PNG, JPG, WebP or GIF, up to 2 MB.", logoBad: "Logo must be PNG, JPG, WebP or GIF, up to 2 MB.",
    found: "Found on the website. Check it, then continue.", missing: "Not found: {list}. You can fill it in yourself.",
    nf: { name: "name", tagline: "tagline", logo: "logo", colors: "colors" },
    motionTitle: "How should your videos move?", motionText: "Pick a motion style. You can change it in the Brand any time.",
    sourceTitle: "How did you hear about us?", sourceText: "Optional.",
    sources: { x: "X", instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", friend: "A friend", search: "Search", other: "Somewhere else" },
    readyTitle: "Your Brand is ready", readyText: "This is what your assistant will use.", save: "Save Brand", saving: "Saving…",
    savedTitle: "Saved on this computer", savedText: "Your Brand stays on this computer. Next you sign in, then choose a plan.", savedTextLocal: "Your Brand stays on this computer.",
    assistantTitle: "Connect your assistant", assistantText: "Choose the AI app you already use. MOTIF adds itself to its settings. You can also do this later.",
    connect: "Connect", connecting: "Connecting…", later: "Later", done: "Finish", connected: "Connected", detected: "Detected",
    privacy: "Share anonymous usage and crash reports", off: "OFF", on: "ON", privacyNote: "On by default. You can turn it off here or later in Settings. Includes screen recordings of how the app is used, with all text and inputs hidden. Never sends files, paths, project names, transcripts, keys or your onboarding answers.",
    noEndorse: "Logos belong to their owners and only identify the product. They do not mean the owner endorses MOTIF.",
    noBrand: "Not set", saveFail: "Could not save the Brand.", connectFail: "Could not connect.", fillFail: "Could not read that website.",
  },
  ar: {
    step: "الخطوة {n} من {total}", back: "رجوع", next: "متابعة", skip: "تخطي", lang: "English",
    welcome: "مرحباً بك في MOTIF", welcomeText: "حوّل تسجيلك إلى فيديو جاهز بهويتك، بالذكاء الاصطناعي اللي تستخدمه. كل شي يبدأ على جهازك.",
    video: "فيديو تعريفي", videoSoon: "الفيديو قريباً", start: "ابدأ",
    goalsTitle: "وش تبغى من MOTIF؟", goalsText: "اختر كل ما ينطبق. تقدر تتخطى.",
    goals: { shorts: "فيديوهات قصيرة للسوشال", long: "فيديوهات طويلة ومقابلات", captions: "ترجمة وصوت نظيف", brand: "هوية بصرية ثابتة", agent: "خلّ مساعدي الذكي يمنتج عني" },
    roleTitle: "من أنت؟", roleText: "يساعدنا فقط نرتب لك اللي نعرضه.",
    roles: { creator: "صانع محتوى", marketer: "مسوّق", founder: "مؤسس", agency: "وكالة أو استوديو", student: "طالب", other: "شي ثاني" },
    countryTitle: "وين تسكن؟", countryText: "اختياري.", countryPh: "اختر دولة",
    brandTitle: "أول هوية لك", brandText: "الاسم فقط مطلوب. الباقي تقدر تغيّره بعدين.",
    name: "اسم الهوية", tagline: "الشعار النصي", website: "الموقع", fill: "عبّي من الموقع", filling: "جارٍ قراءة الموقع…",
    fillNote: "فقط لما تضغط. يقرأ MOTIF الصفحة على جهازك ولا يُحفظ شي قبل ما تتابع.",
    colors: "الألوان", presets: "لوحات جاهزة", custom: "ألوان مخصصة", logo: "الشعار", upload: "ارفع الشعار", logoNote: "PNG أو JPG أو WebP أو GIF حتى 2 ميقا.", logoBad: "الشعار لازم يكون PNG أو JPG أو WebP أو GIF حتى 2 ميقا.",
    found: "لقينا هذا في الموقع. راجعه ثم تابع.", missing: "ما لقينا: {list}. تقدر تعبيه بنفسك.",
    nf: { name: "الاسم", tagline: "الشعار النصي", logo: "الشعار", colors: "الألوان" },
    motionTitle: "كيف تبغى فيديوهاتك تتحرك؟", motionText: "اختر ستايل حركة. تقدر تغيّره من الهوية بأي وقت.",
    sourceTitle: "كيف سمعت عنا؟", sourceText: "اختياري.",
    sources: { x: "X", instagram: "إنستقرام", tiktok: "تيك توك", youtube: "يوتيوب", friend: "صديق", search: "بحث", other: "مكان ثاني" },
    readyTitle: "هويتك جاهزة", readyText: "هذا اللي بيستخدمه مساعدك.", save: "احفظ الهوية", saving: "جارٍ الحفظ…",
    savedTitle: "انحفظت على جهازك", savedText: "هويتك تبقى على جهازك. بعدها تسجّل الدخول ثم تختار باقة.", savedTextLocal: "هويتك تبقى على جهازك.",
    assistantTitle: "اربط مساعدك", assistantText: "اختر تطبيق الذكاء الاصطناعي اللي تستخدمه. يضيف MOTIF نفسه لإعداداته. تقدر تسوي هذا بعدين.",
    connect: "ربط", connecting: "جارٍ الربط…", later: "لاحقاً", done: "إنهاء", connected: "متصل", detected: "مكتشف",
    privacy: "مشاركة بيانات استخدام وأعطال مجهولة", off: "متوقفة", on: "مفعّلة", privacyNote: "مفعّلة افتراضياً، وتقدر توقفها من هنا أو لاحقاً من الإعدادات. تشمل تسجيلات شاشة لطريقة استخدام التطبيق مع إخفاء كل النصوص والمدخلات. لا تُرسل ملفات ولا مسارات ولا أسماء مشاريع ولا نصوص ولا مفاتيح ولا إجاباتك هنا.",
    noEndorse: "الشعارات ملك أصحابها وتعرّف بالمنتج فقط. لا تعني أن صاحبها يدعم MOTIF.",
    noBrand: "غير محدد", saveFail: "تعذر حفظ الهوية.", connectFail: "تعذر الربط.", fillFail: "تعذر قراءة الموقع.",
  },
} as const;
type Txt = (typeof TXT)["en"] | (typeof TXT)["ar"];

/** Turn an SVG data URL into a PNG data URL in the page. The SVG is drawn as an image, so none of its scripts run. */
async function svgToPng(dataUrl: string): Promise<string> {
  const img = new Image();
  await new Promise<void>((resolve, reject) => { img.onload = () => resolve(); img.onerror = () => reject(new Error("svg")); img.src = dataUrl; });
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  const ratio = Math.min(size / (img.naturalWidth || size), size / (img.naturalHeight || size));
  const w = (img.naturalWidth || size) * ratio, h = (img.naturalHeight || size) * ratio;
  ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
  return canvas.toDataURL("image/png");
}

function BrandPreview({ draft, logo, t }: { draft: Draft; logo: string; t: Txt }) {
  const c = draft.colors.length ? draft.colors : COLOR_PRESETS[0];
  return (
    <div className="ob-preview" style={{ background: c[1] || "#171717", color: c[2] || "#fff", borderColor: c[0] }}>
      <div className="ob-preview-top" style={{ background: c[0] }}>
        {logo ? <img src={logo} alt="" /> : <span className="ob-preview-dot" />}
        <strong style={{ color: c[1] || "#111" }}>{draft.name || "—"}</strong>
      </div>
      <p>{draft.tagline || ""}</p>
      <div className="ob-swatches">{c.map((hex, i) => <i key={i} style={{ background: hex }} />)}</div>
      <small>{draft.motionStyle ? motionLabel(t === TXT.ar ? "ar" : "en", draft.motionStyle as MotionStyle).name : t.noBrand}</small>
    </div>
  );
}

interface Props { phase: Phase; initialStep: number; initialLang: Lang; onPhaseDone: () => void; onToast?: (m: string) => void; }

export function OnboardingFlow({ phase, initialStep, initialLang, onPhaseDone, onToast }: Props) {
  const [lang, setLang] = useState<Lang>(initialLang);
  const t: Txt = TXT[lang];
  const steps = phase === "pre" ? PRE_STEPS : POST_STEPS;
  const [step, setStep] = useState(Math.min(initialStep, steps.length - 1));
  const [answers, setAnswers] = useState<Answers>({});
  const [loaded, setLoaded] = useState(false);
  const [logo, setLogo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hint, setHint] = useState("");
  const [clients, setClients] = useState<McpClientTarget[]>([]);
  const [agent, setAgent] = useState("");
  const [telemetry, setTelemetry] = useState(false);
  const authNext = isAuthConfigured;
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.getPrefs().then((p) => {
      setAnswers(cleanAnswers(p.onboardingAnswers));
      setTelemetry(Boolean(p.telemetryEnabled));
      if (p.selectedAgent) setAgent(p.selectedAgent);
      const bid = cleanAnswers(p.onboardingAnswers).brandId;
      const saved = bid ? p.brands?.find((b) => b.id === bid) : undefined;
      if (saved?.logo) setLogo(saved.logo);
    }).catch(() => {}).finally(() => setLoaded(true));
  }, []);
  useEffect(() => {
    if (phase !== "post") return;
    api.getMcpStatus().then((m) => setClients(m.clients || [])).catch(() => {});
  }, [phase]);

  const name = steps[step] as string;
  useEffect(() => { captureAppEvent("onboarding_step_viewed", { step: name, stepNumber: step + 1, phase, language: lang }); }, [name, step, phase, lang]);
  const persist = useCallback((next: Answers, nextStep: number) => {
    api.putPrefs({ onboardingPhase: phase, onboardingStep: nextStep, onboardingAnswers: next }).catch(() => {});
  }, [phase]);
  const update = (patch: Partial<Answers>) => { const next = { ...answers, ...patch }; setAnswers(next); persist(next, step); };
  const draft: Draft = answers.draft || { name: "", tagline: "", colors: COLOR_PRESETS[0], motionStyle: "", website: "" };
  const setDraft = (patch: Partial<Draft>) => update({ draft: { ...draft, ...patch } });
  const go = (to: number) => { setError(""); setHint(""); setStep(to); persist(answers, to); };
  const toggleLang = () => {
    const next: Lang = lang === "ar" ? "en" : "ar";
    setLang(next);
    try { localStorage.setItem("motif.lang", next); } catch { /* ignore */ }
    document.documentElement.lang = next; document.documentElement.dir = next === "ar" ? "rtl" : "ltr";
    api.putPrefs({ lang: next }).catch(() => {});
  };
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = lang === "ar" ? "rtl" : "ltr"; }, [lang]);

  const pickLogo = (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_LOGO_BYTES) { setError(t.logoBad); return; }
    const reader = new FileReader();
    reader.onload = () => { const r = String(reader.result || ""); if (LOGO_RE.test(r)) { setLogo(r); setError(""); } else setError(t.logoBad); };
    reader.readAsDataURL(file);
  };
  const autofill = async () => {
    setBusy(true); setError(""); setHint("");
    try {
      const r = await api.autofillBrand(draft.website);
      setDraft(mergeSuggestion(draft, r, COLOR_PRESETS[0]) as Draft);
      let pic = r.logo;
      if (pic && r.needsPng) { try { pic = await svgToPng(pic); } catch { pic = ""; r.notFound.push("logo"); } }
      if (pic && LOGO_RE.test(pic) && !logo) setLogo(pic);
      const list = [...new Set(r.notFound)].map((k) => t.nf[k as keyof typeof t.nf] || k).join(", ");
      setHint(list ? t.missing.replace("{list}", list) : t.found);
    } catch (err) { setError(err instanceof Error && err.message ? err.message : t.fillFail); }
    finally { setBusy(false); }
  };
  const saveBrand = async () => {
    setBusy(true); setError("");
    try {
      const payload = brandPayload(draft, logo);
      if (!answers.brandId) {
        const res = await api.createBrand(payload);
        const next = { ...answers, brandId: res.brand.id };
        setAnswers(next);
        api.putPrefs({ onboardingPhase: "pre", onboardingStep: step + 1, onboardingAnswers: next }).catch(() => {});
      }
      setStep(step + 1);
    } catch (err) { setError(err instanceof Error && err.message ? err.message : t.saveFail); }
    finally { setBusy(false); }
  };
  const finishPre = async () => {
    await api.putPrefs({ onboardingPhase: "post", onboardingStep: 0 }).catch(() => {});
    onPhaseDone();
  };
  const connect = async () => {
    if (!agent) return;
    setBusy(true); setError("");
    try {
      await api.putPrefs({ selectedAgent: agent });
      const r = await api.installMcpClient(agent);
      onToast?.(`MOTIF → ${r.label}`);
      await finishPost(true);
    } catch (err) { setError(err instanceof Error && err.message ? err.message : t.connectFail); setBusy(false); }
  };
  const finishPost = async (connected: boolean) => {
    await api.putPrefs({ onboardingCompleted: true, onboardingPhase: "post", onboardingStep: 0 }).catch(() => {});
    captureAppEvent(connected ? "onboarding_completed" : "onboarding_skipped", { agentSelected: connected });
    onPhaseDone();
  };
  const toggleTelemetry = (enabled: boolean) => {
    setTelemetry(enabled);
    api.putPrefs({ telemetryEnabled: enabled }).then(() => initializeClientTelemetry(enabled)).catch(() => {});
  };

  const countries = useMemo(() => {
    let dn: Intl.DisplayNames | null = null;
    try { dn = new Intl.DisplayNames([lang], { type: "region" }); } catch { /* fallback to codes */ }
    return [...new Set(COUNTRY_CODES)].map((code) => ({ code, label: dn?.of(code) || code })).sort((a, b) => a.label.localeCompare(b.label, lang));
  }, [lang]);

  const total = steps.length;
  const progress = Math.round(((step + 1) / total) * 100);
  const nextDisabled = busy || !canContinue(name as never, answers) || !loaded;
  const chip = (label: string, selected: boolean, onClick: () => void, icon?: string) => (
    <button type="button" key={label} className={`ob-choice${selected ? " is-selected" : ""}`} aria-pressed={selected} onClick={onClick}>
      {icon && <img className="ob-logo" src={icon} alt="" width={22} height={22} />}<span>{label}</span>{selected && <Check size={15} />}
    </button>
  );
  const body: Record<string, ReactNode> = {
    welcome: <>
      <h1>{t.welcome}</h1><p>{t.welcomeText}</p>
      <div className="ob-video" role="img" aria-label={t.video}><Play size={30} /><small>{t.videoSoon}</small></div>
    </>,
    goals: <><h1>{t.goalsTitle}</h1><p>{t.goalsText}</p><div className="ob-grid">{GOALS.map((g) => chip(t.goals[g], Boolean(answers.goals?.includes(g)), () => update({ goals: answers.goals?.includes(g) ? answers.goals.filter((x) => x !== g) : [...(answers.goals || []), g] })))}</div></>,
    role: <><h1>{t.roleTitle}</h1><p>{t.roleText}</p><div className="ob-grid">{ROLES.map((r) => chip(t.roles[r], answers.role === r, () => update({ role: r })))}</div></>,
    country: <><h1>{t.countryTitle}</h1><p>{t.countryText}</p>
      <select className="input ob-input" aria-label={t.countryTitle} value={answers.country || ""} onChange={(e) => update({ country: e.target.value || undefined })}>
        <option value="">{t.countryPh}</option>{countries.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
      </select></>,
    brand: <>
      <h1>{t.brandTitle}</h1><p>{t.brandText}</p>
      <div className="ob-brand">
        <div className="ob-form">
          <label className="ob-field"><span>{t.name} *</span><input className="input ob-input" value={draft.name} maxLength={120} onChange={(e) => setDraft({ name: e.target.value })} /></label>
          <label className="ob-field"><span>{t.tagline}</span><input className="input ob-input" value={draft.tagline} maxLength={160} onChange={(e) => setDraft({ tagline: e.target.value })} /></label>
          <label className="ob-field"><span>{t.website}</span>
            <span className="ob-row"><input className="input ob-input" dir="ltr" inputMode="url" placeholder="example.com" value={draft.website} onChange={(e) => setDraft({ website: e.target.value })} />
              <button type="button" className="btn" disabled={busy || !draft.website.trim()} onClick={autofill}><Globe size={14} />{busy ? t.filling : t.fill}</button></span>
            <small>{t.fillNote}</small></label>
          <div className="ob-field"><span>{t.presets}</span>
            <div className="ob-presets">{COLOR_PRESETS.map((p, i) => <button type="button" key={i} aria-label={`${t.presets} ${i + 1}`} className={p.join() === draft.colors.join() ? "is-selected" : ""} onClick={() => setDraft({ colors: p })}>{p.map((hex) => <i key={hex} style={{ background: hex }} />)}</button>)}</div></div>
          <div className="ob-field"><span>{t.custom}</span>
            <div className="ob-custom">{[0, 1, 2, 3].map((i) => { const val = draft.colors[i] || ""; return (
              <span key={i} className="ob-color"><input type="color" aria-label={`${t.colors} ${i + 1}`} value={normalizeHex(val) || "#000000"} onChange={(e) => { const c = [...draft.colors]; c[i] = e.target.value; setDraft({ colors: c.filter(Boolean) }); }} />
                <input className="input" dir="ltr" maxLength={7} placeholder="#rrggbb" value={val} onChange={(e) => { const c = [...draft.colors]; c[i] = e.target.value; setDraft({ colors: c.filter((x, j) => x !== "" || j < i) }); }} onBlur={() => setDraft({ colors: draft.colors.map(normalizeHex).filter(Boolean) })} /></span>); })}</div></div>
          <div className="ob-field"><span>{t.logo}</span>
            <span className="ob-row"><button type="button" className="btn" onClick={() => fileRef.current?.click()}><Upload size={14} />{t.upload}</button>{logo && <img className="ob-thumb" src={logo} alt="" />}</span>
            <input ref={fileRef} type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => { pickLogo(e.target.files?.[0]); e.target.value = ""; }} /><small>{t.logoNote}</small></div>
        </div>
        <BrandPreview draft={draft} logo={logo} t={t} />
      </div>
      {hint && <small role="status" className="ob-hint">{hint}</small>}
    </>,
    motion: <><h1>{t.motionTitle}</h1><p>{t.motionText}</p>
      <div className="ob-motion">{MOTION_STYLES.map((m) => { const l = motionLabel(lang, m); const sel = draft.motionStyle === m; return (
        <button type="button" key={m} className={`ob-motion-card ob-m-${m}${sel ? " is-selected" : ""}`} aria-pressed={sel} onClick={() => setDraft({ motionStyle: sel ? "" : m })}>
          <span className="ob-motion-stage"><i /><b /></span><strong>{l.name}</strong><small>{l.hint}</small></button>); })}</div></>,
    source: <><h1>{t.sourceTitle}</h1><p>{t.sourceText}</p><div className="ob-grid">{SOURCES.map((s) => chip(t.sources[s], answers.source === s, () => update({ source: s }), SOURCE_ICONS[s]))}</div><small>{t.noEndorse}</small></>,
    ready: <><h1>{t.readyTitle}</h1><p>{t.readyText}</p><BrandPreview draft={draft} logo={logo} t={t} /></>,
    saved: <><div className="ob-check"><Check size={30} /></div><h1>{t.savedTitle}</h1><p>{authNext ? t.savedText : t.savedTextLocal}</p></>,
    assistant: <><h1>{t.assistantTitle}</h1><p>{t.assistantText}</p>
      <div className="ob-grid">{clients.map((c) => chip(`${c.label}${c.configured ? ` · ${t.connected}` : c.installed ? ` · ${t.detected}` : ""}`, agent === c.id, () => setAgent(c.id), CLIENT_ICONS[c.id]))}</div>
      <label className="privacy-toggle"><span><strong>{t.privacy}: {telemetry ? t.on : t.off}</strong><small>{t.privacyNote}</small></span><input type="checkbox" checked={telemetry} onChange={(e) => toggleTelemetry(e.target.checked)} /></label>
      <small>{t.noEndorse}</small></>,
  };

  const primary = (() => {
    if (name === "welcome") return <button className="btn btn--primary ob-next" onClick={() => go(step + 1)}>{t.start}</button>;
    if (name === "ready") return <button className="btn btn--primary ob-next" disabled={busy} onClick={saveBrand}>{busy ? t.saving : t.save}</button>;
    if (name === "saved") return <button className="btn btn--primary ob-next" onClick={finishPre}>{t.next}</button>;
    if (name === "assistant") return <button className="btn btn--primary ob-next" disabled={!agent || busy} onClick={connect}>{busy ? t.connecting : t.connect}</button>;
    return <button className="btn btn--primary ob-next" disabled={nextDisabled} onClick={() => go(step + 1)}>{t.next}</button>;
  })();
  const optional = ["goals", "role", "country", "source", "motion"].includes(name);
  const BackIcon = lang === "ar" ? ArrowRight : ArrowLeft;

  return (
    <div className="ob-root" dir={lang === "ar" ? "rtl" : "ltr"} role="dialog" aria-modal="true" aria-label="MOTIF">
      <div className="ob-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><div style={{ width: `${progress}%` }} /></div>
      <header className="ob-top">
        {step > 0 && name !== "saved" ? <button className="btn btn--ghost" onClick={() => go(step - 1)}><BackIcon size={15} />{t.back}</button> : <span />}
        <small>MOTIF · {t.step.replace("{n}", String(step + 1)).replace("{total}", String(total))}</small>
        <button className="btn btn--ghost" onClick={toggleLang}>{t.lang}</button>
      </header>
      <main className="ob-main"><section className="ob-step" key={`${phase}-${name}`}>
        {body[name]}
        {error && <small role="alert" className="ob-error">{error}</small>}
        <div className="ob-actions">{primary}
          {optional && <button className="onboarding-skip" onClick={() => go(step + 1)}>{t.skip}</button>}
          {name === "assistant" && <button className="onboarding-skip" disabled={busy} onClick={() => finishPost(false)}>{t.later}</button>}
        </div>
      </section></main>
    </div>
  );
}
