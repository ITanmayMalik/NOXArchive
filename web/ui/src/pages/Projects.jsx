import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useWorkspace } from "../core/workspace.js";
import { icon } from "../../../dist/icons.js";
import ProjectCard from "../components/projects/ProjectCard.jsx";
import CreateProjectDialog from "../components/projects/CreateProjectDialog.jsx";
import LegacyModal from "../components/projects/LegacyModal.jsx";
import { markupNodes } from "../components/projects/markup.js";
import {
  ensureProjectCapacity,
  groupTasksByProject,
  showToast,
  toggleProjectStar,
} from "./projects/projectsModel.js";

const NONE = [];

/** Projects directory: the legacy overview.js projects() markup and classes, with the same create, star and open actions.
 * @returns {JSX.Element} Page content for #main. */
export default function Projects() {
  const projects = useWorkspace((s) => s.projects) ?? NONE;
  const tasks = useWorkspace((s) => s.tasks) ?? NONE;
  const starred = useWorkspace((s) => s.starred) ?? NONE;
  const [query, setQuery] = useState("");
  // null | "create" | { limit: message }
  const [modal, setModal] = useState(null);
  const navigate = useNavigate();
  const [qp, setQp] = useSearchParams();

  const tasksByProject = useMemo(() => groupTasksByProject(tasks), [tasks]);
  const starredIds = useMemo(
    () => new Set(starred.filter((item) => item.kind === "project").map((item) => item.id)),
    [starred],
  );
  const needle = query.toLowerCase();
  const visible = projects.filter((project) => project.name.toLowerCase().includes(needle));

  useEffect(() => { if (qp.get("new")) { openCreate(); setQp({}, { replace: true }); } }, []); // eslint-disable-line react-hooks/exhaustive-deps (command palette: New project)

  /** Opens the create dialog, or the legacy "Project limit reached" dialog when the plan is full. */
  function openCreate() {
    try {
      ensureProjectCapacity();
      setModal("create");
    } catch (reason) {
      setModal({ limit: reason.message });
    }
  }

  return (
    <>
      <section className="page-heading">
        <nav className="eyebrow functional-breadcrumbs" aria-label="Breadcrumb">
          <ol>
            <li><a href="/">Home</a></li>
            <li><span aria-hidden="true">/</span><span aria-current="page">Projects</span></li>
          </ol>
        </nav>
        <div className="heading-row">
          <div>
            <h1>Projects</h1>
            <p>Browse your team’s workspaces, documents and conversations.</p>
          </div>
          <button className="button primary" data-action="new-project" onClick={openCreate}>
            {markupNodes(icon("plus"))} Create project
          </button>
        </div>
      </section>
      <label className="search-field">
        {markupNodes(icon("search"))}
        <input
          type="search"
          id="project-search"
          placeholder="Find a project"
          value={query}
          maxLength={80}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Find a project"
        />
      </label>
      <div className="project-grid project-directory">
        {visible.length ? (
          visible.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              tasks={tasksByProject.get(project.id) ?? NONE}
              starred={starredIds.has(project.id)}
              onOpen={(item) => navigate(`/project/${encodeURIComponent(item.id)}`)}
              onToggleStar={(item) => showToast(toggleProjectStar(item.id))}
            />
          ))
        ) : !query.trim() && projects.length === 0 ? (
          <div className="empty-state">
            <h2>No projects yet</h2>
            <p>Create your first project to organize work items, documents, and sprints.</p>
            <button type="button" className="button primary" style={{ marginTop: "12px" }} onClick={openCreate}>Create project</button>
          </div>
        ) : (
          <div className="empty-state">
            <h2>No matching projects</h2>
            <p>Try another search term, or create a new project.</p>
            <button type="button" className="button secondary" style={{ marginTop: "12px" }} onClick={() => setQuery("")}>Clear search</button>
          </div>
        )}
      </div>

      {modal === "create" && (
        <CreateProjectDialog
          onClose={() => setModal(null)}
          onCreated={(project) => {
            setModal(null);
            const invites = project.pendingInvites.length;
            showToast(invites ? `Project created. ${invites} email ${invites === 1 ? "invitation" : "invitations"} saved as pending.` : "Project created.");
            navigate(`/project/${encodeURIComponent(project.id)}/summary`);
          }}
        />
      )}
      {modal?.limit && (
        <LegacyModal title="Project limit reached" onClose={() => setModal(null)}>
          <p>{modal.limit}</p>
          <button
            className="button primary"
            data-action="view-plans"
            onClick={() => {
              setModal(null);
              navigate("/plans");
            }}
          >
            View plans
          </button>
        </LegacyModal>
      )}
    </>
  );
}
