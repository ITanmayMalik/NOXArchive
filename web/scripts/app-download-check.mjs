import {chromium} from "playwright";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import assert from "node:assert/strict";
import {ANDROID_APP} from "../dist/features/app-download.js";
const base=process.env.AUDIT_URL||"http://127.0.0.1:4173";
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||(process.platform==="win32"?"C:/Program Files/Google/Chrome/Application/chrome.exe":undefined),headless:true});
try{
 const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:"reduce"});await page.goto(`${base}/#projects`);
 const link=page.locator('#app-download-slot a');await link.waitFor();
 const head=await page.request.head(new URL(ANDROID_APP.href,base+"/").href);assert.equal(head.status(),200);assert.equal(head.headers()['content-type'],'application/vnd.android.package-archive');assert.equal(Number(head.headers()['content-length']),ANDROID_APP.bytes);assert(head.headers()['content-disposition'].includes('attachment'));
 const pending=page.waitForEvent('download');await link.click();const download=await pending;assert.equal(download.suggestedFilename(),`NOX-Archive-${ANDROID_APP.version}-debug.apk`);
 const stream=await download.createReadStream(),hash=createHash('sha256');let bytes=0;for await(const chunk of stream){bytes+=chunk.length;hash.update(chunk);}assert.equal(bytes,ANDROID_APP.bytes);assert.equal(hash.digest('hex'),ANDROID_APP.sha256);assert.equal(await download.failure(),null);assert.equal(new URL(page.url()).hash,'#projects');
 await page.setViewportSize({width:390,height:844});await page.locator('.top-actions [data-action="settings"]').click();await page.locator('[data-account-tab="preferences"]').click();await page.locator('.app-download-card a').scrollIntoViewIfNeeded();
 assert((await page.locator('.app-download-card').innerText()).includes(ANDROID_APP.version));assert((await page.locator('.app-download-card').innerText()).includes('Debug build'));
 await page.evaluate(await readFile(new URL('../node_modules/axe-core/axe.min.js',import.meta.url),'utf8'));
 const violations=await page.evaluate(async()=>{const result=await axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});return result.violations.map(item=>item.id);});assert.deepEqual(violations,[]);
 console.log(`PASS signed APK download via ${new URL(base).host}, correct MIME/attachment/size/SHA-256, preserved route, mobile Settings link and zero automated accessibility violations`);
}finally{await browser.close();}
