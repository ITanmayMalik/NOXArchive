import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true});
try {
 const page=await browser.newPage({viewport:{width:1200,height:900}});await page.goto("http://127.0.0.1:4173/#home");
 await page.evaluate(async()=>{const {bindInteractionCraft}=await import("./features/interaction-craft.js");window.toastTest=bindInteractionCraft();const toast=document.querySelector("#toast");toast.textContent="First notification";toast.classList.add("visible");window.toastTest.announceToast(3000);});
 await page.mouse.move(0,0);await page.waitForTimeout(3060);
 await page.evaluate(()=>{const toast=document.querySelector("#toast");toast.textContent="Replacement notification";toast.classList.add("visible");window.toastTest.announceToast(3000);});
 await page.waitForTimeout(500);assert.equal(await page.locator("#toast").evaluate(el=>getComputedStyle(el).opacity),"1");
 await page.waitForTimeout(2850);assert.equal(await page.locator("#toast").evaluate(el=>el.classList.contains("visible")),false);
 await page.evaluate(()=>{const toast=document.querySelector("#toast");toast.innerHTML='<button id="toast-pause-test">Undo</button>';toast.classList.add("visible");window.toastTest.announceToast(3000);document.querySelector("#toast-pause-test").focus();});
 await page.waitForTimeout(3200);assert.equal(await page.locator("#toast").evaluate(el=>el.classList.contains("visible")),true);
 await page.evaluate(()=>window.toastTest.cleanup());console.log("PASS three-second fade, replacement during exit and keyboard-focus pause");
} finally {await browser.close();}
