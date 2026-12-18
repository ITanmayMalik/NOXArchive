import { preview } from "../../../../dist/features/notification-data.js";
import { signedInAccount } from "../../../../dist/features/cloud/account-session.js";
import { currentPlan } from "../../../../dist/features/plans.js";
import { messageMentionsUser, selfMentionNames } from "../../pages/chats/logic.js";
import { userKey } from "./identity.js";
const KEY = "nox.notify.messages.v1", MAX_IDS = 2000;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const write = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage unavailable */ } };

/** Finds chat messages that are new for this user and from someone else. The first run for a user only records what exists. @param {Array<object>} messages Workspace messages. @param {object|null} entry Stored {first, ids}. @param {number} now Current time. @returns {{entry:object, fresh:Array<object>}} Updated entry and messages to announce. */
export function newMessages(messages, entry, now = Date.now()) {
  const list = Array.isArray(messages) ? messages : [], ids = list.map((m) => m.id);
  if (!entry) return { entry: { first: now, ids: ids.slice(-MAX_IDS) }, fresh: [] };
  const known = new Set(entry.ids), unseen = list.filter((m) => !known.has(m.id)), bulk = unseen.length > 5;
  const fresh = unseen.filter((m) => m.sender !== "You" && !m.unsentAt && !m.hiddenForYou && (m.createdAt ? Date.parse(m.createdAt) >= entry.first : !bulk));
  return { entry: unseen.length ? { first: entry.first, ids: [...entry.ids, ...unseen.map((m) => m.id)].slice(-MAX_IDS) } : entry, fresh };
}

/** Turns chat messages (and @mentions for signed-in accounts) from someone else into a notification linking to that message. Never notifies guests for @mentions. @returns {Function} Stop. */
export function startMessageWatcher({ getWorkspace, subscribe, notify }) {
  const run = () => {
    const account = signedInAccount();
    const workspace = getWorkspace();
    const plan = currentPlan();
    const selfNames = account ? selfMentionNames(workspace, account) : [];
    const paidProjectIds = new Set((workspace.projects || []).map((p) => p.id));
    const directIds = new Set((workspace.directs || []).map((d) => d.id));
    const groupIds = new Set((workspace.groupChats || []).map((g) => g.id));
    const all = read(), user = userKey(), { entry, fresh } = newMessages(workspace.messages, all[user] || null);
    if (entry !== all[user]) { all[user] = entry; write(all); }
    for (const m of fresh) {
      if (account && !plan.directMessages && directIds.has(m.channel)) continue;
      if (account && !plan.standaloneGroups && groupIds.has(m.channel)) continue;
      const allowEveryone = !!account && (plan.priceCents || 0) > 0 && paidProjectIds.has(m.channel);
      const isMention = !!account && messageMentionsUser(m.body, selfNames, { allowEveryone });
      notify({
        id: isMention ? `mention:msg:${m.id}` : `msg:${m.id}`,
        kind: isMention ? "mention" : "message",
        title: isMention ? `${String(m.sender || "Teammate")} mentioned you` : String(m.sender || "Teammate"),
        body: preview(m.body),
        href: `/chats/${encodeURIComponent(m.channel)}/${encodeURIComponent(m.id)}`,
        actor: String(m.sender || ""),
        mine: false,
      });
    }
  };
  run();
  return subscribe(run);
}
