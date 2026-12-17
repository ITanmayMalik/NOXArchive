// Checks who may edit and react to chat messages. Run with the Firestore emulator on port 8787.
import { readFile } from "node:fs/promises";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import * as sdk from "firebase/firestore";

const env = await initializeTestEnvironment({ projectId: "demo-nox-chat", firestore: { host: "127.0.0.1", port: 8787, rules: await readFile("../firestore.rules", "utf8") } });
try {
  await env.clearFirestore();
  const space = "alice_room", old = sdk.Timestamp.fromMillis(Date.now() - 60_000);
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore(), put = (path, data) => sdk.setDoc(sdk.doc(db, path), data);
    for (const name of ["alice", "bobby", "carol"]) await put(`billingAccounts/${name}`, { plan: "premium", status: "active" });
    await put(`contextChatSpaces/${space}`, { title: "Room", ownerUid: "alice", createdAt: old });
    for (const name of ["alice", "bobby"]) await put(`contextChatSpaces/${space}/members/${name}`, { name, owner: name === "alice", joinedAt: old });
    await put(`contextChatSpaces/${space}/groupMessages/m1`, { sender: "alice", body: "Hello", sentAt: old });
    await put(`contextChatSpaces/${space}/direct/alice~bobby`, { participants: ["alice", "bobby"], createdAt: old });
    await put(`contextChatSpaces/${space}/direct/alice~bobby/directMessages/m2`, { sender: "alice", body: "Hi", sentAt: old });
  });
  const db = (name) => env.authenticatedContext(name, { email_verified: true, email: `${name}@example.invalid` }).firestore();
  for (const path of [`contextChatSpaces/${space}/groupMessages/m1`, `contextChatSpaces/${space}/direct/alice~bobby/directMessages/m2`]) {
    const as = (name) => sdk.doc(db(name), path), stamp = () => sdk.serverTimestamp();
    await assertSucceeds(sdk.updateDoc(as("alice"), { body: "Hello again", editedAt: stamp() }));
    await assertFails(sdk.updateDoc(as("bobby"), { body: "Not mine", editedAt: stamp() }));
    await assertFails(sdk.updateDoc(as("alice"), { body: "No stamp" }));
    await assertFails(sdk.updateDoc(as("alice"), { body: "", editedAt: stamp() }));
    await assertFails(sdk.updateDoc(as("alice"), { sender: "bobby" }));
    await assertSucceeds(sdk.updateDoc(as("bobby"), { "reactions.bobby": ["👍", "❤️"] }));
    await assertSucceeds(sdk.updateDoc(as("alice"), { "reactions.alice": ["👍"] }));
    await assertFails(sdk.updateDoc(as("alice"), { "reactions.bobby": [] }));
    await assertFails(sdk.updateDoc(as("bobby"), { reactions: { bobby: ["👍"] } })); // would remove alice's
    await assertFails(sdk.updateDoc(as("bobby"), { "reactions.bobby": ["💣"] }));
    await assertFails(sdk.updateDoc(as("carol"), { "reactions.carol": ["👍"] }));
    await assertSucceeds(sdk.updateDoc(as("bobby"), { "reactions.bobby": [] }));
    await assertSucceeds(sdk.updateDoc(as("alice"), { body: "", unsent: true, unsentAt: stamp() }));
    await assertFails(sdk.updateDoc(as("alice"), { body: "Back", editedAt: stamp() }));
    await assertFails(sdk.updateDoc(as("bobby"), { "reactions.bobby": ["👍"] }));
  }
  console.log("Chat rules: all checks passed.");
} finally {
  await env.cleanup();
}
