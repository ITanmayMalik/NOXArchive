// What the formula being typed is asking for: a function name, an argument hint, or a cell reference.
import { FUNCTION_DOCS } from "./functions.js";

const COMMON = ["SUM", "AVERAGE", "COUNT", "MIN", "MAX", "IF", "VLOOKUP", "COUNTIF"];

/** @returns {{partial:{start:number,text:string}|null, call:{name:string,arg:number}|null, inString:boolean}|null} null when this is not a formula. */
export function formulaContext(text, caret = text.length) {
  if (text[0] !== "=" || caret < 1) return null;
  const s = text.slice(0, caret), stack = [];
  let inString = false, word = "";
  for (let i = 1; i < s.length; i++) {
    const ch = s[i];
    if (ch === '"') { inString = !inString; word = ""; continue; }
    if (inString) continue;
    if (/[A-Za-z0-9_$]/.test(ch)) { word += ch; continue; }
    if (ch === "(") stack.push({ name: word.toUpperCase(), arg: 0 });
    else if (ch === ")") stack.pop();
    else if (ch === "," && stack.length) stack[stack.length - 1].arg++;
    word = "";
  }
  // No function names inside a quoted tab name, which would otherwise look like the start of one.
  const quoted = (s.replace(/"[^"]*"/g, "").split("'").length - 1) % 2 === 1;
  const m = inString || quoted ? null : /(^=|[=(,+\-*/^&<>]\s*)([A-Za-z]*)$/.exec(s);
  const call = [...stack].reverse().find((f) => f.name) ?? null;
  return { partial: m ? { start: s.length - m[2].length, text: m[2] } : null, call, inString };
}

/** Functions to offer at the caret. A bare "=" offers the common ones. */
export function suggestions(text, caret = text.length, limit = Infinity) {
  const at = formulaContext(text, caret);
  if (!at?.partial) return [];
  const q = at.partial.text.toUpperCase();
  // A bare "=" lists every function, the everyday ones first.
  if (!q) return text === "=" ? [...COMMON.map((n) => FUNCTION_DOCS.find((d) => d[0] === n)), ...FUNCTION_DOCS.filter((d) => !COMMON.includes(d[0])).sort((a, b) => a[0].localeCompare(b[0]))] : [];
  return FUNCTION_DOCS.filter((d) => d[0].startsWith(q)).slice(0, limit);
}

/** Puts `name(` in place of the partial word. */
export function accept(text, caret, name) {
  const at = formulaContext(text, caret), start = at?.partial?.start ?? caret;
  const rest = text.slice(caret), head = `${text.slice(0, start)}${name}(`;
  return { text: head + (rest[0] === "(" ? rest.slice(1) : rest), caret: head.length };
}

/** True when a cell click should write that cell's address here. */
export function canPoint(text, caret = text.length) {
  const at = formulaContext(text, caret);
  return !!at && !at.inString && /[=(,+\-*/^&<>:]\s*$/.test(text.slice(0, caret));
}
