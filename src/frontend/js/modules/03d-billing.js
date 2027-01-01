  function billingActivity(clientId) {
    const events=[];
    for(const invoice of data.invoices || []){
      if(invoice.clientId!==clientId)continue;
      const number=invoice.document?.invoiceNumber || invoice.invoiceNumber || 'Invoice';
      const add=(date,label)=>{
        if(date && Number.isFinite(Date.parse(date)))events.push({date,label,number});
      };
      if(invoice.invoiceDraft)add(invoice.createdAt,'Draft created');
      else {
        add(invoice.sentAt,'Invoice sent');
        add(invoice.partialAt,'Partial payment recorded');
        add(invoice.paidAt,'Payment received');
        add(invoice.deletedAt,'Invoice deleted');
      }
    }
    for(const email of data.emails || []){
      if(email.applicationId===clientId && email.direction==='sent' && email.subject?.startsWith('Payment reminder for invoice ')){
        events.push({date:email.date,label:'Reminder sent',number:email.subject.slice('Payment reminder for invoice '.length)});
      }
    }
    return events.sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)).map(event=>
      '<div class="billing-event"><strong>'+escapeHtml(event.number)+'</strong><span>'+event.label+'</span><time>'+
      escapeHtml(invoiceEngine.validDate(event.date)?invoiceEngine.formatDate(event.date):new Date(event.date).toLocaleString())+'</time></div>'
    ).join('') || '<p class="settings-copy">No billing activity yet.</p>';
  }
  function billingScheduleBar(client) {
    const config=client.invoiceSettings;
    const enabled=config?.schedule?.enabled && !isContractEnded(client);
    let detail='Create an invoice or set a recurring schedule.', next='';
    if(enabled){
      try {
        const run=invoiceEngine.scheduleWindow(config);
        const frequency={weekly:'Weekly',monthly:'Monthly',biweekly:'Every two weeks'}[config.frequency || 'weekly'];
        const nextDate=config.schedule.skipStart===run.nextStart?'Next period skipped':'Next draft '+invoiceEngine.formatDate(run.nextDate);
        detail=frequency+' · '+nextDate+' · '+String(config.schedule.hour).padStart(2,'0')+':00 '+config.timezone;
        next=run.nextStart;
      }catch{detail='Review your saved billing settings.';}
    }
    const previous=(data.invoices || []).some(i=>i.clientId===client.id && i.document?.lines && !i.deletedAt);
    return `<div class="billing-schedule">
      <i class="fa-solid fa-calendar-days" aria-hidden="true"></i>
      <div><strong>${isContractEnded(client)?'Contract ended':enabled?'Recurring drafts':'Manual billing'}</strong>
      <small>${escapeHtml(isContractEnded(client)?'Recurring billing paused.':detail)}</small></div>
      <div class="billing-actions">
        ${previous&&!isContractEnded(client)?'<button type="button" class="button button-secondary" data-bill="duplicate">Copy last invoice</button>':''}
        ${next?'<button type="button" class="button button-secondary" data-bill="skip" data-start="'+next+'">'+(config.schedule.skipStart===next?'Restore next':'Skip next')+'</button>':''}
        <button type="button" class="button button-secondary" data-bill="mail"><i class="fa-regular fa-envelope" aria-hidden="true"></i> Email automation</button>
      </div></div>`;
  }

  async function billingMailRequest(clientId,body){
    const auth=requireSupabase().auth;
    const session=(await auth.getSession()).data?.session;
    if(!session || session.user.id!==currentUser?.id)throw new Error('Sign in again to manage billing.');
    const response=await fetch('/api/invoice-check?clientId='+encodeURIComponent(clientId),{
      method:body?'POST':'GET',headers:{authorization:'Bearer '+session.access_token,'content-type':'application/json'},
      body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(12000)
    });
    const result=await response.json().catch(()=>null);
    if(!response.ok || (body?!result?.saved:!result?.signature))throw new Error(result?.error || 'Email automation is unavailable on this server.');
    return result;
  }

  let billingMailSession=null;
  const billingModal=$('#billingMailModal');
  $('#billingMailClose').addEventListener('click',()=>billingModal.close());
  billingModal.addEventListener('close',()=>{billingMailSession=null;});
  async function showBillingMail(client){
    const current=billingMailSession={id:client.id,owner:currentUser.id};
    $('#billingMailForm').reset();$('#billingDelivery').disabled=true;$('#billingReminders').disabled=true;
    $('#billingMailSave').disabled=true;
    $('#billingMailRecipient').textContent=client.clientName;
    $('#billingMailStatus').textContent='Checking background Gmail…';
    billingModal.showModal();
    try{
      const result=await billingMailRequest(client.id);
      if(current!==billingMailSession)return;
      current.signature=result.signature;
      $('#billingMailRecipient').textContent=client.clientName+' · '+(result.recipient || 'No client email');
      $('#billingDelivery').value=result.auto?'auto':'review';
      $('#billingDelivery').disabled=false;$('#billingReminders').disabled=false;
      $('#billingReminders').checked=result.reminders;
      $('#billingMailStatus').textContent=!result.connected?'Background Gmail is unavailable. Check Settings → Automations. You can still turn off delivery.':
        result.paused?'Delivery paused. Verify the client address and billing settings before saving again.':'Only this client will receive these emails.';
      $('#billingMailSave').disabled=false;
    }catch(error){if(current===billingMailSession)$('#billingMailStatus').textContent=error.message;}
  }
  $('#billingMailForm').addEventListener('submit',async event=>{
    event.preventDefault();
    const session=billingMailSession;
    if(!session?.signature || session.owner!==currentUser?.id)return;
    const auto=$('#billingDelivery').value==='auto',reminders=$('#billingReminders').checked;
    if(auto || reminders){
      const emails=[auto?'invoices':'',reminders?'payment reminders':''].filter(Boolean).join(' and ');
      if(!await appConfirm('Allow Jeff VA to automatically email '+emails+' to '+$('#billingMailRecipient').textContent+'?',{
        title:'Enable email automation?',confirmLabel:'Enable and save'
      }))return;
      if(session!==billingMailSession || session.owner!==currentUser?.id)return;
    }
    $('#billingMailSave').disabled=true;
    try{
      await billingMailRequest(session.id,{auto,reminders,signature:session.signature});
      if(session===billingMailSession){
        billingModal.close();toast('Email preferences saved.');
        if(!auto && !reminders){
          for(const invoice of data.invoices.filter(i=>i.clientId===session.id && i.autoDelivery==='scheduled')){
            invoice.autoDelivery='';invoice.deliveryNote='Manual review';
          }
          const client=data.applications.find(c=>c.id===session.id);
          if(client && hiredEditingId===session.id)renderHiredDetail(client,false);
        }
      }
    }catch(error){if(session===billingMailSession)$('#billingMailStatus').textContent=error.message;}
    finally{if(session===billingMailSession)$('#billingMailSave').disabled=false;}
  });

  async function copyLastBill(client){
    const source=(data.invoices || []).filter(i=>i.clientId===client.id && i.document?.lines && !i.deletedAt)
      .sort((a,b)=>b.document.periodEnd.localeCompare(a.document.periodEnd))[0]?.document;
    if(!source || isContractEnded(client))return;
    const config=invoiceEngine.validateSettings(client.invoiceSettings);
    if(config.basis==='logged' || config.includeWork){
      openInvoiceCheck(client.id);
      invoiceStatus('Generate a fresh preview to use this period’s work instead of copying past tasks.');return;
    }
    const {start,end}=invoiceEngine.period(invoiceEngine.addDays(source.periodEnd,1),config.frequency,config.schedule.anchor);
    if(data.invoices.some(i=>invoiceEngine.overlaps(i,client.id,start,end)))throw new Error('The next period already has an invoice.');
    if(!await appConfirm(
      `${client.clientName} · ${formatDate(start)} – ${formatDate(end)}\n\nThe draft will include the same service lines, discounts and taxes. You can review it before sending. No email will be sent now.`,
      {title:'Copy last invoice?',confirmLabel:'Create draft'}
    ))return;
    if(hiredEditingId!==client.id || !data.applications.includes(client))return;
    if(data.invoices.some(i=>invoiceEngine.overlaps(i,client.id,start,end)))throw new Error('The next period already has an invoice.');
    const draft=await invoiceEngine.generate(client,[],config,start,new Date().toISOString(),data.invoices);
    if(data.invoices.some(i=>i.id===draft.id))throw new Error('This invoice already exists.');
    draft.document=invoiceEngine.validateDocument({...draft.document,lines:source.lines,discountPercent:source.discountPercent,taxPercent:source.taxPercent,warnings:['Copied charges. Verify the amounts before sending.']});
    await commitInvoiceRecords([{key:'invoices',value:draft}]);
    renderHiredDetail(client,false);selectClientInvoiceList('drafts');openInvoiceCheck(client.id,draft.id);
  }

  document.addEventListener('click',async event=>{
    const button=event.target.closest('[data-bill]');
    if(!button || button.disabled)return;
    const client=data.applications.find(c=>c.id===hiredEditingId);
    if(!client)return;
    const invoice=data.invoices.find(i=>i.clientId===client.id && i.id===button.dataset.id && !i.deletedAt);
    try{
      switch(button.dataset.bill){
        case 'new':openClientInvoiceHub(client.id);break;
        case 'settings':openInvoiceCheck(client.id);selectInvoiceSection('schedule',true);break;
        case 'mail':await showBillingMail(client);break;
        case 'duplicate':await copyLastBill(client);break;
        case 'skip':{
          const settings=invoiceCopy(client.invoiceSettings),start=button.dataset.start;
          settings.schedule.skipStart=settings.schedule.skipStart===start?'':start;
          await commitInvoiceRecords([{key:'applications',value:{...client,invoiceSettings:settings}}]);
          renderHiredDetail(data.applications.find(c=>c.id===client.id),false);break;
        }
        case 'postpone':
          if(invoice?.autoDelivery!=='scheduled' || invoice.postponed)return;
          await commitInvoiceRecords([{key:'invoices',value:{...invoice,postponed:true}}]);
          renderHiredDetail(client,false);$('#invoiceHubDrafts').innerHTML=invoiceDraftRows(client.id);$('#invoiceCheckSavedDrafts').innerHTML=invoiceDraftRows(client.id);break;
        case 'cancel':
          if(!invoice?.invoiceDraft || !['scheduled','review'].includes(invoice.autoDelivery))return;
          if(invoice.autoDelivery==='review'){
            if(!await appConfirm('Check your Sent folder in Gmail first. Continue only if the invoice was not sent.',{
              title:'Return to manual review?',confirmLabel:'Return to review'
            }))return;
            if(!data.invoices.includes(invoice) || invoice.autoDelivery!=='review')return;
          }
          await commitInvoiceRecords([{key:'invoices',value:{...invoice,autoDelivery:'',deliveryNote:'Manual review',updatedAt:new Date().toISOString()}}]);
          renderHiredDetail(client,false);$('#invoiceHubDrafts').innerHTML=invoiceDraftRows(client.id);$('#invoiceCheckSavedDrafts').innerHTML=invoiceDraftRows(client.id);break;
        case 'remind':
          if(!invoice || invoice.paidAt || invoice.invoiceDraft)return;
          if(!client.email)return toast('Add the client’s email first.');
          openPlainClientEmailComposer(client,false,true);
          $('#composeSubject').value='Payment reminder for invoice '+invoice.invoiceNumber;
          $('#composeBody').value='Hello,\n\nA friendly reminder about invoice '+invoice.invoiceNumber+(invoice.dueDate?' (due '+invoice.dueDate+')':'')+'. If you have already paid, please disregard this message.\n\nThank you.';
          break;
        case 'email-receipt':
        case 'receipt':{
          if(!invoice?.paidAt || invoice.invoiceDraft)return;
          const source=data.invoices.find(i=>i.clientId===client.id && i.id===invoice.sourceDraftId)?.document;
          const issuer=source?.issuer || client.invoiceSettings?.issuer || {};
          const logo=issuer.logo || await readInvoiceBrandLogo();
          const pdf=window.JeffInvoicePdf.receipt(invoice,client.clientName,{...issuer,logo},window.jspdf?.jsPDF,invoiceEngine);
          const fileName='receipt-'+String(invoice.invoiceNumber).replace(/[^a-z0-9_-]/gi,'_')+'.pdf';
          if(button.dataset.bill==='receipt'){pdf.save(fileName);break;}
          if(!client.email)return toast('Add the client’s email first.');
          if(hiredEditingId!==client.id || !data.invoices.includes(invoice) || !invoice.paidAt)return toast('Reopen the invoice to check the payment.');
          openPlainClientEmailComposer(client,false,true);
          composeAttachmentFile=new File([pdf.output('arraybuffer')],fileName,{type:'application/pdf'});
          $('#composeSubject').value='Payment receipt for invoice '+invoice.invoiceNumber;
          $('#composeBody').value='Hello,\n\nThank you for your payment. I’ve attached the receipt for invoice '+invoice.invoiceNumber+'.\n\nThank you,\n'+(issuer.name || 'Jeff VA');
          updateComposeAttachmentDisplay();
          setEmailComposeStatus('Review the receipt and recipient before sending.');
          break;
        }
      }
    }catch(error){toast(error.message || 'Could not update billing.');}
  });
