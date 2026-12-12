import { createContext, useContext } from "react";
/** Shared by every project tab: the project, the whole workspace and the popups/announcer owned by the page shell. */
export const ProjectContext = createContext(null);
export const useProjectContext = () => useContext(ProjectContext);
