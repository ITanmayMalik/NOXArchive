/** Legacy plan-cycle group. The "Save more" ribbon is static (no animation). */
export default function BillingToggle({ annual, onChange }) {
  return (
    <div className="plan-cycle" role="group" aria-label="Billing period">
      <button type="button" data-plan-cycle="monthly" aria-pressed={!annual} onClick={() => onChange(false)}>Monthly</button>
      <button type="button" data-plan-cycle="annual" aria-pressed={annual} onClick={() => onChange(true)}>
        Annual <span className="plan-save-ribbon">SAVE MORE</span>
      </button>
    </div>
  );
}
