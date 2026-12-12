import {esc} from "../store.js";
import {icon} from "../icons.js";
import {invitationInbox} from "./invitation-inbox.js";
import {cancelOutgoingInvitation,activityRecords} from "./workspace-updates.js";

/** Renders actual local activity with read state and meaningful destinations. @param {object} state Workspace. @param {boolean} unreadOnly Unread filter. @returns {string} Notification panel. */
function notificationPanel(state,unreadOnly){
  const log=activityRecords(state),rows=log.filter(item=>!unreadOnly||!item.readAt),unread=log.filter(item=>!item.readAt).length;
  return `<header class="center-heading"><div><h2 id="notification-center-title">Notifications</h2><p>Project, task and sprint updates.</p></div><button class="icon-button" type="button" popovertarget="notification-center" popovertargetaction="hide" aria-label="Close notifications">${icon("close")}</button></header><div class="center-actions"><div role="group" aria-label="Notification filter"><button type="button" data-notification-filter="all" aria-pressed="${!unreadOnly}">All</button><button type="button" data-notification-filter="unread" aria-pressed="${unreadOnly}">Unread <span>${unread}</span></button></div><button type="button" class="center-read-all" data-notification-read-all ${unread?"":"disabled"}>Mark all read</button></div><div class="center-scroll">${rows.length?`<ul class="notification-list">${rows.map(item=>`<li><button type="button" class="notification-row ${item.readAt?"":"is-unread"}" data-notification-open="${esc(item.id)}"><span class="center-symbol" aria-hidden="true">${icon(item.kind==="project"?"projects":item.kind==="note"?"note":"work")}</span><span class="notification-copy"><strong>${esc(item.title)}</strong><span>${esc(item.detail)}</span><small>You · On this device · <time datetime="${esc(new Date(item.at).toISOString())}">${esc(new Date(item.at).toLocaleString(undefined,{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"}))}</time></small></span>${!item.readAt?'<span class="notification-dot" aria-label="Unread"></span>':""}</button></li>`).join("")}</ul>`:`<div class="center-empty">${icon("bell")}<h3>${unreadOnly?"You're all caught up":"No updates yet"}</h3><p>${unreadOnly?"There are no unread updates.":"Changes you save to projects and tasks will appear here."}</p></div>`}</div><footer class="center-footer">Activity saved on this browser. Teammate updates will appear when live collaboration is connected.</footer>`;
}

