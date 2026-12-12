/** Restores editor selection and scroll after a received account update rerenders the same route. @param {Function} render Host render. */
export function redrawCloudUpdate(render) {
  const active = document.activeElement,
    id = active?.id,
    value = active?.value,
    start = active?.selectionStart,
    end = active?.selectionEnd,
    scroll = [
      ...document.querySelectorAll(
        "#main,#message-scroll,.doc-scroll,.document-scroll",
      ),
    ].map((node) => ({
      id: node.id,
      className: node.className,
      top: node.scrollTop,
    })),
    pageTop = scrollY;
  let selected = null;
  const editor = document.querySelector('[contenteditable="true"]'),
    selection = getSelection();
  if (
    editor &&
    selection?.rangeCount &&
    editor.contains(selection.anchorNode)
  ) {
    const range = selection.getRangeAt(0),
      before = document.createRange();
    before.selectNodeContents(editor);
    before.setEnd(range.startContainer, range.startOffset);
    selected = {
      start: before.toString().length,
      length: range.toString().length,
    };
  }
  render();
  for (const item of scroll) {
    const node = item.id
      ? document.getElementById(item.id)
      : document.querySelector(`.${String(item.className).split(" ")[0]}`);
    if (node) node.scrollTop = item.top;
  }
  scrollTo(0, pageTop);
  const replacement = id ? document.getElementById(id) : null;
  if (replacement && replacement.value === value) {
    replacement.focus({ preventScroll: true });
    if (typeof start === "number" && replacement.setSelectionRange)
      replacement.setSelectionRange(start, end);
  }
  if (selected) {
    const next = document.querySelector('[contenteditable="true"]');
    if (next) {
      const walker = document.createTreeWalker(next, NodeFilter.SHOW_TEXT),
        range = document.createRange();
      let offset = 0,
        node,
        first = false;
      while ((node = walker.nextNode())) {
        if (!first && selected.start <= offset + node.length) {
          range.setStart(node, Math.min(node.length, selected.start - offset));
          first = true;
        }
        if (first && selected.start + selected.length <= offset + node.length) {
          range.setEnd(
            node,
            Math.max(0, selected.start + selected.length - offset),
          );
          break;
        }
        offset += node.length;
      }
      if (first) {
        next.focus({ preventScroll: true });
        selection.removeAllRanges();
        selection.addRange(range);
      }
    }
  }
}
