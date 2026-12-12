import { projectIcon } from "../../../../dist/features/project-create-data.js";
import { markupNodes } from "./markup.js";

/** Legacy project identity badge, rendered from the same projectIcon() markup as the old site.
 * @param {{project: object}} props Project record or draft-like { icon, color, iconPhoto }.
 * @returns {JSX.Element} Badge markup. */
export default function ProjectMark({ project }) {
  return <>{markupNodes(projectIcon(project ?? {}))}</>;
}
