import {PLANS} from "../plans.js";
import {
  normalizeUsername,
  directPair,
  conversationInvitation,
} from "./social-data.js";
import { watchPages } from "../cloud/firestore-pages.js";

/** Manages consent-based global DMs and standalone groups through member-protected Firebase records. @param {object} client Firebase SDK/auth/database. @param {object} identity Verified UID and permanent username. @returns {object} Conversation operations. */
export function createSocialService({ sdk, db }, identity) {
  const { uid, username } = identity;
  /** Checks a fresh private account grant; project ownership never upgrades the member. @param {string} feature Required capability. @returns {Promise<void>} Confirmation or a clear plan error. */
  async function requireFeature(feature){
    const grant=(await sdk.getDocFromServer(sdk.doc(db,"billingAccounts",uid))).data();
    const plan=grant&&["active","trialing"].includes(grant.status)?PLANS[grant.plan]:PLANS.free;
    if(!plan?.[feature])throw Error(feature==="directMessages"?"Your plan does not support direct messages. Free accounts can use project chats.":"Your plan does not support inviting people or creating group chats.");
  }
  /** Checks only public capability flags, never another person's billing details. @param {string} peer Target account. @returns {Promise<void>} Supported messaging or a clear recipient-plan error. */
  async function requirePeer(peer){
    const grant=(await sdk.getDocFromServer(sdk.doc(db,"contextMessagingAccess",peer))).data();
    if(grant?.directMessages!==true)throw Error("The other user's plan does not support this invitation. Free accounts can only use project chats.");
  }
  /** Resolves a document within the protected invitation collection. @param {string} id UUID. @returns {object} Reference. */
  function request(id) {
    return sdk.doc(db, "contextConversationRequests", id);
  }
  /** Looks up an exact username and its current accepted/pending connection. @param {string} value Handle. @returns {Promise<object>} Public match and connection state. */
  async function lookup(value) {
    const name = normalizeUsername(value),
      record = await sdk.getDocFromServer(
        sdk.doc(db, "contextUsernames", name),
      );
    if (!record.exists())
      throw Error(
        "No account has that username. Check the spelling and try again.",
      );
    const peer = record.data().ownerUid,
      pairId = directPair(uid, peer),
      connection = (
        await sdk.getDocFromServer(
          sdk.doc(db, "contextDirectConnections", pairId),
        )
      ).data();
    let invitation = null;
    if (connection?.requestId && !connection.spaceId) {
      const current = await sdk.getDocFromServer(request(connection.requestId));
      if (current.exists()) invitation = conversationInvitation(current);
    }
    return {
      uid: peer,
      username: name,
      pairId,
      spaceId: connection?.spaceId || "",
      invitation,
    };
  }
  /** Allocates a request whose public handles are verified against Firebase's immutable username registry. @param {object} peer Public match. @param {object} target Conversation type and destination. @returns {object} Protected pending fields. */
  function fields(peer, target) {
    return {
      fromUid: uid,
      toUid: peer.uid,
      fromUsername: username,
      toUsername: peer.username,
      kind: target.kind,
      spaceId: target.spaceId,
      title: target.title,
      pairId: target.pairId || "",
      createdAt: sdk.serverTimestamp(),
      expiresAt: sdk.Timestamp.fromMillis(Date.now() + 6 * 86400000),
      status: "pending",
      respondedAt: null,
    };
  }
  /** Creates at most one current invitation per global UID pair, reusing acknowledged or pending outcomes on retry. @param {string} handle Target username. @param {string} id Stable request UUID. @returns {Promise<object>} Existing chat or invitation. */
  async function inviteDirect(handle, id = crypto.randomUUID()) {
    await requireFeature("directMessages");
    const peer = await lookup(handle);
    await requirePeer(peer.uid);
    const index = sdk.doc(db, "contextDirectConnections", peer.pairId);
    return sdk.runTransaction(db, async (transaction) => {
      const current = (await transaction.get(index)).data();
      if (current?.spaceId)
        return {
          spaceId: current.spaceId,
          pairId: peer.pairId,
          connected: true,
        };
      if (current?.requestId) {
        const last = await transaction.get(request(current.requestId));
        if (
          last.exists() &&
          last.data().status === "pending" &&
          last.data().expiresAt.toMillis() > Date.now()
        )
          return {
            requestId: last.id,
            incoming: last.data().toUid === uid,
            pairId: peer.pairId,
          };
      }
      const spaceId = `${uid}_dm-${peer.pairId}`,
        payload = fields(peer, {
          kind: "direct",
          spaceId,
          title: "Direct message",
          pairId: peer.pairId,
        });
      transaction.set(request(id), payload);
      transaction.set(index, {
        participants: [uid, peer.uid].sort(),
        requestId: id,
        spaceId: "",
      });
      return { requestId: id, pairId: peer.pairId };
    });
  }
  /** Creates a group independent of any project and enables only its creator's membership. @param {string} name Group title. @param {string} id Stable creation UUID. @returns {Promise<string>} Group space ID. */
  async function createGroup(name, id = crypto.randomUUID()) {
    await requireFeature("standaloneGroups");
    if (!name.trim() || name.trim().length > 120)
      throw Error("Enter a group name of 1–120 characters.");
    const spaceId = `${uid}_group-${id}`,
      space = sdk.doc(db, "contextChatSpaces", spaceId),
      link = sdk.doc(db, "contextAccounts", uid, "chatLinks", spaceId);
    await sdk.runTransaction(db, async (transaction) => {
      const [old, closure, photo] = await Promise.all([
        transaction.get(link),
        transaction.get(sdk.doc(db, "contextProjectClosures", spaceId)),
        transaction.get(
          sdk.doc(db, "contextAccounts", uid, "profile", "photo"),
        ),
      ]);
      if (closure.exists()) throw Error("This group is unavailable.");
      if (old.exists()) return;
      transaction.set(space, {
        title: name.trim(),
        ownerUid: uid,
        createdAt: sdk.serverTimestamp(),
        kind: "group",
      });
      transaction.set(sdk.doc(space, "members", uid), {
        name: username,
        owner: true,
        inviteCode: null,
        joinedAt: sdk.serverTimestamp(),
        photo: photo.data()?.photo || null,
      });
      transaction.set(link, {
        title: name.trim(),
        owner: true,
        joinedAt: sdk.serverTimestamp(),
        kind: "group",
      });
    });
    return spaceId;
  }
  /** Invites one registered username without silently adding them to the group. @param {string} spaceId Existing group. @param {string} handle Target handle. @param {string} id Stable request ID. @returns {Promise<string>} Invitation ID. */
  async function inviteGroup(spaceId, handle, id = crypto.randomUUID()) {
    await requireFeature("invitations");
    const peer = await lookup(handle);
    await requirePeer(peer.uid);
    const space = sdk.doc(db, "contextChatSpaces", spaceId),
      snapshot = await sdk.getDocFromServer(space);
    if (snapshot.data()?.kind !== "group" || snapshot.data()?.ownerUid !== uid)
      throw Error("Only the group owner can invite people.");
    if (
      (await sdk.getDocFromServer(sdk.doc(space, "members", peer.uid))).exists()
    )
      throw Error(`@${peer.username} is already in this group.`);
    await sdk.runTransaction(db, async (transaction) => {
      const previous = await transaction.get(request(id));
      if (previous.exists()) {
        if (
          previous.data().toUid !== peer.uid ||
          previous.data().spaceId !== spaceId
        )
          throw Error(
            "This invitation attempt belongs to a different conversation.",
          );
        return;
      }
      transaction.set(
        request(id),
        fields(peer, { kind: "group", spaceId, title: snapshot.data().title }),
      );
    });
    return id;
  }
  /** Accepts an invitation atomically with membership and navigation links; senders cannot self-accept. @param {string} id Pending invitation. @returns {Promise<object>} Openable conversation descriptor. */
  async function accept(id) {
    await requireFeature("directMessages");
    return sdk.runTransaction(db, async (transaction) => {
      const ref = request(id),
        snapshot = await transaction.get(ref),
        invitation = snapshot.data();
      if (!invitation || invitation.toUid !== uid)
        throw Error("This invitation is unavailable.");
      if (invitation.status === "accepted")
        return {
          spaceId: invitation.spaceId,
          pairId: invitation.pairId,
          kind: invitation.kind,
        };
      if (
        invitation.status !== "pending" ||
        invitation.expiresAt.toMillis() <= Date.now()
      )
        throw Error("This invitation has expired or is no longer pending.");
      const space = sdk.doc(db, "contextChatSpaces", invitation.spaceId);
      if (invitation.kind === "direct") {
        const pointer = sdk.doc(
            db,
            "contextDirectConnections",
            invitation.pairId,
          ),
          connection = (await transaction.get(pointer)).data();
        if (connection?.requestId !== id || connection.spaceId)
          throw Error(
            "This invitation has been replaced by a newer connection.",
          );
        transaction.set(space, {
          title: "Direct message",
          ownerUid: invitation.fromUid,
          createdAt: sdk.serverTimestamp(),
          kind: "direct",
          requestId: id,
        });
        transaction.set(sdk.doc(space, "direct", invitation.pairId), {
          participants: connection.participants,
          createdAt: sdk.serverTimestamp(),
        });
        for (const [memberUid, name, owner] of [
          [invitation.fromUid, invitation.fromUsername, true],
          [uid, invitation.toUsername, false],
        ]) {
          transaction.set(sdk.doc(space, "members", memberUid), {
            name,
            owner,
            inviteCode: id,
            joinedAt: sdk.serverTimestamp(),
            photo: null,
          });
          transaction.set(
            sdk.doc(
              db,
              "contextAccounts",
              memberUid,
              "chatLinks",
              invitation.spaceId,
            ),
            {
              title: "Direct message",
              owner,
              joinedAt: sdk.serverTimestamp(),
              kind: "direct",
            },
          );
        }
        transaction.update(pointer, { spaceId: invitation.spaceId });
      } else {
        transaction.set(sdk.doc(space, "members", uid), {
          name: invitation.toUsername,
          owner: false,
          inviteCode: id,
          joinedAt: sdk.serverTimestamp(),
          photo: null,
        });
        transaction.set(
          sdk.doc(db, "contextAccounts", uid, "chatLinks", invitation.spaceId),
          {
            title: invitation.title,
            owner: false,
            joinedAt: sdk.serverTimestamp(),
            kind: "group",
          },
        );
      }
      transaction.update(ref, {
        status: "accepted",
        respondedAt: sdk.serverTimestamp(),
      });
      return {
        spaceId: invitation.spaceId,
        pairId: invitation.pairId,
        kind: invitation.kind,
      };
    });
  }
  /** Resolves an invitation without granting membership. @param {string} id Request ID. @param {string} status declined or cancelled. @returns {Promise<void>} Server acknowledgement. */
  async function respond(id, status) {
    if (!["declined", "cancelled"].includes(status))
      throw Error("Invalid invitation action.");
    await sdk.updateDoc(request(id), {
      status,
      respondedAt: sdk.serverTimestamp(),
    });
  }
  /** Watches only this account's pending invitations in bounded Firestore pages. @param {Function} next Incoming/outgoing callback. @param {Function} error Failure callback. @returns {Function} Unsubscribe. */
  function listen(next, error) {
    const rows = { incoming: [], outgoing: [] },
      offs = [];
    for (const [key, field] of [
      ["incoming", "toUid"],
      ["outgoing", "fromUid"],
    ])
      offs.push(
        watchPages(
          sdk,
          sdk.query(
            sdk.collection(db, "contextConversationRequests"),
            sdk.where(field, "==", uid),
            sdk.where("status", "==", "pending"),
          ),
          100,
          (documents) => {
            rows[key] = documents
              .map(conversationInvitation)
              .sort((a, b) => b.createdAt - a.createdAt);
            next({ ...rows });
          },
          error,
        ),
      );
    return () => offs.forEach((off) => off());
  }
  return {
    lookup,
    inviteDirect,
    createGroup,
    inviteGroup,
    accept,
    respond,
    listen,
  };
}
