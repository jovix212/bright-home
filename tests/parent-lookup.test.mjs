import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
const require=createRequire(import.meta.url),root=resolve(import.meta.dirname,'..');
function load(file,mocks={}){
 const filename=resolve(root,file),mod={exports:{}};
 const code=ts.transpileModule(readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 runInNewContext(code,{module:mod,exports:mod.exports,Date,URL,URLSearchParams,FormData,console,Intl,Buffer,require:id=>id in mocks?mocks[id]:id.startsWith('@/')?load(`src/${id.slice(2)}.ts`,mocks):id.startsWith('.')?load(resolve(dirname(filename),id)+'.ts',mocks):require(id)});
 return mod.exports;
}
const students=[{phoneKey:'01111001007',studentCode:'S0011'},{phoneKey:'01111001007',studentCode:'S0012'},{phoneKey:'0122223333',studentCode:'S0020'}];
function setup({enabled=true,ip='1.2.3.4',events=[]}={}){
 const access=[];
 const prisma={
  orgSettings:{findUnique:async()=>({parentPortalEnabled:enabled})},
  student:{findFirst:async({where})=>students.find(s=>s.studentCode.toLowerCase()===where.studentCode.equals.toLowerCase()&&where.OR.some(o=>o.phoneKey?s.phoneKey===o.phoneKey:(s.contacts??[]).some(c=>c.phoneKey===o.contacts.some.phoneKey)))??null},
  loginEvent:{
   count:async({where})=>events.filter(e=>e.success===where.success&&(where.ip?e.ip===where.ip:true)&&(typeof where.email==='string'?e.email===where.email:e.email.startsWith(where.email.startsWith))).length,
   create:async({data})=>events.push(data)},
  parentAccess:{create:async({data})=>access.push(data)},
 };
 class Redirect extends Error{constructor(url){super('NEXT_REDIRECT');this.url=url;}}
 const mocks={'@/lib/db':{prisma},'./db':{prisma},'@/lib/audit':{requestDetails:async()=>({ip,userAgent:'Safari'})},'next/navigation':{redirect:url=>{throw new Redirect(url);}}};
 const action=load('src/app/actions/parent-lookup.ts',mocks);
 const form=(phone,studentId)=>{const f=new FormData();f.set('phone',phone);f.set('studentId',studentId);return f;};
 return{action,access,events,form};
}

test('mobile plus a child ID opens a one-hour family page',async()=>{
 const s=setup();
 const before=Date.now();
 await assert.rejects(s.action.startParentLookup({},s.form('+60 11-1100 1007','s0012')),e=>e.message==='NEXT_REDIRECT'&&/^\/p\/[A-Za-z0-9_-]{40,60}$/.test(e.url));
 assert.equal(s.access.length,1);assert.equal(s.access[0].phoneKey,'01111001007');assert.equal(s.access[0].createdById,null);
 const minutes=(s.access[0].expiresAt.getTime()-before)/60000;assert.ok(minutes>59&&minutes<61);
 assert.deepEqual([s.events[0].email,s.events[0].success],['parent:01111001007',true]);
});

test('a student ID from another family is refused without saying which part is wrong',async()=>{
 const s=setup();
 const r=await s.action.startParentLookup({},s.form('011-1100 1007','S0020'));
 assert.match(r.error,/couldn't find that mobile number and student ID together/);
 assert.equal(s.access.length,0);assert.deepEqual([s.events[0].email,s.events[0].success],['parent:01111001007',false]);
});

test('five wrong tries on one number pause it for everyone, ten on one device pause that device',async()=>{
 const now=new Date();
 const perPhone=setup({events:Array.from({length:5},(_,i)=>({email:'parent:01111001007',success:false,ip:`9.9.9.${i}`,createdAt:now}))});
 assert.match((await perPhone.action.startParentLookup({},perPhone.form('01111001007','S0011'))).error,/Too many tries/);
 assert.equal(perPhone.access.length,0);
 const perIp=setup({events:Array.from({length:10},(_,i)=>({email:`parent:01200000${i}`,success:false,ip:'1.2.3.4',createdAt:now}))});
 assert.match((await perIp.action.startParentLookup({},perIp.form('01111001007','S0011'))).error,/Too many tries/);
});

test('nothing opens when parent documents are switched off',async()=>{
 const s=setup({enabled:false});
 assert.match((await s.action.startParentLookup({},s.form('01111001007','S0011'))).error,/not available/);
 assert.equal(s.events.length,0);
});

test('only a parent lookup session opens the family page; links staff sent before do not',async()=>{
 const crypto=require('node:crypto');
 const hash=t=>crypto.createHash('sha256').update(t).digest('hex');
 const tokenA='a'.repeat(43),tokenB='b'.repeat(43),future=new Date(Date.now()+3600e3);
 const rows=[{id:'1',tokenHash:hash(tokenA),phoneKey:'01111001007',createdById:null,revokedAt:null,expiresAt:future,lastUsedAt:new Date()},{id:'2',tokenHash:hash(tokenB),phoneKey:'01111001007',createdById:'staff',revokedAt:null,expiresAt:future,lastUsedAt:new Date()}];
 const prisma={orgSettings:{findUnique:async()=>({parentPortalEnabled:true})},parentAccess:{findUnique:async({where})=>rows.find(r=>r.tokenHash===where.tokenHash)??null,update:async()=>{}}};
 const lib=load('src/lib/parent-access.ts',{'./db':{prisma}});
 assert.equal((await lib.resolveParentToken(tokenA))?.access.phoneKey,'01111001007');
 assert.equal(await lib.resolveParentToken(tokenB),null);
});
