import { useNavigate, Link } from "react-router-dom";
import markUrl from "../../../../dist/mark.svg?url";
import { loadGuestSampleWorkspace } from "../../../../dist/features/cloud/starter-workspace.js";
import { update } from "../../core/workspace.js";
import HomeBreadcrumb from "../../components/home/HomeBreadcrumb.jsx";
import HomeIcon from "../../components/home/HomeIcon.jsx";

/** Legacy firstWorkspace(): one concrete next step for an empty workspace. */
export default function FirstWorkspace() {
  const navigate = useNavigate();
  const trySample = () => update((d) => { loadGuestSampleWorkspace(d); });
  return (
    <>
      <section className="page-heading">
        <HomeBreadcrumb />
        <h1>A clear place for the work ahead.</h1>
        <p>Documents, tasks and conversations in one calm workspace.</p>
      </section>
      <section className="nox-first-workspace" aria-labelledby="nox-start-title">
        <div className="nox-start-heading">
          <img src={markUrl} width="48" height="48" alt="" />
          <div>
            <p className="nox-parent">NOX ARCHIVE · THE NOX PROJECTS</p>
            <h2 id="nox-start-title">Start with your first project.</h2>
            <p>Bring your documents, tasks and team into one place.</p>
          </div>
        </div>
        <div className="nox-start-features">
          <div><HomeIcon name="note" /><strong>Keep the context</strong><p>Write, import and discuss documents.</p></div>
          <div><HomeIcon name="work" /><strong>Move work forward</strong><p>Plan tasks, sprints and priorities.</p></div>
          <div><HomeIcon name="chats" /><strong>Stay connected</strong><p>Sign in to bring your team together.</p></div>
        </div>
        <div className="nox-start-actions">
          <button type="button" className="button primary" data-action="new-project" onClick={() => navigate("/projects?new=1")}><HomeIcon name="plus" /> Create project</button>
          <button type="button" className="button secondary" onClick={trySample}>Try sample project</button>
          <Link className="button secondary" to="/docs">Open documents</Link>
        </div>
      </section>
    </>
  );
}
