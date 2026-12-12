import { Link } from "react-router-dom";

/** Legacy breadcrumbs(items, "eyebrow") markup for the Home page. */
export default function HomeBreadcrumb() {
  return (
    <nav className="eyebrow functional-breadcrumbs" aria-label="Breadcrumb">
      <ol>
        <li><Link to="/home">Workspace</Link></li>
        <li><span aria-hidden="true">/</span><span aria-current="page">Home</span></li>
      </ol>
    </nav>
  );
}
