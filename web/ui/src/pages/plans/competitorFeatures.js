import groups from './competitor-features.json';
import { PLANS } from './planData.js';

const cell = (status, label) => ({ status, label });
const yes = label => cell('y', label ?? 'Included');
const no = label => cell('n', label ?? 'Not included');
const limited = label => cell('l', label);
const soon = label => cell('s', label ?? 'Coming soon');
const unclear = label => cell('q', label ?? 'Not clearly documented');
const paid = tier => tier !== 'free';

/** Plan gates use the actual selected tier; a vendor's paid offering never leaks into Free. */
export function featureCell(feature, vendor, tier = 'free') {
  const source = groups.flatMap(group => group.rows).find(row => row.feature === feature);
  if (!source) throw new Error('Unknown feature: ' + feature);
  const index = ['archive','slack','jira','trello','notion'].indexOf(vendor);
  if (index < 0) throw new Error('Unknown product.');
  const base = source.values[index];
  let result = base.status === 'y' ? yes() : base.status === 'n' ? no('Not built in') : base.status === 's' ? soon() : unclear();

  if (vendor === 'archive') {
    const plan = PLANS[tier];
    if (!plan || tier === 'guest') throw new Error('Unknown Archive plan.');
    const flag = { 'Team or project chat':'chats', 'Direct messages':'directMessages', 'Group chats':'standaloneGroups', 'Encrypted secrets vault':'vault' }[feature];
    if (flag) result = plan[flag] ? yes('Included in this plan') : no('Not included in ' + plan.name);
    if (['Automation rules','Message threads','Voice and video calls','Screen sharing','Voice or video clips','iOS app','Built-in AI features'].includes(feature)) result = soon('Not available yet');
  }
  if (vendor === 'slack') {
    if (['Kanban board','Subtasks or checklists','Custom fields','Custom workflow statuses'].includes(feature)) result = paid(tier) ? yes('Slack Lists') : no('Lists require Pro or above');
    if (feature === 'Built-in documents') result = paid(tier) ? yes('Standalone canvases') : limited('Channel and DM canvases');
    if (feature === 'Automation rules') result = paid(tier) ? yes(tier === 'premium' ? 'Workflow Builder + branching' : 'Workflow Builder') : no('Requires a paid plan');
    if (['Voice and video calls','Screen sharing'].includes(feature)) result = paid(tier) ? yes('Group huddles') : limited('One-to-one huddles');
    if (feature === 'Voice or video clips') result = yes('Audio and video clips');
    if (feature === 'Integration marketplace') result = paid(tier) ? yes('Unlimited app integrations') : limited('Up to 10 integrations');
    if (feature === 'SAML single sign-on') result = tier === 'premium' ? yes('SAML SSO') : cell('a','Requires a connected Salesforce org');
    if (feature === 'Audit logs') result = no('Audit Logs API requires Enterprise');
    if (feature === 'Built-in AI features') result = tier === 'free' ? no('Not included') : yes(tier === 'premium' ? 'Advanced AI features' : 'Conversation summaries + huddle notes');
  }
  if (vendor === 'jira') {
    if (feature === 'Timeline or Gantt view') result = tier === 'premium' ? yes('Cross-project planning') : limited('Single-project timeline');
    if (feature === 'Automation rules') result = limited(tier === 'premium' ? 'Higher monthly run allowance' : 'Monthly run allowance');
    if (feature === 'Audit logs') result = paid(tier) ? yes() : no('Requires Standard or above');
    if (feature === 'SAML single sign-on') result = cell('a','Separate Atlassian Guard subscription');
    if (feature === 'Built-in AI features') result = paid(tier) ? limited('Plan credit allowance applies') : no('Requires a paid plan');
    if (feature === 'GitHub commits or pull requests') result = limited('Connect a developer account');
  }
  if (vendor === 'trello') {
    if (['Calendar view','Timeline or Gantt view'].includes(feature)) result = tier === 'premium' ? yes() : no('Requires Premium');
    if (['Custom fields','Subtasks or checklists'].includes(feature)) result = paid(tier) ? yes(feature === 'Subtasks or checklists' ? 'Advanced checklists' : undefined) : feature === 'Subtasks or checklists' ? limited('Basic checklists') : no('Requires Standard or above');
    if (feature === 'Automation rules') result = limited(tier === 'premium' ? 'Unlimited command runs' : tier === 'standard' ? '1,000 command runs / month' : '250 command runs / month');
    if (feature === 'Task dependencies') result = unclear('Linked cards / Power-Ups');
    if (feature === 'SAML single sign-on') result = cell('a','Atlassian Guard / Enterprise');
    if (feature === 'Audit logs') result = unclear('Not included in the compared tiers');
    if (feature === 'GitHub commits or pull requests') result = limited('Power-Up + developer account');
    if (feature === 'Built-in AI features') result = paid(tier) ? yes() : no('Requires Standard or above');
  }
  if (vendor === 'notion') {
    if (feature === 'Page version history') result = limited(tier === 'free' ? '7 days' : tier === 'standard' ? '30 days' : '90 days');
    if (feature === 'Automation rules') result = paid(tier) ? yes('Database automations') : no('Custom automations require Plus');
    if (feature === 'SAML single sign-on') result = tier === 'premium' ? yes() : no('Requires Business or Enterprise');
    if (feature === 'Audit logs') result = no('Requires Enterprise');
    if (feature === 'Built-in AI features') result = tier === 'premium' ? limited('Included credits; limits apply') : limited('Trial only');
    if (feature === 'GitHub commits or pull requests') result = tier === 'premium' ? limited('Synced database + connection') : no('Synced databases require Business');
  }
  return result;
}

export function selectedFeatureGroups(archivePlan, tiers, showUnavailable = false) {
  return groups.map(group => ({ ...group, rows: group.rows.filter(row => row.feature !== 'Free plan').map(row => ({
    feature: row.feature,
    cells: ['archive','slack','jira','trello','notion'].map(id => featureCell(row.feature,id,id === 'archive' ? archivePlan : tiers[id])),
  })).filter(row => showUnavailable || row.cells.some(value => ['y','l'].includes(value.status))) })).filter(group => group.rows.length);
}

export const FEATURE_SOURCES = [
  ['Slack plan features','https://slack.com/help/articles/115003205446-Slack-plans-and-features-by-plan'],
  ['Jira plan features','https://support.atlassian.com/jira-cloud-administration/docs/explore-jira-cloud-plans/'],
  ['Trello plan features','https://trello.com/pricing'],
  ['Notion plan features','https://www.notion.com/pricing'],
];
