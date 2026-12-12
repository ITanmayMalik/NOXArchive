import {chromium} from "playwright";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import {initial} from "../dist/store.js";
const base=process.env.AUDIT_URL||"http://127.0.0.1:4173";
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||(process.platform==="win32"?"C:/Program Files/Google/Chrome/Application/chrome.exe":undefined),headless:true});

try{
 const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:"reduce"}),errors=[];
 page.on("pageerror",error=>errors.push(error.message));
 await page.addInitScript(initial=>{if(!localStorage.getItem("bulletin.workspace.v1"))localStorage.setItem("bulletin.workspace.v1",JSON.stringify(initial));},initial);
 await page.goto(`${base}/#docs`);
 await page.keyboard.press("Tab");assert.equal(await page.locator(".skip").evaluate(node=>node===document.activeElement),true);
 await page.keyboard.press("Enter");assert.equal(new URL(page.url()).hash,"#docs");assert.equal(await page.evaluate(()=>document.activeElement.id),"main");
 await page.keyboard.press("c");assert.equal(await page.locator("#modal").evaluate(node=>node.open),false);
 await page.keyboard.press("Alt+Shift+c");await page.locator("#task-form").waitFor();
 await page.locator('#task-form button:not([type="button"])').click();
 const name=page.locator('#task-form [name="title"]');assert.equal(await name.getAttribute("aria-invalid"),"true");
 assert((await name.getAttribute("aria-describedby")).includes("-error"));
 await name.fill("Accessible task");assert.equal(await name.getAttribute("aria-invalid"),null);
 for(let index=0;index<20;index++){await page.keyboard.press("Tab");assert(await page.evaluate(()=>!!document.activeElement.closest("#modal")),"native dialog must contain keyboard focus");}
 await page.keyboard.press("Escape");
 await page.goto(`${base}/#work`);await page.locator('[data-action="work-view"][data-id="list"]').click();
 const field=page.locator("[data-task-status]").first(),id=await field.getAttribute("data-task-status"),old=await field.inputValue();
 await field.selectOption(old==="Done"?"In progress":"Done");await page.waitForTimeout(7200);
 assert(await page.locator("#toast.visible [data-action=undo]").isVisible(),"Undo must not expire while reading");
 await page.locator('#toast [data-action="undo"]').click();assert.equal(await page.locator(`[data-task-status="${id}"]`).inputValue(),old);
 await page.locator('[data-task-select]').first().check();
 await page.locator('[data-bulk-kind="assignee"]').click();assert(await page.locator("[data-bulk-apply]").isVisible());assert.equal(await page.locator('[data-bulk-kind="points"]').count(),0);
 await page.locator('[data-action="clear-task-selection"]').click();
 await page.goto(`${base}/#note/${initial.notes[0].id}`);
 await page.locator('.doc-tool[data-doc-action="bold"]').focus();await page.keyboard.press("ArrowRight");assert.equal(await page.evaluate(()=>document.activeElement.dataset.docAction),"italic");
 await page.locator("#note-body").focus();await page.keyboard.press("Control+Home");await page.keyboard.press("Control+Shift+ArrowRight");await page.keyboard.press("Control+Alt+m");await page.locator("#note-comment-body").waitFor({state:"visible"});
 await page.locator("#note-comment-body").fill("Keyboard selected passage");await page.locator("#note-comment-form [type=submit]").click();assert((await page.locator("#note-comment-list").innerText()).includes("Keyboard selected passage"));
 for(const theme of ["light","dark"])for(const width of [320,640,1280]){
  await page.setViewportSize({width,height:800});await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
  for(const route of ["home","plans",`project/${initial.projects[0].id}/backlog`,`note/${initial.notes[0].id}`]){
   await page.goto(`${base}/#${route}`);
   await page.evaluate(()=>{const style=document.createElement("style");style.nonce=document.querySelector("script[nonce]")?.nonce||"";style.textContent="*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}";document.head.append(style);});
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`reflow/text spacing ${theme} ${width} ${route}`);
  }
 }
 await page.setViewportSize({width:1280,height:800});await page.goto(`${base}/#project/${initial.projects[0].id}/backlog`);
 await page.evaluate(()=>{const sizes=[...document.querySelectorAll('#main *,dialog *')].map(node=>[node,parseFloat(getComputedStyle(node).fontSize)]);for(const[node,size]of sizes)node.style.fontSize=`${size*2}px`;});
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"200% text resizing must not overflow the page");
 assert(await page.locator('.task-sort-button').evaluateAll(buttons=>buttons.every(button=>button.scrollWidth<=button.clientWidth+1)),"200% table headers must remain readable without clipping");
 await page.screenshot({path:fileURLToPath(new URL("../audits/text-resize-200.png",import.meta.url)),fullPage:true});
 await page.emulateMedia({forcedColors:"active"});await page.goto(`${base}/#plans`);
 assert.equal(await page.evaluate(()=>matchMedia("(forced-colors: active)").matches),true);
 assert(await page.locator('[data-plan-review="premium"]').isVisible());
 await page.emulateMedia({forcedColors:"none"});
 await page.locator('[data-plan-review="premium"]').click();await page.evaluate(()=>document.documentElement.dataset.material="solid");
 assert.equal(await page.locator("#modal").evaluate(node=>getComputedStyle(node).backdropFilter),"none");
 assert.deepEqual(errors,[]);console.log("PASS skip route retention, modified shortcuts, native focus containment, field errors, persistent Undo, toolbar arrows, keyboard passage comments, 24 reflow/text-spacing states and 200% text resize");
}finally{await browser.close();}
