import {icon} from "../icons.js";

const Recognition = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : undefined;
/** Whether this browser offers speech recognition; the microphone buttons are simply absent otherwise. */
export const voiceSupported = Boolean(Recognition);

/** Renders a microphone toggle for a text field or editor. @param {string} target CSS selector of the field that receives the words. @param {string} [cls] Extra class names. @returns {string} Button markup, or an empty string when unsupported. */
export function voiceButton(target, cls = "") {
  if (!voiceSupported) return "";
  return `<button type="button" class="voice-button ${cls}" data-voice-target="${target}" aria-pressed="false" aria-label="Start voice typing" title="Voice typing">${icon("mic")}</button>`;
}

/** Adds the space dictated words need after whatever is already there. */
export const spaced = (before, words) => (words && before && !/\s$/.test(before) && !/^[,.;:!?]/.test(words) ? " " : "") + words;

/** A caret left on the region itself, between paragraphs, would start a stray line: move it into the neighbouring one. */
function intoBlock(field, range) {
  if (range.startContainer !== field) return range;
  const before = field.childNodes[range.startOffset - 1], block = before || field.childNodes[range.startOffset];
  if (!block || !/^(P|H1|H2|H3|BLOCKQUOTE)$/.test(block.nodeName)) return range;
  const inside = document.createRange(); inside.selectNodeContents(block); inside.collapse(!before || !block.textContent);
  return inside;
}

/** Writes a phrase into an editable region while it is still being spoken, rewriting it until it is final. */
function editableWriter(field) {
  let node = null, before = "";
  function place() {
    const selection = getSelection();
    let range = selection.rangeCount && field.contains(selection.getRangeAt(0).commonAncestorContainer) ? selection.getRangeAt(0) : null;
    if (!range) {
      const last = field.lastElementChild;
      range = document.createRange(); range.selectNodeContents(last && /^(P|H1|H2|H3|BLOCKQUOTE)$/.test(last.tagName) ? last : field); range.collapse(false);
    }
    range.deleteContents();
    range = intoBlock(field, range);
    node = document.createTextNode(""); range.insertNode(node);
    const element = node.parentElement, block = element.closest("p,h1,h2,h3,blockquote,li");
    const preceding = document.createRange(); preceding.selectNodeContents(block && field.contains(block) ? block : field); preceding.setEnd(node, 0);
    before = preceding.toString();
    // An empty paragraph holds a placeholder break; left in, it would push the words onto a second line.
    if (block && field.contains(block) && !block.textContent) block.querySelector("br")?.remove();
  }
  const commit = () => { if (node?.data) field.dispatchEvent(new Event("input", {bubbles: true})); node = null; };
  return {
    commit,
    write(words, final) {
      if (!node || !field.contains(node)) place();
      node.data = spaced(before, words);
      getSelection().collapse(node, node.length);
      const caret = document.createRange(); caret.setStart(node, node.length);
      const bottom = caret.getBoundingClientRect?.().bottom || 0;
      if (bottom > window.innerHeight - 96) node.parentElement.scrollIntoView({block: "center"});
      if (final) commit();
    }
  };
}

/** The same for an input or textarea. */
function inputWriter(field) {
  let at = null, written = "";
  return {
    commit() { at = null; },
    write(words, final) {
      if (at !== null && field.value.slice(at, at + written.length) !== written) at = null;
      if (at === null) { at = field.selectionStart ?? field.value.length; written = field.value.slice(at, field.selectionEnd ?? at); }
      const next = spaced(field.value.slice(0, at), words);
      field.setRangeText(next, at, at + written.length, "end"); written = next;
      field.dispatchEvent(new Event("input", {bubbles: true}));
      if (final) at = null;
    }
  };
}

/** The floating bar that stays up for as long as the microphone is on. */
function listeningBar(onStop) {
  const bar = document.createElement("div"); bar.className = "voice-bar"; bar.setAttribute("role", "group"); bar.setAttribute("aria-label", "Voice typing"); bar.title = "Your browser's speech service transcribes what you say.";
  bar.innerHTML = `<span class="voice-bar-dot" aria-hidden="true"></span><span class="voice-bar-state" role="status">Listening</span><span class="voice-bar-time" aria-hidden="true">0:00</span><button type="button">Stop</button>`;
  const started = Date.now(), time = bar.querySelector(".voice-bar-time");
  const clock = setInterval(() => { const s = Math.floor((Date.now() - started) / 1000); time.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }, 1000);
  bar.addEventListener("mousedown", (event) => event.preventDefault());
  bar.querySelector("button").addEventListener("click", onStop);
  document.body.append(bar);
  return {finishing() { bar.querySelector(".voice-bar-state").textContent = "Finishing"; }, remove() { clearInterval(clock); bar.remove(); }};
}

