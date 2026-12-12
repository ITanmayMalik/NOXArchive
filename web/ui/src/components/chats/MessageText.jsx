import { memo } from "react";
import { linkParts, markParts } from "../../pages/chats/logic.js";
/** Renders message text as React text nodes. Only http(s) links become anchors; nothing is injected as HTML. */
export default memo(function MessageText({ text, query = "" }) {
  return <>{linkParts(text).map((part, i) => {
    const inner = markParts(part.text, query).map((s, j) => (j % 2 ? <mark key={j}>{s}</mark> : s));
    return part.href ? <a key={i} href={part.href} target="_blank" rel="noopener noreferrer nofollow">{inner}</a> : <span key={i}>{inner}</span>;
  })}</>;
});
