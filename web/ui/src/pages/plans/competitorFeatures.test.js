import { describe, it, expect } from 'vitest';
import { featureCell, selectedFeatureGroups } from './competitorFeatures.js';
const free = { slack:'free', jira:'free', trello:'free', notion:'free' };
const lookup = (groups, name) => groups.flatMap(g => g.rows).find(r => r.feature === name);
describe('selected subscription features', () => {
  it('does not show paid-only features as included on Free', () => {
    for (const [feature,vendor] of [['Kanban board','slack'],['Custom fields','trello'],['Audit logs','jira'],['Automation rules','notion'],['Team or project chat','archive']]) expect(featureCell(feature,vendor,'free').status).toBe('n');
  });
  it('upgrades only Slack when the other subscriptions stay Free', () => {
    const before = selectedFeatureGroups('free',free,true);
    const after = selectedFeatureGroups('free',{...free,slack:'standard'},true);
    expect(lookup(before,'Kanban board').cells[1].status).toBe('n');
    expect(lookup(after,'Kanban board').cells[1].status).toBe('y');
    for (let i of [0,2,3,4]) expect(after.map(g => g.rows.map(r => r.cells[i]))).toEqual(before.map(g => g.rows.map(r => r.cells[i])));
  });
  it('keeps plan limits instead of giving free tiers a paid checkmark', () => {
    expect(featureCell('Voice and video calls','slack','free')).toMatchObject({status:'l',label:'One-to-one huddles'});
    expect(featureCell('Voice and video calls','slack','standard')).toMatchObject({status:'y',label:'Group huddles'});
    expect(featureCell('Page version history','notion','free').label).toBe('7 days');
    expect(featureCell('Page version history','notion','standard').label).toBe('30 days');
    expect(featureCell('Page version history','notion','premium').label).toBe('90 days');
  });
  it('distinguishes entry paid from higher paid tiers', () => {
    for (const [feature,vendor] of [['Calendar view','trello'],['SAML single sign-on','notion']]) {
      expect(featureCell(feature,vendor,'standard').status).toBe('n');
      expect(featureCell(feature,vendor,'premium').status).toBe('y');
    }
    expect(featureCell('Timeline or Gantt view','jira','standard').status).toBe('l');
    expect(featureCell('Timeline or Gantt view','jira','premium').status).toBe('y');
  });
  it('never counts upcoming Archive features as available even on a paid tier', () => {
    for (const tier of ['free','premium','business','solo']) expect(featureCell('Voice and video calls','archive',tier).status).toBe('s');
    expect(featureCell('Team or project chat','archive','premium').status).toBe('y');
  });
  it('labels separate subscriptions and trials explicitly', () => {
    expect(featureCell('SAML single sign-on','jira','premium').status).toBe('a');
    expect(featureCell('Built-in AI features','notion','free').label).toBe('Trial only');
  });
  it('defaults to available features and can show the full checklist', () => {
    const shown = selectedFeatureGroups('free',free);
    expect(shown.flatMap(g => g.rows).every(r => r.cells.some(c => ['y','l'].includes(c.status)))).toBe(true);
    expect(selectedFeatureGroups('free',free,true).flatMap(g => g.rows).length).toBeGreaterThan(shown.flatMap(g => g.rows).length);
    expect(lookup(shown,'Free plan')).toBeUndefined();
  });
});
