// Clicks every visible button/link per page and reports the ones with no visible effect. Usage: BASE=http://127.0.0.1:4189 [LEGACY=1] node scripts/dead-buttons.mjs
import { chromium } from "playwright";
const base = process.env.BASE || "http://127.0.0.1:4189", legacy = !!process.env.LEGACY;
const routes = ["home", "projects", "docs", "insights", "chats", "plans", "project/d-web/summary", "project/d-web/backlog", "project/d-web/sprint", "project/d-web/board", "project/d-web/development"];
const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const dead = new Set();
for (const route of routes) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  page.on("dialog", (d) => d.dismiss());
  await page.goto(`${base}/?demo=1#${legacy ? "home" : "/home"}`); await page.waitForTimeout(700);
  const open = async () => { await page.evaluate((h) => { location.hash = h; }, (legacy ? "" : "/") + route); await page.waitForTimeout(700); };
  await open();
  const count = await page.locator("button:visible, a[href]:visible, [data-action]:visible").count();
  const started = Date.now();
  for (let i = 0; i < Math.min(count, 120) && Date.now() - started < 70000; i++) {
    const el = page.locator("button:visible, a[href]:visible, [data-action]:visible").nth(i);
    const label = await el.evaluate((e) => `${e.tagName.toLowerCase()}${e.id ? "#" + e.id : ""}[${e.dataset.action || e.getAttribute("href") || ""}] "${(e.getAttribute("aria-label") || e.textContent || "").trim().slice(0, 30)}"`).catch(() => null);
    if (!label || /theme|sidebar-toggle|download|mailto:|https?:|legal\//.test(label)) continue;
    const before = await page.evaluate(() => JSON.stringify([location.hash, document.body.innerHTML.length, document.querySelector("dialog[open]") ? 1 : 0, document.querySelectorAll("[popover]:popover-open").length, document.documentElement.className, document.body.className, document.querySelector("#toast")?.textContent || ""]));
    try { await el.click({ timeout: 1500, force: false }); } catch { continue; }
    await page.waitForTimeout(250);
    const after = await page.evaluate(() => JSON.stringify([location.hash, document.body.innerHTML.length, document.querySelector("dialog[open]") ? 1 : 0, document.querySelectorAll("[popover]:popover-open").length, document.documentElement.className, document.body.className, document.querySelector("#toast")?.textContent || ""]));
    if (before === after) { const line = `${route.split("/")[0]}${route.includes("/") ? "/" + route.split("/")[2] : ""}  ${label}`; if (!dead.has(line)) console.log("DEAD", line); dead.add(line); }
    else if (!(await page.evaluate((h) => location.hash === h || true, ""))) {}
    await open(); // reset state after each click
  }
  console.log("done", route); await page.context().close();
}
await browser.close(); console.log([...dead].join("\n"));
