import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { prisma } from '../src/lib/db';
import { issueMonthly, resolveMonthly } from '../src/lib/tuition-billing';
import { recordPayment, studentAccount, applyAvailableStudentCredit } from '../src/lib/student-accounts';
import { currentDate, invoiceBalance } from '../src/lib/teacher-calculation';
import { heldByTeacher, serializable } from '../src/lib/teacher-service';

async function main(){
 const url=new URL(process.env.DATABASE_URL!);
 if(process.env.BRIGHT_HOME_QA!=='1'||process.env.NEON_LOCAL!=='1'||!['localhost','127.0.0.1'].includes(url.hostname)||url.pathname!=='/bright_home_qa_20261015')throw new Error('Isolated local QA database only.');
 const run=crypto.randomUUID(),prefix=run.slice(0,8),actor='qa-owner',date=currentDate(),issueDate=new Date(`${date}T00:00:00+08:00`);
 const subject=await prisma.subject.create({data:{code:`CR-${run}`,name:`QA Credit ${prefix}`}});
 const plan=await prisma.feePlan.create({data:{subjectId:subject.id,code:`CR-${run}`,label:`QA Credit tuition ${prefix}`,level:'QA Form',rates:{create:{effectiveMonth:'2026-09',amount:150}}}});
 const createStudent=async(label:string)=>{
  const s=await prisma.student.create({data:{name:`QA Credit ${label} ${prefix}`,parentName:'Fictional QA Parent',parentPhone:'0000000000'}});
  await prisma.studentEnrollment.create({data:{studentId:s.id,subjectId:subject.id,feePlanId:plan.id,startMonth:'2026-09'}});
  return s;
 };
 const pay=(studentId:string,amount:number,allocations:{invoiceId:string;amount:number}[]=[],teacher=false)=>recordPayment({requestKey:crypto.randomUUID(),studentId,amount,receivedAt:date,method:'Cash',reference:`Fictional credit QA ${prefix}`,holder:teacher?'TEACHER':'CENTRE',teacherId:teacher?'qa-profile-1':null,allocations,actorId:actor});
 const issue=async(studentId:string,month:string)=>{
  const preview=await resolveMonthly(studentId,month);
  return issueMonthly({studentId,month,fingerprint:preview.fingerprint,extras:[],issueDate,dueDate:null,notes:`Fictional credit QA ${prefix}`,userId:actor});
 };
 const balance=async(id:string)=>invoiceBalance(await prisma.invoice.findUniqueOrThrow({where:{id},include:{items:true,allocations:true}}));
 const manual=async(studentId:string,status='SENT',amount=100,month='2026-08')=>serializable(async tx=>{
  const org=await tx.orgSettings.update({where:{id:1},data:{invoiceCounter:{increment:1}}});
  return tx.invoice.create({data:{studentId,number:org.invoiceCounter,status,issueDate,billingMonth:month,items:{create:{description:'Fictional QA invoice',unitPrice:amount,amount}}}});
 });
 const checks:string[]=[];
 // Exact reproduction: RM350 received against two RM150 invoices, then next month.
 const partial=await createStudent('Partial'),oct=await issue(partial.id,'2026-10'),nov=await issue(partial.id,'2026-11');
 const heldBefore=await heldByTeacher(prisma,'qa-profile-1');
 const payment=await pay(partial.id,350,[{invoiceId:oct.id,amount:150},{invoiceId:nov.id,amount:150}],true);
 assert.equal((await studentAccount(partial.id)).credit,50);
 const dec=await issue(partial.id,'2026-12');
 assert.equal((await balance(dec.id)).due,100);assert.equal((await balance(dec.id)).paid,50);assert.equal((await balance(dec.id)).total,150);
 assert.equal((await studentAccount(partial.id)).credit,0);assert.equal(await prisma.studentPayment.count({where:{studentId:partial.id}}),1);
 assert.equal((await prisma.studentPayment.aggregate({where:{studentId:partial.id},_sum:{amount:true}}))._sum.amount,350);
 assert.equal(await heldByTeacher(prisma,'qa-profile-1'),heldBefore+350);
 checks.push('exact RM350 / RM300 / RM50 / next RM150 => RM100 reproduction; cash and custody unchanged');
 await issue(partial.id,'2026-12');
 assert.equal((await balance(dec.id)).paid,50);assert.equal(await prisma.paymentAllocation.count({where:{paymentId:payment.id}}),3);
 checks.push('repeat issue does not duplicate allocation');
 const surplus=await createStudent('Surplus');await pay(surplus.id,200);const full=await issue(surplus.id,'2026-10');
 assert.equal((await balance(full.id)).due,0);assert.equal((await studentAccount(surplus.id)).credit,50);
 assert.equal((await prisma.invoice.findUniqueOrThrow({where:{id:full.id}})).status,'PAID');
 const following=await issue(surplus.id,'2026-11');assert.equal((await balance(following.id)).due,100);assert.equal((await studentAccount(surplus.id)).credit,0);
 checks.push('full settlement and surplus carried into another month');
 const multi=await createStudent('Multiple');await pay(multi.id,20);await pay(multi.id,30);const combined=await issue(multi.id,'2026-10');assert.equal((await balance(combined.id)).due,100);
 checks.push('multiple prior receipts combine safely');
 const oldest=await createStudent('Oldest'),old=await manual(oldest.id),draft=await manual(oldest.id,'DRAFT',100,'2026-07');await pay(oldest.id,50);const newest=await issue(oldest.id,'2026-12');
 assert.equal((await balance(old.id)).due,50);assert.equal((await balance(newest.id)).due,150);assert.equal((await balance(draft.id)).paid,0);
 checks.push('oldest issued debt first; draft excluded');
 const other=await createStudent('Other');await pay(other.id,50);const noCredit=await createStudent('No credit'),plain=await issue(noCredit.id,'2026-10');assert.equal((await balance(plain.id)).due,150);assert.equal((await studentAccount(other.id)).credit,50);
 checks.push('student isolation and no-credit path');
 const race=await createStudent('Concurrent');await pay(race.id,50);const concurrent=await Promise.all([issue(race.id,'2026-10'),issue(race.id,'2026-11')]);
 assert.equal((await balance(concurrent[0].id)).paid+(await balance(concurrent[1].id)).paid,50);assert.equal((await studentAccount(race.id)).outstanding,250);assert.equal((await studentAccount(race.id)).credit,0);
 checks.push('concurrent invoice issue cannot spend RM50 twice');
 const rollback=await createStudent('Rollback');await pay(rollback.id,50);const rollbackError=new Error('Intentional QA rollback');
 await assert.rejects(serializable(async tx=>{
  const org=await tx.orgSettings.update({where:{id:1},data:{invoiceCounter:{increment:1}}});
  await tx.invoice.create({data:{studentId:rollback.id,number:org.invoiceCounter,status:'SENT',items:{create:{description:'Rollback test',unitPrice:150,amount:150}}}});
  await applyAvailableStudentCredit(tx,rollback.id,actor);throw rollbackError;
 }),e=>e===rollbackError);
 assert.equal(await prisma.invoice.count({where:{studentId:rollback.id}}),0);assert.equal((await studentAccount(rollback.id)).credit,50);
 checks.push('invoice and allocation roll back together');
 const legacy=await createStudent('Manual');await pay(legacy.id,50);const legacyDraft=await manual(legacy.id,'DRAFT',150);
 await serializable(async tx=>{await tx.invoice.update({where:{id:legacyDraft.id},data:{status:'SENT'}});await applyAvailableStudentCredit(tx,legacy.id,actor);});
 assert.equal((await balance(legacyDraft.id)).due,100);
 checks.push('manual draft issue shares credit allocation behavior');
 const cents=await createStudent('Cents');await pay(cents.id,0.01);const small=await issue(cents.id,'2026-10');assert.equal((await balance(small.id)).due,149.99);
 checks.push('cent-accurate remainder');
 const stale=await createStudent('Stale');await pay(stale.id,50);const preview=await resolveMonthly(stale.id,'2026-12');await prisma.studentEnrollment.updateMany({where:{studentId:stale.id},data:{endMonth:'2026-11'}});
 await assert.rejects(issueMonthly({studentId:stale.id,month:'2026-12',fingerprint:preview.fingerprint,extras:[],issueDate,dueDate:null,notes:null,userId:actor}),/No eligible/);
 assert.equal((await studentAccount(stale.id)).credit,50);assert.equal(await prisma.invoice.count({where:{studentId:stale.id}}),0);
 checks.push('stale preview rejection preserves credit');
 // Keep one exact reproduction ready for the browser to perform the next issue.
 const ui=await createStudent('UI'),uiOct=await issue(ui.id,'2026-10'),uiNov=await issue(ui.id,'2026-11');await pay(ui.id,350,[{invoiceId:uiOct.id,amount:150},{invoiceId:uiNov.id,amount:150}]);
 console.log(JSON.stringify({result:'PASS',checks,partialInvoice:dec.id,partialStudent:partial.id,uiStudent:ui.id,uiName:ui.name,uiNextMonth:'2026-12'},null,2));
}
main().finally(()=>prisma.$disconnect()).catch(error=>{console.error(error);process.exitCode=1;});
