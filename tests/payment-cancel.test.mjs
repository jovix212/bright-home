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
 runInNewContext(code,{module:mod,exports:mod.exports,Date,URL,URLSearchParams,FormData,console,Intl,require:id=>id in mocks?mocks[id]:id.startsWith('@/')?load(`src/${id.slice(2)}.ts`,mocks):id.startsWith('.')?load(resolve(dirname(filename),`${id}.ts`),mocks):require(id)});
 return mod.exports;
}
const day=new Date('2026-11-04T00:00:00+08:00');
function fixture({role='OWNER',held=1000,payments,allocations,invoices}){
 const audits=[];
 const withAlloc=p=>({...p,teacher:p.teacherId?{name:'Mr Wong'}:null,allocations:allocations.filter(a=>a.paymentId===p.id).map(a=>({...a,invoice:{number:invoices.find(i=>i.id===a.invoiceId).number}}))});
 const tx={
  user:{findUnique:async()=>({id:'admin',name:'Admin',role,active:true})},
  studentPayment:{findUnique:async({where})=>payments.find(p=>p.id===where.id)??null,
   findMany:async({where})=>payments.filter(p=>where.id?p.id===where.id:p.requestKey.startsWith(where.requestKey.startsWith)).map(withAlloc),
   deleteMany:async({where})=>{for(const id of where.id.in){payments.splice(payments.findIndex(p=>p.id===id),1);}}},
  paymentAllocation:{deleteMany:async({where})=>{for(let i=allocations.length-1;i>=0;i--)if(where.paymentId.in.includes(allocations[i].paymentId))allocations.splice(i,1);}},
  invoice:{findUniqueOrThrow:async({where})=>{const i=invoices.find(x=>x.id===where.id);return{...i,allocations:allocations.filter(a=>a.invoiceId===i.id)};},update:async({where,data})=>Object.assign(invoices.find(i=>i.id===where.id),data)},
  auditLog:{create:async({data})=>audits.push(data)},
 };
 const lib=load('src/lib/student-accounts.ts',{'./db':{prisma:{}},'./teacher-service':{serializable:fn=>fn(tx),assertFinanceAccess:async()=>{},heldByTeacher:async()=>held}});
 return{lib,audits,payments,allocations,invoices};
}
const inv=(id,number,amount,status='PAID')=>({id,number,status,paidAt:day,paymentMethod:'Cash',items:[{amount}]});
const pay=(id,studentId,amount,extra={})=>({id,studentId,amount,requestKey:id,receiptNumber:110,method:'Cash',holder:'CENTRE',teacherId:null,reference:null,receivedAt:day,...extra});

test('cancelling a family receipt removes every child share and reopens their invoices',async()=>{
 const f=fixture({payments:[pay('p1','a',250,{requestKey:'req:a'}),pay('p2','b',130,{requestKey:'req:b'}),pay('other','c',99)],allocations:[{paymentId:'p1',invoiceId:'i1',amount:250},{paymentId:'p2',invoiceId:'i2',amount:130}],invoices:[inv('i1',124,250),inv('i2',125,130)]});
 const r=await f.lib.cancelPayment({paymentId:'p2',reason:'Typed the wrong amount',actorId:'admin'});
 assert.deepEqual(f.payments.map(p=>p.id),['other']);assert.equal(f.allocations.length,0);
 assert.deepEqual(f.invoices.map(i=>i.status),['SENT','SENT']);assert.equal(f.invoices[0].paidAt,null);assert.deepEqual([...r.reopened].sort(),[124,125]);
 assert.equal(f.audits.length,2);assert.ok(f.audits.every(a=>a.action==='DELETE'&&a.reason==='Typed the wrong amount'&&/R-00110/.test(a.summary)));
});
test('an invoice still fully paid by another payment stays paid',async()=>{
 const f=fixture({payments:[pay('p1','a',100),pay('p2','a',150)],allocations:[{paymentId:'p1',invoiceId:'i1',amount:100},{paymentId:'p2',invoiceId:'i1',amount:150}],invoices:[inv('i1',124,150)]});
 await f.lib.cancelPayment({paymentId:'p1',reason:'Recorded twice',actorId:'admin'});
 assert.equal(f.invoices[0].status,'PAID');assert.equal(f.allocations.length,1);
});
test('only the Super Admin can cancel, and a reason is required',async()=>{
 const f=fixture({role:'STAFF',payments:[pay('p1','a',100)],allocations:[],invoices:[]});
 await assert.rejects(f.lib.cancelPayment({paymentId:'p1',reason:'Wrong amount',actorId:'admin'}),/Super Admin/);
 await assert.rejects(f.lib.cancelPayment({paymentId:'p1',reason:'no',actorId:'admin'}),/reason/);
 assert.equal(f.payments.length,1);
});
test('teacher-held money already handed over cannot be cancelled',async()=>{
 const f=fixture({held:50,payments:[pay('p1','a',100,{holder:'TEACHER',teacherId:'t'})],allocations:[{paymentId:'p1',invoiceId:'i1',amount:100}],invoices:[inv('i1',124,100)]});
 await assert.rejects(f.lib.cancelPayment({paymentId:'p1',reason:'Wrong family',actorId:'admin'}),/Mr Wong has already handed over/);
 assert.equal(f.payments.length,1);assert.equal(f.invoices[0].status,'PAID');
});
test('a second cancel of the same receipt says it is already gone',async()=>{
 const f=fixture({payments:[],allocations:[],invoices:[]});
 await assert.rejects(f.lib.cancelPayment({paymentId:'p1',reason:'Wrong amount',actorId:'admin'}),/already been cancelled/);
});
