import {chromium} from "playwright";
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {initial} from "../dist/store.js";

const base=process.env.AUDIT_URL||"http://127.0.0.1:4173",phase=process.env.AUDIT_PHASE||"current";
const axe=await readFile(new URL("../node_modules/axe-core/axe.min.js",import.meta.url),"utf8");
const executablePath=process.env.CHROME_PATH||(process.platform==="win32"?"C:/Program Files/Google/Chrome/Application/chrome.exe":undefined);
const browser=await chromium.launch({executablePath,headless:true});
const scans=[],errors=[];
const seed=structuredClone(initial);
seed.sprints=[{id:"audit-sprint",project:seed.projects[0].id,title:"Accessibility sprint",start:"2026-12-01",end:"2026-12-14",status:"active",startedAt:Date.parse("2026-12-01"),startingPoints:13,effortHistory:[{at:Date.parse("2026-12-01"),remaining:13,scope:13}]}];
seed.tasks.filter(task=>task.project===seed.projects[0].id).slice(0,2).forEach(task=>task.sprintId="audit-sprint");
seed.projects[0].pendingInvites=[{id:"audit-invite",email:"audit@example.com",status:"pending",createdAt:Date.now()}];
const completed=seed.tasks.find(task=>task.project===seed.projects[0].id&&task.status==="Done");
if(completed){seed.sprints.push({id:"audit-closed",project:completed.project,title:"Completed sprint",start:"2026-11-15",end:"2026-11-28",status:"completed",completedAt:Date.parse("2026-11-28"),completedPoints:completed.points,unfinishedPoints:0});completed.sprintId="audit-closed";}

/** Audits the current visible UI against automated WCAG 2.1 A/AA checks. @param {import('playwright').Page} page Isolated page. @param {string} name Route/state identity. @returns {Promise<void>} Saved result. */
async function scan(page,name){
  await page.waitForTimeout(220);
  await page.evaluate(async()=>{await Promise.all(document.getAnimations().filter(animation=>animation.playState==="running"&&animation.effect?.getTiming().iterations!==Infinity).map(animation=>animation.finished.catch(()=>{})));});
  await page.evaluate(axe);
  const result=await page.evaluate(async()=>{
    const result=await window.axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa"]}});
    return {violations:result.violations.map(item=>({id:item.id,impact:item.impact,help:item.help,helpUrl:item.helpUrl,nodes:item.nodes.map(node=>({target:node.target,html:node.html,summary:node.failureSummary}))})),incomplete:result.incomplete.map(item=>({id:item.id,nodes:item.nodes.length})),passes:result.passes.length};
  });
  const overflow=await page.evaluate(()=>({page:document.documentElement.scrollWidth>innerWidth,viewport:innerWidth}));
  scans.push({name,...overflow,...result});console.log(`${name}: ${result.violations.length} violations`);
}

