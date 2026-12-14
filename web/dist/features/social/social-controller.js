import {address} from "../address.js";
import {assertAccountFeature} from "../plans.js";
import { createSocialService } from "./social-service.js";
import { conversationDialog, usernameResult } from "./social-view.js";
import { groupDraft } from "./social-data.js";

/** Connects consent operations to dialogs and the real account inbox; membership remains server-authoritative. @param {object} client Firebase services. @param {object} identity Verified account. @param {object} host Rendering and caching callbacks. @returns {object} Creation and cleanup controls. */
export function createSocialController(client, identity, host) {
  const service = createSocialService(client, identity),
    abort = new AbortController();
  let stopped = false,
    busy = false;
  const attempts = new Map();
  /** Retains an operation UUID across retries. @param {string} key Mutation fingerprint. @returns {string} UUID. */
  function attempt(key) {
    if (!attempts.has(key)) attempts.set(key, crypto.randomUUID());
    return attempts.get(key);
  }
  /** Opens a specific conversation using the shared shell. @param {object} result Accepted conversation. */
  function open(result) {
    if (stopped) return;
    document.querySelector("#modal")?.close();
    document.querySelector("#invitation-center")?.hidePopover();
    address.go(`/chats/${encodeURIComponent(result.kind === "direct" ? `${result.spaceId}::${result.pairId}` : result.spaceId)}`);
  }
  /** Opens standalone chat creation. @param {string} mode Creation mode. @param {string} space Existing group ID. */
  function create(mode = "direct", space = "") {
    try{assertAccountFeature(mode==="direct"?"directMessages":"standaloneGroups");}catch(error){host.notice(error.message);return;}
    host.dialog(
      mode === "group"
        ? "New group"
        : mode === "invite"
          ? "Invite by username"
          : "New conversation",
      conversationDialog(mode, space),
    );
    document.querySelector("#social-form input")?.focus();
  }
  /** Reports a failed acknowledgement without pretending a request was sent. @param {Error} error Failure. */
  function report(error) {
    if (stopped) return;
    const field = document.querySelector("#social-error");
    const message =
      error.code === "permission-denied"
        ? "Your plan or the other user’s plan does not support this action, or membership has changed."
        : error.message || "Could not connect. Please try again.";
    if (field) field.textContent = message;
    else host.notice(message);
  }
  /** Submits exact lookup, standalone creation or group invitations. @param {SubmitEvent} event Form event. @returns {Promise<void>} Acknowledged result. */
  async function submit(event) {
    const form = event.target;
    if (form.id !== "social-form" || stopped) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (busy) return;
    busy = true;
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    document.querySelector("#social-error").textContent = "";
    const data = new FormData(form);
    try {
      if (form.dataset.mode === "direct") {
        const peer = await service.lookup(data.get("username"));
        if (!stopped && form.isConnected)
          document.querySelector("#social-result").innerHTML = usernameResult(
            peer,
            identity.uid,
          );
      } else if (form.dataset.mode === "invite") {
        await service.inviteGroup(
          form.dataset.space,
          data.get("username"),
          attempt(`invite:${form.dataset.space}:${data.get("username")}`),
        );
        if (stopped) return;
        attempts.delete(`invite:${form.dataset.space}:${data.get("username")}`);
        host.notice(`Invitation sent to ${data.get("username")}.`);
        document.querySelector("#modal").close();
      } else {
        const draft = groupDraft(data.get("title"), data.get("handles")),
          id = await service.createGroup(
            draft.name,
            attempt(`group:${draft.name}`),
          ),
          failures = [];
        for (const handle of draft.usernames) {
          try {
            await service.inviteGroup(
              id,
              handle,
              attempt(`invite:${id}:${handle}`),
            );
            attempts.delete(`invite:${id}:${handle}`);
          } catch (error) {
            failures.push(`@${handle}: ${error.message}`);
          }
        }
        if (stopped) return;
        attempts.delete(`group:${draft.name}`);
        open({ kind: "group", spaceId: id });
        host.notice(
          failures.length
            ? `Group created. ${failures.join(" · ")}`
            : "Group created. Invite people from group info.",
        );
      }
    } catch (error) {
      report(error);
    } finally {
      busy = false;
      if (button.isConnected) button.disabled = false;
    }
  }
  /** Handles pending invitations and consent independently from local project/email drafts. @param {MouseEvent} event Activation. @returns {Promise<void>} Completion. */
  async function click(event) {
    const button = event.target.closest?.(
      "[data-social-mode],[data-social-direct],[data-social-accept],[data-social-cancel],[data-social-decline],[data-social-open],[data-social-invite]",
    );
    if (!button || stopped) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (button.dataset.socialMode) {
      create(button.dataset.socialMode);
      return;
    }
    if (button.dataset.socialInvite) {
      create("invite", button.dataset.socialInvite);
      return;
    }
    if (button.dataset.socialOpen) {
      document.querySelector("#modal")?.close();
      address.go("/chats/" + encodeURIComponent(button.dataset.socialOpen));
      return;
    }
    if (busy) return;
    busy = true;
    button.disabled = true;
    try {
      if (button.dataset.socialDirect) {
        const result = await service.inviteDirect(
          button.dataset.socialDirect,
          attempt("dm:" + button.dataset.socialDirect),
        );
        if (stopped) return;
        attempts.delete("dm:" + button.dataset.socialDirect);
        if (result.connected) open({ ...result, kind: "direct" });
        else {
          host.notice(
            "Invitation sent. Your conversation opens after they accept.",
          );
          document.querySelector("#modal")?.close();
        }
      } else if (button.dataset.socialAccept) {
        const result = await service.accept(button.dataset.socialAccept);
        open(result);
        host.notice("Invitation accepted.");
      } else {
        await service.respond(
          button.dataset.socialCancel || button.dataset.socialDecline,
          button.dataset.socialCancel ? "cancelled" : "declined",
        );
        host.notice(
          button.dataset.socialCancel
            ? "Invitation canceled."
            : "Invitation declined.",
        );
        document
          .querySelector("#modal .social-dialog")
          ?.closest("dialog")
          ?.close();
      }
    } catch (error) {
      report(error);
    } finally {
      busy = false;
      if (button.isConnected) button.disabled = false;
    }
  }
  const off = service.listen(
    (rows) => {
      if (stopped) return;
      host.getState().socialInvites = rows;
      host.cache();
      host.refreshInbox?.();
    },
    (error) => {
      console.warn(
        "NOX Archive invitation connection:",
        error.code,
        error.message,
      );
      host.notice(
        "Invitations could not connect. Please check your connection.",
      );
    },
  );
  window.addEventListener("submit", submit, {
    capture: true,
    signal: abort.signal,
  });
  window.addEventListener("click", click, {
    capture: true,
    signal: abort.signal,
  });
  return {
    create,
    stop() {
      stopped = true;
      off();
      abort.abort();
    },
  };
}
