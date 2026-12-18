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
    if (feature === 'Team or project chat') result = plan.chats ? (plan.id === 'free' ? limited('Project chats only') : yes()) : no('Requires an account');
    else if (feature === 'Direct messages') result = plan.directMessages ? yes() : no('Requires Premium or above');
    else if (feature === 'Group chats') result = plan.standaloneGroups ? yes() : no('Requires Premium or above');
    else if (feature === 'Encrypted secrets vault') result = plan.vault ? yes() : no('Requires Premium or above');
    else if (feature === 'Audit logs') result = tier === 'business' ? soon('Business · coming soon') : no('Business only (coming soon)');
    if (['Automation rules','Message threads','Voice and video calls','Screen sharing','Voice or video clips','iOS app','Built-in AI features'].includes(feature)) result = soon();
  }
  if (vendor === 'slack') {
    if (['Kanban board','Subtasks or checklists','Custom fields','Custom workflow statuses'].includes(feature)) result = paid(tier) ? yes('Slack Lists') : no('Requires Pro');
    if (feature === 'Built-in documents') result = paid(tier) ? yes('Standalone canvases') : limited('Channel and DM canvases');
    if (feature === 'Automation rules') result = paid(tier) ? yes(tier === 'premium' ? 'Workflow Builder + branching' : 'Workflow Builder') : no('Requires a paid plan');
    if (['Voice and video calls','Screen sharing'].includes(feature)) result = paid(tier) ? yes('Group huddles') : limited('One-to-one huddles');
    if (feature === 'Voice or video clips') result = yes('Audio and video clips');
    if (feature === 'Integration marketplace') result = paid(tier) ? yes('Unlimited app integrations') : limited('Up to 10 integrations');
    if (feature === 'SAML single sign-on') result = tier === 'premium' ? yes('SAML SSO') : cell('a','Requires Salesforce org');
    if (feature === 'Audit logs') result = no('Requires Enterprise');
    if (feature === 'Built-in AI features') result = tier === 'free' ? no('Not included') : yes(tier === 'premium' ? 'Advanced AI features' : 'Conversation summaries + huddle notes');
  }
  if (vendor === 'jira') {
    if (feature === 'Timeline or Gantt view') result = tier === 'premium' ? yes('Cross-project planning') : limited('Single-project timeline');
    if (feature === 'Automation rules') result = limited(tier === 'premium' ? 'Higher run limit' : 'Monthly run limit');
    if (feature === 'Audit logs') result = paid(tier) ? yes() : no('Requires Standard');
    if (feature === 'SAML single sign-on') result = cell('a','Requires Atlassian Guard');
    if (feature === 'Built-in AI features') result = paid(tier) ? limited('Credit limit') : no('Requires a paid plan');
    if (feature === 'GitHub commits or pull requests') result = limited('Requires developer account');
  }
  if (vendor === 'trello') {
    if (['Calendar view','Timeline or Gantt view'].includes(feature)) result = tier === 'premium' ? yes() : no('Requires Premium');
    if (['Custom fields','Subtasks or checklists'].includes(feature)) result = paid(tier) ? yes(feature === 'Subtasks or checklists' ? 'Advanced checklists' : undefined) : feature === 'Subtasks or checklists' ? limited('Basic checklists') : no('Requires Standard');
    if (feature === 'Automation rules') result = limited(tier === 'premium' ? 'Unlimited commands' : tier === 'standard' ? '1,000 commands / month' : '250 commands / month');
    if (feature === 'Task dependencies') result = unclear('Linked cards / Power-Ups');
    if (feature === 'SAML single sign-on') result = cell('a','Requires Guard or Enterprise');
    if (feature === 'Audit logs') result = no('Requires Enterprise');
    if (feature === 'GitHub commits or pull requests') result = limited('Requires Power-Up + developer account');
    if (feature === 'Built-in AI features') result = paid(tier) ? yes() : no('Requires Standard');
  }
  if (vendor === 'notion') {
    if (feature === 'Page version history') result = limited(tier === 'free' ? '7 days' : tier === 'standard' ? '30 days' : '90 days');
    if (feature === 'Automation rules') result = paid(tier) ? yes('Database automations') : no('Requires Plus');
    if (feature === 'SAML single sign-on') result = tier === 'premium' ? yes() : no('Requires Business');
    if (feature === 'Audit logs') result = no('Requires Enterprise');
    if (feature === 'Built-in AI features') result = tier === 'premium' ? limited('Credit limit') : limited('Trial only');
    if (feature === 'GitHub commits or pull requests') result = tier === 'premium' ? limited('Requires synced database') : no('Requires Business');
  }
  return result;
}

/** Every feature is listed, whether or not the chosen plans have it. */
export function selectedFeatureGroups(archivePlan, tiers) {
  return groups.map(group => ({ ...group, rows: group.rows.filter(row => row.feature !== 'Free plan').map(row => ({
    feature: row.feature,
    cells: ['archive','slack','jira','trello','notion'].map(id => featureCell(row.feature,id,id === 'archive' ? archivePlan : tiers[id])),
  })) })).filter(group => group.rows.length);
}

export const FEATURE_SOURCES = [
  ['Slack plan features','https://slack.com/help/articles/115003205446-Slack-plans-and-features-by-plan'],
  ['Jira plan features','https://support.atlassian.com/jira-cloud-administration/docs/explore-jira-cloud-plans/'],
  ['Trello plan features','https://trello.com/pricing'],
  ['Notion plan features','https://www.notion.com/pricing'],
];
