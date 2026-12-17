import { address } from "../address.js";
import {projectSlotWrite} from "./project-slots.js";
import {currentPlan,assertAccountFeature} from "../plans.js";
import { chatImage, PHOTO_TEXT } from "../chat-image.js";
import { watchPages } from "./firestore-pages.js";
import { cloudMessage } from "./cloud-chat-data.js";
import { signedInAccount } from "./account-session.js";
import { createSpaceBarrier } from "./space-ready.js";
import { unsendCloudView } from "./chat-view.js";

/** Matches both the legacy "#chats" address and the React router's "#/chats". @returns {boolean} Whether chats are open. */
const onChats = () => /^\/chats/.test(address.current());

/** Exchanges native-compatible messages only after server-granted membership. @param {object} client Firebase services. @param {object} host State and UI callbacks. @returns {object} Chat lifecycle controls. */
export function createCloudChat({ sdk, db, auth }, host) {
  const uid = auth.currentUser.uid,
    links = new Map(),
    directOffs = new Map(),
    barrier = createSpaceBarrier(),
    abort = new AbortController();
  let stopped = false,
    active = null,
    threadOff = null,
    rosterOff = null,
    presenceOff = null,
    documents = [],
    members = [],
    presence = [],
    generation = 0,
    sending = false,
    readTimer = null,
    typingAt = 0,
    typingTimer = null;
  /** Resolves a project, standalone group or accepted DM without fabricating membership. @param {string} channel Conversation ID. @returns {object|null} References. */
  function context(channel) {
    const state = host.getState(),
      direct = state.directs.find((item) => item.id === channel && item.cloud),
      project = [...state.projects, ...(state.groupChats || [])].find(
        (item) => item.id === channel,
      ),
      spaceId =
        direct?.spaceId ||
        project?.cloudSpaceId ||
        (project && !project.cloudChatOnly ? `${uid}_${project.id}` : null);
    if (!spaceId) return null;
    if((direct||project?.kind==="group")&&!currentPlan().directMessages)return null;
    const space = sdk.doc(db, "contextChatSpaces", spaceId),
      container = direct ? sdk.doc(space, "direct", direct.directId) : space;
    return {
      channel,
      spaceId,
      space,
      container,
      directId: direct?.directId || null,
      messages: sdk.collection(
        container,
        direct ? "directMessages" : "groupMessages",
      ),
      presence: sdk.collection(
        container,
        direct ? "directPresence" : "groupPresence",
      ),
    };
  }
  /** Saves only chat caches and refreshes a visible thread. */
  function changed() {
    if (stopped) return;
    host.cache();
    if (onChats()) host.refresh();
  }
  /** Clears every subscription belonging to the prior route. */
  function closeThread() {
    generation++;
    clearTimeout(typingTimer);
    if (active)
      void sdk
        .setDoc(
          sdk.doc(active.presence, uid),
          { typingAt: null },
          { merge: true },
        )
        .catch(() => {});
    threadOff?.();
    rosterOff?.();
    presenceOff?.();
    threadOff = rosterOff = presenceOff = null;
    clearTimeout(readTimer);
    active = null;
    documents = [];
    members = [];
    presence = [];
  }
  /** Publishes real presence only after the visible thread reaches its latest message. */
  function queueRead() {
    clearTimeout(readTimer);
    if (
      stopped ||
      !active ||
      document.visibilityState !== "visible" ||
      !document.hasFocus()
    )
      return;
    const pane = document.querySelector("#message-scroll");
    if (!pane || pane.scrollHeight - pane.clientHeight - pane.scrollTop > 40)
      return;
    const unread = documents
      .filter((item) => item.data().sender !== uid)
      .map((item) => item.data().sentAt?.toMillis?.() || 0);
    if (
      !unread.length ||
      Math.max(...unread) <=
        (presence.find((item) => item.uid === uid)?.readAt?.toMillis?.() || 0)
    )
      return;
    const target = active;
    readTimer = setTimeout(() => {
      if (active !== target || stopped) return;
      void sdk
        .setDoc(
          sdk.doc(target.presence, uid),
          { readAt: sdk.serverTimestamp() },
          { merge: true },
        )
        .catch(() => {});
    }, 400);
  }
  /** Reconstructs bounded message pages from real pending-write and receipt evidence. */
  function paint() {
    if (!active || stopped) return;
    const state = host.getState(),
      prior = new Map(
        state.messages
          .filter((item) => item.channel === active.channel)
          .map((item) => [item.id, item]),
      );
    const rows = [...documents].reverse().map((document) => {
      const row = cloudMessage(
          document,
          active.channel,
          uid,
          members,
          presence,
        ),
        old = prior.get(row.id);
      for (const flag of [
        "hiddenForYou",
        "starredByYou",
        "pinnedByYou",
        "localReadAt",
      ])
        if (old?.[flag]) row[flag] = old[flag];
      return row;
    });
    state.messages = [
      ...state.messages.filter((item) => item.channel !== active.channel),
      ...rows,
    ];
    changed();
    queueRead();
  }
  /** Initializes legacy owner project chats while requiring an existing grant for standalone rooms. @param {object} target Thread. @returns {Promise<void>} Acknowledgement. */
  async function initialize(target) {
    if (links.has(target.spaceId)) return;
    const project = host
      .getState()
      .projects.find((item) => item.id === target.channel);
    if (!project || project.cloudChatOnly || target.directId) {
      if (
        (
          await sdk.getDocFromServer(sdk.doc(target.space, "members", uid))
        ).exists()
      )
        return;
      throw Error("Conversation unavailable.");
    }
    const link = sdk.doc(
        db,
        "contextAccounts",
        uid,
        "chatLinks",
        target.spaceId,
      ),
      member = sdk.doc(target.space, "members", uid);
    await sdk.runTransaction(db, async (tx) => {
      const [closed, existing, photo] = await Promise.all([
        tx.get(sdk.doc(db, "contextProjectClosures", target.spaceId)),
        tx.get(link),
        tx.get(sdk.doc(db, "contextAccounts", uid, "profile", "photo")),
      ]);
      if (closed.exists()) throw Error("Project deleted.");
      if (existing.exists()) return;
      const writeSlot=await projectSlotWrite(sdk,db,tx,uid,target.spaceId);
      writeSlot();
      tx.set(target.space, {
        title: project.name.slice(0, 120),
        ownerUid: uid,
        createdAt: sdk.serverTimestamp(),
      });
      tx.set(member, {
        name:
          host.getState().profile?.displayName || signedInAccount().username,
        owner: true,
        inviteCode: null,
        joinedAt: sdk.serverTimestamp(),
        photo: photo.data()?.photo || null,
      });
      tx.set(link, {
        title: project.name.slice(0, 120),
        owner: true,
        joinedAt: sdk.serverTimestamp(),
      });
    });
  }
  /** Serializes space initialization ahead of dependent messages. @param {object} target Thread. @returns {Promise<void>} Space ready. */
  function ensureSpace(target) {
    return barrier(target.spaceId, () => initialize(target));
  }
  /** Removes stale content when membership is revoked. @param {object} target Removed conversation. */
  function revoke(target) {
    if (stopped || active?.spaceId !== target.spaceId) return;
    closeThread();
    host.getState().messages = host
      .getState()
      .messages.filter((item) => item.channel !== target.channel);
    changed();
    host.notice("This conversation is unavailable or access was removed.");
  }
  /** Subscribes only to the visible conversation's bounded recent history. @returns {Promise<void>} Route ready. */
  async function route() {
    if (stopped) return;
    const channel = document.querySelector(
      '#message-form input[name="channel"]',
    )?.value;
    if (!onChats() || !channel) {
      if (active) closeThread();
      return;
    }
    if (active?.channel === channel) return;
    closeThread();
    const target = context(channel);
    if (!target) return;
    active = target;
    const turn = generation;
    try {
      await ensureSpace(target);
      if (stopped || turn !== generation) return;
      rosterOff = watchPages(
        sdk,
        sdk.collection(target.space, "members"),
        100,
        (records) => {
          if (turn !== generation) return;
          members = records.map((item) => ({
            uid: item.id,
            name: item.data().name,
            owner: item.data().owner === true,
            photo: item.data().photo || null,
          }));
          if (target.directId)
            members = members.filter((item) =>
              target.directId.split("~").includes(item.uid),
            );
          const project = [
            ...host.getState().projects,
            ...(host.getState().groupChats || []),
          ].find(
            (item) =>
              item.id === channel || item.cloudSpaceId === target.spaceId,
          );
          if (project) {
            project.members = members.map((item) => item.name);
            project.cloudMembers = members;
            if (project.kind !== "group")
              project.owner =
                members.find((item) => item.owner)?.name || project.owner;
          }
          paint();
        },
        () => revoke(target),
      );
      presenceOff = sdk.onSnapshot(
        sdk.query(target.presence, sdk.limit(target.directId ? 2 : 100)),
        (snapshot) => {
          if (turn !== generation) return;
          presence = snapshot.docs.map((item) => ({
            uid: item.id,
            ...item.data(),
          }));
          paint();
        },
        () => {},
      );
      threadOff = sdk.onSnapshot(
        sdk.query(
          target.messages,
          sdk.orderBy("sentAt", "desc"),
          sdk.limit(40),
        ),
        { includeMetadataChanges: true },
        (snapshot) => {
          if (turn !== generation) return;
          documents = snapshot.docs;
          paint();
        },
        () => revoke(target),
      );
    } catch {
      if (turn === generation) {
        closeThread();
        host.notice("Could not connect this conversation. Your draft is kept.");
      }
    }
  }
  /** Watches the current account's participant-scoped direct directory. @param {object} link Granted chat link. */
  function watchDirects(link) {
    if(!currentPlan().directMessages)return;
    if (directOffs.has(link.id)) return;
    directOffs.set(
      link.id,
      watchPages(
        sdk,
        sdk.query(
          sdk.collection(db, "contextChatSpaces", link.id, "direct"),
          sdk.where("participants", "array-contains", uid),
        ),
        100,
        (records) => {
          if (stopped) return;
          const state = host.getState(),
            old = new Map(state.directs.map((item) => [item.id, item]));
          const directs = records.map((item) => {
            const peer = item
                .data()
                .participants.find((value) => value !== uid),
              id = `${link.id}::${item.id}`;
            return {
              id,
              name: old.get(id)?.name || "Teammate",
              cloud: true,
              spaceId: link.id,
              directId: item.id,
              peerUid: peer,
              color: "green",
            };
          });
          state.directs = [
            ...state.directs.filter((item) => item.spaceId !== link.id),
            ...directs,
          ];
          for (const direct of directs)
            void sdk
              .getDocFromServer(
                sdk.doc(
                  db,
                  "contextChatSpaces",
                  link.id,
                  "members",
                  direct.peerUid,
                ),
              )
              .then((snapshot) => {
                if (stopped) return;
                const row = host
                  .getState()
                  .directs.find((item) => item.id === direct.id);
                if (row && snapshot.exists()) {
                  row.name = snapshot.data().name;
                  changed();
                }
              })
              .catch(() => {});
          changed();
        },
        () => {},
      ),
    );
  }
  /** Publishes a deterministic message exactly once across retries. @param {object} target Thread. @param {string} text Body. @param {object|null} reply Parent message. @param {string} id Stable UUID. @returns {Promise<void>} Server acknowledgement. */
  async function send(target, text, reply, id, image = "") {
    await sdk.runTransaction(db, async (tx) => {
      const ref = sdk.doc(target.messages, id);
      if ((await tx.get(ref)).exists()) return;
      const payload = {
        sender: uid,
        body: text,
        sentAt: sdk.serverTimestamp(),
        ...(image ? { image } : {}),
      };
      if (reply && !reply.unsentAt)
        Object.assign(payload, {
          replyToId: reply.id,
          replyToSender: (reply.senderUid || reply.sender).slice(0, 128),
          replyToPreview: reply.body.slice(0, 160),
        });
      tx.set(ref, payload);
      tx.update(target.container, {
        lastMessageAt: sdk.serverTimestamp(),
        lastSender: uid,
      });
    });
  }
  /** Intercepts account sends before local demo handlers, retaining failed drafts and mutation IDs. @param {SubmitEvent} event Composer event. @returns {Promise<void>} Completion. */
  async function submit(event) {
    if (stopped || event.target.id !== "message-form" || !signedInAccount())
      return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (sending) return;
    const form = event.target,
      field = form.querySelector("textarea"),
      channel = new FormData(form).get("channel"),
      image = chatImage(new FormData(form).get("image")),
      text = field?.value.trim() || (image ? PHOTO_TEXT : ""),
      target = context(channel);
    if (!target || !text) return;
    if (text.length > 4000) {
      host.notice("Messages can contain up to 4,000 characters.");
      return;
    }
    const ui = host.ui;
    const editing = ui.chatEditingByChannel?.[channel] || ui.chatEditingId;
    if (editing) {
      sending = true;
      try {
        await sdk.updateDoc(sdk.doc(target.messages, editing), {
          body: text,
          editedAt: sdk.serverTimestamp(),
        });
        if (ui.chatEditingByChannel) delete ui.chatEditingByChannel[channel];
        ui.chatEditingId = null;
        window.dispatchEvent(new CustomEvent("nox-chat-edited", { detail: channel }));
      } catch (error) {
        console.warn("NOX Archive chat edit failed:", error.code || error.name);
        host.notice("The change could not be saved. Your text is kept.");
      } finally {
        sending = false;
      }
      return;
    }
    sending = true;
    field.disabled = true;
    const attempt =
      ui.cloudRetry?.channel === channel && ui.cloudRetry.text === text && ui.cloudRetry.image === image
        ? ui.cloudRetry
        : { channel, text, image, id: crypto.randomUUID() };
    ui.cloudRetry = attempt;
    const reply = host
      .getState()
      .messages.find(
        (item) =>
          item.channel === channel &&
          item.id === (ui.chatReplyByChannel?.[channel] || ui.chatReplyId),
      );
    try {
      await ensureSpace(target);
      await send(target, text, reply, attempt.id, image);
      if (stopped) return;
      ui.cloudRetry = null;
      ui.chatDrafts[channel] = "";
      if (ui.chatReplyByChannel) delete ui.chatReplyByChannel[channel];
      ui.chatReplyId = null;
      field.value = "";
      host.refresh();
    } catch (error) {
      console.warn("NOX Archive chat send failed:", error.code || error.name);
      if (!stopped)
        host.notice(
          "Message could not be confirmed. Your draft is kept; retry sends it only once.",
        );
    } finally {
      sending = false;
      if (field.isConnected) {
        field.disabled = false;
        field.focus();
      }
    }
  }
  /** Handles real conversation creation and supported owner-only message removal. @param {MouseEvent} event Activation. @returns {Promise<void>} Completion. */
  async function click(event) {
    const button = event.target.closest?.(
      '[data-action="new-message"],[data-chat-action],[data-message-action],[data-cloud-unsend]',
    );
    if (!button || stopped || !signedInAccount()) return;
    if (button.dataset.action === "new-message") {
      event.preventDefault();
      event.stopImmediatePropagation();
      try{assertAccountFeature("directMessages");host.newConversation();}catch(error){host.notice(error.message);}
      return;
    }
    if (button.dataset.cloudUnsend) {
      event.preventDefault();
      event.stopImmediatePropagation();
      button.disabled = true;
      try {
        const target = context(button.dataset.cloudChannel);
        await sdk.updateDoc(
          sdk.doc(target.messages, button.dataset.cloudUnsend),
          {
            body: "",
            unsent: true,
            image: sdk.deleteField(),
            unsentAt: sdk.serverTimestamp(),
            replyToId: sdk.deleteField(),
            replyToSender: sdk.deleteField(),
            replyToPreview: sdk.deleteField(),
          },
        );
        document.querySelector("#modal").close();
      } catch {
        host.notice("The message could not be unsent. Please try again.");
        button.disabled = false;
      }
      return;
    }
    const message = host
        .getState()
        .messages.find((item) => item.id === button.dataset.messageId),
      action = button.dataset.chatAction || button.dataset.messageAction;
    if (
      !message?.cloud ||
      !["edit", "react", "reaction", "forward", "unsend"].includes(action)
    )
      return;
    // The page opens the editor and the reaction picker itself.
    if (action === "react" || (action === "edit" && message.senderUid === uid)) return;
    if (action === "reaction") {
      // The page shows the change at once; this saves it for everyone else.
      const target = context(message.channel), emoji = button.dataset.emoji;
      if (!target || !emoji || message.unsentAt) return;
      const mine = Object.keys(message.reactions || {}).filter((key) => message.reactions[key].includes("You"));
      const next = mine.includes(emoji) ? mine.filter((key) => key !== emoji) : [...mine, emoji];
      try {
        await sdk.updateDoc(sdk.doc(target.messages, message.id), { [`reactions.${uid}`]: next });
      } catch (error) {
        console.warn("NOX Archive chat reaction failed:", error.code || error.name);
        host.notice("The reaction could not be saved. Please try again.");
      }
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (action === "unsend" && message.senderUid === uid)
      host.dialog("Unsend message?", unsendCloudView(message));
    else
      host.notice(
        action === "forward"
          ? "Copy the message text and send it to the destination conversation."
          : "This action is not supported by the Android chat protocol yet.",
      );
  }
  /** Publishes throttled typing evidence and clears it after inactivity. @param {InputEvent} event Composer change. */
  function input(event) {
    if (stopped || event.target.id !== "message-body" || !active) return;
    const target = active;
    clearTimeout(typingTimer);
    if (Date.now() - typingAt > 2500) {
      typingAt = Date.now();
      void sdk
        .setDoc(
          sdk.doc(target.presence, uid),
          { typingAt: sdk.serverTimestamp() },
          { merge: true },
        )
        .catch(() => {});
    }
    typingTimer = setTimeout(() => {
      if (stopped || active !== target) return;
      void sdk
        .setDoc(
          sdk.doc(target.presence, uid),
          { typingAt: null },
          { merge: true },
        )
        .catch(() => {});
    }, 4000);
  }
  /** Propagates the canonical account name and photo only to its own memberships. @returns {Promise<void>} Acknowledged identity updates. */
  async function syncIdentity() {
    if (stopped) return;
    const name = String(
        host.getState().profile?.displayName ||
          signedInAccount()?.username ||
          "NOX Archive user",
      )
        .trim()
        .slice(0, 120),
      photo =
        (
          await sdk.getDocFromServer(
            sdk.doc(db, "contextAccounts", uid, "profile", "photo"),
          )
        ).data()?.photo || null;
    for (const link of links.values())
      await sdk.updateDoc(
        sdk.doc(db, "contextChatSpaces", link.id, "members", uid),
        { name, photo },
      );
  }
  const linksOff = watchPages(
    sdk,
    sdk.collection(db, "contextAccounts", uid, "chatLinks"),
    100,
    (records) => {
      if (stopped) return;
      const ids = new Set(records.map((item) => item.id)),
        state = host.getState();
      state.projects = state.projects.filter(
        (item) => !item.cloudChatOnly || ids.has(item.cloudSpaceId),
      );
      state.groupChats = (state.groupChats || []).filter((item) =>
        ids.has(item.cloudSpaceId),
      );
      state.directs = state.directs.filter(
        (item) => !item.cloud || ids.has(item.spaceId),
      );
      for (const [id, off] of directOffs)
        if (!ids.has(id)) {
          off();
          directOffs.delete(id);
        }
      links.clear();
      for (const record of records) {
        if (record.metadata?.hasPendingWrites) continue;
        const link = { id: record.id, ...record.data() };
        links.set(link.id, link);
        if (link.kind === "group") {
          const old = state.groupChats.find((item) => item.id === link.id);
          if (old) Object.assign(old, { name: link.title, owner: link.owner });
          else
            state.groupChats.push({
              id: link.id,
              name: link.title,
              kind: "group",
              color: "green",
              icon: "◈",
              members: [],
              owner: link.owner,
              cloudSpaceId: link.id,
            });
        } else if (link.kind !== "direct") {
          let project = state.projects.find(
            (item) =>
              `${uid}_${item.id}` === link.id || item.cloudSpaceId === link.id,
          );
          if (project) project.cloudSpaceId = link.id;
          else
            state.projects.push({
              id: link.id,
              name: link.title,
              color: "green",
              icon: "◈",
              members: [],
              cloudChatOnly: true,
              cloudSpaceId: link.id,
            });
        }
        watchDirects(link);
      }
      changed();
      void route();
    },
    () =>
      host.notice("Chats could not connect. Check your account connection."),
  );
  window.addEventListener("submit", submit, {
    capture: true,
    signal: abort.signal,
  });
  window.addEventListener("click", click, {
    capture: true,
    signal: abort.signal,
  });
  document.addEventListener("input", input, { signal: abort.signal });
  window.addEventListener("focus", queueRead, { signal: abort.signal });
  document.addEventListener("visibilitychange", queueRead, {
    signal: abort.signal,
  });
  document.addEventListener("scroll", queueRead, {
    capture: true,
    signal: abort.signal,
  });
  return {
    route,
    syncIdentity,
    stop() {
      stopped = true;
      closeThread();
      linksOff();
      directOffs.forEach((off) => off());
      abort.abort();
    },
  };
}
