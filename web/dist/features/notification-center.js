import {address} from "./address.js";
import {morphInto} from "./dom-morph.js";
import {canUseDemoNotifications,seedDemoNotifications} from "./notification-demo.js";
import {esc} from "../store.js";
import {icon} from "../icons.js";
import {invitationInbox} from "./invitation-inbox.js";
import {cancelOutgoingInvitation,activityRecords} from "./workspace-updates.js";
import {PAGE,readNotifications,markAllRead,markRead,clearNotifications,onNotificationsChange} from "./notification-data.js";

const FEED_ICON={commit:"link","pull-request":"link",issue:"info",resolved:"check",message:"chats",mention:"chats",reminder:"bell"};
/** Merges local activity with the shared feed (GitHub and chat), newest first. @param {object} state Workspace. @returns {Array<object>} Rows with a common shape. */
function feedRows(state){
  const local=activityRecords(state).map(item=>({...item,feed:false})),shared=readNotifications().map(item=>({id:item.id,kind:item.kind,title:item.title,detail:item.body,at:item.at,readAt:item.read?item.at:null,href:item.href,actor:item.actor||"Someone",feed:true}));
  return [...local,...shared].sort((a,b)=>b.at-a.at);
}

/** Renders the feed with read state, 20 rows at a time and meaningful destinations. @param {object} state Workspace. @param {boolean} unreadOnly Unread filter. @param {number} visible Rows shown. @param {Set<string>} fresh Ids that were unread when the panel opened. @returns {string} Notification panel. */
function notificationPanel(state,unreadOnly,visible,fresh){
  const log=feedRows(state),isNew=item=>!item.readAt||fresh.has(item.id),rows=log.filter(item=>!unreadOnly||isNew(item)),unread=log.filter(isNew).length,shown=rows.slice(0,visible);
  const time=item=>`<time datetime="${esc(new Date(item.at).toISOString())}">${esc(new Date(item.at).toLocaleString(undefined,{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"}))}</time>`;
  const glyph=item=>item.feed?FEED_ICON[item.kind]||"bell":item.kind==="project"?"projects":item.kind==="note"?"note":"work";
  return `<header class="center-heading"><div><h2 id="notification-center-title">Notifications</h2><p>Project, GitHub, chat and task updates.</p></div><button class="icon-button" type="button" popovertarget="notification-center" popovertargetaction="hide" aria-label="Close notifications">${icon("close")}</button></header><div class="center-actions"><div role="group" aria-label="Notification filter"><button type="button" data-notification-filter="all" aria-pressed="${!unreadOnly}">All</button><button type="button" data-notification-filter="unread" aria-pressed="${unreadOnly}">Unread <span>${unread}</span></button></div><button type="button" class="center-read-all" data-notification-read-all ${log.some(item=>!item.readAt)?"":"disabled"}>Mark all read</button><button type="button" class="center-read-all" data-notification-clear ${log.length?"":"disabled"}>Clear all</button></div><div class="center-scroll">${shown.length?`<ul class="notification-list">${shown.map(item=>`<li><button type="button" class="notification-row ${isNew(item)?"is-unread":""}" data-notification-open="${esc(item.id)}"><span class="center-symbol" aria-hidden="true">${icon(glyph(item))}</span><span class="notification-copy"><strong>${esc(item.title)}</strong><span>${esc(item.detail)}</span><small>${esc(item.feed?item.actor:"You")} · ${item.feed?"":"On this device · "}${time(item)}</small></span>${isNew(item)?'<span class="notification-dot" aria-label="Unread"></span>':""}</button></li>`).join("")}</ul>${rows.length>shown.length?`<button type="button" class="button secondary notification-more" data-notification-more>Load more (${rows.length-shown.length} left)</button>`:""}`:`<div class="center-empty">${icon("bell")}<h3>${unreadOnly?"You're all caught up":"No updates yet"}</h3><p>${unreadOnly?"There are no unread updates.":"Changes you save and updates from teammates will appear here."}</p></div>`}</div><footer class="center-footer">${canUseDemoNotifications()?'<div class="notification-demo-tools"><span>Demo updates stay in this browser. No email or messages are sent.</span><button type="button" data-notification-demo>Send demo notifications</button></div>':"Activity saved on this browser. GitHub and chat updates from other people appear here as they arrive."}</footer>`;
}