/** Installs accessible, light-dismiss header popovers and persistent invitation cancellation. @param {object} options Current state, save, render, notices and task navigation. @returns {object} Refresh and cleanup methods. */
export function bindNotificationCenter({getState,save,render,onNotice,openTask}){
  const controller=new AbortController(),{signal}=controller;let tab="incoming",unreadOnly=false,notificationMarkup="",inboxMarkup="";
  for(const [id,title]of [["notification-center","notification-center-title"],["invitation-center","invitation-center-title"]]){const panel=document.createElement("section");panel.id=id;panel.className="header-center";panel.setAttribute("popover","auto");panel.setAttribute("role","dialog");panel.setAttribute("aria-labelledby",title);document.body.append(panel);panel.addEventListener("toggle",()=>{const open=panel.matches(":popover-open");document.querySelector(`[popovertarget="${id}"]`)?.setAttribute("aria-expanded",String(open));if(open){const heading=panel.querySelector("h2");heading.tabIndex=-1;heading.focus({preventScroll:true});}},{signal});}
  /** Updates badges and panel contents without changing the active route. */
  function refresh(){
    const state=getState(),unread=activityRecords(state).filter(item=>!item.readAt).length,pending=(Array.isArray(state.incomingInvites)?state.incomingInvites:[]).filter(item=>item.status==="pending").length+(state.socialInvites?.incoming||[]).filter(item=>item.expiresAt>Date.now()).length;
    for(const [id,glyph,count,label]of [["notifications-toggle","bell",unread,"Notifications"],["invitations-toggle","mail",pending,"Invitations"]]){const button=document.getElementById(id);button.innerHTML=`${icon(glyph)}${count?`<span class="header-count" aria-hidden="true">${count>99?"99+":count}</span>`:""}`;button.setAttribute("aria-label",`${label}${count?`, ${count} unread`:""}`);}
    const notifications=notificationPanel(state,unreadOnly),invitations=invitationInbox(state,tab);
    if(notifications!==notificationMarkup){document.querySelector("#notification-center").innerHTML=notifications;notificationMarkup=notifications;}
    if(invitations!==inboxMarkup){document.querySelector("#invitation-center").innerHTML=invitations;inboxMarkup=invitations;}
  }
  /** Saves a read/cancel operation atomically, refreshing badges only after success. @param {Function} update State mutation. @returns {boolean} Saved state. */
  function commit(update){const state=getState(),before={projects:structuredClone(state.projects),activity:structuredClone(state.activity||[])};update(state);if(!save()){state.projects=before.projects;state.activity=before.activity;refresh();return false;}refresh();return true;}
  /** Handles panel navigation, read state and reversible outgoing cancellation. @param {MouseEvent} event Activation. */
  function click(event){
    const button=event.target.closest?.("button");if(!button)return;
    if(button.id==="notifications-toggle"||button.id==="invitations-toggle"){refresh();return;}
    if(button.dataset.inviteTab){tab=button.dataset.inviteTab;refresh();document.querySelector(`[data-invite-tab="${tab}"]`)?.focus({preventScroll:true});return;}
    if(button.dataset.notificationFilter){unreadOnly=button.dataset.notificationFilter==="unread";refresh();document.querySelector(`[data-notification-filter="${unreadOnly?"unread":"all"}"]`)?.focus({preventScroll:true});return;}
    if(button.hasAttribute("data-notification-read-all")){commit(state=>(state.activity||[]).forEach(item=>item.readAt ||= Date.now()));document.querySelector('[data-notification-filter="all"]')?.focus({preventScroll:true});return;}
    if(button.dataset.notificationOpen){const item=getState().activity.find(row=>row.id===button.dataset.notificationOpen);if(!item)return;if(!commit(state=>state.activity.find(row=>row.id===item.id).readAt=Date.now()))return;document.querySelector("#notification-center").hidePopover();const state=getState();if(item.kind==="task"&&state.tasks.some(task=>task.id===item.subjectId))openTask(item.subjectId);else if(item.kind==="note"&&state.notes.some(note=>note.id===item.subjectId))location.hash=`note/${encodeURIComponent(item.subjectId)}`;else location.hash=state.projects.some(project=>project.id===item.projectId)?`project/${encodeURIComponent(item.projectId)}/summary`:"projects";return;}
    if(button.dataset.inviteCancel){const projectId=button.dataset.project,inviteId=button.dataset.inviteCancel,original=structuredClone(getState().projects.find(project=>project.id===projectId)?.pendingInvites?.find(invite=>invite.id===inviteId));if(!original)return;let changed=false;
      if(!commit(state=>{changed=cancelOutgoingInvitation(state,projectId,inviteId);})){document.querySelector(`[data-invite-cancel="${CSS.escape(inviteId)}"]`)?.focus({preventScroll:true});return;}if(!changed)return;
      render();onNotice(`Canceled pending invitation to ${original.email}.`);document.querySelector('[data-invite-tab="outgoing"]')?.focus({preventScroll:true});
    }
  }
  /** Provides keyboard navigation for the invitation tabs. @param {KeyboardEvent} event Tablist key. */
  function key(event){if(!event.target.matches?.("[data-invite-tab]")||!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;event.preventDefault();document.querySelector(`[data-invite-tab="${event.key==="Home"?"incoming":event.key==="End"?"outgoing":tab==="incoming"?"outgoing":"incoming"}"]`)?.click();}
  document.addEventListener("click",click,{signal});document.addEventListener("keydown",key,{signal});refresh();
  return {refresh,cleanup:()=>{controller.abort();document.querySelector("#notification-center")?.remove();document.querySelector("#invitation-center")?.remove();}};
}
