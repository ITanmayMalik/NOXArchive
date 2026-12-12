import {icon} from "../icons.js";

const Recognition = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : undefined;
/** Whether this browser offers speech recognition; the microphone buttons are simply absent otherwise. */
export const voiceSupported = Boolean(Recognition);

/** Renders a microphone toggle for a text field or editor. @param {string} target CSS selector of the field that receives the words. @param {string} [cls] Extra class names. @returns {string} Button markup, or an empty string when unsupported. */
export function voiceButton(target, cls = "") {
  if (!voiceSupported) return "";
  return `<button type="button" class="voice-button ${cls}" data-voice-target="${target}" aria-pressed="false" aria-label="Start voice typing" title="Voice typing">${icon("mic")}</button>`;
}

/** Inserts dictated words at the caret of an input, textarea or editable region. @param {HTMLElement} field Destination. @param {string} text Recognised words. */
function insert(field, text) {
  const spaced = (before) => (before && !/\s$/.test(before) ? " " : "") + text;
  field.focus({preventScroll: true});
  if (field.isContentEditable) {
    const selection = getSelection(), before = selection?.anchorNode?.textContent?.slice(0, selection.anchorOffset) || "";
    document.execCommand("insertText", false, spaced(before));
    return;
  }
  const start = field.selectionStart ?? field.value.length, end = field.selectionEnd ?? start;
  field.setRangeText(spaced(field.value.slice(0, start)), start, end, "end");
  field.dispatchEvent(new Event("input", {bubbles: true}));
}

/** Wires every voice button on the page with delegated events so re-rendering never loses the handler. @param {{onNotice:Function}} options Notice callback. @returns {Function} Removes the handlers. */
export function bindVoiceTyping({onNotice}) {
  if (!voiceSupported) return () => {};
  let active = null, informed = false;
  const reset = (button) => { button?.setAttribute("aria-pressed", "false"); button?.setAttribute("aria-label", "Start voice typing"); button?.classList.remove("is-listening"); };
  const stop = () => { const current = active; active = null; try { current?.recognition.stop(); } catch { /* already stopped */ } reset(current?.button); };

  /** Starts or stops dictation for the clicked button. @param {MouseEvent} event Click. */
  function click(event) {
    const button = event.target.closest?.("[data-voice-target]");
    if (!button) return;
    if (active?.button === button) { stop(); return; }
    stop();
    const field = document.querySelector(button.dataset.voiceTarget);
    if (!field || field.disabled) return;
    const recognition = new Recognition();
    recognition.lang = document.documentElement.lang || navigator.language || "en-US";
    recognition.continuous = true; recognition.interimResults = false;
    recognition.onresult = (result) => { for (let i = result.resultIndex; i < result.results.length; i++) if (result.results[i].isFinal) { const target = document.querySelector(button.dataset.voiceTarget); if (target) insert(target, result.results[i][0].transcript.trim()); } };
    recognition.onerror = (error) => { if (error.error === "not-allowed" || error.error === "service-not-allowed") onNotice("Microphone access is blocked. Allow it in your browser's site settings to use voice typing."); else if (error.error === "no-speech") onNotice("No speech heard. Try again."); else if (error.error !== "aborted") onNotice("Voice typing stopped unexpectedly."); };
    recognition.onend = () => { if (active?.recognition === recognition) { active = null; reset(button); } };
    active = {recognition, button};
    button.setAttribute("aria-pressed", "true"); button.setAttribute("aria-label", "Stop voice typing"); button.classList.add("is-listening");
    if (!informed) { informed = true; onNotice("Listening. Your browser's speech service transcribes what you say."); }
    try { recognition.start(); } catch { stop(); }
    field.focus({preventScroll: true});
  }
  /** Keeps the caret and selection in the field when the button is pressed. @param {MouseEvent} event Mouse down. */
  function keepFocus(event) { if (event.target.closest?.("[data-voice-target]")) event.preventDefault(); }
  /** Stops listening once the field it feeds has been removed by navigation or re-rendering. */
  const observer = new MutationObserver(() => { if (active && !document.body.contains(active.button)) stop(); });
  observer.observe(document.body, {childList: true, subtree: true});
  document.addEventListener("click", click); document.addEventListener("mousedown", keepFocus);
  return () => { stop(); observer.disconnect(); document.removeEventListener("click", click); document.removeEventListener("mousedown", keepFocus); };
}
