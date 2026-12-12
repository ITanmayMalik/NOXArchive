import { esc } from "../store.js";
import { icon } from "../icons.js";

/** Presents a calm account invitation with real sign-in actions and a decorative chat motif. @param {string} feature Accessible feature description. @returns {string} Guest chat entry panel. */
export function guestChatView(feature) {
  return `<section class="plan-gate chat-account-entry" aria-label="${esc(feature)}">
    <div class="chat-entry-content">
      <div class="chat-entry-eyebrow"><span class="chat-entry-mark" aria-hidden="true">${icon("chats")}</span><span>NOX Archive chats</span><span class="chat-entry-free">Free with an account</span></div>
      <h1>Keep your team in the loop.</h1>
      <p class="chat-entry-description">Project updates and direct messages, together in NOX Archive. Pick up the conversation on any device.</p>
      <ul class="chat-entry-features" aria-label="Chat features"><li>${icon("projects")} Project chats</li><li>${icon("chats")} Direct messages</li></ul>
      <div class="chat-entry-actions"><button type="button" class="button primary" data-cloud-action="login">Sign in ${icon("arrow-right")}</button><button type="button" class="button secondary" data-cloud-action="signup">Create free account</button></div>
      <p class="chat-entry-cost">No subscription or card needed.</p>
    </div>
    <div class="chat-entry-art" aria-hidden="true"><div class="chat-art-orbit"></div><div class="chat-art-bubble chat-art-bubble-back"><span></span><span></span></div><div class="chat-art-bubble chat-art-bubble-front">${icon("chats")}</div><span class="chat-art-spark">✦</span></div>
    <div class="chat-entry-footer">${icon("lock")}<p>Your guest work stays on this device until you choose to import it.</p></div>
  </section>`;
}
