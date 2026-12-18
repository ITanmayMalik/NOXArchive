import { useCountUp } from "../../pages/plans/useCountUp.js";
import { pricingBreakdown, price, planTitle, planDescription, planFeatures, signedInAccount } from "../../pages/plans/planData.js";
import { FeatureStatus } from "./PlanIcons.jsx";

/** Renders one tier card with consistent CAD pricing, dark-green CTA, and full 12-item checklist. */
export default function PlanCard({ plan, annual, owned, onReview }) {
  const premium = plan.id === "premium";
  const guest = plan.id === "guest";
  const paid = plan.monthlyCents > 0;
  const bill = pricingBreakdown(plan, annual);
  const shown = useCountUp(paid ? bill.total : 0);
  const name = planTitle(plan);
  const cta = guest
    ? owned ? "Continue as guest" : "Use guest mode"
    : paid
      ? `Review ${name}`
      : signedInAccount() ? "View Free details" : "Create free account";

  return (
    <article className={`plan-card ${premium ? "plan-recommended" : ""}`} data-plan-card={plan.id} aria-labelledby={`plan-name-${plan.id}`}>
      <div className="plan-card-content">
        <header>
          <div className="plan-title-line">
            <h2 id={`plan-name-${plan.id}`}>{name}</h2>
            {premium && <span className="plan-recommendation">Best for most teams</span>}
            {owned && <span className="plan-current-badge">Owned</span>}
          </div>
          <p>{planDescription(plan)}</p>
        </header>
        {paid ? (
          <div className="plan-pricing">
            <div className="plan-price">
              <strong>{price(shown)}</strong>
              <span>/ {plan.perSeat ? "person / " : ""}{annual ? "year" : "month"}</span>
            </div>
            <p className="plan-price-detail">{annual ? `${price(bill.monthlyEquivalent)}/${plan.perSeat ? "person/" : ""}month equivalent · billed yearly` : "Billed monthly"}</p>
            <p className="plan-savings-line">
              {annual
                ? `Save ${price(bill.totalSaving)}${plan.perSeat ? " per person" : ""} a year${plan.perSeat ? " · 10% off at 11+ seats" : ""}`
                : plan.perSeat
                  ? `Min. 2 seats · 10% off at 11+ seats`
                  : `Save ${plan.annualDiscount}% with annual`}
            </p>
          </div>
        ) : guest ? (
          <div className="plan-pricing plan-free-pricing">
            <div className="plan-price"><strong>CA$0</strong><span>no account</span></div>
            <p className="plan-price-detail">Local browser/device storage only.</p>
            <p className="plan-savings-line plan-savings-free">Zero server writes, sync, or backup.</p>
          </div>
        ) : (
          <div className="plan-pricing plan-free-pricing">
            <div className="plan-price"><strong>CA$0</strong><span>/ {annual ? "year" : "month"}</span></div>
            <p className="plan-price-detail">Free forever. No card needed.</p>
            <p className="plan-savings-line">200 MB pooled workspace storage.</p>
          </div>
        )}
        <button type="button" className="button primary plan-review-button" data-plan-review={plan.id} onClick={() => onReview(plan.id)}>
          {cta}
        </button>
        <div className="plan-feature-heading">Features &amp; limits</div>
        <ul className="plan-feature-list">
          {planFeatures(plan).map((feature) => (
            <li key={feature.name} className={feature.included ? "plan-feature-included" : "plan-feature-unavailable"} data-feature={feature.name} data-included={String(feature.included)}>
              <FeatureStatus included={feature.included} />
              <span>{feature.label}</span>
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}
