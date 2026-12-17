import test from 'node:test';
import assert from 'node:assert/strict';
import jsQR from 'jsqr';
import {createTwoFactor,qrSvg} from '../dist/features/cloud/two-factor.js';

/** Paints the drawn squares into pixels and reads them back as a phone camera would. */
function decode(svg){
  const box=Number(/viewBox="0 0 (\d+)/.exec(svg)[1]),scale=4,side=box*scale;
  const pixels=new Uint8ClampedArray(side*side*4).fill(255);
  for(const [,x,y] of svg.matchAll(/M(\d+) (\d+)h1v1h-1z/g))
    for(let dy=0;dy<scale;dy++)for(let dx=0;dx<scale;dx++){const i=((+y*scale+dy)*side+(+x*scale+dx))*4;pixels[i]=pixels[i+1]=pixels[i+2]=0;}
  return jsQR(pixels,side,side)?.data;
}
function setup({factors=[],recent=true,password=true}={}){
  const calls=[],dialogs=[];
  const user={uid:'u1',email:'someone@example.test',emailVerified:true,providerData:[{providerId:password?'password':'google.com'}],getIdToken:async()=>calls.push('token')};
  const sdk={
    multiFactor:()=>({enrolledFactors:factors,getSession:async()=>{if(!recent)throw Object.assign(Error(),{code:'auth/requires-recent-login'});return 's';},enroll:async(a,name)=>calls.push(['enroll',a,name])}),
    TotpMultiFactorGenerator:{generateSecret:async()=>({secretKey:'JBSWY3DPEHPK3PXP',generateQrCodeUrl:(email,issuer)=>`otpauth://totp/${encodeURIComponent(issuer)}:${email}?secret=JBSWY3DPEHPK3PXP&issuer=${encodeURIComponent(issuer)}`}),assertionForEnrollment:(secret,code)=>code},
    EmailAuthProvider:{credential:(email,value)=>({email,value})},
    reauthenticateWithCredential:async()=>{recent=true;calls.push('reauth');},
    reload:async()=>{}
  };
  const flow=createTwoFactor({client:()=>({sdk,auth:{currentUser:user}}),dialog:(title,html)=>dialogs.push(html),authorize:async(op)=>op(),refreshed:async()=>calls.push('refreshed')});
  return {flow,calls,dialogs};
}
test('the setup QR code reads back as the exact setup link',()=>{
  const link='otpauth://totp/NOX%20Archive:a.long.address+tag@example-domain.test?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP&issuer=NOX%20Archive&algorithm=SHA1&digits=6';
  assert.equal(decode(qrSvg(link)),link);
});
test('setup shows a QR code and the key, then enrolls with the typed code',async()=>{
  const {flow,calls,dialogs}=setup();
  await flow.begin();
  assert.match(dialogs[0],/cloud-qr/);assert.match(dialogs[0],/JBSW Y3DP EHPK 3PXP/);
  assert.match(decode(dialogs[0]),/^otpauth:\/\/totp\//);
  await flow.enroll('123456');
  assert.deepEqual(calls.find(Array.isArray),['enroll','123456','NOX Archive authenticator']);
  assert.match(dialogs.at(-1),/Two-factor is on/);
});
test('an old session confirms the password first and then continues setup',async()=>{
  const {flow,calls,dialogs}=setup({recent:false});
  await flow.begin();
  assert.match(dialogs.at(-1),/cloud-reauth-form/);
  await flow.password('not-a-real-password');
  assert.ok(calls.includes('reauth'));assert.match(dialogs.at(-1),/cloud-enroll-form/);
});
test('an account with an authenticator is asked to confirm, not to set up again',async()=>{
  const {flow,calls,dialogs}=setup({factors:[{factorId:'totp'}],password:false});
  await flow.begin();
  assert.match(dialogs[0],/two-factor-google/);assert.equal(calls.length,0);
});
test('closing the dialog drops the setup key',async()=>{
  const {flow}=setup();
  await flow.begin();flow.forget();
  await assert.rejects(flow.enroll('123456'),/expired/);
});
