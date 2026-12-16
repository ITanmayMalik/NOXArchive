import { beforeEach, describe, expect, it } from 'vitest';
import { seedDemoNotifications } from '../../../dist/features/notification-demo.js';
import { readNotifications, markAllRead, clearNotifications } from '../../../dist/features/notification-data.js';
beforeEach(() => localStorage.clear());
describe('local demo notifications', () => {
  it('seeds five unread samples once and does not refill a cleared inbox', () => {
    expect(seedDemoNotifications({ once:true })).toBe(5);
    expect(readNotifications()).toHaveLength(5);
    expect(readNotifications().every(n => !n.read && n.title.startsWith('Demo:'))).toBe(true);
    expect(seedDemoNotifications({ once:true })).toBe(0);
    markAllRead(); expect(readNotifications().every(n => n.read)).toBe(true);
    clearNotifications(); expect(seedDemoNotifications({ once:true })).toBe(0);
    expect(readNotifications()).toHaveLength(0);
    expect(seedDemoNotifications()).toBe(5);
  });
});
