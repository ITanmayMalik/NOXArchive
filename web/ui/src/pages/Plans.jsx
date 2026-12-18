import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import "./plans/plans-overrides.css";
import "./plans/competitor-comparison.css";
import BillingToggle from "../components/plans/BillingToggle.jsx";
import PlanCard from "../components/plans/PlanCard.jsx";
import PlanReviewDialog from "../components/plans/PlanReviewDialog.jsx";
import ComparisonTable from "../components/plans/ComparisonTable.jsx";
import FaqSection from "../components/plans/FaqSection.jsx";
import { Icon } from "../components/plans/PlanIcons.jsx";
import { CARD_PLANS, PLANS, currentPlan, ENTERPRISE_CONTACT } from "./plans/planData.js";

/** Reviewing a plan never creates a subscription. */
export default function Plans() {
  const navigate = useNavigate();
  const [annual, setAnnual] = useState(false);
  const [reviewId, setReviewId] = useState(null);
  const ownedId = currentPlan().id;
  const reviewPlan = reviewId ? PLANS[reviewId] : null;
  const openReview = (id) => {
    if (id === "guest") navigate("/projects");
    else setReviewId(id);
  };
  return (
    <section className="plans-page nox-pricing pricing-editorial">
      <header className="page-heading payment-hero">
        <h1>Plans &amp; pricing</h1>
        <p>Start free. Find the right space for your projects and your team. All prices are in CAD.</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "10px 18px", justifyContent: "center" }}>
          <Link className="plan-competitor-link" to="/plans/compare">Compare with Slack, Jira, Trello and Notion →</Link>
          <Link className="plan-competitor-link" to="/help">Help, limits guide &amp; feedback →</Link>
        </div>
      </header>
      <div className="pricing-controls">
        <div className="billing-floating-bar"><BillingToggle annual={annual} onChange={setAnnual} /></div>
        <p className="pricing-cycle-help" role="status">{annual ? "One yearly payment. Monthly equivalent shown below." : "Monthly billing. Switch to annual to save."}</p>
      </div>
      <div className="plan-grid">{CARD_PLANS.map((plan) => <PlanCard key={plan.id} plan={plan} annual={annual} owned={plan.id === ownedId} onReview={openReview} />)}</div>
      <section className="enterprise-contact" aria-labelledby="enterprise-contact-title">
        <div><h2 id="enterprise-contact-title">More than 99 seats?</h2><p>Talk to us about Enterprise, custom pricing, or higher project vault key limits.</p></div>
        <a className="button secondary" href={ENTERPRISE_CONTACT}>Contact Enterprise</a>
      </section>
      <p className="pricing-availability"><Icon name="info" /><span>Guest &amp; Free accounts are available now. Paid subscriptions and items marked coming soon are not live yet.</span></p>
      <ComparisonTable />
      <FaqSection />
      {reviewPlan && <PlanReviewDialog plan={reviewPlan} annual={annual} onClose={() => setReviewId(null)} />}
    </section>
  );
}
