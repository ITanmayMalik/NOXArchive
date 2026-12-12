import {chromium} from "playwright";
import {readFile,writeFile} from "node:fs/promises";
import assert from "node:assert/strict";
import {initial} from "../dist/store.js";
import {guestWorkspace} from "../dist/features/plans.js";
const browser=await chromium.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true});
const axe=await readFile("node_modules/axe-core/axe.min.js","utf8"),results=[],errors=[];
/** Checks the active screen without broadening beyond accessibility and viewport constraints. @param {object} page Browser page. @param {string} name Scenario. @returns {Promise<void>} Recorded audit. */
async function scan(page,name){await page.evaluate(axe);const violations=await page.evaluate(async()=>{const r=await axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21aa"]}});return r.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)}));});results.push({name,violations,overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)});}
try{
 for(const theme of ["light","dark"])for(const width of [390,1440]){
  const page=await browser.newPage({viewport:{width,height:1000},reducedMotion:"reduce"});page.on("pageerror",error=>errors.push(error.message));
  const seed={...guestWorkspace(initial),theme,projects:[{id:"calendar-demo",name:"Calendar demo",owner:"You",members:["You"]}],tasks:[{id:"due-task",project:"calendar-demo",title:"Review launch",status:"Not started",assignee:"Unassigned",points:3,due:"2028-02-29",key:"CAL-1"}],sprints:[{id:"sprint-demo",project:"calendar-demo",title:"Launch sprint",start:"2028-02-28",end:"2028-03-02",status:"planned"}]};
  await page.addInitScript(state=>{if(!localStorage.getItem("bulletin.workspace.v1"))localStorage.setItem("bulletin.workspace.v1",JSON.stringify(state));},seed);
  await page.goto("http://127.0.0.1:4173/#project/calendar-demo/calendar");
  await page.locator(".project-calendar").waitFor();await page.locator("#project-calendar-month").fill("2028-02");await page.locator("#project-calendar-month").dispatchEvent("change");
  await page.locator('[data-calendar-day="2028-02-29"]').click();assert((await page.locator(".calendar-agenda").innerText()).includes("Review launch"));assert((await page.locator(".calendar-agenda").innerText()).includes("Launch sprint"));
  await page.locator('[data-calendar-day="2028-02-29"]').press("ArrowRight");assert.equal(await page.locator("#project-calendar-month").inputValue(),"2028-03");await page.locator('[data-calendar-day="2028-03-01"]').press("ArrowLeft");
  await scan(page,`${theme}/${width}/calendar`);
  await page.getByRole("button",{name:"Add work item",exact:true}).click();assert.equal(await page.locator('input[name="due"]').inputValue(),"2028-02-29");await page.locator('input[name="title"]').fill("Scheduled from calendar");await page.getByRole("button",{name:"Create work item",exact:true}).click();assert((await page.locator(".calendar-agenda").innerText()).includes("Scheduled from calendar"));
  await page.locator('[data-action="import-files"]').first().click();await page.locator("#import-entry").waitFor();assert(await page.getByRole("button",{name:/Google Drive/}).isVisible());assert(await page.getByRole("button",{name:/OneDrive/}).isVisible());
  await scan(page,`${theme}/${width}/import-entry`);
  await page.locator("#import-entry-files").setInputFiles({name:"selected-note.txt",mimeType:"text/plain",buffer:Buffer.from("Imported through source chooser")});await page.locator("#import-form").waitFor();assert.equal(await page.locator("#import-project").inputValue(),"calendar-demo");await page.getByRole("button",{name:"Import files",exact:true}).click();await page.getByRole("heading",{name:"Import complete",exact:true}).waitFor();await page.getByRole("button",{name:"Done",exact:true}).click();
  await page.locator('[data-action="import-files"]').first().click();await page.locator("#import-entry").evaluate(root=>{const transfer=new DataTransfer();transfer.items.add(new File(["Dropped content"],"dropped-note.txt",{type:"text/plain"}));root.dispatchEvent(new DragEvent("drop",{bubbles:true,cancelable:true,dataTransfer:transfer}));});await page.locator("#import-form").waitFor();assert((await page.locator(".import-file-list").innerText()).includes("dropped-note.txt"));await page.keyboard.press("Escape");
  await page.reload();await page.locator("#project-calendar-month").fill("2028-02");await page.locator("#project-calendar-month").dispatchEvent("change");await page.locator('[data-calendar-day="2028-02-29"]').click();assert((await page.locator(".calendar-agenda").innerText()).includes("Scheduled from calendar"));
  if(width===1440)await page.screenshot({path:`audits/project-calendar-${theme}.png`,fullPage:true});await page.close();
 }
 assert.deepEqual(errors,[]);assert.deepEqual(results.filter(r=>r.violations.length||r.overflow),[]);await writeFile("audits/import-calendar-check.json",JSON.stringify(results,null,2));console.log(`PASS ${results.length} import/calendar accessibility states, upload, drop, destination, due-date creation and reload persistence`);
}finally{await browser.close();}