const BLOCKED = {"not-allowed": "Microphone access is blocked. Allow it in your browser's site settings to use voice typing.", "service-not-allowed": "Microphone access is blocked. Allow it in your browser's site settings to use voice typing.", "audio-capture": "No microphone was found."};

/** Wires every voice button on the page with delegated events so re-rendering never loses the handler. Dictation keeps going, through pauses, until Stop is pressed. @param {{onNotice:Function}} options Notice callback. @returns {Function} Removes the handlers. */
export function bindVoiceTyping({onNotice}) {
  if (!voiceSupported) return () => {};
  let active = null;
  const mark = (button, on) => { button.setAttribute("aria-pressed", String(on)); button.setAttribute("aria-label", on ? "Stop voice typing" : "Start voice typing"); button.classList.toggle("is-listening", on); };

  function finish() {
    const session = active; if (!session) return;
    active = null; clearTimeout(session.restart); clearTimeout(session.fallback);
    session.writer.commit(); session.bar.remove(); mark(session.button, false);
  }
  /** Ends at once, for navigation and unmounting. */
  const abort = () => { const recognition = active?.recognition; finish(); try { recognition?.abort(); } catch { /* already stopped */ } };
  /** Ends when the user asks: waits briefly so the last words still arrive. */
  function stop() {
    const session = active; if (!session) return;
    if (session.stopping) return;
    session.stopping = true; session.bar.finishing(); clearTimeout(session.restart);
    session.fallback = setTimeout(abort, 2000);
    try { session.recognition.stop(); } catch { finish(); }
  }

  function listen(session) {
    const recognition = new Recognition();
    recognition.lang = document.documentElement.lang || navigator.language || "en-US";
    recognition.continuous = true; recognition.interimResults = true;
    recognition.onresult = (event) => {
      if (active !== session) return;
      session.failures = 0;
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const words = event.results[i][0].transcript;
        if (event.results[i].isFinal) session.writer.write(words.trim(), true); else interim += words;
      }
      if (interim.trim()) session.writer.write(interim.trim(), false);
    };
    recognition.onerror = (event) => {
      if (active !== session) return;
      if (BLOCKED[event.error]) { onNotice(BLOCKED[event.error]); abort(); }
      else if (event.error !== "no-speech" && event.error !== "aborted") session.failures++;
    };
    recognition.onend = () => {
      if (active !== session) return;
      session.writer.commit();
      if (session.stopping) finish();
      else if (session.failures >= 3) { finish(); onNotice("Voice typing stopped because the speech service could not be reached."); }
      // Browsers end a session after a pause; start the next one so only Stop ends dictation.
      else session.restart = setTimeout(() => listen(session), 150 + session.failures * 600);
    };
    session.recognition = recognition;
    try { recognition.start(); } catch { finish(); onNotice("Voice typing could not start."); }
  }

  /** Starts or stops dictation for the clicked button. @param {MouseEvent} event Click. */
  function click(event) {
    const button = event.target.closest?.("[data-voice-target]");
    if (!button) return;
    if (active?.button === button) { stop(); return; }
    abort();
    const field = document.querySelector(button.dataset.voiceTarget);
    if (!field || field.disabled) return;
    const editable = field.isContentEditable || field.getAttribute("contenteditable") === "true";
    const selection = getSelection();
    if (editable && !(selection.rangeCount && field.contains(selection.getRangeAt(0).commonAncestorContainer))) {
      const last = field.lastElementChild, end = document.createRange();
      end.selectNodeContents(last && /^(P|H1|H2|H3|BLOCKQUOTE)$/.test(last.tagName) ? last : field); end.collapse(false);
      field.focus({preventScroll: true}); selection.removeAllRanges(); selection.addRange(end);
    } else field.focus({preventScroll: true});
    active = {button, writer: editable ? editableWriter(field) : inputWriter(field), bar: listeningBar(stop), failures: 0, stopping: false};
    mark(button, true);
    listen(active);
  }
  /** Keeps the caret and selection in the field when the button is pressed. @param {MouseEvent} event Mouse down. */
  function keepFocus(event) { if (event.target.closest?.("[data-voice-target]")) event.preventDefault(); }
  /** Stops listening once the field it feeds has been removed by navigation or re-rendering. */
  const observer = new MutationObserver(() => { if (active && !document.body.contains(active.button)) abort(); });
  observer.observe(document.body, {childList: true, subtree: true});
  document.addEventListener("click", click); document.addEventListener("mousedown", keepFocus);
  return () => { abort(); observer.disconnect(); document.removeEventListener("click", click); document.removeEventListener("mousedown", keepFocus); };
}
