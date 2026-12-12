import { chromium } from "playwright";
import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { initial } from "../dist/store.js";
import { guestWorkspace } from "../dist/features/plans.js";

const base = process.env.AUDIT_URL || "http://127.0.0.1:4173";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
});
const axe = await readFile("node_modules/axe-core/axe.min.js", "utf8");
const results = [], errors = [];

/** Audits the active pricing state after finite animations settle. @param {import('playwright').Page} page Isolated test page. @param {string} name State identity. @returns {Promise<void>} Recorded accessibility and overflow results. */
async function scan(page, name) {
  await page.evaluate(axe);
  const violations = await page.evaluate(async () => {
    const report = await axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] } });
    return report.violations.map(item => ({ id: item.id, nodes: item.nodes.map(node => ({target:node.target,summary:node.failureSummary})) }));
  });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  results.push({ name, violations, overflow });
}

try {
  for (const theme of ["light", "dark"]) for (const width of [320, 900, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 }, reducedMotion: "reduce" });
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(seed => localStorage.setItem("bulletin.workspace.v1", JSON.stringify(seed)), {...guestWorkspace(initial), theme});
    await page.goto(`${base}/#plans`);
    await page.locator(".nox-pricing").waitFor();
    assert.equal(await page.locator("[data-plan-card]").count(), 4);
    assert((await page.getByRole("link",{name:"Contact Enterprise",exact:true}).getAttribute("href")).startsWith("mailto:info@noxstdio.com?"));
    assert.equal(await page.locator('[data-plan-card="guest"]').count(), 0);
    const comparison=page.getByRole("region", {name:"Plan feature comparison"});
    assert.equal(await comparison.getByRole("columnheader").count(),5);
    assert.deepEqual(await comparison.getByRole("row", {name:/^Projects /}).getByRole("cell").allTextContents(),["Included: 3","Included: 10","Included: Unlimited","Included: Unlimited"]);
    assert.equal(await comparison.locator("tbody tr").count(),10);
    for (const cycle of ["monthly", "annual"]) {
      const cycleButton = page.locator(`.plan-cycle [data-plan-cycle="${cycle}"]`);
      await cycleButton.focus();
      await page.keyboard.press("Space");
      assert.equal(await cycleButton.getAttribute("aria-pressed"), "true");
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), theme);
      assert(await cycleButton.evaluate(button => button === document.activeElement));
      const premium = page.locator('[data-plan-card="premium"]');
      const business = page.locator('[data-plan-card="business"]');
      assert.equal(await premium.locator(".plan-price strong").innerText(),cycle === "annual" ? "$104.99" : "$9.99");
      assert.equal(await business.locator(".plan-price strong").innerText(),cycle === "annual" ? "$274.99" : "$24.99");
      assert.equal(await premium.locator(".plan-price > span").innerText(),cycle === "annual" ? "/ year" : "/ month");
      if(cycle === "annual") {
        assert((await premium.locator(".plan-price-detail").innerText()).includes("$8.75/month equivalent"));
        assert((await business.locator(".plan-price-detail").innerText()).includes("$22.92/person/month equivalent"));
      }
      assert.equal(await premium.getByText("Best for most teams",{exact:true}).count(),1);
      assert.equal(await page.locator(".plan-offer-copy").count(),0);
      const solo=page.locator('[data-plan-card="solo"]');
      assert.equal(await solo.locator(".plan-price strong").innerText(),cycle==="annual"?"$299.99":"$29.99");
      if(cycle==="annual")assert((await solo.innerText()).includes("Then $325.99/year"));
      if(width>760) {
        const rows=await page.locator("[data-plan-card]").evaluateAll(cards=>{
          const groups=new Map();
          for(const card of cards){const y=Math.round(card.getBoundingClientRect().top),values=["header p",".plan-price strong",".plan-price-detail",".plan-savings-line",".plan-review-button",".plan-feature-heading"].map(selector=>card.querySelector(selector).getBoundingClientRect().top);groups.set(y,[...(groups.get(y)||[]),values]);}
          return [...groups.values()];
        });
        for(const row of rows)for(let i=0;i<row[0].length;i++)assert(Math.max(...row.map(v=>v[i]))-Math.min(...row.map(v=>v[i]))<1,"Card content must align across each row");
      }
      await scan(page, `${theme}/${width}/${cycle}`);
      if (width === 1440) await page.screenshot({ path: `audits/pricing-${cycle}-${theme}.png`, fullPage: true });
    }
    for (const [plan, total] of [["premium", "$104.99"], ["business", "$549.98"], ["solo", "$299.99"]]) {
      await page.locator(`[data-plan-review="${plan}"]`).click();
      const review = page.locator(".payment-review");
      await review.waitFor();
      assert((await review.innerText()).includes(total));
      assert((await review.innerText()).includes("Annual saving"));
      assert(await review.getByRole("button", { name: "Paid plans coming soon" }).isDisabled());
      if(plan==="business") {
        const count=page.getByRole("spinbutton",{name:"Seat count"});
        assert.equal(await count.inputValue(),"2");
        await count.fill("11");
        assert.equal(await page.locator(".payment-review-total strong").innerText(),"$2722.40");
        assert((await page.locator(".payment-price-breakdown").innerText()).includes("Team discount (10%"));
        assert(await count.evaluate(field=>field===document.activeElement));
        await count.fill("1");assert.equal(await count.getAttribute("aria-invalid"),"true");
        assert.equal(await page.locator(".payment-review-total strong").innerText(),"—");
        await count.fill("100");assert.equal(await count.getAttribute("aria-invalid"),"true");
        await count.fill("99");assert.equal(await count.getAttribute("aria-invalid"),null);
        assert.equal(await page.locator(".payment-review-total strong").innerText(),"$24501.61");
        await scan(page,`${theme}/${width}/business-maximum-seats`);
        await count.fill("2");
        await page.getByRole("button",{name:"Add one seat",exact:true}).click();
        assert((await page.locator(".payment-review-total strong").innerText()).includes("$824.97"));
        await page.getByRole("button",{name:"Remove one seat",exact:true}).click();
        assert.equal(await page.locator(".payment-review-total strong").innerText(),"$549.98");
      }
      await scan(page, `${theme}/${width}/${plan}-annual-review`);
      await page.keyboard.press("Escape");
    }
    await page.close();
  }
  await writeFile("audits/pricing-refresh-check.json", JSON.stringify({ results, errors }, null, 2));
  assert.deepEqual(errors, []);
  assert.deepEqual(results.filter(result => result.overflow || result.violations.length), []);
  console.log(`PASS ${results.length} pricing/review states: fixed offers, exact invoices, keyboard switching, responsive layouts and automated WCAG checks.`);
} finally {
  await browser.close();
}
