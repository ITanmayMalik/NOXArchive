import { addNotification } from './notification-data.js';
import { demoActive } from './cloud/account-session.js';

const SEEDED = 'nox.notification-demo.v1';
export const canUseDemoNotifications = () => typeof location !== 'undefined' && (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) || demoActive());

/** Adds clearly labelled browser-only samples. Never sends mail, chat, invites or cloud writes. */
export function seedDemoNotifications({ once = false } = {}) {
  if (!canUseDemoNotifications()) return 0;
  try { if (once && localStorage.getItem(SEEDED)) return 0; } catch { /* In-memory usage still works. */ }
  const samples = [
    ['system', 'Demo: project update', 'A sample project update. Use Mark all read to clear its unread state.', '/projects'],
    ['message', 'Demo: team message', 'A sample message notification. No message was sent to another person.', '/chats'],
    ['commit', 'Demo: repository update', 'A sample code update for testing your notification feed.', '/projects'],
    ['resolved', 'Demo: task completed', 'A sample completed task. Your actual tasks have not changed.', '/projects'],
    ['system', 'Demo: document shared', 'A sample document update. Clear all removes these samples from this browser.', '/docs'],
  ];
  const at = Date.now();
  samples.forEach(([kind,title,body,href], i) => addNotification({ id: `demo:${crypto.randomUUID()}`, kind, title, body, href, at: at - i * 60000, actor: 'Demo workspace' }));
  try { localStorage.setItem(SEEDED, '1'); } catch { /* No persistent marker is available. */ }
  return samples.length;
}
