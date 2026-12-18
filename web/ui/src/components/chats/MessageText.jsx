import { memo } from "react";
import FileIcon from "../docs/FileIcon.jsx";
import { markParts, messageParts } from "../../pages/chats/logic.js";
/** Renders message text as React text nodes, http(s) URLs, `@mention` chips, and project-scoped `#doc` embeds opening in a new tab. */
export default memo(function MessageText({ text, query = "", projectDocs = [], mentionOpts = null }) {
  const highlight = (str) => markParts(str, query).map((s, j) => (j % 2 ? <mark key={j}>{s}</mark> : s));
  return <>{messageParts(text, projectDocs, mentionOpts).map((part, i) => {
    if (part.doc) {
      const tip = part.doc.folder ? `${part.doc.title} (${part.doc.folder}) · Opens in a new tab` : `${part.doc.title} · Opens in a new tab`;
      return (
        <a key={i} href={part.doc.href} target="_blank" rel="noopener noreferrer" className="chat-doc-embed" title={tip} onClick={(e) => e.stopPropagation()}>
          <FileIcon kind={part.doc.kind} />
          <span className="chat-doc-embed-name">{highlight(part.doc.title)}</span>
          {part.doc.folder && <span className="chat-doc-embed-folder">{part.doc.folder}</span>}
        </a>
      );
    }
    if (part.mention) {
      return (
        <span key={i} className={`chat-mention-chip${part.mention.isSelf ? " is-self" : ""}${part.mention.isEveryone ? " is-everyone" : ""}`}>
          {highlight(part.text)}
        </span>
      );
    }
    const inner = highlight(part.text);
    return part.href ? <a key={i} href={part.href} target="_blank" rel="noopener noreferrer nofollow" onClick={(e) => e.stopPropagation()}>{inner}</a> : <span key={i}>{inner}</span>;
  })}</>;
});
