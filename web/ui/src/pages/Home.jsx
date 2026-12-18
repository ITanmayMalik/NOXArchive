import { useNavigate } from "react-router-dom";
import { totals } from "../../../dist/store.js";
import { shortcutReferences } from "../../../dist/features/workspace-shortcuts.js";
import { useWorkspace } from "../core/workspace.js";
import FirstWorkspace from "./home/FirstWorkspace.jsx";
import HomeBreadcrumb from "../components/home/HomeBreadcrumb.jsx";
import HomeIcon from "../components/home/HomeIcon.jsx";
import HomeTabs from "../components/home/HomeTabs.jsx";
import OnboardingCard from "../components/home/OnboardingCard.jsx";
import ActivityFeed from "../components/home/ActivityFeed.jsx";
import ProjectCard from "../components/home/ProjectCard.jsx";
import TaskRow from "../components/home/TaskRow.jsx";
import DocumentLink from "../components/home/DocumentLink.jsx";

/** Legacy home(): personal overview with summary, projects, assigned work and documents. */
export default function Home() {
  const state = useWorkspace();
  const navigate = useNavigate();
  if (!state.projects.length && !state.notes.length) return <FirstWorkspace />;

  const points = totals(state.tasks);
  const mine = state.tasks.filter((task) => task.assignee === "You" && task.status !== "Done");
  const recent = shortcutReferences(state, "recent");
  const recentProjects = recent
    .filter((item) => item.kind === "project")
    .map((item) => state.projects.find((project) => project.id === item.id))
    .filter(Boolean);
  const recentNotes = recent
    .filter((item) => item.kind === "note")
    .map((item) => state.notes.find((note) => note.id === item.id))
    .filter(Boolean);
  const projects = (recentProjects.length ? recentProjects : state.projects).slice(0, 3);
  const documents = (recentNotes.length ? recentNotes : state.notes).slice(0, 4);

  return (
    <>
      <section className="page-heading">
        <HomeBreadcrumb />
        <div className="heading-row">
          <div>
            <h1>Your projects</h1>
            <p>Pick up your work, documents and conversations.</p>
          </div>
          <button className="button primary" data-action="new-project" onClick={() => navigate("/projects")}><HomeIcon name="plus" /> Create project</button>
        </div>
      </section>
      <HomeTabs />
      <OnboardingCard state={state} />
      <dl className="summary-strip" aria-label="Workspace summary">
        <div><dt>Projects</dt><dd>{state.projects.length}</dd></div>
        <div><dt>Assigned to you</dt><dd>{mine.length}</dd></div>
        <div><dt>Story points completed</dt><dd>{points.done} / {points.total}</dd></div>
      </dl>
      <section className="section-block">
        <div className="section-heading">
          <h2>{recentProjects.length ? "Recent projects" : "Projects"}</h2>
          <a href="/projects">View all projects</a>
        </div>
        <div className="project-grid">
          {projects.map((project) => <ProjectCard key={project.id} project={project} state={state} />)}
        </div>
      </section>
      <div className="home-lower">
        <section className="panel">
          <div className="section-heading">
            <h2>Assigned to you</h2>
            <a href="/projects">Browse projects</a>
          </div>
          {mine.slice(0, 5).map((task) => <TaskRow key={task.id} task={task} state={state} />)}
          {!mine.length && <p className="empty-small">No open assignments.</p>}
        </section>
        <section className="panel">
          <div className="section-heading">
            <h2>{recentNotes.length ? "Recent documents" : "Documents"}</h2>
            <a href="/docs">View all documents</a>
          </div>
          {documents.map((note) => <DocumentLink key={note.id} note={note} state={state} />)}
        </section>
      </div>
      <ActivityFeed state={state} />
    </>
  );
}
