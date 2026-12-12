import { memo, useMemo } from "react";
import { icon } from "../../../../dist/icons.js";
import { projectIcon } from "../../../../dist/features/project-create-data.js";
import { markupNodes } from "../projects/markup.js";

const cache = new Map();
/** Legacy icon() glyph rendered as React elements (no raw HTML injection). */
export default memo(function Icon({ name }) {
  let nodes = cache.get(name); if (!nodes) { nodes = markupNodes(icon(name)); cache.set(name, nodes); }
  return <>{nodes}</>;
});
/** Legacy project icon (coloured mark) for a project chat. */
export const ProjectGlyph = memo(function ProjectGlyph({ glyph, color, photo }) {
  const nodes = useMemo(() => markupNodes(projectIcon({ icon: glyph, color, iconPhoto: photo })), [glyph, color, photo]);
  return <>{nodes}</>;
});
export const initials = (name = "") => name.split(" ").filter(Boolean).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
