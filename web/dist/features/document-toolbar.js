import {voiceButton} from "./voice-typing.js";
import {icon} from "../icons.js";

/** Renders an accessible formatting command with its active state when applicable. @param {string} action Editor command. @param {string} label Accessible name. @param {string} visual Safe icon markup. @returns {string} Button markup. */
function tool(action,label,visual){return `<button type="button" class="doc-tool" data-doc-action="${action}" title="${label}" aria-label="${label}" ${["bold","italic","underline"].includes(action)?'aria-pressed="false"':""}>${visual}</button>`;}

/** Groups related controls so whole groups wrap instead of overflowing the editor. @param {string} name Accessible group name. @param {string} controls Safe controls. @param {string} kind Style class. @returns {string} Group markup. */
function group(name,controls,kind=""){return `<div class="doc-format-group ${kind}" role="group" aria-label="${name}">${controls}</div>`;}

/** Renders a responsive, grouped writing toolbar with visible commonly used tools. @returns {string} Formatting controls retaining stable editor command identifiers. */
export function documentToolbar(){
  return `<div class="doc-toolbar" role="toolbar" aria-label="Text formatting">
    ${group("Dictation",voiceButton("#note-body","doc-tool"))}${group("History",tool("undo","Undo (Ctrl+Z)",icon("undo"))+tool("redo","Redo (Ctrl+Shift+Z)",icon("redo")))}
    ${group("Text style",`<label class="sr-only" for="doc-paragraph">Paragraph style</label><select id="doc-paragraph" title="Paragraph style"><option value="p">Body text</option><option value="h1">Title</option><option value="h2">Heading 1</option><option value="h3">Heading 2</option><option value="blockquote">Quote</option></select><label class="sr-only" for="doc-font">Font family</label><select id="doc-font" title="Font family"><option value="sans">Arial</option><option value="serif">Georgia</option><option value="mono">Monospace</option><option value="inter">Inter</option><option value="opensans">Open Sans</option><option value="roboto">Roboto</option><option value="lato">Lato</option><option value="merriweather">Merriweather</option><option value="lora">Lora</option><option value="playfair">Playfair Display</option><option value="sourcecode">Source Code Pro</option><option value="caveat">Caveat (handwriting)</option></select><label class="sr-only" for="doc-size">Font size</label><select id="doc-size" title="Font size">${[10,12,14,18,24,36].map(size=>`<option value="${size}" ${size===12?"selected":""}>${size}</option>`).join("")}</select>`,"doc-type-controls")}
    ${group("Text emphasis",tool("bold","Bold (Ctrl+B)","<strong>B</strong>")+tool("italic","Italic (Ctrl+I)","<em>I</em>")+tool("underline","Underline (Ctrl+U)","<u>U</u>"))}
    ${group("Paragraph alignment",tool("align-left","Align left",icon("align-left"))+tool("align-center","Align center",icon("align-center"))+tool("align-right","Align right",icon("align-right")),"doc-secondary-format")}
    ${group("Lists",tool("bullets","Bulleted list",icon("bullets"))+tool("numbers","Numbered list",icon("numbers")),"doc-secondary-format")}
    ${group("Insert",tool("link","Insert link",icon("link")),"doc-secondary-format")}
    <details class="doc-compact-more"><summary aria-label="More formatting" title="More formatting">···</summary><div class="doc-more-panel"></div></details>
  </div>`;
}

/** Keeps sticky discussions clear of the toolbar as controls wrap or browser zoom changes. @param {Element} root Document screen. @returns {Function} Disconnects size observation. */
export function observeDocumentToolbar(root){
  const toolbar=root.querySelector(".doc-toolbar"),panel=toolbar.querySelector(".doc-more-panel"),groups=[...toolbar.querySelectorAll(".doc-secondary-format")],markers=groups.map(group=>{const marker=document.createComment("format-group");group.before(marker);return marker;});
  /** Keeps a single copy of each formatting control while adapting its presentation. */
  function sync(){const compact=matchMedia("(max-width:600px)").matches;groups.forEach((group,index)=>{if(compact){if(group.parentElement!==panel)panel.append(group);}else if(group.parentElement!==toolbar)markers[index].after(group);});root.style.setProperty("--doc-toolbar-height",`${toolbar.offsetHeight}px`);}
  const observer=new ResizeObserver(sync);observer.observe(toolbar);sync();return ()=>observer.disconnect();
}

