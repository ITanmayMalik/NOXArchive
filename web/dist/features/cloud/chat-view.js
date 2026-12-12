import { esc } from "../../store.js";

/** Renders the empty real-member picker. @returns {string} Loading panel. */
export function loadingPeopleView() {
  return '<section class="cloud-auth"><p id="cloud-people-status" role="status">Loading your teams…</p><div id="cloud-people"></div></section>';
}
/** Renders one authorized roster group. @param {object} link Project link. @param {Array} peers Firestore member records. @returns {string} Safe member buttons. */
export function peopleGroupView(link, peers) {
  return `<h3>${esc(link.title)}</h3>${peers.map((item) => `<button class="button secondary" type="button" data-cloud-peer="${esc(item.id)}" data-cloud-space="${esc(link.id)}" data-cloud-peer-name="${esc(item.data().name)}">${esc(item.data().name)}</button>`).join("")}`;
}
/** Renders sender-only unsend confirmation without retaining a second plaintext preview. @param {object} message Message metadata. @returns {string} Confirmation panel. */
export function unsendCloudView(message) {
  return `<section class="cloud-auth"><p>This removes the message text for everyone, including Android devices.</p><p id="cloud-auth-error" role="alert"></p><button type="button" class="button primary" data-cloud-unsend="${esc(message.id)}" data-cloud-channel="${esc(message.channel)}">Unsend for everyone</button></section>`;
}
