import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
const require=createRequire(import.meta.url),root=resolve(import.meta.dirname,'..');
function load(file,mocks={}){
 const filename=resolve(root,file),mod={exports:{}};
 const code=ts.transpileModule(readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
 runInNewContext(code,{module:mod,exports:mod.exports,Date,URL,URLSearchParams,FormData,console,require:id=>id in mocks?mocks[id]:id.startsWith('@/')?load(`src/${id.slice(2)}.ts`,mocks):id.startsWith('.')?load(resolve(dirname(filename),`${id}.ts`),mocks):require(id)});
 return mod.exports;
}
function fixture({payments=[{id:'credit',studentId:'student',amount:50}],invoices=[{id:'next',studentId:'student',number:2,billingMonth:'2026-11',issueDate:new Date('2026-10-17'),status:'SENT',items:[{amount:150}]}]}={}){
 const allocations=[],updates=[];
 const includePayment=p=>({...p,allocations:allocations.filter(a=>a.paymentId===p.id)});
 const includeInvoice=i=>({...i,allocations:allocations.filter(a=>a.invoiceId===i.id)});
 const tx={studentPayment:{findMany:async({where})=>payments.filter(p=>p.studentId===where.studentId).map(includePayment),findUniqueOrThrow:async({where})=>includePayment(payments.find(p=>p.id===where.id))},invoice:{findMany:async({where})=>invoices.filter(i=>i.studentId===where.studentId&&i.status===where.status).map(includeInvoice),findUniqueOrThrow:async({where})=>includeInvoice(invoices.find(i=>i.id===where.id)),update:async({where,data})=>{updates.push(data);Object.assign(invoices.find(i=>i.id===where.id),data);}},paymentAllocation:{create:async({data})=>{allocations.push(data);return data;}}};
 const lib=load('src/lib/student-accounts.ts',{'./db':{prisma:{}},'./teacher-service':{}});
 return{tx,lib,allocations,payments,invoices,updates};
}
test('RM50 of stored credit reduces a RM150 issued invoice to RM100 without creating another payment',async()=>{
 const f=fixture();assert.equal(await f.lib.applyAvailableStudentCredit(f.tx,'student','issuer'),50);
 assert.equal(f.allocations[0].amount,50);assert.equal(f.allocations[0].invoiceId,'next');assert.equal(f.allocations[0].createdById,'issuer');
 assert.equal(f.invoices[0].status,'SENT');assert.equal(f.invoices[0].items[0].amount,150);assert.equal(f.payments.length,1);assert.equal(f.payments[0].amount,50);
 assert.equal(await f.lib.applyAvailableStudentCredit(f.tx,'student','issuer'),0);assert.equal(f.allocations.length,1);
});
test('credit clears the oldest service month, skips drafts and never crosses students',async()=>{
 const f=fixture({payments:[{id:'p',studentId:'student',amount:80},{id:'other-credit',studentId:'other',amount:999}],invoices:[
  {id:'new',studentId:'student',number:3,billingMonth:'2026-12',issueDate:new Date('2026-10-01'),status:'SENT',items:[{amount:150}]},
  {id:'old',studentId:'student',number:2,billingMonth:'2026-11',issueDate:new Date('2026-10-17'),status:'SENT',items:[{amount:50}]},
  {id:'draft',studentId:'student',number:1,billingMonth:'2026-09',issueDate:new Date('2026-09-01'),status:'DRAFT',items:[{amount:100}]},
  {id:'other',studentId:'other',number:4,billingMonth:'2026-08',issueDate:new Date('2026-08-01'),status:'SENT',items:[{amount:150}]},
 ]});
 assert.equal(await f.lib.applyAvailableStudentCredit(f.tx,'student','issuer'),80);
 assert.deepEqual(Array.from(f.allocations,a=>[a.invoiceId,a.amount]),[['old',50],['new',30]]);
 assert.equal(f.invoices.find(i=>i.id==='old').status,'PAID');assert.equal(f.invoices.find(i=>i.id==='draft').status,'DRAFT');
});
test('multiple credit receipts settle the invoice and retain any surplus',async()=>{
 const f=fixture({payments:[{id:'first',studentId:'student',amount:100,method:'Cash'},{id:'second',studentId:'student',amount:100,method:'TNG'}]});
 assert.equal(await f.lib.applyAvailableStudentCredit(f.tx,'student','issuer'),150);
 assert.deepEqual(Array.from(f.allocations,a=>a.amount),[100,50]);assert.equal(f.invoices[0].status,'PAID');assert.equal(f.payments.length,2);
 assert.equal(await f.lib.applyAvailableStudentCredit(f.tx,'student','issuer'),0);
});
test('fully used receipts and legacy settled invoices are not consumed again',async()=>{
 const f=fixture({payments:[{id:'p',studentId:'student',amount:50}],invoices:[{id:'legacy',studentId:'student',number:1,billingMonth:null,issueDate:new Date('2026-09-01'),status:'PAID',items:[{amount:150}]}]});
 assert.equal(await f.lib.applyAvailableStudentCredit(f.tx,'student','issuer'),0);assert.equal(f.allocations.length,0);
});
test('manual invoice issue applies credit inside its serializable transaction after permission recheck',async()=>{
 const calls=[];const tx={invoice:{updateMany:async()=>{calls.push('issue');return{count:1};},findUniqueOrThrow:async()=>({studentId:'student'})}};
 const actions=load('src/app/actions/invoices.ts',{
  '@/lib/db':{prisma:{}},'@/lib/auth':{requirePermission:async()=>({id:'issuer'})},'@/config/feature-guards':{requireFeature(){}},'@/config/features':{FEATURES:{studentAccounts:true}},'@/lib/flash':{setFlash:async()=>{}},'next/cache':{revalidatePath(){}},'next/navigation':{redirect(){}},
  '@/lib/teacher-service':{serializable:async fn=>{calls.push('begin');const result=await fn(tx);calls.push('commit');return result;},assertFinanceAccess:async(db,id,key)=>{assert.equal(db,tx);assert.equal(id,'issuer');assert.equal(key,'invoice.status');calls.push('permission');}},
  '@/lib/student-accounts':{applyAvailableStudentCredit:async(db,student,id)=>{assert.equal(db,tx);assert.equal(student,'student');assert.equal(id,'issuer');calls.push('credit');}},
 });
 const form=new FormData();form.set('id','draft');await actions.markInvoiceSent(form);assert.deepEqual(calls,['begin','permission','issue','credit','commit']);
});
const template=load('src/lib/templates/brighthome-classic.tsx').brightHomeClassic.Component;
const org={name:'QA Centre',tagline:'',phone:'',email:'',address:'',bankName:'',bankAccountName:'',bankAccountNumber:'',primaryColor:'#2EBFA5',logoUrl:'',paymentTermDays:7};
const invoice={number:1,issueDate:new Date('2026-10-17'),billingMonth:'2026-12',status:'SENT',paidAt:null,studentName:'QA Student',parentName:'QA Parent',parentPhone:'',notes:null,items:[{description:'Tuition',unitPrice:150,unitPriceLabel:null,quantity:1,amount:150}],total:150,paidAmount:50,outstandingAmount:100};
test('the printable invoice retains RM150 in fees and shows RM50 applied with RM100 due',()=>{
 const html=renderToStaticMarkup(template({org,invoice,mode:'invoice'}));
 assert.match(html,/Less: payments \/ credit applied/);assert.match(html,/Amount due/);assert.match(html,/RM 150/);assert.match(html,/RM 50/);assert.match(html,/RM 100/);
});
test('unpaid documents and fully settled receipts keep their existing totals',()=>{
 const unpaid=renderToStaticMarkup(template({org,invoice:{...invoice,paidAmount:0,outstandingAmount:150},mode:'invoice'}));assert.doesNotMatch(unpaid,/Less:|Amount due/);
 const receipt=renderToStaticMarkup(template({org,invoice:{...invoice,status:'PAID',paidAmount:150,outstandingAmount:0},mode:'receipt'}));assert.match(receipt,/RECEIPT/);assert.doesNotMatch(receipt,/Amount due/);assert.match(receipt,/RM 150/);
});
