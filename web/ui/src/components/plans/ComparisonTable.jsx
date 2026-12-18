import { CARD_PLANS, comparisonCell, planFeatures } from "../../pages/plans/planData.js";
import { FeatureStatus } from "./PlanIcons.jsx";

/** Legacy planComparison() markup, built from the same data as the cards. */
export default function ComparisonTable() {
  const features = CARD_PLANS.map(planFeatures);
  return (
    <section className="plan-comparison" aria-labelledby="plan-comparison-title">
      <header>
        <h2 id="plan-comparison-title">Compare the details</h2>
        <p>A check means included. An X means unavailable on that plan.</p>
      </header>
      <div className="plan-comparison-scroll" role="region" aria-label="Plan feature comparison" tabIndex={0}>
        <table className="plan-comparison-table-five">
          <caption className="sr-only">NOX Archive account plan features and limits</caption>
          <thead>
            <tr>
              <th scope="col">Feature</th>
              {CARD_PLANS.map((plan) => <th scope="col" key={plan.id}>{plan.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {features[0].map((row, index) => (
              <tr key={row.name}>
                <th scope="row">{row.name}</th>
                {CARD_PLANS.map((plan, column) => {
                  const value = features[column][index];
                  return (
                    <td key={plan.id}>
                      <span className={`plan-comparison-status ${value.included ? "" : "plan-feature-unavailable"}`}>
                        <FeatureStatus included={value.included} announce={index < 3} />
                        <span>{comparisonCell(plan, index, value)}</span>
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="comparison-footnote">Owned and joined projects count toward Free’s 5-project limit. Storage and vault key caps are pooled per workspace/project (never per member). Upgrading keeps your existing projects and chat history in the same account. Items marked coming soon are not yet live.</p>
    </section>
  );
}
