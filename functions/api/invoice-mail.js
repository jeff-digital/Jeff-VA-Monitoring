// Only the account's authenticated billing action grants permission. Restoring a
// workspace backup or editing a draft cannot opt a client into email delivery.
import Engine from '../../src/frontend/js/invoice-engine.js';
import Pdf from '../../src/frontend/js/invoice-pdf.js';
import {jsPDF} from 'jspdf';
import {readD1Workspace,applyD1Changes,d1Enabled} from './d1-workspace.js';

const reply=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'private, no-store'}});
const address=client=>String(client.email||'').trim().toLowerCase();
const valid=value=>/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(value);
const policyKey=id=>'invoice-policy:'+id;
const put=(key,base,value)=>({key,type:'put',id:value.id,base,value});
async function digest(value){
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}
const signature=client=>{
  const settings=Engine.settings(client.invoiceSettings || {});
  delete settings.schedule.skipStart;
  return digest([address(client),client.clientName,client.contact,client.location,settings]);
};
const sendToObject=(env,userId,input)=>env.FOLLOW_UP_DELIVERIES.get(env.FOLLOW_UP_DELIVERIES.idFromName('background-follow-ups:'+userId))
  .fetch(new Request('https://internal/invoice-mail',{method:'POST',body:JSON.stringify({...input,userId})}));

export async function invoiceMailPreferences(request,env,user){
  if(!user.email_confirmed_at || !d1Enabled(env) || !env.FOLLOW_UP_DELIVERIES)return reply({error:'Background mail is unavailable.'},403);
  if(request.headers.get('origin') && request.headers.get('origin')!==new URL(request.url).origin)return reply({error:'Origin not allowed.'},403);
  const id=new URL(request.url).searchParams.get('clientId');
  if(!id || id.length>150)return reply({error:'Choose a client.'},400);
  const body=request.method==='POST'?await request.json():null;
  if(request.method==='POST' && (!body || typeof body.auto!=='boolean' || typeof body.reminders!=='boolean' ||
    typeof body.signature!=='string' || Object.keys(body).some(k=>!['auto','reminders','signature'].includes(k))))return reply({error:'Invalid preferences.'},400);
  return sendToObject(env,user.id,{action:'preferences',clientId:id,body});
}

export async function coordinateInvoiceMail(storage,env,input){
  const {clientId,userId,body}=input,key=policyKey(clientId);
  const config=await storage.get('background-follow-up-config');
  const connected=Boolean(config?.enabled && config.userId===userId && config.token && config.status!=='reconnect' && env.BACKGROUND_FOLLOW_UPS_PAUSED!=='true');
  const policy=await storage.get(key);
  if(input.action==='queue'){
    const {client,draft}=input;
    if(!connected || !policy?.auto || policy.signature!==await signature(client) || draft.document.warnings.length ||
      Date.parse(policy.since)>Date.parse(draft.createdAt) || !draft.document.issuer.logo)return reply({queued:false});
    const total=Engine.calculate(draft.document).totalCents;
    if(!total || (policy.lastAmount && Math.abs(total-policy.lastAmount)>policy.lastAmount*0.25))return reply({queued:false});
    const approval=await digest([draft.id,draft.createdAt,draft.document,policy.since]);
    await storage.put('invoice-queue:'+draft.id,approval);
    return reply({queued:true});
  }
  const snapshot=await readD1Workspace(env,userId,['applications','invoices']);
  const client=snapshot?.data.applications.find(c=>c.id===clientId);
  if(!client)return reply({error:'Client unavailable.'},404);
  const stamp=await signature(client);
  const active=Engine.active(client,Engine.localDate(Date.now(),client.invoiceSettings?.timezone || 'Asia/Manila'));
  if(body){
    if(!body.auto && !body.reminders){
      await storage.delete(key);
      const cancelled=snapshot.data.invoices.filter(i=>i.clientId===clientId && i.invoiceDraft && i.autoDelivery==='scheduled')
        .map(i=>put('invoices',i,{...i,autoDelivery:'',deliveryNote:'Manual review'}));
      if(cancelled.length)await applyD1Changes(env,userId,cancelled);
      return reply({saved:true});
    }
    if(!active || !valid(address(client)) || !connected || stamp!==body.signature)return reply({error:'Check the client, billing details and background Gmail connection, then reopen this dialog.'},409);
    if(body.auto && (!client.invoiceSettings?.schedule?.enabled || !client.invoiceSettings.issuer?.logo || env.INVOICE_DRAFTS_SCHEDULED!=='true'))
      return reply({error:'Save a logo and enable recurring drafts in Billing settings first.'},400);
    const since=new Date().toISOString();
    const previous=snapshot.data.invoices.filter(i=>i.clientId===clientId && i.sentAt && !i.invoiceDraft && !i.deletedAt &&
      i.paymentCurrency===client.invoiceSettings?.currency && Number(i.amountInvoiced)>0).sort((a,b)=>String(b.sentAt).localeCompare(String(a.sentAt)))[0];
    await storage.put(key,{auto:body.auto,reminders:body.reminders,signature:stamp,since,lastAmount:Math.round(Number(previous?.amountInvoiced || 0)*100),
      remindFrom:policy?.reminders && policy.signature===stamp?policy.remindFrom:since});
    return reply({saved:true});
  }
  return reply({connected,recipient:address(client),signature:stamp,auto:!!policy?.auto,reminders:!!policy?.reminders,
    paused:!!policy && (!active || !connected || policy.signature!==stamp)});
}

