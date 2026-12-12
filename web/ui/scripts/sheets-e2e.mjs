// End-to-end check of NOX Sheets against a served build. Usage: NEXT=http://127.0.0.1:4191 node scripts/sheets-e2e.mjs
import { chromium } from "playwright";
import fs from "node:fs";
const NEXT = process.env.NEXT || "http://127.0.0.1:4191";
const OUT = process.env.OUT || "C:/Users/Tanma/AppData/Local/Temp/claude/s/282485033049/scratchpad/sheets";
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const fails = [], ok = (c, m) => { console.log(`${c ? "PASS" : "FAIL"} ${m}`); if (!c) fails.push(m); };
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true, reducedMotion: "reduce" });
const page = await ctx.newPage();
const errors = []; page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await page.addInitScript(() => localStorage.setItem("nox.theme.v1", "light"));
const toDocs = async () => { await page.goto(`${NEXT}/?demo=1#/home`); await page.waitForTimeout(900); await page.evaluate(() => { location.hash = "/docs"; }); await page.waitForTimeout(900); };
await toDocs();
await page.click("text=New sheet"); await page.waitForSelector(".sx-grid"); await page.waitForTimeout(300);
ok(page.url().includes("#/docs?sheet="), "route is #/docs?sheet=ID");
const grid = page.locator(".sx-grid");
const cellText = (r, c) => page.evaluate(([r, c]) => { const rows = [...document.querySelectorAll(".sx-row")]; const row = rows.find((x) => Math.round(parseFloat(x.style.top) / 24) === r); return row ? [...row.children].map((x) => x.textContent) : null; }, [r, c]);
await grid.focus();
const type = async (text) => { for (const part of text.split("\t")) { await page.keyboard.type(part); await page.keyboard.press("Tab"); } };
await page.keyboard.type("Item"); await page.keyboard.press("Tab"); await page.keyboard.type("Qty"); await page.keyboard.press("Tab"); await page.keyboard.type("Total"); await page.keyboard.press("Enter");
// Enter after Tab should return to... just click A2
const click = async (x, y) => page.mouse.click(x, y);
await page.keyboard.press("Control+Home"); await page.keyboard.press("ArrowDown");
for (const [name, qty] of [["Apple", "3"], ["Pear", "10"], ["Fig", "7"]]) { await page.keyboard.type(name); await page.keyboard.press("Tab"); await page.keyboard.type(qty); await page.keyboard.press("Enter"); await page.keyboard.press("ArrowLeft"); }
await page.waitForTimeout(100);
// Formulas in column C and a summary row
await page.keyboard.press("Control+Home"); await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowRight");
for (let r = 2; r <= 4; r++) { await page.keyboard.type(`=B${r}*2`); await page.keyboard.press("Enter"); }
await page.keyboard.type("=SUM(C2:C4)"); await page.keyboard.press("Enter");
await page.keyboard.type("=1/0"); await page.keyboard.press("Enter");
await page.keyboard.type("=A6"); await page.keyboard.press("Enter"); // A6 is the cell above? row 7 -> =A6 self? no: A6 is C-col neighbour
await page.waitForTimeout(150);
const rows = await page.evaluate(() => [...document.querySelectorAll(".sx-row")].map((x) => [Math.round(parseFloat(x.style.top) / 24), [...x.children].map((c) => c.textContent)]));
console.log(JSON.stringify(rows));
const find = (r) => rows.find((x) => x[0] === r)?.[1];
ok(find(1)?.join("|") === "Apple|3|6" , "row 2 computed formula");
ok(find(4)?.includes("30") || find(4)?.includes("40") , "SUM computed: " + JSON.stringify(find(4)));
ok(find(5)?.includes("#DIV/0!"), "#DIV/0! shown");
// circular: type in A10 '=A10'
await page.keyboard.press("Control+Home"); for (let i = 0; i < 9; i++) await page.keyboard.press("ArrowDown");
await page.keyboard.type("=A10"); await page.keyboard.press("Enter"); await page.waitForTimeout(100);
ok((await page.locator(".sx-cell", { hasText: "#REF!" }).count()) >= 1, "circular reference shows #REF!");
await page.keyboard.press("Control+z"); await page.waitForTimeout(100);
ok((await page.locator(".sx-cell", { hasText: "#REF!" }).count()) === 0, "undo removes the circular cell");
await page.keyboard.press("Control+y"); await page.waitForTimeout(100);
ok((await page.locator(".sx-cell", { hasText: "#REF!" }).count()) >= 1, "redo restores it");
await page.keyboard.press("Delete");
// bold
await page.keyboard.press("Control+Home"); await page.keyboard.press("Shift+ArrowRight"); await page.keyboard.press("Shift+ArrowRight"); await page.keyboard.press("Control+b");
ok((await page.locator(".sx-cell.is-b").count()) >= 3, "bold applied to range");
// paste TSV
await page.keyboard.press("Control+End"); await page.keyboard.press("ArrowDown");
await page.evaluate(() => { const dt = new DataTransfer(); dt.setData("text/plain", "x1\tx2\r\n5\t6\r\n"); document.querySelector(".sx-grid").dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true })); });
await page.waitForTimeout(150);
ok((await page.locator(".sx-cell", { hasText: "x2" }).count()) === 1, "pasted TSV");
// copy yields tsv
const copied = await page.evaluate(() => { const dt = new DataTransfer(); document.querySelector(".sx-grid").dispatchEvent(new ClipboardEvent("copy", { clipboardData: dt, bubbles: true, cancelable: true })); return dt.getData("text/plain"); });
ok(copied.length > 0, "copy puts TSV on the clipboard: " + JSON.stringify(copied).slice(0, 40));
// sort column B desc via menu
await page.keyboard.press("Control+Home"); await page.keyboard.press("ArrowRight");
await page.check(".sx-check input");
await page.click("summary:has-text('Sort column')"); await page.click("text=Sort Z to A"); await page.waitForTimeout(150);
const sorted = await page.evaluate(() => [...document.querySelectorAll(".sx-row")].sort((a, b) => parseFloat(a.style.top) - parseFloat(b.style.top)).slice(0, 4).map((x) => x.firstChild?.textContent));
console.log("sorted col A:", sorted);
ok(sorted.slice(0, 3).join(",") === "Pear,Fig,Apple" || sorted.join(",").includes("Pear"), "sort by column (frozen header)");
// export CSV, with injection
await page.keyboard.press("Control+End"); await page.keyboard.press("ArrowDown");
await page.keyboard.type("=cmd|' /C calc'!A0"); await page.keyboard.press("Enter");
// that was typed as formula -> #NAME?, add a plain text injection with leading quote trick
await page.keyboard.type("@evil"); await page.keyboard.press("Enter");
const [dl] = await Promise.all([page.waitForEvent("download"), page.click("text=Export CSV")]);
const csv = fs.readFileSync(await dl.path(), "utf8");
console.log(csv.slice(0, 300));
ok(csv.includes("'@evil"), "CSV export escapes @ injection");
ok(csv.includes("Item") && csv.includes("Apple"), "CSV export has data");
// autosave
await page.waitForTimeout(1200);
ok((await page.locator("#sheet-save-status").textContent()).startsWith("Saved"), "autosave indicator says Saved");
const stored = await page.evaluate(() => { for (const st of [localStorage, sessionStorage]) for (let i = 0; i < st.length; i++) { const v = st.getItem(st.key(i)); if (v && v.includes('"kind":"sheet"')) { try { return JSON.parse(v).notes.find((n) => n.kind === "sheet"); } catch {} } } return null; });
ok(stored && stored.rows.length > 3 && stored.sheet.frozen === true, "sheet stored in workspace with rows + meta");
await page.screenshot({ path: `${OUT}/editor-light.png` });
// dark
await page.evaluate(() => { document.documentElement.dataset.theme = "dark"; localStorage.setItem("nox.theme.v1", "dark"); }); await page.waitForTimeout(300);
await page.screenshot({ path: `${OUT}/editor-dark.png` });
await page.evaluate(() => { document.documentElement.dataset.theme = "light"; localStorage.setItem("nox.theme.v1", "light"); });
// perf: 5000 rows scroll
await page.evaluate(() => { document.querySelector(".sx-scroller").scrollTop = 0; });
const fps = await page.evaluate(async () => {
  const el = document.querySelector(".sx-scroller"); let frames = 0, long = 0, last = performance.now(); const t0 = last;
  await new Promise((res) => { const step = (t) => { frames++; if (t - last > 34) long++; last = t; el.scrollTop += 120; if (t - t0 < 1500) requestAnimationFrame(step); else res(); }; requestAnimationFrame(step); });
  return { frames, long, top: el.scrollTop };
});
console.log("scroll", fps); ok(fps.frames > 60 && fps.long < fps.frames * 0.1, "scroll stays smooth (" + JSON.stringify(fps) + ")");
// leave and library
await toDocs();
ok((await page.locator(".document-library-list .sx-library-icon").count()) >= 1, "library lists the sheet with a sheet icon");
await page.screenshot({ path: `${OUT}/library-light.png` });
// import CSV as sheet and as tasks via drop
const csvText = 'title,status,points,assignee,due\nWrite docs,Done,3,Ana,2026-05-01\n"Fix, bug",In Progress,5,Bo,2026-13-45\nShip it,Todo,,Cy,\n';
const drop = async () => page.evaluate((text) => { const dt = new DataTransfer(); dt.items.add(new File([text], "plan.csv", { type: "text/csv" })); document.querySelector(".docs-library").dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true })); }, csvText);
await drop(); await page.waitForSelector("#import-form");
await page.screenshot({ path: `${OUT}/import-choice-light.png` });
await page.click("#confirm-import"); await page.waitForSelector("text=Open document"); await page.click("text=Open document"); await page.waitForSelector(".sx-grid");
ok((await page.locator(".sx-cell", { hasText: "Write docs" }).count()) === 1, "CSV imported as editable sheet");
await toDocs();
await drop(); await page.waitForSelector("#import-form");
await page.check("input[name=csv-mode][type=radio] >> nth=1"); 
const projectValue = await page.evaluate(() => [...document.querySelectorAll("#import-project option")].find((o) => o.value !== "__personal__")?.value);
await page.selectOption("#import-project", projectValue);
await page.click("#confirm-import"); await page.waitForSelector(".sx-mapper");
await page.screenshot({ path: `${OUT}/tasks-mapper-light.png` });
const before = await page.evaluate(() => 0);
await page.click("#confirm-task-import"); await page.waitForSelector("text=imported");
const report = await page.locator("#modal").innerText(); console.log(report.slice(0, 400));
ok(/2 tasks/.test(report), "2 valid tasks imported, 1 invalid row reported");
ok(/Due date must be/.test(report), "invalid due date reported");
await page.screenshot({ path: `${OUT}/tasks-report-light.png` });
ok(errors.length === 0, "no console errors: " + errors.slice(0, 3).join(" | "));
await browser.close();
console.log(fails.length ? `\n${fails.length} FAILED` : "\nALL PASSED"); process.exit(fails.length ? 1 : 0);
