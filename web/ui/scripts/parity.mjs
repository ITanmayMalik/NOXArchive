// Pixel-compares the new React app against the legacy site. Usage: node scripts/parity.mjs [route ...]
import { chromium } from "playwright";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import fs from "node:fs";
const LEGACY = process.env.LEGACY || "http://127.0.0.1:4173", NEXT = process.env.NEXT || "http://127.0.0.1:4180";
const OUT = process.env.OUT || "C:/Users/Tanma/AppData/Local/Temp/claude/s/282485033049/scratchpad/parity";
const routes = process.argv.slice(2).length ? process.argv.slice(2) : ["home", "projects", "docs", "insights", "chats", "plans", "project/d-web/summary", "project/d-web/backlog", "project/d-web/sprint", "project/d-web/development"];
const themes = ["light", "dark"], sizes = [[1280, 800], [390, 844]];
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const shot = async (base, route, theme, [w, h], legacy) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: "reduce" }), page = await ctx.newPage();
  await page.addInitScript((t) => localStorage.setItem("nox.theme.v1", t), theme);
  await page.goto(`${base}/?demo=1#${legacy ? "home" : "/home"}`); await page.waitForTimeout(900);
  await page.evaluate((h) => { location.hash = h; }, `${legacy ? "" : "/"}${route}`); await page.waitForTimeout(1000);
  const target = process.env.MAIN ? page.locator("#main") : page;
  const buf = await target.screenshot({ animations: "disabled", caret: "hide", ...(process.env.MAIN ? {} : { fullPage: false }) }); await ctx.close(); return PNG.sync.read(buf);
};
const rows = [];
for (const route of routes) for (const theme of themes) for (const size of sizes) {
  const [a, b] = [await shot(LEGACY, route, theme, size, true), await shot(NEXT, route, theme, size, false)];
  const width = Math.min(a.width, b.width), height = Math.min(a.height, b.height), diff = new PNG({ width, height });
  const crop = (p) => { const o = new PNG({ width, height }); PNG.bitblt(p, o, 0, 0, width, height, 0, 0); return o; };
  const [ca, cb] = [crop(a), crop(b)];
  let bad = pixelmatch(ca.data, cb.data, diff.data, width, height, { threshold: 0.1 });
  if (a.width !== b.width || a.height !== b.height) bad += Math.abs(a.width * a.height - b.width * b.height); // size mismatch counts as error
  const name = `${route.replaceAll("/", "_")}-${theme}-${size[0]}`;
  fs.writeFileSync(`${OUT}/${name}-legacy.png`, PNG.sync.write(a)); fs.writeFileSync(`${OUT}/${name}-next.png`, PNG.sync.write(b)); fs.writeFileSync(`${OUT}/${name}-diff.png`, PNG.sync.write(diff));
  rows.push(`${(100 * Math.min(bad / (a.width * a.height), 1)).toFixed(2).padStart(6)}%  ${name}  legacy ${a.width}x${a.height} next ${b.width}x${b.height}`);
}
await browser.close(); console.log(rows.join("\n"));
