import { describe, it, expect } from 'vitest';
import { comparisonQuote, vendorQuote, VENDORS } from './competitorPricing.js';
const vendor = id => VENDORS.find(v => v.id === id);
describe('CAD subscription comparisons', () => {
  it('shows no cash saving for free against free', () => {
    const q = comparisonQuote({ planId: 'free', people: 1, annual: false, selected: { slack:'free', jira:'free', trello:'free', notion:'free' } });
    expect(q.archive).toBe(0); expect(q.competitors).toBe(0); expect(q.saving).toBe(0);
  });
  it('shows when Archive costs more, instead of claiming a saving', () => {
    const q = comparisonQuote({ planId:'premium', people:1, annual:false, selected:{ trello:'standard' } });
    expect(q.archive).toBe(999); expect(q.competitors).toBe(865); expect(q.saving).toBe(-134);
  });
  it('uses regular Slack pricing and counts a Premium account per person', () => {
    const q = comparisonQuote({ planId:'premium', people:2, annual:false, selected:{ slack:'standard' } });
    expect(q.archive).toBe(1998); expect(q.competitors).toBe(2522);
  });
  it('bills Jira annual plans in the published user bands', () => {
    expect(vendorQuote(vendor('jira'),'standard',1,true).total).toBe(136914);
    expect([1,11,16,26,51].map(n => vendorQuote(vendor('jira'),'standard',n,true).billedSeats)).toEqual([10,15,25,50,100]);
  });
  it('uses the existing Business annual invoice and seat discount', () => {
    expect(comparisonQuote({ planId:'business', people:11, annual:true, selected:{} }).archive).toBe(272240);
  });
  it('does not calculate savings for an ineligible free team', () => {
    const q = comparisonQuote({ planId:'free', people:11, annual:false, selected:{ jira:'free' } });
    expect(q.valid).toBe(false); expect(q.saving).toBeNull();
  });
  it('rejects invalid account quantities and team use of Solo', () => {
    expect(() => comparisonQuote({planId:'premium',people:0,annual:false,selected:{}})).toThrow();
    expect(() => comparisonQuote({planId:'solo',people:2,annual:true,selected:{}})).toThrow();
  });
});
