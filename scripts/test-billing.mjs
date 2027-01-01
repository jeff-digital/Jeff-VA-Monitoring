import assert from 'node:assert/strict';
import fs from 'node:fs';
import Engine from '../src/frontend/js/invoice-engine.js';
import {runInvoiceDrafts} from '../functions/api/invoice-check.js';
import {coordinateInvoiceMail,invoiceMailJobs,deliverInvoiceMail} from '../functions/api/invoice-mail.js';
import {sqliteD1} from './lib/sqlite-d1.mjs';
import {prepareImport} from './prepare-d1-import.mjs';
import {readD1Workspace,applyD1Changes} from '../functions/api/d1-workspace.js';
import Pdf from '../src/frontend/js/invoice-pdf.js';
import {jsPDF} from 'jspdf';

const owner='11111111-1111-4111-8111-111111111111';
const config={basis:'weekly',frequency:'monthly',rate:'400',currency:'USD',timezone:'Asia/Manila',
  issuer:{name:'Example Services',email:'billing@example.com',logo:'data:image/png;base64,'+fs.readFileSync('src/frontend/images/tab.png').toString('base64')},
  payment:{method:'Bank transfer',details:'Example only'},schedule:{enabled:true,enabledAt:'2020-01-01T00:00:00Z',day:1,hour:9}};
const client={id:'studio',clientName:'Example Studio',email:'studio@example.com',status:'Active client',invoiceSettings:config};
assert.equal(Engine.dueWeek(config,'2024-03-01T00:59:00Z'),'2024-01-01');
assert.equal(Engine.dueWeek(config,'2024-03-01T01:00:00Z'),'2024-02-01');
assert.equal(Engine.period('2024-02-22','monthly').end,'2024-02-29');
assert.equal(Engine.period('2026-12-31','monthly').end,'2026-12-31');
const fortnight={...config,frequency:'biweekly',basis:'agreed',rate:10,weeklyHours:40};
const draft=await Engine.generate(client,[],fortnight,'2024-01-10');
assert.equal(Engine.calculate(draft.document).totalCents,80000);
assert.equal(Engine.dueWeek(fortnight,'2024-01-15T01:00:00Z'),'2024-01-01');
assert.equal(Engine.dueWeek({...fortnight,schedule:{...config.schedule,skipStart:'2024-01-01'}},'2024-01-16T01:00:00Z'),null);
assert.equal(Engine.overlaps(draft,'studio','2024-01-14','2024-01-20'),true);
assert.equal(Engine.overlaps(draft,'other','2024-01-14','2024-01-20'),false);
const work=await Engine.generate(client,[{clientId:'studio',completedAt:'2024-02-28T18:00:00Z',title:'Report'},{clientId:'other',completedAt:'2024-02-28T18:00:00Z',title:'Private'}],{...config,includeWork:true},'2024-02-22');
assert.match(work.document.notes,/Report/);assert.doesNotMatch(work.document.notes,/Private/);
const db=sqliteD1(fs.readFileSync('src/backend/d1/0001-workspace.sql','utf8'));
db.sqlite.exec(prepareImport({format:'jeff-va-workspace',version:1,userId:owner,data:{applications:[client],clientTasks:[],invoices:[],alerts:[],emails:[]}},owner).sql);
const state=new Map([['background-follow-up-config',{userId:owner,enabled:true,token:'fixture'}]]);
const storage={get:k=>state.get(k),put:(k,v)=>state.set(k,v),delete:k=>state.delete(k),transaction:fn=>fn(storage),
  list:({prefix})=>new Map([...state].filter(([key])=>key.startsWith(prefix)))};
const env={WORKSPACE_BACKEND:'d1',WORKSPACE_DB:db,INVOICE_DRAFTS_SCHEDULED:'true',FOLLOW_UP_DELIVERIES:{
  idFromName:name=>name,get:()=>({fetch:async req=>coordinateInvoiceMail(storage,env,await req.json())})}};
