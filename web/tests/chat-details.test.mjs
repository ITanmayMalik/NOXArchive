import test from 'node:test';
import assert from 'node:assert/strict';
import { renderChatDetails } from '../dist/features/chat-details.js';

test('new project team details handle an omitted description and separate pending invitations from members', () => {
  const html = renderChatDetails({ projects: [{ id: 'new', name: 'Research', members: ['You'], pendingInvites: [{email: 'guest@example.com', status: 'pending'}] }], directs: [], notes: [], tasks: [], messages: [] }, 'new');
  assert.match(html, /No project description yet/);
  assert.match(html, /Pending · not sent/);
  assert.match(html, /guest@example.com/);
  assert.equal((html.match(/chat-details-member-copy/g) || []).length, 1);
});