try{
 for(const theme of ["light","dark"]){
  const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:"reduce"});
  await context.addInitScript(({seed,theme})=>{if(!localStorage.getItem("bulletin.workspace.v1"))localStorage.setItem("bulletin.workspace.v1",JSON.stringify({...seed,theme}));}, {seed,theme});
  const page=await context.newPage();page.on("pageerror",error=>errors.push(error.message));
  for(const route of ["home","projects","docs","work","insights","chats","plans","starred","recent",...['summary','backlog','sprint','docs','vault','development','reports'].map(view=>`project/${seed.projects[0].id}/${view}`),`note/${seed.notes[0].id}`]){
   await page.goto(`${base}/#${route}`);await page.locator("#main").waitFor();await scan(page,`${theme}/${route}`);
   if(route==="work")for(const view of ["list","backlog"]){await page.locator(`[data-action="work-view"][data-id="${view}"]`).click();await scan(page,`${theme}/work/${view}`);}
   if(route==="plans")for(const plan of ["free","premium"]){await page.locator(`[data-plan-review="${plan}"]`).click();await scan(page,`${theme}/review/${plan}`);await page.keyboard.press("Escape");}
   if(route.startsWith("note/")){await page.locator('[data-comment-action="toggle"]').click();await scan(page,`${theme}/note/comments`);}
  }
  await page.goto(`${base}/#home`);await page.locator('.profile[data-action="settings"]').click();
  for(const tab of ["profile","preferences","plan","connections"]){await page.locator(`[data-account-tab="${tab}"]`).click();await scan(page,`${theme}/settings/${tab}`);}await page.keyboard.press("Escape");
  await page.goto(`${base}/#project/${seed.projects[0].id}/backlog`);
  await page.locator('[data-action="new-task"]').first().click();await scan(page,`${theme}/task-form`);await page.keyboard.press("Escape");
  await page.locator('[data-action="create-sprint"]').click();await scan(page,`${theme}/sprint-form`);await page.keyboard.press("Escape");
  await page.locator('[data-action="search-workspace"]').click();await scan(page,`${theme}/search-dialog`);await page.keyboard.press("Escape");
  for(const collection of ["starred"]){await page.locator(`[data-shortcut-launcher][popovertarget="workspace-${collection}-popover"]`).click();await scan(page,`${theme}/popover/${collection}`);await page.keyboard.press("Escape");}
  await page.locator("#notifications-toggle").click();await scan(page,`${theme}/notifications/empty`);await page.keyboard.press("Escape");
  const status=page.locator('[data-task-status]:not(:disabled)').first();if(await status.count())await status.selectOption((await status.inputValue())==="In progress"?"In review":"In progress");
  await page.locator("#notifications-toggle").click();await scan(page,`${theme}/notifications/updates`);await page.locator('[data-notification-read-all]').click();await scan(page,`${theme}/notifications/read`);await page.keyboard.press("Escape");
  await page.locator("#invitations-toggle").click();await scan(page,`${theme}/invitations/incoming`);await page.locator('[data-invite-tab="outgoing"]').click();await scan(page,`${theme}/invitations/outgoing`);await page.locator('[data-invite-cancel="audit-invite"]').click();await scan(page,`${theme}/invitations/canceled`);await page.keyboard.press("Escape");
  const inputs=page.locator('[data-task-select]');if(await inputs.count()){
    await inputs.first().check();for(const action of ["status","assignee","sprint"]){await page.locator(`[data-bulk-kind="${action}"]`).click();await scan(page,`${theme}/bulk/${action}`);}
  }
  await page.setViewportSize({width:320,height:800});
  for(const route of ["home","docs","plans",`project/${seed.projects[0].id}/backlog`,`note/${seed.notes[0].id}`]){await page.goto(`${base}/#${route}`);await scan(page,`${theme}/mobile/${route}`);}
  /* Render-only fixture: live chat is account-gated; this does not grant an entitlement. */
  await page.setViewportSize({width:1440,height:1000});await page.goto(`${base}/#home`);
  await page.evaluate(async seed=>{const {chats}=await import("./features/chats.js");document.body.dataset.view="chats";document.querySelector("#main").innerHTML=chats(seed,{channel:seed.projects[0].id,chatTab:"project",chatQuery:"",chatDrafts:{}});},seed);
  await scan(page,`${theme}/chat-render-fixture`);
  for(const mode of ["direct","menu","reaction"]){await page.evaluate(async({seed,mode})=>{const {chats}=await import("./features/chats.js");const ui={channel:mode==="direct"?seed.directs[0].id:seed.projects[0].id,chatTab:mode==="direct"?"direct":"project",chatQuery:"",chatDrafts:{}};if(mode==="menu")ui.chatMenuId=seed.messages[0].id;if(mode==="reaction")ui.chatReactionId=seed.messages[0].id;document.querySelector("#main").innerHTML=chats(seed,ui);},{seed,mode});await scan(page,`${theme}/chat-${mode}-render-fixture`);}
  await context.close();
 }
 const guest=await browser.newPage({viewport:{width:320,height:800},reducedMotion:"reduce"});await guest.goto(base);await guest.locator('[data-action="new-project"]').click();await scan(guest,"guest/create-project");
}finally{
 await browser.close();await mkdir(new URL("../audits/",import.meta.url),{recursive:true});
 const report={phase,generatedAt:new Date().toISOString(),scope:"Website routes and interactive dialogs; chat render fixture only; no Android device certification",errors,scans};
 await writeFile(new URL(`../audits/accessibility-${phase}.json`,import.meta.url),JSON.stringify(report,null,2));
 console.log(JSON.stringify({scans:scans.length,violations:scans.reduce((sum,scan)=>sum+scan.violations.length,0),unique:[...new Set(scans.flatMap(scan=>scan.violations.map(item=>item.id)))],errors}));
 if(scans.some(scan=>scan.violations.length||scan.page)||errors.length)process.exitCode=1;
}