export async function queueScheduledMail(env,userId,client,draft){
  if(!env.FOLLOW_UP_DELIVERIES || draft.document.warnings.length)return;
  try{
    const res=await sendToObject(env,userId,{action:'queue',clientId:client.id,client,draft});
    if(res.ok && (await res.json()).queued)draft.autoDelivery='scheduled';
  }catch{ /* Draft remains available for manual review. */ }
}

export async function invoiceMailJobs(storage,env,userId,now=Date.now()){
  if(!d1Enabled(env) || !storage.list)return [];
  const policies=await storage.list({prefix:'invoice-policy:'});
  if(!policies.size)return [];
  const state=await readD1Workspace(env,userId,['applications','invoices']);
  const jobs=[];
  for(const client of state?.data.applications || []){
    const policy=policies.get(policyKey(client.id));
    const invoices=state.data.invoices.filter(i=>i.clientId===client.id && !i.deletedAt);
    if(!policy && !invoices.some(i=>i.autoDelivery==='scheduled'))continue;
    const zone=client.invoiceSettings?.timezone || 'Asia/Manila',today=Engine.localDate(now,zone);
    const allowed=policy && policy.signature===await signature(client) && Engine.active(client,today) && valid(address(client));
    for(const invoice of invoices){
      if(invoice.autoDelivery==='scheduled' && invoice.invoiceDraft && invoice.draftStatus==='ready'){
        const age=now-Date.parse(invoice.createdAt);
        const delay=invoice.postponed===true?86400000:900000;
        if(age<delay && allowed && policy.auto)continue;
        const d=invoice.document;
        const safe=allowed && policy.auto && age>=delay && age<delay+86400000 && invoice.updatedAt===invoice.createdAt &&
          d.billTo.email.toLowerCase()===address(client) && !d.warnings?.length && /^\d{4}-\d+$/.test(d.invoiceNumber) &&
          await storage.get('invoice-queue:'+invoice.id)===await digest([invoice.id,invoice.createdAt,d,policy.since]) &&
          !invoices.some(i=>i.id!==invoice.id && (Engine.overlaps(i,client.id,d.periodStart,d.periodEnd) || i.invoiceNumber===d.invoiceNumber));
        if(!safe){
          await applyD1Changes(env,userId,[put('invoices',invoice,{...invoice,autoDelivery:'',deliveryNote:'Review before sending'})]);
          continue;
        }
        jobs.push({client,invoice,policy,key:'delivery:'+invoice.id});
      }else if(allowed && policy.reminders && !invoice.invoiceDraft && !invoice.paidAt && invoice.recipient===address(client) &&
        invoice.sentAt>=policy.remindFrom && Engine.validDate(invoice.dueDate) && Engine.localDate(invoice.sentAt,zone)<today &&
        now>=Engine.localInstant(today,9,zone) && /^[A-Za-z0-9._-]{1,60}$/.test(invoice.invoiceNumber)){
        const days=(Date.parse(today)-Date.parse(invoice.dueDate))/86400000;
        if(![-3,0,3,7].includes(days))continue;
        const key='reminder:'+invoice.id+':'+days;
        if(!await storage.get(key))jobs.push({client,invoice,policy,key,days});
      }
    }
  }
  return jobs.slice(0,5);
}

