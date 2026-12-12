import { esc, initials } from "../store.js";
import { icon } from "../icons.js";
import { profilePhoto } from "./profile.js";
import {projectIcon} from "./project-create-data.js";

/**
 * Resolves a display name while retaining the stable You identity in stored messages.
 * @param {object} state Current local workspace.
 * @param {string} name Stored member name.
 * @returns {string} Display-ready local or sample member name.
 */
function memberName(state, name) {
  return name === "You" ? String(state.profile?.displayName || "You").trim().slice(0, 80) || "You" : name;
}

/**
 * Draws a circular member badge using the current person's real local photo only.
 * @param {object} state Browser workspace.
 * @param {string} name Stored member name.
 * @returns {string} Safe decorative avatar.
 */
function memberAvatar(state, name) {
  const photo = name === "You" ? profilePhoto(state.profilePhoto) : null;
  return `<span class="avatar chat-details-avatar ${name === "You" ? "mine" : "blue"}" aria-hidden="true">${photo ? `<img src="${photo}" alt="">` : esc(initials(memberName(state, name)))}</span>`;
}

/**
 * Presents actual project membership and existing private-message entry points.
 * @param {object} state Browser workspace.
 * @param {Array<string>} members Conversation members.
 * @returns {string} Member list markup.
 */
function memberRows(state, members) {
  return members.map((name) => {
    const direct = name !== "You" ? state.directs.find((item) => item.name === name) : null;
    return `<li>${memberAvatar(state, name)}<span class="chat-details-member-copy"><strong>${esc(memberName(state, name))}${name === "You" ? '<span class="chat-details-you">you</span>' : ""}</strong><small>${name === "You" ? "Your browser profile" : esc(direct?.role || "Project member")}</small></span>${direct ? `<button type="button" class="button secondary" data-action="message-person" data-id="${esc(direct.id)}" aria-label="Message ${esc(name)}">Message</button>` : ""}</li>`;
  }).join("");
}

/**
 * Renders factual project or direct-conversation information with live local counts.
 * The application owns actions and closing the host dialog when navigating away.
 * @param {object} state Browser workspace and local profile.
 * @param {string} channelId Selected project chat or direct-message identity.
 * @returns {string} Rich conversation details markup, or an unavailable state.
 */
export function renderChatDetails(state, channelId) {
  const project = [...state.projects,...(state.groupChats||[])].find((item) => item.id === channelId);
  const direct = project ? null : state.directs.find((item) => item.id === channelId);
  const conversation = project || direct;
  if (!conversation) return '<section class="chat-details"><p>This conversation is no longer available.</p><p class="account-field-help">Close this dialog and choose another chat.</p></section>';
  const messages = state.messages.filter((item) => item.channel === channelId);
  const members = [...new Set((project ? project.members || [] : ["You", direct.name]).filter((name) => typeof name === "string" && name.trim()))];
  const last = messages.at(-1);
  const projectNotes = project ? state.notes.filter((item) => item.project === project.id).length : 0;
  const projectTasks = project ? state.tasks.filter((item) => item.project === project.id).length : 0;
  const invitations=project?(project.pendingInvites||[]).filter(item=>item.status==="pending"&&typeof item.email==="string"):[];
  return `<section class="chat-details">
    <header class="chat-details-hero"><span class="chat-details-conversation-avatar ${project ? "chat-details-project-avatar" : ""}" aria-hidden="true">${project?projectIcon(project):esc(initials(conversation.name))}</span><h3>${esc(conversation.name)}</h3><span class="chat-details-kind">${project ? project.kind==="group"?"Group chat":"Project chat" : "Direct message"}</span></header>
    <dl class="chat-details-stats"><div><dt>Members</dt><dd>${members.length}</dd></div><div><dt>Messages</dt><dd>${messages.length}</dd></div></dl>
    <section class="chat-details-section"><h4>About</h4><p>${esc(project ? project.description || "No project description yet." : (direct?.role ? `${direct.role}. A direct conversation between you and ${direct.name}.` : `A direct conversation between you and ${direct.name}.`))}</p></section>
    ${project && project.kind!=="group" ? `<section class="chat-details-section"><h4>Project workspace</h4><button class="chat-details-resource" data-action="navigate" data-id="project/${esc(project.id)}">${icon("projects")}<span><strong>Open ${esc(project.name)}</strong><small>${projectNotes} ${projectNotes === 1 ? "document" : "documents"} · ${projectTasks} work ${projectTasks === 1 ? "item" : "items"}</small></span></button></section>` : ""}
    ${project?.kind==="group"&&project.owner===true?`<button class="button primary" data-social-invite="${esc(project.cloudSpaceId)}">Invite by username</button>`:""}
    <section class="chat-details-section"><div class="chat-details-section-heading"><h4>Members</h4><span>${members.length}</span></div><ul class="chat-details-members">${memberRows(state, members)}</ul></section>
    ${invitations.length?`<section class="chat-details-section"><div class="chat-details-section-heading"><h4>Pending email invitations</h4><span>${invitations.length}</span></div><ul class="pending-project-invitations">${invitations.map(item=>`<li><span>${esc(item.email)}</span><small>Pending · not sent</small></li>`).join("")}</ul><p class="account-field-help">These recipients are not project members. Email delivery is not connected in this local preview.</p></section>`:""}
  </section>`;
}

