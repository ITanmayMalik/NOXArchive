import {canManageLocalProject} from "./cloud/project-ownership.js";
/** Reads valid activity rows without letting malformed local storage break navigation. @param {object} state Workspace. @returns {Array<object>} Valid event records. */
export function activityRecords(state){return Array.isArray(state.activity)?state.activity.filter(item=>item&&typeof item.id==="string"&&Number.isFinite(item.at)&&!Number.isNaN(new Date(item.at).getTime())):[];}

/** Describes successful semantic changes without inventing prior or remote activity. @param {object} before Last committed workspace. @param {object} next Candidate workspace. @param {number} at Event time. @returns {Array<object>} Bounded local activity log. */
export function workspaceUpdates(before,next,at=Date.now()){
  const events=[],projects=new Map((next.projects||[]).map(project=>[project.id,project]));
  /** Records a new event with a safe same-origin destination. @param {string} kind Record kind. @param {object} item Subject. @param {string} title Summary. @param {string} detail Visible detail. */
  function add(kind,item,title,detail=""){events.push({id:crypto.randomUUID(),kind,subjectId:item.id,projectId:kind==="project"?item.id:item.project,title,detail,at,actor:"You",source:"local",readAt:null});}
  for(const [collection,kind]of [["projects","project"],["tasks","task"],["notes","note"],["sprints","sprint"]]){
    const old=new Map((before[collection]||[]).map(item=>[item.id,item])),current=new Map((next[collection]||[]).map(item=>[item.id,item]));
    for(const item of current.values()){
      const previous=old.get(item.id),label=kind==="task"?`${item.key||"Task"} · ${item.title}`:kind==="note"?`${item.author||"You"}'s note`:item.name||item.title;
      if(!previous){add(kind,item,`${{project:"Project",task:"Task",note:"Note",sprint:"Sprint"}[kind]} created`,label);continue;}
      if(kind==="task"){
        const changes=[];for(const [field,label]of [["status","Status"],["assignee","Assignee"],["points","Story points"],["title","Summary"],["sprintId","Sprint"]]){
          if((previous[field]??"")!==(item[field]??"")){
            const value=field==="sprintId"?(next.sprints||[]).find(sprint=>sprint.id===item[field])?.title||"Backlog":item[field]??"Unassigned";
            changes.push(`${label}: ${value}`);
          }
        }if(changes.length)add(kind,item,`${item.key||"Task"} updated`,`${item.title} · ${changes.join(" · ")}`);
      }
      if(kind==="project"){
        if(["name","description","icon","iconPhoto"].some(field=>previous[field]!==item[field]))add(kind,item,"Project updated",item.name);
        if(JSON.stringify(previous.members||[])!==JSON.stringify(item.members||[]))add(kind,item,"Project team updated",item.name);
        for(const invite of item.pendingInvites||[]){const prior=previous.pendingInvites?.find(row=>row.id===invite.id);if(prior?.status!==invite.status)add(kind,item,invite.status==="canceled"?"Invitation canceled":prior?"Invitation updated":"Invitation prepared",`${invite.email} · ${item.name}`);}
      }
      if(kind==="sprint"&&["title","start","end","status"].some(field=>previous[field]!==item[field]))add(kind,item,"Sprint updated",`${item.title} · ${item.status}`);
      if(kind==="note"&&(item.comments||[]).length!==(previous.comments||[]).length)add(kind,item,"Note discussion updated",projects.get(item.project)?.name||"Project note");
    }
    for(const item of old.values())if(!current.has(item.id))add(kind,item,`${{project:"Project",task:"Task",note:"Note",sprint:"Sprint"}[kind]} deleted`,item.name||item.title||item.key||"Note");
  }
  let log=[...activityRecords(next)];
  for(const event of events){const recent=!event.title.startsWith("Invitation")&&log.find(item=>item.subjectId===event.subjectId&&item.title===event.title&&at-item.at<60_000);if(recent)log=log.map(item=>item.id===recent.id?{...event,id:item.id}:item);else log.unshift(event);}
  return log.sort((a,b)=>b.at-a.at).slice(0,150);
}

/** Lists stored outgoing invitations with project context and local ownership. @param {object} state Workspace. @returns {Array<object>} Invitation rows. */
export function outgoingInvitations(state){return (state.projects||[]).flatMap(project=>(project.pendingInvites||[]).map(invite=>({...invite,projectId:project.id,projectName:project.name,canManage:canManageLocalProject(project),canCancel:canManageLocalProject(project)&&invite.status==="pending"}))).sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));}

/** Cancels a pending invitation only for its local owner, releasing its reserved seat. @param {object} state Mutable workspace. @param {string} projectId Owning project. @param {string} inviteId Invitation identity. @param {number} at Cancellation time. @returns {boolean} Whether it changed. */
export function cancelOutgoingInvitation(state,projectId,inviteId,at=Date.now()){
  const project=state.projects.find(item=>item.id===projectId),invite=project?.pendingInvites?.find(item=>item.id===inviteId);
  if(!project||!canManageLocalProject(project)||invite?.status!=="pending")return false;
  invite.status="canceled";invite.canceledAt=at;invite.lastMutationId=crypto.randomUUID();return true;
}
