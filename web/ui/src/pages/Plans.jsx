import { useEffect, useState } from "react";
import "./plans/plans-overrides.css";
import BillingToggle from "../components/plans/BillingToggle.jsx";
import PlanCard from "../components/plans/PlanCard.jsx";
import PlanReviewDialog from "../components/plans/PlanReviewDialog.jsx";
import ComparisonTable from "../components/plans/ComparisonTable.jsx";
import FaqSection from "../components/plans/FaqSection.jsx";
import { Icon } from "../components/plans/PlanIcons.jsx";
import { CARD_PLANS, PLANS, currentPlan, ENTERPRISE_CONTACT } from "./plans/planData.js";

/** Legacy plansScreen() markup. Preview only: reviewing a plan never creates a subscription. */
export default function Plans() {
  const [annual, setAnnual] = useState(false);
  const [reviewId, setReviewId] = useState(null);
  const ownedId = currentPlan().id;
  const reviewPlan = reviewId ? PLANS[reviewId] : null;

  // Legacy pricing CSS is scoped to body[data-view="plans"]; set it while this page is mounted.
  useEffect(() => {
    const previous = document.body.dataset.view;
    document.body.dataset.view = "plans";
    return () => {
      if (previous === undefined) delete document.body.dataset.view;
      else document.body.dataset.view = previous;
    };
  }, []);

  return (
    <section className="plans-page nox-pricing pricing-editorial">
      <header className="page-heading payment-hero">
        <h1>Plans &amp; pricing</h1>
        <p>Start free. Find the right space for your projects and your team.</p>
      </header>
      <div className="pricing-controls">
        <div className="billing-floating-bar">
          <BillingToggle annual={annual} onChange={setAnnual} />
        </div>
        <p className="pricing-cycle-help" role="status">
          {annual ? "One yearly payment. Monthly equivalent shown below." : "Monthly billing. Switch to annual to save."}
        </p>
      </div>
      <div className="plan-grid">
        {CARD_PLANS.map((plan) => (
          <PlanCard key={plan.id} plan={plan} annual={annual} owned={plan.id === ownedId} onReview={setReviewId} />
        ))}
      </div>
      <section className="enterprise-contact" aria-labelledby="enterprise-contact-title">
        <div>
          <h2 id="enterprise-contact-title">More than 99 seats?</h2>
          <p>Talk to us about Enterprise, custom pricing and partnerships.</p>
        </div>
        <a className="button secondary" href={ENTERPRISE_CONTACT}>Contact Enterprise</a>
      </section>
      <p className="pricing-availability">
        <Icon name="info" />
        <span>Free accounts are available now. Paid subscriptions are coming soon.</span>
      </p>
      <ComparisonTable />
      <FaqSection />
      {reviewPlan && <PlanReviewDialog plan={reviewPlan} annual={annual} onClose={() => setReviewId(null)} />}
    </section>
  );
}
