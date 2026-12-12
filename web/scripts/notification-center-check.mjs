import {chromium} from "playwright";
import assert from "node:assert/strict";
import {initial} from "../dist/store.js";
import {fileURLToPath} from "node:url";
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||(process.platform==="win32"?"C:/Program Files/Google/Chrome/Application/chrome.exe":undefined),headless:true});
const base=process.env.AUDIT_URL||"http://127.0.0.1:4173";

try{
 const seed=structuredClone(initial);seed.projects[0].pendingInvites=[{id:"invite-one",email:"one@example.com",status:"pending",createdAt:1},{id:"invite-two",email:"two@example.com",status:"pending",createdAt:2}];seed.projects[1].owner="Alice";seed.projects[1].pendingInvites=[{id:"invite-other",email:"other@example.com",status:"pending",createdAt:3}];
 seed.incomingInvites=[{id:"incoming-one",projectName:"Incoming team",senderName:"Teammate",status:"pending"}];
 const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:"reduce"}),errors=[];page.on("pageerror",error=>errors.push(error.message));
 await page.addInitScript(seed=>{if(!localStorage.getItem("bulletin.workspace.v1"))localStorage.setItem("bulletin.workspace.v1",JSON.stringify(seed));},seed);
 await page.goto(`${base}/#project/${seed.projects[0].id}/backlog`);
 assert.equal(await page.locator('#main-nav a[href="#work"]').count(),0);assert.equal(await page.locator('#mobile-nav a[href="#work"]').count(),0);
 await page.locator("#notifications-toggle").click();assert(await page.locator("#notification-center").evaluate(node=>node.matches(":popover-open")));assert((await page.locator("#notification-center").innerText()).includes("No updates yet"));
 await page.locator("#notification-center h2").click();assert(await page.locator("#notification-center").evaluate(node=>node.matches(":popover-open")));await page.mouse.click(10,150);assert.equal(await page.locator("#notification-center").evaluate(node=>node.matches(":popover-open")),false);
 const field=page.locator('[data-task-status]').first(),taskId=await field.getAttribute("data-task-status"),old=await field.inputValue(),next=old==="Done"?"In review":"Done";await field.selectOption(next);
 assert.equal(await page.locator("#notifications-toggle .header-count").innerText(),"1");await page.reload();assert.equal(await page.locator("#notifications-toggle .header-count").innerText(),"1");
 await page.locator("#notifications-toggle").click();assert((await page.locator("#notification-center").innerText()).includes(`Status: ${next}`));
 await page.screenshot({path:fileURLToPath(new URL("../audits/glass-notifications.png",import.meta.url))});
 await page.locator("[data-notification-open]").first().click();await page.locator("#task-form").waitFor();assert.equal(await page.locator("#notifications-toggle .header-count").count(),0);await page.keyboard.press("Escape");
 await page.locator("#invitations-toggle").click();assert((await page.locator("#invitations-panel").innerText()).includes("Incoming team"));
 await page.locator('[data-invite-tab="incoming"]').focus();await page.keyboard.press("ArrowRight");assert.equal(await page.locator('[data-invite-tab="outgoing"]').getAttribute("aria-selected"),"true");
 assert.equal(await page.locator('[data-invite-cancel="invite-other"]').count(),0);
 const inviteBefore=await page.evaluate(()=>localStorage.getItem("bulletin.workspace.v1"));
 await page.evaluate(()=>{const original=Storage.prototype.setItem;window.restoreStorage=()=>Storage.prototype.setItem=original;Storage.prototype.setItem=function(key,value){if(key==="bulletin.workspace.v1")throw Error("Test cancellation failure");return original.call(this,key,value);};});
 await page.locator('[data-invite-cancel="invite-one"]').click();assert.equal(await page.evaluate(()=>localStorage.getItem("bulletin.workspace.v1")),inviteBefore);assert.equal(await page.locator('[data-invite-cancel="invite-one"]').count(),1);await page.evaluate(()=>window.restoreStorage());
 await page.locator('[data-invite-cancel="invite-one"]').click();assert((await page.locator("#invitations-panel").innerText()).includes("Canceled"));
 assert.equal(await page.locator('[data-invite-cancel="invite-one"]').count(),0);
 await page.screenshot({path:fileURLToPath(new URL("../audits/glass-invitations.png",import.meta.url))});
 await page.keyboard.press("Escape");await page.reload();assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("bulletin.workspace.v1")).projects[0].pendingInvites[0].status),"canceled");
 const stored=await page.evaluate(()=>localStorage.getItem("bulletin.workspace.v1"));
 await page.evaluate(()=>{const original=Storage.prototype.setItem;window.restoreStorage=()=>Storage.prototype.setItem=original;Storage.prototype.setItem=function(key,value){if(key==="bulletin.workspace.v1")throw Error("Test storage failure");return original.call(this,key,value);};});
 await page.locator(`[data-task-status="${taskId}"]`).selectOption(old);assert.equal(await page.locator(`[data-task-status="${taskId}"]`).inputValue(),next);assert.equal(await page.evaluate(()=>localStorage.getItem("bulletin.workspace.v1")),stored);await page.evaluate(()=>window.restoreStorage());
 for(const theme of ["light","dark"])for(const width of [320,390,768,1440]){
  await page.setViewportSize({width,height:850});await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
  assert(await page.locator('.topbar').evaluate(node=>node.scrollWidth<=node.clientWidth),`header overflow ${theme} ${width}`);
  await page.locator("#invitations-toggle").click();assert(await page.locator("#invitation-center").evaluate(node=>{const bounds=node.getBoundingClientRect();return bounds.left>=0&&bounds.right<=innerWidth&&node.scrollWidth<=node.clientWidth;}));await page.keyboard.press("Escape");
 }
 await page.setViewportSize({width:390,height:844});await page.locator("#notifications-toggle").click();await page.screenshot({path:fileURLToPath(new URL("../audits/glass-mobile.png",import.meta.url))});
 assert.deepEqual(errors,[]);console.log("PASS no All Works navigation, real saved activity, unread/read persistence, light dismiss, keyboard inbox tabs, owner-only cancellation, failed-save rollback, and eight responsive theme/header states");
}finally{await browser.close();}
