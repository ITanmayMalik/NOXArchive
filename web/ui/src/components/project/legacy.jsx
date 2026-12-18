import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { icon } from "../../../../dist/icons.js";
import { projectIconSvg, resolveProjectIcon } from "../../../../dist/features/project-icons.js";
import { PROJECT_ICONS, PROJECT_COLORS } from "../../../../dist/features/project-create-data.js";
import { profilePhoto } from "../../../../dist/features/profile.js";
import { initials } from "../../../../dist/store.js";
import { svgElement } from "./svg.jsx";

/** Legacy decorative icon (icons.js output) as React elements. @param {{name:string}} props */
export const Icon = ({ name }) => svgElement(icon(name));

/** Legacy project badge: <span class="project-mark project-identity-icon {color}">. */
export function ProjectMark({ project }) {
  const photo = profilePhoto(project?.iconPhoto), color = PROJECT_COLORS.includes(project?.color) ? project.color : "violet";
  const id = resolveProjectIcon(project?.icon) || PROJECT_ICONS[0];
  return <span className={`project-mark project-identity-icon ${color}`} aria-hidden="true">{photo ? <img src={photo} alt="" width="38" height="38" /> : svgElement(projectIconSvg(id))}</span>;
}

/** Legacy breadcrumbs(): <nav class="{className} functional-breadcrumbs"><ol>…</ol></nav>. Hash links become router links. */
export function Breadcrumbs({ items, className = "page-breadcrumbs" }) {
  return (
    <nav className={`${className} functional-breadcrumbs`} aria-label="Breadcrumb"><ol>
      {items.map((item, index) => <li key={index}>{index ? <span aria-hidden="true">/</span> : null}{item.to ? <Link to={item.to}>{item.label}</Link> : <span aria-current="page">{item.label}</span>}</li>)}
    </ol></nav>
  );
}

/** Avatar badge as rendered by legacy work.js. */
export const Avatar = ({ name }) => { const label = name || "Unassigned"; return <span className={`avatar tiny ${label === "You" ? "mine" : "blue"}`} title={label} aria-label={`Assigned to ${label}`}>{initials(label)}</span>; };

/** Renders into the shell's shared native <dialog id="modal"> exactly like legacy dialog(): heading + body. `fixed` adds a class that pins one size. */
export function Modal({ title, onClose, onBeforeClose, fixed = false, children }) {
  const host = document.getElementById("modal"), close = useRef(onClose), beforeClose = useRef(onBeforeClose);
  close.current = onClose; beforeClose.current = onBeforeClose;
  useEffect(() => {
    if (!host) return;
    host.classList.remove("command-palette");
    if (fixed) host.classList.add("project-fixed-dialog");
    const onNativeClose = () => close.current();
    const onCancel = (e) => { if (beforeClose.current?.() === false) e.preventDefault(); };
    host.addEventListener("close", onNativeClose);
    host.addEventListener("cancel", onCancel);
    host.showModal();
    (fixed ? host.querySelector('[role="tab"][aria-selected="true"]') : host.querySelector("input,textarea,select"))?.focus({ preventScroll: true });
    return () => { host.removeEventListener("close", onNativeClose); host.removeEventListener("cancel", onCancel); host.classList.remove("project-fixed-dialog"); if (host.open) host.close(); };
  }, [host, fixed]);
  if (!host) return null;
  return createPortal(<>
    <div className="modal-heading"><h2 id="modal-title">{title}</h2><button type="button" className="icon-button" aria-label="Close dialog" onClick={() => { if (beforeClose.current?.() !== false) host.close(); }}><Icon name="close" /></button></div>
    {children}
  </>, host);
}
