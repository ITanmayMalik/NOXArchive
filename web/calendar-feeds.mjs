import {readFile,mkdir,readdir,rename,writeFile,unlink} from 'node:fs/promises';
import {resolve} from 'node:path';
import {randomBytes,createHash} from 'node:crypto';
import {exportCalendar} from './dist/features/calendar-ical.js';
/** Creates account-owned private subscription feeds; authentication is injectable for isolated tests. @param {object} options Directory and identity verifier. @returns {object} HTTP handler. */
export function createCalendarFeeds({directory=resolve('.tooling/calendar-feeds'),verify=verifyFirebase}={}){
 const records=new Map();let queue=Promise.resolve();
 const ready=(async()=>{await mkdir(directory,{recursive:true});for(const name of await readdir(directory)){if(!/^[a-f0-9]{64}\.json$/.test(name))continue;const record=JSON.parse(await readFile(resolve(directory,name),'utf8'));records.set(record.token,{uid:record.uid,projectId:record.projectId,token:record.token});}})();
 /** Serializes feed writes so cancellation cannot race publication. @param {Function} operation Durable mutation. @returns {Promise} Mutation result. */
 function serialized(operation){const next=queue.then(operation);queue=next.catch(()=>{});return next;}
 /** Handles a private feed or authenticated management request. @param {object} request Node request. @param {object} response Node response. @param {URL} url Request URL. @returns {Promise<boolean>} Whether handled. */
 async function handle(request,response,url){if(!url.pathname.startsWith('/api/calendar/'))return false;await ready;
  const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
  /** Sends bounded JSON without leaking provider payloads. @param {number} status HTTP status. @param {object} value Result. */
  const reply=(status,value)=>{response.writeHead(status,{...headers,'Content-Type':'application/json'});response.end(JSON.stringify(value));};
  try{
   const token=/^\/api\/calendar\/subscribe\/([a-f0-9]{64})\.ics$/.exec(url.pathname)?.[1];
   if(token&&['GET','HEAD'].includes(request.method)){const entry=records.get(token);if(!entry){reply(404,{error:'Calendar link is unavailable.'});return true;}const record=JSON.parse(await readFile(resolve(directory,token+'.json'),'utf8'));const etag='"'+createHash('sha256').update(record.ics).digest('hex')+'"';response.writeHead(request.headers['if-none-match']===etag?304:200,{...headers,'Cache-Control':'private, max-age=0, must-revalidate','Content-Type':'text/calendar; charset=utf-8','Content-Disposition':'inline; filename="NOX-Archive.ics"',ETag:etag});response.end(request.method==='HEAD'||request.headers['if-none-match']===etag?undefined:record.ics);return true;}
   if(url.pathname!=='/api/calendar/feed'||request.method!=='POST'){reply(405,{error:'Unsupported calendar request.'});return true;}
   if(request.headers.origin&&request.headers.origin!==`${request.headers['x-forwarded-proto']==='https'?'https':'http'}://${request.headers.host}`){reply(403,{error:'Open calendar controls on this website.'});return true;}
   const uid=await verify(request.headers.authorization||'');let bytes=0;const chunks=[];for await(const chunk of request){bytes+=chunk.length;if(bytes>8_000_000)throw Error('Calendar payload is too large.');chunks.push(chunk);}
   const payload=JSON.parse(Buffer.concat(chunks).toString('utf8')),projectId=String(payload.projectId||'');if(!/^[A-Za-z0-9_-]{1,180}$/.test(projectId))throw Error('Invalid project.');
   await serialized(async()=>{let record=[...records.values()].find(r=>r.uid===uid&&r.projectId===projectId);
    if(payload.revoke){if(record){records.delete(record.token);await unlink(resolve(directory,record.token+'.json'));}reply(200,{revoked:true});return;}
    if(!Array.isArray(payload.tasks)||payload.tasks.length>5000||!Array.isArray(payload.sprints)||payload.sprints.length>1000)throw Error('Calendar has too many items.');
    const tasks=payload.tasks.map(t=>({id:String(t.id).slice(0,180),project:projectId,title:String(t.title||'Task').slice(0,180),description:String(t.description||'').slice(0,16000),due:t.due,status:t.status}));
    const sprints=payload.sprints.map(s=>({id:String(s.id).slice(0,180),project:projectId,title:String(s.title||'Sprint').slice(0,180),start:s.start,end:s.end,status:s.status}));
    if(!record&&records.size>=10000)throw Error('Calendar feed capacity reached.');
    record={uid,projectId,token:record?.token||randomBytes(32).toString('hex'),updatedAt:new Date().toISOString(),ics:exportCalendar({projects:[{id:projectId,name:String(payload.name||'NOX Archive').slice(0,120)}],tasks,sprints},projectId)};
    const file=resolve(directory,record.token+'.json');await writeFile(file+'.tmp',JSON.stringify(record),{mode:0o600});await rename(file+'.tmp',file);records.set(record.token,{uid:record.uid,projectId:record.projectId,token:record.token});reply(200,{path:`/api/calendar/subscribe/${record.token}.ics`,updatedAt:record.updatedAt});
   });
  }catch(error){reply(error.message==='Sign in with a verified account.'?401:400,{error:error.message==='Sign in with a verified account.'?error.message:'Calendar request failed. Check your account, connection and calendar size.'});}
  return true;
 }
 return {handle};
}
/** Verifies Firebase credentials at Google's identity service rather than trusting decoded claims. @param {string} authorization Bearer header. @returns {Promise<string>} Verified account ID. */
async function verifyFirebase(authorization){const token=/^Bearer ([A-Za-z0-9_.-]+)$/.exec(authorization)?.[1];if(!token)throw Error('Sign in with a verified account.');const config=JSON.parse(await readFile(new URL('./firebase-config.json',import.meta.url),'utf8'));const result=await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(config.apiKey)}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:token}),signal:AbortSignal.timeout(15000)});const user=(await result.json()).users?.[0];if(!result.ok||!user?.localId||!user.emailVerified)throw Error('Sign in with a verified account.');return user.localId;}
