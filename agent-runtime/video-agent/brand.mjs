// Turn a MOTIF Brand (name, colors, optional font) into the three colors the styles use.
const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
const best = (bg, options) => options.sort((a, b) => contrast(bg, b) - contrast(bg, a))[0];

/** roles: primary, accent, dark (bar color), text (readable on the bar). */
export function brandPalette(brand) {
  const colors = brand?.colors || [];
  const primary = colors[0] || "#1f2937";
  const accent = colors[1] || colors[0] || "#ffffff";
  const dark = "#0b0b0f";
  return { primary, accent, dark, text: "#ffffff", font: brand?.font || "", name: brand?.name || "" };
}

/** Pick a text color that stays readable on its box (or on video when there is no box). */
export function readableText(role, palette, boxRole, boxOpacity) {
  const wanted = palette[role] || palette.text;
  if (boxOpacity < 0.3) return wanted === palette.dark ? "#ffffff" : wanted; // over video: keep bright
  const box = palette[boxRole] || palette.dark;
  return contrast(box, wanted) >= 3 ? wanted : best(box, ["#ffffff", "#000000"]);
}
