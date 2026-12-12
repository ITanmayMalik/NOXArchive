import {validCalendarDay} from "./project-calendar.js";
const encoder=new TextEncoder();
/** Validates a retained date property before re-exporting external metadata. @param {string} line Property. @param {string} name Expected property. @returns {boolean} Whether safe to emit. */
export function safeCalendarProperty(line,name){return typeof line==='string'&&new RegExp(`^${name}(;VALUE=DATE|;TZID=[A-Za-z0-9_+./ -]{1,100})?:[0-9]{8}(T[0-9]{6}Z?)?$`).test(line);}

/** Escapes iCalendar text without allowing injected properties. @param {unknown} value Text. @returns {string} RFC 5545 text. */
function text(value){return String(value||"").replace(/\\/g,"\\\\").replace(/\r?\n/g,"\\n").replace(/;/g,"\\;").replace(/,/g,"\\,").replace(/[\r\u0000]/g,"");}
/** Decodes RFC text escapes. @param {string} value Escaped text. @returns {string} Plain text. */
function untext(value){return value.replace(/\\([nN,;\\])/g,(_,char)=>/[nN]/.test(char)?"\n":char);}
/** Folds UTF-8 properties at 75 octets without splitting Unicode. @param {string} line Property. @returns {string} Folded property. */
function fold(line){let result="",bytes=0;for(const char of line){const size=encoder.encode(char).length;if(bytes+size>75){result+="\r\n ";bytes=1;}result+=char;bytes+=size;}return result;}
/** Parses bounded, non-recurring events and dated todos; unsupported records are reported. @param {string} source ICS text. @param {number} limit File byte limit. @returns {object} Events and warnings. */
export function parseCalendar(source,limit=1_000_000){
 if(encoder.encode(source).length>limit)throw Error("Calendar exceeds your per-file import limit.");
 const lines=source.replace(/^\uFEFF/,"").replace(/\r?\n[ \t]/g,"").split(/\r?\n/);if(!lines.includes("BEGIN:VCALENDAR")||!lines.includes("END:VCALENDAR"))throw Error("Choose a valid .ics calendar file.");
 const events=[],warnings=[];let item=null,depth=0,seen=new Set(),count=0;
 for(const line of lines){if(line.length>65536)throw Error("Calendar contains an oversized property.");
  if(/^BEGIN:(VEVENT|VTODO)$/.test(line)){if(item)throw Error("Calendar contains nested events.");item={kind:line.slice(6),props:{}};depth=0;continue;}
  if(!item)continue;if(line.startsWith("BEGIN:")){depth++;continue;}
  if(/^END:(VEVENT|VTODO)$/.test(line)&&depth===0){count++;if(count>500)throw Error("Import up to 500 calendar items at a time.");const p=item.props;try{
    if(p.RRULE||p.RDATE||p.EXDATE||p['RECURRENCE-ID'])throw Error("Recurring items are skipped. Export individual occurrences first.");
    if(p.STATUS?.value==='CANCELLED')throw Error("Cancelled item skipped.");
    const start=p.DTSTART||p.DUE;if(!start||!/^\d{8}(T\d{6}Z?)?$/.test(start.value))throw Error("A valid start or due date is required.");
    const day=start.value.slice(0,8).replace(/(\d{4})(\d{2})(\d{2})/,"$1-$2-$3");if(!validCalendarDay(day))throw Error("Invalid calendar date.");
    const uid=untext(p.UID?.value||"").trim();if(!uid||uid.length>500)throw Error("A valid unique calendar UID is required.");if(seen.has(uid))throw Error("Duplicate UID skipped.");seen.add(uid);
    const title=untext(p.SUMMARY?.value||"Untitled calendar item").trim().slice(0,180),description=untext(p.DESCRIPTION?.value||"").slice(0,16000);
    events.push({uid,title,description,day,start:start.line,end:p.DTEND?.line||"",kind:item.kind});
   }catch(error){warnings.push(`Item ${count}: ${error.message}`);}item=null;continue;}
  if(line.startsWith("END:")){depth--;continue;}if(depth)continue;
  const colon=line.indexOf(":");if(colon<1)continue;const key=line.slice(0,colon).split(";")[0].toUpperCase();if(!item.props[key])item.props[key]={line,value:line.slice(colon+1)};
 }
 if(item)throw Error("Calendar contains an unfinished event.");return {events,warnings};
}
/** Exports due tasks and sprint spans with stable UIDs and exclusive all-day ends. @param {object} state Workspace. @param {string} project Project ID. @returns {string} Calendar file. */
export function exportCalendar(state,project){
 const owner=state.projects.find(p=>p.id===project);if(!owner)throw Error("Project no longer exists.");
 const stamp=new Date().toISOString().replace(/[-:]/g,"").replace(/\.\d{3}Z/,"Z"),lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//The NOX Projects//NOX Archive//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH',`X-WR-CALNAME:${text(owner.name)}`,'REFRESH-INTERVAL;VALUE=DURATION:PT1H','X-PUBLISHED-TTL:PT1H'];
 for(const task of state.tasks.filter(t=>t.project===project&&validCalendarDay(t.due))){const original=task.calendar,keep=original?.day===task.due&&safeCalendarProperty(original.start,"DTSTART");lines.push('BEGIN:VEVENT',`UID:${text(original?.uid||`task-${project}-${task.id}@noxarchive`)}`,`DTSTAMP:${stamp}`,keep?original.start:`DTSTART;VALUE=DATE:${task.due.replaceAll('-','')}`,`SUMMARY:${text(task.title)}`,`DESCRIPTION:${text(task.description||'')}`,`STATUS:${task.status==='Done'?'CONFIRMED':'TENTATIVE'}`);if(keep&&safeCalendarProperty(original.end,"DTEND"))lines.push(original.end);lines.push('END:VEVENT');}
 for(const sprint of (state.sprints||[]).filter(s=>s.project===project&&validCalendarDay(s.start)&&validCalendarDay(s.end))){const end=new Date(`${sprint.end}T12:00:00Z`);end.setUTCDate(end.getUTCDate()+1);lines.push('BEGIN:VEVENT',`UID:sprint-${text(project)}-${text(sprint.id)}@noxarchive`,`DTSTAMP:${stamp}`,`DTSTART;VALUE=DATE:${sprint.start.replaceAll('-','')}`,`DTEND;VALUE=DATE:${end.toISOString().slice(0,10).replaceAll('-','')}`,`SUMMARY:${text(sprint.title)}`,`DESCRIPTION:${text('NOX Archive sprint · '+(sprint.status||'planned'))}`,'END:VEVENT');}
 return [...lines,'END:VCALENDAR',''].map(fold).join('\r\n');
}
/** Prepares idempotent calendar changes, preserving local workflow and conflicts. @param {object} state Workspace. @param {string} project Destination. @param {Array} events Reviewed events. @returns {object} Changes and counts. */
export function calendarChanges(state,project,events){if(!state.projects.some(p=>p.id===project))throw Error("This project is no longer available. Reopen the calendar and choose a destination.");const tasks=structuredClone(state.tasks),counts={added:0,updated:0,unchanged:0,conflicts:0};for(const event of events){if((state.sprints||[]).some(s=>s.project===project&&`sprint-${project}-${s.id}@noxarchive`===event.uid)){counts.unchanged++;continue;}const prior=tasks.find(t=>t.project===project&&(t.calendar?.uid===event.uid||`task-${project}-${t.id}@noxarchive`===event.uid));if(prior){if(!prior.calendar){counts.unchanged++;continue;}if((state.sprints||[]).some(s=>s.id===prior.sprintId&&s.status==='completed')){counts.conflicts++;continue;}if(prior.title!==prior.calendar.title||prior.due!==prior.calendar.day||(prior.description||'')!==prior.calendar.description){counts.conflicts++;continue;}if(prior.title===event.title&&prior.due===event.day&&(prior.description||'')===event.description&&prior.calendar.start===event.start&&prior.calendar.end===event.end){counts.unchanged++;continue;}Object.assign(prior,{title:event.title,due:event.day,description:event.description,calendar:event});counts.updated++;}else{tasks.push({id:crypto.randomUUID(),project,title:event.title,description:event.description,due:event.day,status:'Not started',points:0,assignee:'Unassigned',calendar:event});counts.added++;}}return {tasks,counts};}
