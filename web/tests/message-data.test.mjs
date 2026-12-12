import test from "node:test";
import assert from "node:assert/strict";
import {conversationMessages,highlightMessage,messageReceipt,unsendMessage,forwardedMessage,translationLink} from "../dist/features/message-data.js";
import {messageOptions,messageInfo} from "../dist/features/message-options.js";

test("message search and personal filters never expose hidden or unsent text",()=>{
  const state={messages:[{id:"a",channel:"p",body:"Hello",starredByYou:true},{id:"b",channel:"p",body:"HELLO",pinnedByYou:true},{id:"c",channel:"q",body:"Hello"},{id:"d",channel:"p",body:"Hello",hiddenForYou:true},{id:"e",channel:"p",body:"",unsentAt:"now"}]};
  assert.deepEqual(conversationMessages(state,"p","hello").map(m=>m.id),["a","b"]);
  assert.deepEqual(conversationMessages(state,"p","","starred").map(m=>m.id),["a"]);
  assert.deepEqual(conversationMessages(state,"p","","pinned").map(m=>m.id),["b"]);
});
test("literal highlights escape HTML and regex characters",()=>{
  assert.equal(highlightMessage('<img onerror=x> [a]','[a]'),'&lt;img onerror=x&gt; <mark>[a]</mark>');
  assert.equal(highlightMessage('Hello HELLO','hello'),'<mark>Hello</mark> <mark>HELLO</mark>');
  assert.equal(highlightMessage('a .* b','.*'),'a <mark>.*</mark> b');
});
test("receipts distinguish local persistence from remote delivery and reads",()=>{
  assert.match(messageReceipt({}).label,/delivery and read receipts are not connected/);
  assert.match(messageReceipt({},true).label,/Saving/);
  assert.equal(messageReceipt({unsentAt:"now"}).symbol,"");
  const info=messageInfo({sender:"You",body:"Hello",time:"10:00"});
  assert.match(info,/no remote receipt received/);assert.match(info,/date not recorded/);
});
test("unsend is restricted to own messages and strips content while retaining stable identity",()=>{
  const message={id:"m",sender:"You",body:"private",replyTo:{body:"quote"},reactions:{"👍":["You"]},editedAt:"then",starredByYou:true,pinnedByYou:true};
  const tombstone=unsendMessage(message,"now");assert.equal(tombstone.id,"m");assert.equal(tombstone.body,"");assert.equal(tombstone.unsentAt,"now");for(const field of ["reactions","replyTo","editedAt","starredByYou","pinnedByYou"])assert.equal(field in tombstone,false);assert.equal(message.body,"private");
  assert.throws(()=>unsendMessage({...message,sender:"Other"}));
});
test("forwarding creates a separate own message without carrying source receipts or reactions",()=>{
  const source={id:"old",channel:"p",sender:"Maya",body:"Hello",localReadAt:"old",reactions:{"👍":["You"]}};
  const copy=forwardedMessage(source,"dm","operation","2026-12-06T12:00:00Z");assert.equal(copy.channel,"dm");assert.equal(copy.sender,"You");assert.notEqual(copy.id,source.id);assert.equal(copy.forwardedFrom.sender,"Maya");assert.equal(copy.clientMutationId,"operation");assert.equal(copy.localReadAt,undefined);assert.equal(copy.reactions,undefined);assert.throws(()=>forwardedMessage({...source,unsentAt:"now"},"dm","op"));
});
test("external translation is encoded and never turns message text into an executable URL",()=>{
  const url=new URL(translationLink('hello & <script>','en','es'));assert.equal(url.origin,"https://translate.google.com");assert.equal(url.searchParams.get("text"),'hello & <script>');assert.equal(url.searchParams.get("tl"),"es");
});
const actions=html=>[...html.matchAll(/data-(?:chat|message)-action="([a-z-]+)"/g)].map(match=>match[1]);
test("menus stay short: reply, forward, edit (own only), message info and delete; tombstones keep info and deletion",()=>{
  assert.deepEqual(actions(messageOptions({id:"a",sender:"Other"})),["reply","forward","info","delete"]);
  assert.deepEqual(actions(messageOptions({id:"a",sender:"You"})),["reply","forward","edit","info","delete"]);
  const menu=messageOptions({id:"a",sender:"You",unsentAt:"now"});assert.equal(menu.includes('="forward"'),false);assert.equal(menu.includes('="delete"'),true);
});
