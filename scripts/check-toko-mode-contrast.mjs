import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../apps/web/src/styles.css", import.meta.url), "utf8");
const blocks = [
  { name: "light", selector: ":root", pairs: [
    ["ink on paper", "--ink", "--paper"],
    ["muted on canvas", "--muted", "--canvas"],
    ["white on emerald CTA", "#ffffff", "--cta-accent"],
    ["active label on brand tint", "--soft-active-fg", "--soft-active-bg"],
    ["ink on lime", "#20211f", "--lime"],
    ["white on blue", "#fffdf6", "--blue"],
    ["success on success surface", "--green", "--green-pale"],
    ["warning on warning surface", "--amber", "--amber-pale"],
    ["danger on danger surface", "--red", "--red-pale"],
  ]},
  { name: "emerald", selector: '[data-theme="emerald"]', pairs: [
    ["ink on paper", "--ink", "--paper"],
    ["muted on canvas", "--muted", "--canvas"],
    ["muted on pastel-1", "--muted", "--pastel-1"],
    ["muted on pastel-2", "--muted", "--pastel-2"],
    ["muted on pastel-3", "--muted", "--pastel-3"],
    ["muted on pastel-4", "--muted", "--pastel-4"],
    ["CTA fg on CTA accent", "--cta-fg", "--cta-accent"],
    ["brand tint text on brand tint", "--brand-tint-text", "--brand-tint"],
    ["hero fg on hero base", "--hero-fg", "--hero-base"],
    ["hero sub on hero base", "--hero-sub", "--hero-base"],
    ["hero metal on hero base", "--hero-metal", "--hero-base"],
    ["hero cta fg on hero cta bg", "--hero-cta-fg", "--hero-cta-bg"],
    ["success on success surface", "--green", "--green-pale"],
    ["warning on warning surface", "--amber", "--amber-pale"],
    ["danger on danger surface", "--red", "--red-pale"],
  ]},
  { name: "gold", selector: '[data-theme="gold"]', pairs: [
    ["ink on paper", "--ink", "--paper"],
    ["muted on canvas", "--muted", "--canvas"],
    ["muted on pastel-1", "--muted", "--pastel-1"],
    ["muted on pastel-2", "--muted", "--pastel-2"],
    ["muted on pastel-3", "--muted", "--pastel-3"],
    ["muted on pastel-4", "--muted", "--pastel-4"],
    ["CTA fg on CTA accent", "--cta-fg", "--cta-accent"],
    ["brand tint text on brand tint", "--brand-tint-text", "--brand-tint"],
    ["hero fg on gold hero", "--hero-fg", "--hero-base"],
    ["hero sub on gold hero", "--hero-sub", "--hero-base"],
    ["hero metal on gold hero", "--hero-metal", "--hero-base"],
    ["hero cta fg on gold hero cta", "--hero-cta-fg", "--hero-cta-bg"],
    ["success on success surface", "--green", "--green-pale"],
    ["warning on warning surface", "--amber", "--amber-pale"],
    ["danger on danger surface", "--red", "--red-pale"],
  ]},
  { name: "amethyst", selector: '[data-theme="amethyst"]', pairs: [
    ["ink on paper", "--ink", "--paper"],
    ["muted on canvas", "--muted", "--canvas"],
    ["muted on pastel-1", "--muted", "--pastel-1"],
    ["muted on pastel-2", "--muted", "--pastel-2"],
    ["muted on pastel-3", "--muted", "--pastel-3"],
    ["muted on pastel-4", "--muted", "--pastel-4"],
    ["CTA fg on CTA accent", "--cta-fg", "--cta-accent"],
    ["brand tint text on brand tint", "--brand-tint-text", "--brand-tint"],
    ["hero fg on amethyst hero", "--hero-fg", "--hero-base"],
    ["hero sub on amethyst hero", "--hero-sub", "--hero-base"],
    ["hero metal on amethyst hero", "--hero-metal", "--hero-base"],
    ["hero cta fg on amethyst hero cta", "--hero-cta-fg", "--hero-cta-bg"],
    ["success on success surface", "--green", "--green-pale"],
    ["warning on warning surface", "--amber", "--amber-pale"],
    ["danger on danger surface", "--red", "--red-pale"],
  ]},
  { name: "obsidian", selector: '[data-theme="obsidian"]', pairs: [
    ["ink on paper", "--ink", "--paper"],
    ["muted on canvas", "--muted", "--canvas"],
    ["muted on pastel-1", "--muted", "--pastel-1"],
    ["muted on pastel-2", "--muted", "--pastel-2"],
    ["muted on pastel-3", "--muted", "--pastel-3"],
    ["muted on pastel-4", "--muted", "--pastel-4"],
    ["CTA fg on CTA accent", "--cta-fg", "--cta-accent"],
    ["brand tint text on brand tint", "--brand-tint-text", "--brand-tint"],
    ["hero fg on obsidian hero", "--hero-fg", "--hero-base"],
    ["hero sub on obsidian hero", "--hero-sub", "--hero-base"],
    ["hero metal on obsidian hero", "--hero-metal", "--hero-base"],
    ["hero cta fg on obsidian hero cta", "--hero-cta-fg", "--hero-cta-bg"],
    ["success on success surface", "--green", "--green-pale"],
    ["warning on warning surface", "--amber", "--amber-pale"],
    ["danger on danger surface", "--red", "--red-pale"],
  ]},
  { name: "dark", selector: '[data-theme="dark"]', pairs: [
    ["ink on paper", "--ink", "--paper"],
    ["muted on canvas", "--muted", "--canvas"],
    ["muted on pastel-1", "--muted", "--pastel-1"],
    ["muted on pastel-2", "--muted", "--pastel-2"],
    ["muted on pastel-3", "--muted", "--pastel-3"],
    ["muted on pastel-4", "--muted", "--pastel-4"],
    ["CTA fg on CTA accent", "--cta-fg", "--cta-accent"],
    ["active label on brand tint", "--soft-active-fg", "--soft-active-bg"],
    ["fixed ink on lime", "#20211f", "--lime"],
    ["white on blue", "#fffdf6", "--blue"],
    ["hero fg on dark hero", "--hero-fg", "--hero-base"],
    ["hero sub on dark hero", "--hero-sub", "--hero-base"],
    ["hero metal on dark hero", "--hero-metal", "--hero-base"],
    ["hero cta fg on dark hero cta", "--hero-cta-fg", "--hero-cta-bg"],
    ["success on success surface", "--green", "--green-pale"],
    ["warning on warning surface", "--amber", "--amber-pale"],
    ["danger on danger surface", "--red", "--red-pale"],
  ]},
];

function readBlock(selector) {
  const start = css.indexOf(selector);
  if (start < 0) throw new Error(`Missing theme selector: ${selector}`);
  const open = css.indexOf("{", start);
  const close = css.indexOf("}", open);
  return css.slice(open + 1, close);
}
function token(block, name) {
  const match = block.match(new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*:\\s*(#[0-9a-fA-F]{6})"));
  if (!match) throw new Error(`Missing token ${name}`);
  return match[1];
}
function luminance(hex) {
  const channels = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const linear = channels.map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}
function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

let failed = false;
for (const theme of blocks) {
  const block = readBlock(theme.selector);
  for (const [label, foreground, background] of theme.pairs) {
    const fg = foreground.startsWith("#") ? foreground : token(block, foreground);
    const bg = background.startsWith("#") ? background : token(block, background);
    const ratio = contrast(fg, bg);
    const ok = ratio >= 4.5;
    process.stdout.write(`${ok ? "PASS" : "FAIL"} ${theme.name}: ${label} — ${ratio.toFixed(2)}:1\n`);
    if (!ok) failed = true;
  }
}
if (failed) process.exitCode = 1;