export async function deliverInvoiceMail(storage,env,userId,job,send,current){
  const {client,invoice,policy,key,days}=job,recipient=address(client),reminder=days!==undefined;
  const d=invoice.document,number=reminder?invoice.invoiceNumber:d.invoiceNumber;
  const subject=(reminder?'Payment reminder for invoice ':'Invoice ')+number;
  const date=Engine.formatDate(reminder?invoice.dueDate:d.dueDate);
  const body=reminder?'Hello,\n\nA friendly reminder about invoice '+number+' (due '+date+'). If you have already paid, please disregard this message.\n\nThank you.'
    :'Hello,\n\nPlease find invoice '+number+' attached for '+Engine.formatDate(d.periodStart)+' – '+Engine.formatDate(d.periodEnd)+'. Payment is due '+date+'.\n\nThank you,\n'+d.issuer.name;
  const fileName=reminder?'':number+'.pdf';
  let bytes=null;
  if(!reminder){
    try{bytes=new Uint8Array(Pdf.create(d,jsPDF,Engine).output('arraybuffer'));}
    catch{
      await applyD1Changes(env,userId,[put('invoices',invoice,{...invoice,autoDelivery:'',deliveryNote:'Check the PDF before sending'})]);
      return;
    }
  }
  if(!await current() || (await storage.get(policyKey(client.id)))?.since!==policy.since)return;
  const snapshot=await readD1Workspace(env,userId,['applications','invoices']);
  const latest=snapshot.data.applications.find(c=>c.id===client.id);
  if(!latest || !Engine.active(latest,Engine.localDate(Date.now(),latest.invoiceSettings?.timezone || 'Asia/Manila')) ||
     await digest(latest)!==await digest(client) ||
     await digest(snapshot.data.invoices.find(i=>i.id===invoice.id))!==await digest(invoice))return;
  if(!reminder && snapshot.data.invoices.some(i=>i.id!==invoice.id && !i.deletedAt &&
    (Engine.overlaps(i,client.id,d.periodStart,d.periodEnd) || (i.invoiceNumber || i.document?.invoiceNumber)===number)))return;
  // Claim before the external call. Never retry an uncertain Gmail response.
  const reserved=await storage.transaction(async tx=>{
    if(await tx.get(key))return false;
    await tx.put(key,'sending');return true;
  });
  if(!reserved)return;
  const sentAt=new Date().toISOString();
  const locked={...invoice,autoDelivery:'sending',updatedAt:sentAt};
  if(!reminder){
    try{await applyD1Changes(env,userId,[put('invoices',invoice,locked)]);}
    catch(error){await storage.delete(key);throw error;}
  }
  try{
    if(!await current() || (await storage.get(policyKey(client.id)))?.since!==policy.since)throw new Error('Paused');
    const gmailId=await send({recipient,subject,body,bytes,fileName});
    if(!gmailId)throw new Error('Unconfirmed');
    await storage.put(key,'sent');
    const email={id:'gmail-'+gmailId,gmailId,applicationId:client.id,from:'You',to:recipient,subject,body,date:sentAt,importedAt:sentAt,source:'gmail',direction:'sent',attachmentName:fileName};
    const changes=[put('emails',null,email)];
    if(!reminder){
      const total=Engine.calculate(d).totalCents;
      const record={id:crypto.randomUUID(),clientId:client.id,sourceDraftId:invoice.id,invoiceNumber:number,service:d.service,
        recipient,fileName,sentAt,issueDate:d.issueDate,dueDate:d.dueDate,startDate:d.periodStart,endDate:d.periodEnd,
        billingPeriod:Engine.formatDate(d.periodStart)+' – '+Engine.formatDate(d.periodEnd),paymentCurrency:d.currency,amountInvoiced:total/100};
      changes.push(put('invoices',locked,{...locked,draftStatus:'sent',sentInvoiceId:record.id,sentAt,autoDelivery:''}),put('invoices',null,record));
    }
    await applyD1Changes(env,userId,changes);
  }catch{
    const alert={id:'invoice-review:'+key,type:'invoice-review',applicationId:client.id,clientName:client.clientName,subject:'Check Gmail Sent for invoice '+number+' before retrying',date:sentAt,unread:true};
    const changes=[put('alerts',null,alert)];
    if(!reminder)changes.push(put('invoices',locked,{...locked,autoDelivery:'review',deliveryNote:'Check Gmail Sent before retrying'}));
    await applyD1Changes(env,userId,changes);
    return;
  }
  if(!reminder)await storage.transaction(async tx=>{
    if((await tx.get(policyKey(client.id)))?.since===policy.since)
      await tx.put(policyKey(client.id),{...policy,lastAmount:Engine.calculate(d).totalCents});
  });
}
