import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PLANS } from './plans/planData.js';
import { VENDORS, FX, VERIFIED_ON, cad, comparisonQuote } from './plans/competitorPricing.js';
import { selectedFeatureGroups, FEATURE_SOURCES } from './plans/competitorFeatures.js';
import './plans/competitor-comparison.css';

const status = { y: ['✓', 'Included'], l: ['◒', 'Limited'], n: ['×', 'Not included'], s: ['◐', 'Coming soon'], a: ['+', 'Separate service required'], q: ['-', 'Not clearly documented'] };
const freeTiers = () => Object.fromEntries(VENDORS.map(v => [v.id, 'free']));
export default function PlanComparison() {
  const [planId, setPlan] = useState('free');
  const [people, setPeople] = useState(1);
  const [annual, setAnnual] = useState(false);
  const [tiers, setTiers] = useState(freeTiers);
  const [included, setIncluded] = useState(() => Object.fromEntries(VENDORS.map(v => [v.id, true])));
  const [showUnavailable, setShowUnavailable] = useState(false);
  const selected = Object.fromEntries(VENDORS.filter(v => included[v.id]).map(v => [v.id, tiers[v.id]]));
  const groups = selectedFeatureGroups(planId, tiers, showUnavailable);
  const columns = [{ id: 'archive', name: 'NOX Archive', tier: PLANS[planId].name }, ...VENDORS.map(v => ({ id: v.id, name: v.name, tier: v.tiers[tiers[v.id]].name }))];
  const quote = comparisonQuote({ planId, people, annual, selected });
  const period = annual ? 'year' : 'month';
  const choosePlan = id => { setPlan(id); if (id === 'solo') setPeople(1); if (id === 'business' && people < 2) setPeople(2); };
  return (
    <section className="archive-compare">
      <Link className="compare-back" to="/plans">← Plans &amp; pricing</Link>
      <header className="compare-heading"><p className="compare-eyebrow">One workspace, fewer subscriptions</p><h1>Compare tools. Check the cost.</h1><p>Compare Slack, Jira, Trello and Notion with NOX Archive. Prices in Canadian dollars.</p></header>
      <nav className="compare-jumps" aria-label="On this page"><a href="#savings">Your subscriptions</a><a href="#features">Feature checklist</a></nav>
      <section id="savings" className="savings-panel" aria-labelledby="savings-title">
        <div className="savings-setup"><div className="compare-setup-heading"><h2 id="savings-title">What do you use?</h2><button className="compare-reset" type="button" aria-label="Set all plans to Free" onClick={() => { setPlan('free'); setTiers(freeTiers()); }}>Reset to Free</button></div><p>Choose your plans to update the checklist.</p>
          <div className="savings-inputs">
            <label>Archive plan<select value={planId} onChange={e => choosePlan(e.target.value)}>{['free','premium','business','solo'].map(id => <option key={id} value={id}>{PLANS[id].name}</option>)}</select></label>
            <label>People / accounts<input aria-label="People / paid accounts" type="number" min={planId === 'business' ? 2 : 1} max="99" value={people} disabled={planId === 'solo'} onChange={e => setPeople(Math.max(planId === 'business' ? 2 : 1, Math.min(99, Number(e.target.value) || 1)))} /></label>
          </div>
          <div className="compare-cycle" role="group" aria-label="Comparison billing period"><button type="button" aria-pressed={!annual} onClick={() => setAnnual(false)}>Monthly billing</button><button type="button" aria-pressed={annual} onClick={() => setAnnual(true)}>Annual billing</button></div>
          <fieldset className="compare-vendors"><legend>Include in your subscription total</legend>{VENDORS.map(v => <div className="compare-vendor" key={v.id}><label><input type="checkbox" checked={included[v.id]} onChange={e => setIncluded(current => ({ ...current, [v.id]: e.target.checked }))} />{v.name}</label><select aria-label={`${v.name} plan`} value={tiers[v.id]} onChange={e => setTiers(current => ({ ...current, [v.id]: e.target.value }))}>{Object.entries(v.tiers).map(([id,tier]) => <option value={id} key={id}>{tier.name}</option>)}</select></div>)}</fieldset><p className="compare-small">Uncheck a tool to leave it out of the cost total. Its selected plan stays in the checklist.</p>
        </div>
        <div className="savings-result" aria-live="polite" aria-atomic="true">
          <p className="compare-eyebrow">{quote.saving === null ? 'Check plan limits' : quote.saving > 0 ? 'Estimated saving' : quote.saving === 0 ? 'Same subscription cost' : 'Archive costs more in this comparison'}</p>
          <p className="savings-amount">{quote.saving === null ? 'Not available' : cad(Math.abs(quote.saving))}<span>{quote.saving === null ? '' : ` / ${period}`}</span></p>
          {quote.saving !== null && <p>{quote.saving > 0 ? `About ${cad(annual ? quote.saving / 12 : quote.saving * 12)} ${annual ? 'per month equivalent' : 'over 12 months'}.` : quote.saving === 0 ? 'Free compared with free costs the same. Features and limits still differ.' : 'Use the feature checklist to decide which tool fits your work.'}</p>}
          <dl className="savings-totals"><div><dt>Your selected tools</dt><dd>{quote.valid ? cad(quote.competitors) : 'Plan limit exceeded'}</dd></div><div><dt>NOX Archive {PLANS[planId].name}</dt><dd>{cad(quote.archive)}</dd></div></dl>
          {planId === 'solo' && annual && <p className="compare-small">First-year price; renewal is {cad(PLANS.solo.annualRenewalCents)} / year.</p>}
          <details className="cost-breakdown"><summary>Cost breakdown &amp; billing details</summary>
          <ul className="savings-breakdown">{quote.rows.map(row => <li key={row.vendor.id}><span>{row.vendor.name} {row.plan.name}<small>{row.note}</small></span><strong>{row.unavailable ? 'Not available' : cad(row.total)}</strong></li>)}</ul>
          {!quote.rows.length && <p className="compare-small">No tools included in the cost total.</p>}
          <p className="compare-small">{planId === 'solo' && annual ? `Solo uses the first-year price; renewal is ${cad(PLANS.solo.annualRenewalCents)} / year. ` : ''}{annual ? 'Annual totals are paid upfront. ' : ''}Premium is modelled as one paid account per person, not one subscription for an entire team. Business uses paid seats, including its 11+ seat discount. Solo is for one person.</p>
          <p className="compare-small">This estimates subscription costs; features and limits differ. Taxes, card conversion fees, promotions and add-ons are excluded. Free allows 10 people per project; Premium allows 25.</p>
          </details>
        </div>
      </section>
      <p className="compare-disclosure">Free is available now. Paid Archive plans are coming soon. Features and limits vary by plan.</p>
      <section id="features" aria-labelledby="competitor-features-title"><h2 id="competitor-features-title">Your plans, feature by feature</h2><p>Each column follows the subscription selected above.</p>
        <div className="compare-checklist-options"><label><input type="checkbox" checked={showUnavailable} onChange={e => setShowUnavailable(e.target.checked)} />Show unavailable and upcoming features</label><p className="compare-small" role="status">{groups.reduce((sum, group) => sum + group.rows.length, 0)} features · {showUnavailable ? 'All features shown' : 'Features available on at least one selected plan'}</p></div>
        <details className="compare-key"><summary>How to read this table</summary><ul className="compare-legend">{Object.entries(status).map(([key,[mark,label]]) => <li key={key}><span aria-hidden="true">{mark}</span>{label}</li>)}</ul></details>
        <div className="compare-table-scroll" role="region" aria-label="Archive, Slack, Jira, Trello and Notion feature comparison" tabIndex="0"><table className="competitor-features"><caption className="sr-only">Features of your selected subscriptions</caption><thead><tr><th scope="col">Feature</th>{columns.map(column => <th key={column.id} scope="col" data-vendor={column.id}>{column.name}<small>{column.tier}{column.id === 'archive' && planId !== 'free' ? ' · Coming soon' : ''}</small></th>)}</tr></thead>{groups.map(group => <tbody key={group.title}><tr className="compare-group"><th colSpan="6" scope="rowgroup">{group.title}</th></tr>{group.rows.map(row => <tr key={row.feature} data-feature={row.feature}><th scope="row">{row.feature}</th>{row.cells.map((cell,i) => <td key={columns[i].id} data-vendor={columns[i].id} data-status={cell.status} title={`${status[cell.status][1]}: ${cell.label}`} className={`compare-status-${cell.status}`}><span aria-hidden="true">{status[cell.status][0]}</span><span className="sr-only">{status[cell.status][1]}: </span><small className={['Included','Not included','Not built in'].includes(cell.label) ? 'sr-only' : undefined}>{cell.label}</small></td>)}</tr>)}</tbody>)}</table></div>
        <p className="compare-small">Limits and separate services are labelled in each cell. Upcoming Archive features are never counted as available. NOX Archive is not affiliated with Slack, Atlassian or Notion.</p>
      </section>
      <details className="compare-sources"><summary>Sources &amp; pricing assumptions</summary><p className="compare-small">Competitor list prices checked {VERIFIED_ON}. USD prices converted at USD $1 = CAD ${FX.rate}, Bank of Canada daily rate for {FX.date}. <a href={FX.source} target="_blank" rel="noreferrer">Exchange-rate source</a>. Jira uses the list prices effective 13 October 2026. Regular prices are used, without introductory offers.</p><ul>{VENDORS.map(v => <li key={v.id}><a href={v.source} target="_blank" rel="noreferrer">{v.name} pricing</a></li>)}{FEATURE_SOURCES.map(([label,url]) => <li key={label}><a href={url} target="_blank" rel="noreferrer">{label}</a></li>)}</ul></details>
    </section>
  );
}
