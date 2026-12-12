import {projectSlotWrite} from "../dist/features/cloud/project-slots.js";
import { readFile } from "node:fs/promises";
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} from "@firebase/rules-unit-testing";
import * as sdk from "firebase/firestore";
import { createSocialService } from "../dist/features/social/social-service.js";
import assert from "node:assert/strict";
const env = await initializeTestEnvironment({
  projectId: "demo-bulletin-social",
  firestore: {
    host: "127.0.0.1",
    port: 8787,
    rules: await readFile("../firestore.rules", "utf8"),
  },
});
try {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (const name of ["alice", "bobby", "carol"]) {
      await sdk.setDoc(sdk.doc(db,"billingAccounts",name),{plan:"premium",status:"active"});
      await sdk.setDoc(sdk.doc(db,"contextMessagingAccess",name),{directMessages:true});
      await sdk.setDoc(sdk.doc(db, "contextUsernames", name), {
        ownerUid: name,
      });
      await sdk.setDoc(
        sdk.doc(db, "contextAccounts", name, "identity", "username"),
        { username: name },
      );
    }
  });
  const db = (name) =>
    env
      .authenticatedContext(name, {
        email_verified: true,
        email: name + "@example.invalid",
      })
      .firestore();
  const alice = db("alice"),
    bob = db("bobby"),
    carol = db("carol");
  const service = (name, store) =>
    createSocialService({ sdk, db: store }, { uid: name, username: name });
  const a = service("alice", alice),
    b = service("bobby", bob);
  const invitation = await assertSucceeds(a.inviteDirect("bobby"));
  await assertSucceeds(
    sdk.getDocs(
      sdk.query(
        sdk.collection(bob, "contextConversationRequests"),
        sdk.where("toUid", "==", "bobby"),
        sdk.where("status", "==", "pending"),
        sdk.limit(100),
      ),
    ),
  );
  await assertSucceeds(
    sdk.getDocs(
      sdk.query(
        sdk.collection(alice, "contextConversationRequests"),
        sdk.where("fromUid", "==", "alice"),
        sdk.where("status", "==", "pending"),
        sdk.limit(100),
      ),
    ),
  );
  await assert.rejects(a.accept(invitation.requestId));
  await assertFails(
    sdk.updateDoc(
      sdk.doc(alice, "contextConversationRequests", invitation.requestId),
      { status: "accepted", respondedAt: sdk.serverTimestamp() },
    ),
  );
  await assertFails(
    sdk.setDoc(
      sdk.doc(
        bob,
        "contextChatSpaces",
        "alice_dm-alice~bobby",
        "members",
        "bobby",
      ),
      {
        name: "bobby",
        owner: false,
        inviteCode: invitation.requestId,
        joinedAt: sdk.serverTimestamp(),
        photo: null,
      },
    ),
  );
  await assertFails(
    sdk.getDoc(
      sdk.doc(carol, "contextConversationRequests", invitation.requestId),
    ),
  );
  const accepted = await assertSucceeds(b.accept(invitation.requestId));
  assert.equal(accepted.kind, "direct");
  const message = sdk.doc(
    bob,
    "contextChatSpaces",
    accepted.spaceId,
    "direct",
    accepted.pairId,
    "directMessages",
    crypto.randomUUID(),
  );
  await assertSucceeds(
    sdk.setDoc(message, {
      sender: "bobby",
      body: "hello",
      sentAt: sdk.serverTimestamp(),
    }),
  );
  await assertFails(sdk.getDoc(sdk.doc(carol, message.path)));
  const group = await assertSucceeds(a.createGroup("Independent group"));
  await assertSucceeds(
    a.createGroup("Independent group", group.split("_group-")[1]),
  );
  const groupInvite = await assertSucceeds(a.inviteGroup(group, "bobby"));
  await assertFails(sdk.getDoc(sdk.doc(bob, "contextChatSpaces", group)));
  await assertSucceeds(a.inviteGroup(group, "bobby", groupInvite));
  await assertSucceeds(b.accept(groupInvite));
  await assertSucceeds(sdk.getDoc(sdk.doc(bob, "contextChatSpaces", group)));
  const cancel = await assertSucceeds(a.inviteDirect("carol"));
  await assertSucceeds(a.respond(cancel.requestId, "cancelled"));
  await assert.rejects(service("carol", carol).accept(cancel.requestId));
  const declined = await assertSucceeds(a.inviteDirect("carol"));
  await assertSucceeds(
    service("carol", carol).respond(declined.requestId, "declined"),
  );
  await assert.rejects(service("carol", carol).accept(declined.requestId));
  await assertFails(
    sdk.updateDoc(sdk.doc(alice, "contextDirectConnections", "alice~bobby"), {
      spaceId: "",
    }),
  );
  await assertFails(
    sdk.setDoc(sdk.doc(carol, "contextAccounts", "carol", "chatLinks", group), {
      title: "Independent group",
      owner: false,
      joinedAt: sdk.serverTimestamp(),
      kind: "group",
    }),
  );
  // A downgrade must revoke DMs and project chat while keeping shared project membership.
  await env.withSecurityRulesDisabled(async context=>{
    await sdk.setDoc(sdk.doc(context.firestore(),"billingAccounts","bobby"),{plan:"free",status:"active"});
    await sdk.setDoc(sdk.doc(context.firestore(),"contextMessagingAccess","bobby"),{directMessages:false});
    for(let index=0;index<4;index++){
      const id=`alice_quota-${index}`,db=context.firestore();
      await sdk.setDoc(sdk.doc(db,"contextChatSpaces",id),{title:`Quota ${index}`,ownerUid:"alice",kind:"project",createdAt:sdk.Timestamp.now()});
      await sdk.setDoc(sdk.doc(db,"contextChatSpaces",id,"members","alice"),{name:"alice",owner:true,inviteCode:null,joinedAt:sdk.Timestamp.now(),photo:null});
    }
  });
  await assert.rejects(a.inviteDirect("bobby"),/other user's plan/);
  await assert.rejects(b.createGroup("Free cannot create groups"),/plan/);
  await assertFails(sdk.setDoc(sdk.doc(bob,"contextMessagingAccess","bobby"),{directMessages:true}));
  await assertFails(sdk.setDoc(sdk.doc(bob,"contextChatSpaces",accepted.spaceId,"direct",accepted.pairId,"directMessages",crypto.randomUUID()),{sender:"bobby",body:"blocked",sentAt:sdk.serverTimestamp()}));
  /** Redeems an email invitation with the same atomic slot/link writes used by the clients. @param {string} id Project. @param {string} code Invite. @returns {Promise<void>} Membership confirmation. */
  async function joinProject(id,code){
    await sdk.runTransaction(bob,async tx=>{
      await tx.get(sdk.doc(bob,"contextChatInvites",code));
      const reserve=await projectSlotWrite(sdk,bob,tx,"bobby",id);
      reserve();
      tx.update(sdk.doc(bob,"contextChatInvites",code),{usedBy:"bobby"});
      tx.set(sdk.doc(bob,"contextChatSpaces",id,"members","bobby"),{name:"bobby",owner:false,inviteCode:code,joinedAt:sdk.serverTimestamp(),photo:null});
      tx.set(sdk.doc(bob,"contextAccounts","bobby","chatLinks",id),{title:`Quota ${id.at(-1)}`,owner:false,kind:"project",joinedAt:sdk.serverTimestamp()});
    });
  }
  for(let index=0;index<4;index++){
    const id=`alice_quota-${index}`,code=crypto.randomUUID();
    await assertSucceeds(sdk.setDoc(sdk.doc(alice,"contextChatInvites",code),{spaceId:id,title:`Quota ${index}`,email:"bobby@example.invalid",expiresAt:sdk.Timestamp.fromMillis(Date.now()+86400000),usedBy:null}));
    if(index<3)await assertSucceeds(joinProject(id,code));
    else await assert.rejects(joinProject(id,code),/3 projects total/);
  }
  // Two devices competing for the final slot must produce only one new membership.
  const leave=sdk.writeBatch(bob);
  leave.delete(sdk.doc(bob,"contextChatSpaces","alice_quota-2","members","bobby"));
  leave.delete(sdk.doc(bob,"contextAccounts","bobby","chatLinks","alice_quota-2"));
  await assertSucceeds(leave.commit());
  const requests=[];
  for(const index of [2,3]){
    const code=crypto.randomUUID(),id=`alice_quota-${index}`;
    await assertSucceeds(sdk.setDoc(sdk.doc(alice,"contextChatInvites",code),{spaceId:id,title:`Quota ${index}`,email:"bobby@example.invalid",expiresAt:sdk.Timestamp.fromMillis(Date.now()+86400000),usedBy:null}));
    requests.push([id,code]);
  }
  const competing=await Promise.allSettled(requests.map(([id,code])=>joinProject(id,code)));
  assert.equal(competing.filter(result=>result.status==="fulfilled").length,1);
  const space="alice_quota-0",say=(store,sender)=>sdk.setDoc(sdk.doc(store,"contextChatSpaces",space,"groupMessages",crypto.randomUUID()),{sender,body:"hello",sentAt:sdk.serverTimestamp()});
  const recent=store=>sdk.getDocs(sdk.query(sdk.collection(store,"contextChatSpaces",space,"groupMessages"),sdk.limit(40)));
  await assertSucceeds(say(alice,"alice"));
  await assertSucceeds(recent(alice));
  await assertFails(say(bob,"bobby"));
  await assertFails(recent(bob));
  await assertFails(sdk.setDoc(sdk.doc(bob,"contextChatSpaces",space,"groupPresence","bobby"),{typingAt:sdk.serverTimestamp()}));
  await assertFails(sdk.updateDoc(sdk.doc(bob,"contextChatSpaces",space),{lastMessageAt:sdk.serverTimestamp(),lastSender:"bobby"}));
  // Membership still gives a Free account the shared project and its work.
  await assertSucceeds(sdk.getDoc(sdk.doc(bob,"contextChatSpaces",space)));
  await assertSucceeds(sdk.getDocs(sdk.query(sdk.collection(bob,"contextChatSpaces",space,"members"),sdk.limit(100))));
  await assertSucceeds(sdk.setDoc(sdk.doc(bob,"contextChatSpaces",space,"workSprints",crypto.randomUUID()),{title:"Sprint",start:100,end:114,createdAt:sdk.serverTimestamp(),authorUid:"bobby",deleted:false}));
  await assertFails(sdk.setDoc(sdk.doc(bob,"contextChatInvites",crypto.randomUUID()),{spaceId:"alice_quota-0",title:"Quota 0",email:"carol@example.invalid",expiresAt:sdk.Timestamp.fromMillis(Date.now()+86400000),usedBy:null}));
  await assertFails(sdk.setDoc(sdk.doc(bob,"contextAccounts","bobby","projectSlots","0"),{spaceId:"alice_quota-3"}));
  console.log(
    "PASS: paid messaging consent, Free chat/DM/invite denial, shared work access, three project slots and concurrent-join protection",
  );
} finally {
  await env.cleanup();
}
