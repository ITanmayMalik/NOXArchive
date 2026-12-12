import { createElement } from "react";
import { PROJECT_ICON_IDS, resolveProjectIcon, projectIconSvg } from "../../../../dist/features/project-icons.js";
import { PROJECT_COLORS } from "../../../../dist/features/project-create-data.js";
import { profilePhoto } from "../../../../dist/features/profile.js";

const LEGACY_ICONS = ["✳", "◈", "◒", "▦", "⚑", "✦", "⌘", "◎"];
const glyphCache = new Map();

/** Converts a DOM attribute list to React props (aria-/data- keep their names). */
function reactProps(node) {
  const props = {};
  for (const { name, value } of node.attributes) {
    const key = /^(aria|data)-/.test(name) ? name : name.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    props[key] = value;
  }
  return props;
}

/** Builds the trusted static icon sheet glyph as React elements (no HTML insertion). */
function glyphFor(id) {
  if (!glyphCache.has(id)) {
    const root = new DOMParser().parseFromString(projectIconSvg(id), "image/svg+xml").documentElement;
    glyphCache.set(id, createElement("svg", reactProps(root), ...[...root.children].map((node, i) => createElement(node.localName, { key: i, ...reactProps(node) }))));
  }
  return glyphCache.get(id);
}

/** Legacy projectIcon(): photo, legacy character, or sheet glyph inside a coloured chip. */
export default function ProjectMark({ project }) {
  const photo = profilePhoto(project?.iconPhoto);
  const color = PROJECT_COLORS.includes(project?.color) ? project.color : "violet";
  const legacy = LEGACY_ICONS.includes(project?.icon) ? project.icon : null;
  const id = resolveProjectIcon(project?.icon) || PROJECT_ICON_IDS[0];
  return (
    <span className={`project-mark project-identity-icon ${color}`} aria-hidden="true">
      {photo ? <img src={photo} alt="" width="38" height="38" /> : legacy ? legacy : glyphFor(id)}
    </span>
  );
}
