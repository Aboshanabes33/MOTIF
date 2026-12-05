import type { Lang, MotionStyle } from "../types";

export const MOTION_STYLES: MotionStyle[] = ["calm", "fast", "cinematic", "playful"];

const LABELS: Record<MotionStyle, { en: [string, string]; ar: [string, string] }> = {
  calm: { en: ["Calm", "Slow, soft moves and long holds."], ar: ["هادئ", "حركات بطيئة وناعمة ولقطات طويلة."] },
  fast: { en: ["Fast", "Quick cuts and punchy beats."], ar: ["سريع", "قطعات سريعة وإيقاع حاد."] },
  cinematic: { en: ["Cinematic", "Wide, dramatic and filmic."], ar: ["سينمائي", "لقطات واسعة ودرامية."] },
  playful: { en: ["Playful", "Bouncy, bright and light."], ar: ["مرح", "حركات خفيفة وألوان مبهجة."] },
};

export function motionLabel(lang: Lang, style: MotionStyle): { name: string; hint: string } {
  const [name, hint] = LABELS[style][lang === "ar" ? "ar" : "en"];
  return { name, hint };
}