/** Installs accessible, light-dismiss header popovers and persistent invitation cancellation. @param {object} options Current state, save, render, notices and task navigation. @returns {object} Refresh and cleanup methods. */
export function bindNotificationCenter({getState,save,render,onNotice,openTask}){
  const controller=new AbortController(),{signal}=controller;let tab="incoming",unreadOnly=false,notificationMarkup="",inboxMarkup="",visible=PAGE,fresh=new Set();
  for(const [id,title]of [["notification-center","notification-center-title"],["invitation-center","invitation-center-title"]]){const panel=document.createElement("section");panel.id=id;panel.className="header-center";panel.setAttribute("popover","auto");panel.setAttribute("role","dialog");panel.setAttribute("aria-labelledby",title);document.body.append(panel);panel.addEventListener("toggle",()=>{const open=panel.matches(":popover-open");document.querySelector(`[popovertarget="${id}"]`)?.setAttribute("aria-expanded",String(open));if(id==="notification-center"){if(open){const state=getState();fresh=new Set(feedRows(state).filter(item=>!item.readAt).map(item=>item.id));visible=PAGE;refresh();}else{fresh=new Set();refresh();}}if(open){const heading=panel.querySelector("h2");heading.tabIndex=-1;heading.focus({preventScroll:true});}},{signal});}
  /** Updates badges and panel contents without changing the active route. */
  function refresh(){
    const state=getState(),unread=feedRows(state).filter(item=>!item.readAt).length,pending=(Array.isArray(state.incomingInvites)?state.incomingInvites:[]).filter(item=>item.status==="pending").length+(state.socialInvites?.incoming||[]).filter(item=>item.expiresAt>Date.now()).length;
    for(const [id,glyph,count,label]of [["notifications-toggle","bell",unread,"Notifications"],["invitations-toggle","mail",pending,"Invitations"]]){const button=document.getElementById(id);button.innerHTML=`${icon(glyph)}${count?`<span class="header-count" aria-hidden="true">${count>99?"99+":count}</span>`:""}`;button.setAttribute("aria-label",`${label}${count?`, ${count} unread`:""}`);}
    const notifications=notificationPanel(state,unreadOnly,visible,fresh),invitations=invitationInbox(state,tab);
    if(notifications!==notificationMarkup){morphInto(document.querySelector("#notification-center"),notifications);notificationMarkup=notifications;}
    if(invitations!==inboxMarkup){morphInto(document.querySelector("#invitation-center"),invitations);inboxMarkup=invitations;}
  }
  /** Saves a read/cancel operation atomically, refreshing badges only after success. @param {Function} update State mutation. @returns {boolean} Saved state. */
  function commit(update){const state=getState(),before={projects:structuredClone(state.projects),activity:structuredClone(state.activity||[])};update(state);if(!save()){state.projects=before.projects;state.activity=before.activity;refresh();return false;}refresh();return true;}
  /** Marks local activity and shared notifications read; activity needs a successful save. */
  function readAll(){const state=getState();markAllRead();if((state.activity||[]).some(item=>!item.readAt))commit(next=>(next.activity||[]).forEach(item=>item.readAt ||= Date.now()));else refresh();}
  /** Handles panel navigation, read state and reversible outgoing cancellation. @param {MouseEvent} event Activation. */
  function click(event){
    const button=event.target.closest?.("button");if(!button)return;
    if(button.id==="notifications-toggle"||button.id==="invitations-toggle"){refresh();return;}
    if(button.dataset.inviteTab){tab=button.dataset.inviteTab;refresh();document.querySelector(`[data-invite-tab="${tab}"]`)?.focus({preventScroll:true});return;}
    if(button.dataset.notificationFilter){unreadOnly=button.dataset.notificationFilter==="unread";refresh();document.querySelector(`[data-notification-filter="${unreadOnly?"unread":"all"}"]`)?.focus({preventScroll:true});return;}
    if(button.hasAttribute("data-notification-demo")){const count=seedDemoNotifications();onNotice(`${count} demo notifications added on this browser.`);refresh();return;}
    if(button.hasAttribute("data-notification-read-all")){fresh=new Set();readAll();document.querySelector('[data-notification-filter="all"]')?.focus({preventScroll:true});return;}
    if(button.hasAttribute("data-notification-more")){visible+=PAGE;refresh();document.querySelector("#notification-center .center-scroll")?.scrollBy?.({top:240,behavior:"smooth"});return;}
    if(button.hasAttribute("data-notification-clear")){if(commit(state=>{state.activity=[];})){clearNotifications();fresh=new Set();visible=PAGE;refresh();document.querySelector("#notification-center h2")?.focus({preventScroll:true});}return;}
    if(button.dataset.notificationOpen&&readNotifications().some(row=>row.id===button.dataset.notificationOpen)){const row=readNotifications().find(item=>item.id===button.dataset.notificationOpen);markRead(row.id);document.querySelector("#notification-center").hidePopover();if(/^\/[^/]/.test(row.href||""))address.go(row.href);return;}
    if(button.dataset.notificationOpen){const item=getState().activity.find(row=>row.id===button.dataset.notificationOpen);if(!item)return;if(!commit(state=>state.activity.find(row=>row.id===item.id).readAt=Date.now()))return;document.querySelector("#notification-center").hidePopover();const state=getState();if(item.kind==="task"&&state.tasks.some(task=>task.id===item.subjectId))openTask(item.subjectId);else if(item.kind==="note"&&state.notes.some(note=>note.id===item.subjectId))address.go(`/note/${encodeURIComponent(item.subjectId)}`);else address.go(`/${state.projects.some(project=>project.id===item.projectId)?`project/${encodeURIComponent(item.projectId)}/summary`:"projects"}`);return;}
    if(button.dataset.inviteCancel){const projectId=button.dataset.project,inviteId=button.dataset.inviteCancel,original=structuredClone(getState().projects.find(project=>project.id===projectId)?.pendingInvites?.find(invite=>invite.id===inviteId));if(!original)return;let changed=false;
      if(!commit(state=>{changed=cancelOutgoingInvitation(state,projectId,inviteId);})){document.querySelector(`[data-invite-cancel="${CSS.escape(inviteId)}"]`)?.focus({preventScroll:true});return;}if(!changed)return;
      render();onNotice(`Canceled pending invitation to ${original.email}.`);document.querySelector('[data-invite-tab="outgoing"]')?.focus({preventScroll:true});
    }
  }
  /** Provides keyboard navigation for the invitation tabs. @param {KeyboardEvent} event Tablist key. */
  function key(event){if(!event.target.matches?.("[data-invite-tab]")||!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;event.preventDefault();document.querySelector(`[data-invite-tab="${event.key==="Home"?"incoming":event.key==="End"?"outgoing":tab==="incoming"?"outgoing":"incoming"}"]`)?.click();}
  const stopFeed=onNotificationsChange(refresh);document.addEventListener("click",click,{signal});document.addEventListener("keydown",key,{signal});seedDemoNotifications({once:true});refresh();
  return {refresh,cleanup:()=>{controller.abort();stopFeed();document.querySelector("#notification-center")?.remove();document.querySelector("#invitation-center")?.remove();}};
}
