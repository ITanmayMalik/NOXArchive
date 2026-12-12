import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createCalendarFeeds} from '../calendar-feeds.mjs';
test('private calendar feeds enforce account ownership, survive restart, update and revoke',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'nox-cal-'));let service=createCalendarFeeds({directory,verify:async header=>{if(!['Bearer alice','Bearer bob'].includes(header))throw Error('Sign in with a verified account.');return header.slice(7);}});
 const server=http.createServer((req,res)=>void service.handle(req,res,new URL(req.url,'http://local')));await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base=`http://127.0.0.1:${server.address().port}`;
 const payload={projectId:'p',name:'NOX',tasks:[{id:'t',title:'Private due date',due:'2028-12-09',description:'Date details'}],sprints:[]};
 const publish=(who,body)=>fetch(base+'/api/calendar/feed',{method:'POST',headers:{Authorization:`Bearer ${who}`,'Content-Type':'application/json'},body:JSON.stringify(body)});
 try{assert.equal((await publish('invalid',payload)).status,401);let response=await publish('alice',payload),feed=await response.json();assert.match(feed.path,/\/[a-f0-9]{64}\.ics$/);response=await fetch(base+feed.path);assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/text\/calendar/);assert.match(await response.text(),/Private due date/);const etag=response.headers.get('etag');assert.equal((await fetch(base+feed.path,{headers:{'If-None-Match':etag}})).status,304);
  await publish('bob',{projectId:'p',revoke:true});assert.equal((await fetch(base+feed.path)).status,200);
  const second=await (await publish('alice',{...payload,tasks:[{...payload.tasks[0],title:'Updated title'}]})).json();assert.equal(second.path,feed.path);assert.match(await (await fetch(base+feed.path)).text(),/Updated title/);
  service=createCalendarFeeds({directory,verify:async()=> 'alice'});assert.equal((await fetch(base+feed.path)).status,200);await publish('alice',{projectId:'p',revoke:true});assert.equal((await fetch(base+feed.path)).status,404);
 }finally{await new Promise(resolve=>server.close(resolve));await rm(directory,{recursive:true,force:true});}
});
