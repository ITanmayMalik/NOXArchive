import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const browser = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ||
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
  }),
  axe = await readFile(
    new URL("../node_modules/axe-core/axe.min.js", import.meta.url),
    "utf8",
  ),
  errors = [],
  scans = [];
try {
  for (const theme of ["light", "dark"])
    for (const width of [320, 768, 1440]) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        reducedMotion: "reduce",
      });
      await context.addInitScript(
        (theme) =>
          localStorage.setItem(
            "bulletin.workspace.v1",
            JSON.stringify({
              version: 1,
              theme,
              projects: [],
              tasks: [],
              notes: [],
              messages: [],
              directs: [],
              sprints: [],
              profile: { displayName: "Guest" },
            }),
          ),
        theme,
      );
      const page = await context.newPage();
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(process.env.AUDIT_URL || "http://127.0.0.1:4173");
      await page.locator("#account-sync-status").click();
      for (const mode of ["login", "signup"]) {
        if (mode === "signup")
          await page.locator('.auth-tabs [data-cloud-action="signup"]').click();
        await page.evaluate(axe);
        const result = await page.evaluate(async () => {
          const findings = await axe.run(document, {
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
            },
          });
          return findings.violations.map((item) => ({
            id: item.id,
            nodes: item.nodes.map((node) => ({
              target: node.target,
              summary: node.failureSummary,
            })),
          }));
        });
        assert.deepEqual(
          result,
          [],
          JSON.stringify({ theme, width, mode, result }),
        );
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );
        scans.push({ theme, width, mode });
      }
      if (theme === "light" && width === 1440)
        await page.screenshot({
          path: new URL(
            "../audits/account-signup.png",
            import.meta.url,
          ).pathname.replace(/^\/(?=[A-Za-z]:)/, ""),
        });
      await page.keyboard.press("Escape");
      await context.close();
    }
  assert.deepEqual(errors, []);
  console.log(
    `PASS ${scans.length} account sign-in/signup AA and responsive states, no page errors`,
  );
} finally {
  await browser.close();
}
