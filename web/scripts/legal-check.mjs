import { chromium } from "playwright";
import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { POLICIES } from "../dist/features/legal/policies.js";
import { initial } from "../dist/store.js";
import { guestWorkspace } from "../dist/features/plans.js";

const base = process.env.AUDIT_URL || "http://127.0.0.1:4173";
const axe = await readFile("node_modules/axe-core/axe.min.js", "utf8");
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const results = [], errors = [];

/** Records WCAG findings and unintended document overflow for one visible state. @param {import('playwright').Page} page Current page. @param {string} name State identifier. @returns {Promise<void>} Saved audit state. */
async function scan(page, name) {
  await page.evaluate(axe);
  const violations = await page.evaluate(async () => {
    const result = await axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] } });
    return result.violations.map(item => ({ id: item.id, nodes: item.nodes.map(node => ({ target: node.target, summary: node.failureSummary })) }));
  });
  results.push({ name, violations, overflow: await page.evaluate(() => document.documentElement.scrollWidth > innerWidth) });
}

try {
  for (const theme of ["light", "dark"]) for (const width of [320, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 1000 }, colorScheme: theme, reducedMotion: "reduce" });
    if (theme === "dark") await context.addInitScript(() => { if (!localStorage.getItem("nox.theme.v1")) localStorage.setItem("nox.theme.v1", "dark"); });
    const page = await context.newPage();
    page.on("pageerror", error => errors.push(error.message));
    for (const id of ["index", ...POLICIES.map(policy => policy.id)]) {
      const response = await page.goto(`${base}/legal/${id}.html`);
      assert.equal(response.status(), 200);
      await page.locator("main h1").waitFor();
      assert((await page.locator("body").innerText()).includes("The NOX Projects"));
      await page.locator("#legal-theme-toggle").waitFor({state:"visible"});
      assert.deepEqual(await page.locator("script[src]").evaluateAll(n=>n.map(x=>x.getAttribute("src"))), ["theme-init.js","../features/legal/legal-appearance.js"]);
      assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),theme);
      if(width===1440) assert.equal(await page.locator(".legal-sidebar").evaluate(node=>Math.round(node.getBoundingClientRect().height)),944);
      assert.equal(await page.locator("#legal-theme-toggle span").innerText(),theme==="dark"?"Light mode":"Dark mode");
      assert.equal(await page.locator("#legal-theme-toggle circle").count(),theme==="dark"?1:0);
      assert.equal(await page.locator('a[href="mailto:info@noxstdio.com"]').count() > 0, true);
      for (const href of await page.locator('a[href^="#"]').evaluateAll(nodes => nodes.map(node => node.getAttribute("href")))) {
        assert.equal(await page.locator(`[id="${href.slice(1)}"]`).count(), 1, `${id}: ${href}`);
      }
      await scan(page, `${theme}/${width}/legal/${id}`);
      if (id === "index" || id === "privacy") await page.screenshot({ path: `audits/legal-${id}-${theme}-${width}.png` });
    }
    await page.goto(`${base}/legal/index.html`);
    await page.locator("#legal-theme-toggle").click();
    const opposite=theme==="light"?"dark":"light";
    assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),opposite);
    await page.reload();
    await page.locator("#legal-theme-toggle").waitFor({state:"visible"});
    assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),opposite);
    await scan(page,`${theme}/${width}/explicit-${opposite}`);
    await page.goto(`${base}/legal/privacy.html`);
    await page.locator("#legal-theme-toggle").waitFor({state:"visible"});
    assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),opposite);
    await page.locator(".legal-contents summary").focus();await page.keyboard.press("Enter");
    assert(await page.locator(".legal-contents").evaluate(node=>node.open));
    await context.close();
  }
  const noJs = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const staticPage = await noJs.newPage();
  await staticPage.goto(`${base}/legal/privacy.html`);
  assert((await staticPage.locator("h1").innerText()).includes("Privacy Policy"));
  assert((await staticPage.locator("#google").innerText()).includes("drive.file"));
  await noJs.close();

  for (const theme of ["light", "dark"]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 900 }, reducedMotion: "reduce" });
    await page.addInitScript(seed => localStorage.setItem("bulletin.workspace.v1", JSON.stringify(seed)), { ...guestWorkspace(initial), theme });
    await page.goto(`${base}/#plans`);
    await page.locator("[data-faq-jump]").first().waitFor();
    await page.locator("[data-faq-jump]").last().click();
    assert.equal(new URL(page.url()).hash,"#plans");
    assert.equal(await page.locator('[data-faq-jump="faq-topic-3"]').getAttribute("aria-pressed"),"true");
    assert.equal(await page.locator(".plan-faq-group:visible").count(),1);
    await page.locator('[data-faq-jump="all"]').click();
    const questions = page.locator(".plan-faq-group details");
    assert.equal(await questions.count(), 16);
    for (const item of await questions.all()) {
      await item.locator("summary").focus();
      await page.keyboard.press("Enter");
      assert(await item.evaluate(element => element.open));
    }
    await scan(page, `${theme}/390/faq-open`);
    const links = await page.locator('.plan-policy-footer a[href^="/legal/"]').evaluateAll(nodes => nodes.map(node => node.href));
    for (const href of links) assert.equal((await page.request.get(href)).status(), 200);
    await page.close();
  }
  await writeFile("audits/legal-check.json", JSON.stringify({ results, errors }, null, 2));
  assert.deepEqual(errors, []);
  assert.deepEqual(results.filter(result => result.overflow || result.violations.length), []);
  console.log(`PASS ${results.length} legal/FAQ accessibility states, 16 keyboard-operated answers, valid policy links and JavaScript-free reading.`);
} finally { await browser.close(); }
