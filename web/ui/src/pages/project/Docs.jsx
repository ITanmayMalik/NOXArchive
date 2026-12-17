import { useNavigate } from "react-router-dom";
import { useProjectContext } from "./context.js";
import DocsLibrary from "../docs/DocsLibrary.jsx";
import "../docs/docs-extra.css";

/** The project's own files and folders, laid out the same as Docs. */
export default function Docs() {
  const { project } = useProjectContext(), navigate = useNavigate();
  return <DocsLibrary project={project} open={(id, kind) => navigate(`/docs?${kind === "sheet" ? "sheet" : "note"}=${encodeURIComponent(id)}`)} />;
}
