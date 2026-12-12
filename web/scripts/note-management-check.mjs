import { chromium } from "playwright";
import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { initial } from "../dist/store.js";
const seed = {
  ...structuredClone(initial),
  projects: initial.projects
    .slice(0, 2)
    .map((project) => ({ ...project, owner: "You" })),
  tasks: [],
  sprints: [],
  notes: [
    {
      id: "management-note",
      project: "",
      author: "Writer",
      body: "Keep this passage",
      html: "<p><strong>Keep</strong> this passage</p>",
      comments: [
        {
          id: "comment",
          author: "Writer",
          body: "A passage comment",
          anchor: { start: 0, end: 4, quote: "Keep" },
          replies: [],
        },
      ],
    },
  ],
  messages: [],
  directs: [],
  starred: [{ kind: "note", id: "management-note" }],
  recent: [],
};
const browser = await chromium.launch({
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
  }),
  axe = await readFile("node_modules/axe-core/axe.min.js", "utf8"),
  scans = [],
  errors = [];
try {
  for (const width of [1440, 390])
    for (const theme of ["light", "dark"]) {
      const page = await browser.newPage({
        viewport: { width, height: 900 },
        reducedMotion: "reduce",
      });
      page.on("pageerror", (error) => errors.push(error.message));
      await page.addInitScript(
        ({ seed, theme }) => {
          if (!localStorage.getItem("bulletin.workspace.v1"))
            localStorage.setItem(
              "bulletin.workspace.v1",
              JSON.stringify({ ...seed, theme }),
            );
        },
        { seed, theme },
      );
      await page.goto("http://127.0.0.1:4173/#docs");
      /** Reads the actual saved local record. @returns {Promise<object>} Saved workspace. */
      const saved = () =>
        page.evaluate(() =>
          JSON.parse(localStorage.getItem("bulletin.workspace.v1")),
        );
      /** Scans a settled dialog without changing the user's browser. @param {string} name State label. @returns {Promise<void>} Scan completion. */
      async function scan(name) {
        await page.evaluate(axe);
        const result = await page.evaluate(() =>
          axe.run(document, {
            runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
          }),
        );
        scans.push({
          width,
          theme,
          name,
          violations: result.violations.map((item) => ({
            id: item.id,
            nodes: item.nodes.map((node) => node.target),
          })),
        });
        await writeFile(
          "audits/note-management-accessibility.json",
          JSON.stringify(scans, null, 2),
        );
        assert.deepEqual(
          result.violations.map((item) => item.id),
          [],
        );
      }
      await page.locator('[data-note-action="options"]').click();
      await scan("options");
      await page.locator('#modal [data-note-action="move"]').click();
      await scan("move");
      await page.locator("#note-destination").selectOption("p1");
      await page.locator('#note-move-form [type="submit"]').click();
      let state = await saved();
      assert.equal(state.notes.length, 1);
      assert.equal(state.notes[0].project, "p1");
      assert.equal(state.notes[0].html, seed.notes[0].html);
      assert.deepEqual(state.notes[0].comments, seed.notes[0].comments);
      await page.locator('#toast [data-action="undo"]').click();
      assert.equal((await saved()).notes[0].project, "");
      await page.locator('[data-action="open-note"]').click();
      await page.locator("#note-body").fill("Keep this passage today");
      await page
        .locator(".doc-menu summary")
        .filter({ hasText: /^File$/ })
        .click();
      await page.locator('[data-note-action="move"]').click();
      await page.locator("#note-destination").selectOption("p2");
      await page.locator('#note-move-form [type="submit"]').click();
      state = await saved();
      assert.equal(state.notes[0].body, "Keep this passage today");
      assert.equal(state.notes[0].project, "p2");
      assert.equal(state.notes[0].comments.length, 1);
      await page
        .locator(".doc-menu summary")
        .filter({ hasText: /^File$/ })
        .click();
      await page.locator('[data-note-action="delete"]').click();
      await scan("delete-confirmation");
      await page
        .getByRole("button", { name: "Keep document", exact: true })
        .click();
      assert.equal((await saved()).notes.length, 1);
      await page
        .locator(".doc-menu summary")
        .filter({ hasText: /^File$/ })
        .click();
      await page.locator('[data-note-action="delete"]').click();
      await page.locator('[data-note-action="confirm-delete"]').click();
      await page.waitForURL("**/#docs");
      assert.equal((await saved()).notes.length, 0);
      await page.locator('#toast [data-action="undo"]').click();
      state = await saved();
      assert.equal(state.notes.length, 1);
      assert.equal(state.notes[0].body, "Keep this passage today");
      assert.equal(state.notes[0].project, "p2");
      assert.equal(state.notes[0].comments.length, 1);
      await page.reload();
      assert.equal((await saved()).notes.length, 1);
      await page.goto("http://127.0.0.1:4173/#project/p2/docs");
      await page.locator('[data-note-action="options"]').waitFor();
      console.log(
        `PASS ${width}/${theme}: move, undo, unsaved editor flush, cancel delete, delete/restore, comments and reload`,
      );
      await page.close();
    }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
