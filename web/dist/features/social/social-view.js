import { esc } from "../../store.js";
import { pendingInvitation } from "./social-data.js";

/** Renders username-first conversation creation without a project picker. @param {string} mode Direct, group or invite. @param {string} space Optional existing group ID. @returns {string} Accessible form. */
export function conversationDialog(mode = "direct", space = "") {
  return `<div class="social-dialog"><p class="muted">Connect by username. People join only after accepting your invitation.</p>${mode === "invite" ? "" : `<div class="social-modes"><button type="button" class="button ${mode === "direct" ? "primary" : "secondary"}" data-social-mode="direct" aria-pressed="${mode === "direct"}">Find people</button><button type="button" class="button ${mode === "group" ? "primary" : "secondary"}" data-social-mode="group" aria-pressed="${mode === "group"}">New group</button></div>`}<form id="social-form" data-mode="${mode}" data-space="${esc(space)}">${mode === "group" ? '<label>Group name<input name="title" maxlength="120" required autocomplete="off" placeholder="e.g. Design circle"></label><label>Invite usernames <span class="muted">(optional)</span><textarea name="handles" rows="2" placeholder="@alex, @maya"></textarea></label>' : '<label>Username<input name="username" required minlength="3" maxlength="25" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="@username"></label>'}<p id="social-error" role="alert" class="form-error"></p><button class="button primary" type="submit">${mode === "group" ? "Create group" : mode === "invite" ? "Send invitation" : "Search username"}</button></form><div id="social-result" aria-live="polite"></div></div>`;
}
/** Presents exact public search evidence and consent actions. @param {object} peer Match. @param {string} uid Current account. @returns {string} Match card. */
export function usernameResult(peer, uid) {
  const pending = peer.invitation && pendingInvitation(peer.invitation),
    incoming = pending && peer.invitation.toUid === uid;
  return `<article class="social-match"><div><strong>@${esc(peer.username)}</strong><p class="muted">${peer.spaceId ? "You are connected" : pending ? (incoming ? "Invited you to connect" : "Invitation pending") : "Send a request to start a direct message."}</p></div>${peer.spaceId ? `<button class="button primary" data-social-open="${esc(peer.spaceId)}::${esc(peer.pairId)}">Open chat</button>` : incoming ? `<button class="button primary" data-social-accept="${esc(peer.invitation.id)}">Accept</button>` : pending ? `<button class="button secondary" data-social-cancel="${esc(peer.invitation.id)}">Cancel invitation</button>` : `<button class="button primary" data-social-direct="${esc(peer.username)}">Send invitation</button>`}</article>`;
}
/** Renders genuine incoming/outgoing username invitations with expiry-aware controls. @param {object} state Workspace cache. @param {string} tab Direction. @returns {string} Inbox rows. */
export function socialInvitationRows(state, tab) {
  return (state.socialInvites?.[tab] || [])
    .map((row) => {
      const valid = pendingInvitation(row) && !row.pendingWrite;
      return `<li class="invite-row"><div class="invite-copy"><strong>@${esc(tab === "incoming" ? row.fromUsername : row.toUsername)}</strong><span>${row.kind === "group" ? `Join ${esc(row.title)}` : "Direct message request"}</span><small>${valid ? "Pending invitation" : row.pendingWrite ? "Sending…" : "Expired"}</small></div><div class="social-invite-actions">${tab === "incoming" ? `${valid ? `<button class="button primary" data-social-accept="${esc(row.id)}">Accept</button>` : ""}<button class="button secondary" data-social-decline="${esc(row.id)}">Decline</button>` : `<button class="button secondary" data-social-cancel="${esc(row.id)}">Cancel</button>`}</div></li>`;
    })
    .join("");
}