const prefs=body=>coordinateInvoiceMail(storage,env,{clientId:client.id,userId:owner,body,action:'preferences'});
const when=new Date().getUTCFullYear()+1+'-03-01T01:15:00.000Z';
const snapshot=async()=> (await readD1Workspace(env,owner)).data;
try{
 const initial=await (await prefs()).json();
 assert.equal(initial.auto,false);
 assert.equal((await prefs({auto:true,reminders:true,signature:'stale'})).status,409);
 assert.equal((await prefs({auto:true,reminders:true,signature:initial.signature})).status,200);
 assert.equal((await runInvoiceDrafts(env,when)).created,1);
 const queued=(await snapshot()).invoices[0];
 assert.equal(queued.autoDelivery,'scheduled');
 assert.equal((await invoiceMailJobs(storage,env,owner,Date.parse(when))).length,0);
 const [job]=await invoiceMailJobs(storage,env,owner,Date.parse(when)+900000);
 assert.ok(job);
 let sent=0;
 const deliver=async job=>deliverInvoiceMail(storage,env,owner,job,async ({bytes,recipient})=>{
   assert.equal(recipient,client.email);
   if(job.days===undefined)assert.equal(Buffer.from(bytes).subarray(0,4).toString(),'%PDF');
   else assert.equal(bytes,null);
   return 'simulated-'+(++sent);
 },async()=>true);
 await deliver(job);
 assert.equal(sent,1);
 const saved=await snapshot(),bill=saved.invoices.find(i=>!i.invoiceDraft);
 assert.equal(bill.amountInvoiced,400);assert.equal(saved.emails.length,1);
 assert.equal((await invoiceMailJobs(storage,env,owner,Date.parse(when)+1800000)).length,0);
 const jobs=days=>invoiceMailJobs(storage,env,owner,Engine.localInstant(Engine.addDays(bill.dueDate,days),9,config.timezone));
 for(const day of [-3,0,3,7]){
   const [reminder]=await jobs(day);assert.equal(reminder.days,day);
   if(day===7){
     const updated={...bill,paidAt:bill.dueDate,amountReceived:400,paymentMethod:'Wise'};
     await applyD1Changes(env,owner,[{key:'invoices',type:'put',id:bill.id,base:bill,value:updated}]);
     await deliver(reminder);assert.equal(sent,4);
     const receipt=Pdf.receipt(updated,client.clientName,config.issuer,jsPDF,Engine);
     assert.equal(receipt.getNumberOfPages(),1);
     if(process.env.BILLING_SAMPLE)fs.writeFileSync(process.env.BILLING_SAMPLE,Buffer.from(receipt.output('arraybuffer')));
   }else await deliver(reminder);
   assert.equal((await jobs(day)).length,0);
 }
 assert.equal((await jobs(14)).length,0);
 const later=when.replace('-03-01','-04-01');
 assert.equal((await runInvoiceDrafts(env,later)).created,1);
 const [next]=await invoiceMailJobs(storage,env,owner,Date.parse(later)+900000);
 await prefs({auto:false,reminders:false,signature:initial.signature});
 await deliver(next);assert.equal(sent,4);
 assert.equal((await snapshot()).invoices.find(i=>i.id===next.invoice.id).autoDelivery,'');
 await prefs({auto:true,reminders:false,signature:initial.signature});
 const may=when.replace('-03-01','-05-01');
 assert.equal((await runInvoiceDrafts(env,may)).created,1);
 const [uncertain]=await invoiceMailJobs(storage,env,owner,Date.parse(may)+900000);
 let attempts=0;
 const timeout=async()=>{attempts++;throw new Error('No response');};
 for(let i=0;i<2;i++)await deliverInvoiceMail(storage,env,owner,uncertain,timeout,async()=>true);
 assert.equal(attempts,1);
 assert.equal((await snapshot()).invoices.find(i=>i.id===uncertain.invoice.id).autoDelivery,'review');
 assert.equal((await invoiceMailJobs(storage,env,owner,Date.parse(may)+1800000)).length,0);
 console.log('PASS billing periods, skips, work summaries, opt-in, scheduled PDF delivery, reminders, payment, cancellation and receipt');
}finally{db.sqlite.close();}
