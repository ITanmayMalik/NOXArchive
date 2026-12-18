import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BUSINESS_SEATS, ENTERPRISE_CONTACT, planTitle, price, pricingBreakdown, seatQuote, signedInAccount, storageLabel } from "../../pages/plans/planData.js";
import { Icon } from "./PlanIcons.jsx";

const { minimum: MIN, maximum: MAX } = BUSINESS_SEATS;

/** Legacy planReview() markup rendered into the shell's native #modal dialog. Never starts checkout. */
export default function PlanReviewDialog({ plan, annual, onClose }) {
  const host = document.getElementById("modal");
  const closeRef = useRef(onClose);
  const [draft, setDraft] = useState(String(MIN));

  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    if (!host) return undefined;
    if (!host.open) host.showModal();
    const handleClose = () => closeRef.current();
    host.addEventListener("close", handleClose);
    return () => {
      host.removeEventListener("close", handleClose);
      if (host.open) host.close();
    };
  }, [host]);

  if (!host) return null;
  const dismiss = () => host.close();

  const paid = plan.monthlyCents > 0;
  const business = Boolean(plan.perSeat);
  const parsed = Number(draft);
  const valid = !business || (/^\d+$/.test(draft) && parsed >= MIN && parsed <= MAX);
  const seats = business ? parsed : 1;
  const quote = valid ? seatQuote(plan, annual, seats) : null;
  const bill = pricingBreakdown(plan, annual);
  const signed = Boolean(signedInAccount());
  const period = annual ? "year" : "month";
  const name = planTitle(plan);
  const title = plan.id === "free" ? "Create your free account" : "Review your plan";
  const step = (delta) => setDraft(String(Math.min(MAX, Math.max(MIN, (valid ? parsed : MIN) + delta))));

  const body = (
    <>
      <div className="modal-heading">
        <h2 id="modal-title">{title}</h2>
        <button className="icon-button" type="button" data-action="close-modal" aria-label="Close dialog" onClick={dismiss}><Icon name="close" /></button>
      </div>
      <section className="payment-review" data-seat-count={quote ? quote.quantity : seats} data-annual={String(annual)}>
        <div className="payment-review-heading">
          <span className="payment-plan-symbol"><Icon name={plan.id === "premium" ? "star" : plan.id === "business" ? "work" : "projects"} /></span>
          <div>
            <p className="payment-eyebrow">Your next workspace</p>
            <h3>{name}</h3>
            <p>{paid ? (annual ? "Annual subscription" : "Monthly subscription") : "Free account"}</p>
          </div>
          {paid && annual && <span className="payment-saving">Annual billing</span>}
        </div>
        <div className="payment-review-surface">
          {business && (
            <>
              <div className="business-seat-picker">
                <div>
                  <label htmlFor="business-seat-count">Team size</label>
                  <p>Including you · 2 to 99 people</p>
                </div>
                <div className="business-seat-stepper" role="group" aria-label="Business seat quantity">
                  <button type="button" className="icon-button" aria-label="Remove one seat" disabled={valid && seats === MIN} onClick={() => step(-1)}>−</button>
                  <input
                    id="business-seat-count"
                    type="number"
                    inputMode="numeric"
                    aria-label="Seat count"
                    aria-describedby="business-seat-help business-seat-error"
                    aria-invalid={!valid}
                    min={MIN}
                    max={MAX}
                    step={1}
                    value={draft}
                    required
                    onChange={(event) => setDraft(event.target.value)}
                  />
                  <button type="button" className="icon-button" aria-label="Add one seat" disabled={valid && seats === MAX} onClick={() => step(1)}>+</button>
                </div>
              </div>
              <p id="business-seat-help" className="business-seat-help">
                11+ seats unlock 10% off your total. <a href={ENTERPRISE_CONTACT}>Need 100+ seats? Contact Enterprise</a>.
              </p>
              <p id="business-seat-error" className="form-error" role="alert">{valid ? "" : "Enter a whole number from 2 to 99."}</p>
              <p className="business-seat-unit" aria-live="polite">
                {valid ? `${seats} × ${price(quote.unit)} per person/${period}` : "Quote unavailable until the seat count is valid."}
              </p>
            </>
          )}
          <dl className="payment-summary-lines">
            <div><dt>Projects</dt><dd>{plan.projects === null ? "Unlimited" : `${plan.projects} total`}</dd></div>
            <div><dt>People per project</dt><dd>{plan.perSeat ? `Up to ${plan.members} (2–99 owner-bought seats)` : plan.id === "solo" ? `Up to ${plan.members} (individual account)` : `Up to ${plan.members}`}</dd></div>
            <div><dt>Notes &amp; storage</dt><dd>{plan.noteBytes / 1_000_000} MB/note · {plan.uploadBytes / 1_000_000} MB/upload · {storageLabel(plan)}</dd></div>
            <div><dt>Encrypted vault</dt><dd>{plan.vault ? `Included · up to ${plan.vaultKeys} keys/project${plan.vaultKeys >= 50 ? " (contact for more)" : ""}` : "Not included"}</dd></div>
          </dl>
          {paid && valid && (
            <dl className="payment-price-breakdown">
              <div><dt>Monthly rate × {annual ? 12 : 1} / {period}</dt><dd>{price(bill.standard * seats)}</dd></div>
              {bill.launchSaving > 0 && <div className="payment-discount"><dt>Launch saving ({plan.launchDiscount}%)</dt><dd>−{price(bill.launchSaving * seats)}</dd></div>}
              {annual && <div className="payment-discount"><dt>Annual saving ({bill.savingPercent}%)</dt><dd>−{price(bill.annualSaving * seats)}</dd></div>}
              {quote.discount > 0 && <div className="payment-discount"><dt>Team discount (10% · 11+ seats)</dt><dd>−{price(quote.discount)}</dd></div>}
              <div className="payment-combined-saving"><dt>Total saved</dt><dd>{price(bill.totalSaving * seats + quote.discount)}</dd></div>
            </dl>
          )}
          <div className="payment-review-total">
            <div>
              <span>{paid ? (annual ? "Annual total" : "Monthly total") : "Account cost"}</span>
              <strong>{quote ? price(quote.total) : "-"}</strong>
            </div>
            <p>
              {!quote
                ? "Enter a valid seat count to calculate pricing."
                : !paid
                  ? "Create an account to use Free. No payment or card required."
                  : annual
                    ? `One payment of ${price(quote.total)} per year · ${price(Math.round(quote.total / 12))}/month equivalent · saves ${price(seatQuote(plan, false, quote.quantity).total * 12 - quote.total)} versus monthly`
                    : `Billed monthly at ${price(quote.total)}`}
            </p>
          </div>
        </div>
        <p className="payment-review-state">
          <Icon name="info" />
          <span>{paid ? "Paid subscriptions are coming soon. This review does not charge you or activate a plan." : "Free only requires an account. Use your Android account or create a free NOX Archive account. No checkout is needed."}</span>
        </p>
        <div className="payment-review-actions">
          <button type="button" className="button secondary" data-action="close-modal" onClick={dismiss}>Back to plans</button>
          {paid ? (
            <button type="button" className="button primary" disabled title="Paid subscriptions are coming soon">Paid plans coming soon</button>
          ) : signed ? (
            <button type="button" className="button primary" disabled>Already signed in</button>
          ) : (
            <button type="button" className="button primary" data-cloud-action="signup" onClick={() => window.location.assign("/")}>Create account</button>
          )}
        </div>
      </section>
    </>
  );

  return createPortal(body, host);
}
