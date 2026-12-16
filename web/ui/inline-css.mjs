// Overview pages get one trimmed, built-in stylesheet, so nothing has to download before they paint.
// Same source files and order as before, keeping only rules these pages can match.
import { readFileSync, writeFileSync } from 'node:fs';
import postcss from 'postcss';

export function inlineCss(root, pages) {
  const read = (path) => readFileSync(root + path, 'utf8');
  // Every word in the pages and their scripts, so classes added while running are kept too.
  const scripts = ['/legal/legal-app.js', '/legal/selection-motion.js', '/legal/theme-wave.js'];
  const words = new Set([...pages.map((p) => read(p)), ...scripts.map(read)].join(' ').match(/[A-Za-z_][\w-]*/g));
  const matches = (selector) => {
    // Lists inside :not(), :is() and attribute values are ignored, which only ever keeps more.
    let s = selector.replace(/\[[^\]]*\]/g, '');
    for (let last = ''; last !== s; ) [last, s] = [s, s.replace(/:[\w-]+\([^()]*\)/g, '')];
    return (s.match(/[.#][A-Za-z_][\w-]*/g) || []).every((name) => words.has(name.slice(1)));
  };
  const trim = (css) => {
    const tree = postcss.parse(css);
    tree.walkComments((comment) => comment.remove());
    tree.walkRules((rule) => {
      if (rule.parent.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return;
      const kept = rule.selectors.filter(matches);
      if (kept.length) rule.selectors = kept;
      else rule.remove();
    });
    tree.walkAtRules((at) => { if (at.nodes && !at.nodes.length) at.remove(); });
    return tree.toString().replace(/\n\s*/g, '');
  };
  const cache = new Map();
  for (const page of pages) {
    let html = read(page);
    const links = [...html.matchAll(/<link rel="stylesheet"[^>]*href="([^"]+)">/g)];
    const key = links.map((l) => l[1]).join();
    if (!cache.has(key)) cache.set(key, '<style>' + links.map((l) => trim(read(l[1]))).join('') + '</style>');
    links.forEach((l, i) => { html = html.replace(l[0], () => (i ? '' : cache.get(key))); });
    writeFileSync(root + page, html);
  }
}
