  // --- Excel export/restore ---
  // Uses SheetJS (loaded via CDN in index.html) to read/write real .xlsx workbooks in the
  // browser. Application records and tool data are exported as separate sheets. Document binaries stay in private
  // Supabase Storage and are never included in the sheet — only their names/sizes/metadata travel
  // with the sheet. A restore therefore restores records, not document binaries or email history.
  const APPLICATION_COLUMNS = ['id', 'clientName', 'status', 'contractStatus', 'contractEndDate', 'contractEndedEmailSentAt', 'platform', 'employmentType', 'salaryType', 'salaryAmount', 'hoursPerWeek', 'contact', 'role', 'appliedDate', 'createdAt', 'activeAt', 'activePendingDocument', 'activePendingEmail', 'documentEmailPending', 'documentEmailReminderDate', 'documentEmailReminderAlertedDate', 'interviewPriority', 'interviewDate', 'interviewLink', 'interviewAlertDate', 'followUpDate', 'automaticFollowUp', 'followUpProcessedAt', 'followUpSentAt', 'notes', 'email', 'phone', 'website', 'socialMedia', 'socialLinks', 'location', 'documents', 'updatedAt'];
  const TO_APPLY_COLUMNS = ['id', 'title', 'link', 'dueDate', 'notes'];
  const DAILY_TASK_COLUMNS = ['id', 'title', 'type', 'taskDate', 'relatedType', 'relatedId', 'relatedName', 'destination', 'notes', 'checklist', 'createdAt', 'completedAt'];
  const SOCIAL_TREND_COLUMNS = ['id', 'name', 'platform', 'url', 'views', 'uses', 'scope', 'observedAt', 'notes', 'createdAt', 'updatedAt'];
  const LINK_COLUMNS = ['id', 'name', 'url', 'createdAt', 'updatedAt'];
  const SCRIPT_COLUMNS = ['id', 'title', 'content', 'createdAt', 'updatedAt'];
  const AUTO_BACKUP_FREQUENCY_KEY = 'jeff-va-auto-backup-frequency-v1';
  const AUTO_BACKUP_LAST_RUN_KEY = 'jeff-va-auto-backup-last-run-v1';
  const DOCUMENTS_BACKUP_ENDPOINT = '/api/automatic-backup';
  const DOCUMENTS_BACKUP_NAME = 'Jeff VA Backup.xlsx';
  const DOCUMENTS_BACKUP_LAST_SAVED_KEY = 'jeff-va-documents-backup-saved-at-v1';
  let automaticBackupTimer = null;
  let automaticBackupInFlight = false;
  let documentsBackupTimer = null;
  let documentsBackupInFlight = false;
  let documentsBackupQueued = false;
  let documentsBackupUnavailable = false;

  function applicationToRow(item) {
    const row = {};
    APPLICATION_COLUMNS.forEach(key => {
      row[key] = key === 'documents' || key === 'socialLinks' ? JSON.stringify(item[key] || []) : (item[key] ?? '');
    });
    return row;
  }

  function dailyTaskToRow(task) {
    return { ...task, checklist: JSON.stringify(task.checklist || []) };
  }

  function rowToDailyTask(row) {
    let checklist = [];
    try { checklist = row.checklist ? JSON.parse(row.checklist) : []; } catch { checklist = []; }
    return { ...row, checklist: Array.isArray(checklist) ? checklist : [] };
  }

  function rowToInvoice(row) {
    const invoice = { ...row };
    if (String(row.paymentStatus || '').toLowerCase() === 'paid') invoice.paymentStatus = 'paid';
    else if(row.paymentStatus==='partial')invoice.paymentStatus='partial';
    else delete invoice.paymentStatus;
    ['paidAt', 'paymentCurrency', 'paymentMethod', 'paymentNote', 'walletAccount'].forEach(field => {
      if (row[field] === '' || row[field] === null || row[field] === undefined) delete invoice[field];
      else invoice[field] = String(row[field]);
    });
    ['amountInvoiced', 'amountReceived', 'paymentFee', 'amountReceivedPhp'].forEach(field => {
      if (row[field] === '' || row[field] === null || row[field] === undefined) {
        delete invoice[field];
        return;
      }
      const value = Number(row[field]);
      if (!Number.isFinite(value)) throw new Error(`Invalid ${field} in invoice backup.`);
      invoice[field] = value;
    });
    return invoice;
  }

  function createDataSheet(records, columns, widths = {}) {
    const sheet = XLSX.utils.json_to_sheet(records || [], { header: columns });
    sheet['!cols'] = columns.map(column => ({ wch: widths[column] || (column === 'content' || column === 'notes' ? 48 : column.length + 4) }));
    return sheet;
  }

  // Chunk structured invoice records so embedded logos never exceed Excel's cell limit.
  function invoiceCheckBackupRows() {
    const rows=[];
    const append=(kind,id,value)=>{
      const json=JSON.stringify(value);
      for(let offset=0;offset<json.length;offset+=30000) rows.push({kind,id,part:offset/30000,json:json.slice(offset,offset+30000)});
    };
    (data.applications || []).filter(client=>client.invoiceSettings).forEach(client=>append('setup',client.id,client.invoiceSettings));
    (data.invoices || []).filter(invoice=>invoice.invoiceDraft).forEach(invoice=>append('draft',invoice.id,invoice));
    return rows;
  }

  function readInvoiceCheckBackup(rows,clients) {
    const groups=new Map(),drafts=[];
    for(const row of rows){
      if(!['setup','draft'].includes(row.kind) || !row.id || !Number.isInteger(Number(row.part)) || Number(row.part)<0)throw new Error('Invalid invoice backup.');
      const key=JSON.stringify([row.kind,row.id]);if(!groups.has(key))groups.set(key,{kind:row.kind,id:row.id,parts:new Map()});
      const group=groups.get(key);if(group.parts.has(Number(row.part)))throw new Error('Duplicate invoice backup part.');group.parts.set(Number(row.part),String(row.json));
    }
    for(const group of groups.values()){
      const parts=[...group.parts].sort((a,b)=>a[0]-b[0]);if(parts.some(([part],index)=>part!==index))throw new Error('Incomplete invoice backup.');
      const value=JSON.parse(parts.map(([,json])=>json).join(''));
      if(group.kind==='setup'){
        const client=clients.find(client=>client.id===group.id);
        if(client)client.invoiceSettings=window.JeffInvoiceEngine.validateSettings(value);
      }else{
        if(value.id!==group.id || value.invoiceDraft!==true)throw new Error('Invalid invoice draft backup.');
        value.document=window.JeffInvoiceEngine.validateDocument(value.document);drafts.push(value);
      }
    }
    return drafts;
  }

  function rowToApplication(row) {
    let documents = [];
    let socialLinks = [];
    try { documents = row.documents ? JSON.parse(row.documents) : []; } catch { documents = []; }
    try { socialLinks = row.socialLinks ? JSON.parse(row.socialLinks) : []; } catch { socialLinks = []; }
    if (!Array.isArray(socialLinks)) socialLinks = [];
    socialLinks = socialLinks.map(link => ({ platform: String(link?.platform || 'website'), url: String(link?.url || '').trim() })).filter(link => link.url);
    if (!socialLinks.length && String(row.socialMedia || '').trim()) socialLinks = [{ platform: 'website', url: String(row.socialMedia).trim() }];
    return {
      id: String(row.id || uid()),
      clientName: String(row.clientName || ''),
      status: String(row.status || 'Applied'),
      platform: String(row.platform || ''),
      employmentType: String(row.employmentType || ''),
      salaryType: String(row.salaryType || ''),
      salaryAmount: row.salaryAmount === '' || row.salaryAmount === null || row.salaryAmount === undefined ? '' : Number(row.salaryAmount),
      hoursPerWeek: row.hoursPerWeek === '' || row.hoursPerWeek === null || row.hoursPerWeek === undefined ? '' : Number(row.hoursPerWeek),
      contact: String(row.contact || ''),
      role: String(row.role || ''),
      appliedDate: String(row.appliedDate || ''),
      followUpDate: String(row.followUpDate || ''),
      automaticFollowUp: String(row.automaticFollowUp).toLowerCase() === 'true',
      followUpProcessedAt: String(row.followUpProcessedAt || ''),
      followUpSentAt: String(row.followUpSentAt || ''),
      activePendingDocument: String(row.activePendingDocument).toLowerCase() === 'true',
      activePendingEmail: String(row.activePendingEmail).toLowerCase() === 'true',
      documentEmailPending: String(row.documentEmailPending).toLowerCase() === 'true',
      documentEmailReminderDate: String(row.documentEmailReminderDate || ''),
      documentEmailReminderAlertedDate: String(row.documentEmailReminderAlertedDate || ''),
      contractEndedEmailSentAt: String(row.contractEndedEmailSentAt || ''),
      interviewPriority: String(row.interviewPriority).toLowerCase() === 'true',
      interviewDate: String(row.interviewDate || ''),
      interviewLink: String(row.interviewLink || ''),
      interviewAlertDate: String(row.interviewAlertDate || ''),
      notes: String(row.notes || ''),
      email: String(row.email || ''),
      phone: String(row.phone || ''),
      website: String(row.website || ''),
      socialMedia: String(row.socialMedia || socialLinks[0]?.url || ''),
      socialLinks,
      location: String(row.location || ''),
      createdAt: String(row.createdAt || row.updatedAt || new Date().toISOString()),
      activeAt: String(row.activeAt || (row.status === 'Active client' ? row.appliedDate || '' : '')),
      documents,
      updatedAt: String(row.updatedAt || new Date().toISOString())
    };
  }

  function buildBackupWorkbook() {
    const workbook = XLSX.utils.book_new();
    const applicationWidths = { id: 38, clientName: 24, status: 16, contractStatus: 16, contractEndDate: 16, contractEndedEmailSentAt: 24, platform: 18, employmentType: 16, salaryType: 16, salaryAmount: 18, hoursPerWeek: 18, contact: 22, role: 24, appliedDate: 16, createdAt: 24, activeAt: 24, activePendingDocument: 20, activePendingEmail: 18, documentEmailPending: 20, documentEmailReminderDate: 20, documentEmailReminderAlertedDate: 24, interviewPriority: 18, interviewDate: 16, interviewLink: 36, interviewAlertDate: 24, followUpDate: 16, automaticFollowUp: 18, followUpProcessedAt: 24, followUpSentAt: 24, notes: 48, email: 30, phone: 18, website: 32, socialMedia: 24, socialLinks: 52, location: 24, documents: 48, updatedAt: 24 };
    const applicationsSheet = createDataSheet(pipelineApplications().map(applicationToRow), APPLICATION_COLUMNS, applicationWidths);
    const activeClientsSheet = createDataSheet(hiredClients().map(applicationToRow), APPLICATION_COLUMNS, applicationWidths);
    const invoiceColumns = ['id', 'clientId', 'invoiceNumber', 'issueDate', 'billingPeriod', 'dueDate', 'service', 'startDate', 'endDate', 'fileName', 'sentAt', 'deletedAt', 'sourceDraftId', 'recipient', 'paymentStatus', 'partialAt', 'paidAt', 'amountInvoiced', 'amountReceived', 'paymentCurrency', 'paymentFee', 'amountReceivedPhp', 'paymentMethod', 'paymentNote', 'walletAccount'];
    XLSX.utils.book_append_sheet(workbook, applicationsSheet, 'Applications');
    XLSX.utils.book_append_sheet(workbook, activeClientsSheet, 'Active clients');
    XLSX.utils.book_append_sheet(workbook, createDataSheet((data.invoices || []).filter(invoice=>!invoice.invoiceDraft), invoiceColumns, { id: 38, clientId: 38, invoiceNumber: 18, issueDate: 18, billingPeriod: 24, dueDate: 18, service: 34, startDate: 16, endDate: 16, fileName: 34, sentAt: 24, paymentStatus: 16, paidAt: 18, amountInvoiced: 18, amountReceived: 18, paymentCurrency: 18, paymentFee: 16, amountReceivedPhp: 20, paymentMethod: 20, paymentNote: 40 }), 'Invoices');
    XLSX.utils.book_append_sheet(workbook,createDataSheet(invoiceCheckBackupRows(),['kind','id','part','json']), 'Invoice check');
    XLSX.utils.book_append_sheet(workbook, createDataSheet(data.toApply || [], TO_APPLY_COLUMNS, { id: 38, title: 28, link: 48, dueDate: 16, notes: 48 }), 'To apply');
    XLSX.utils.book_append_sheet(workbook, createDataSheet((data.dailyTasks || []).map(dailyTaskToRow), DAILY_TASK_COLUMNS, { id: 38, title: 40, type: 18, taskDate: 16, relatedType: 18, relatedId: 38, relatedName: 28, destination: 40, notes: 60, checklist: 60, createdAt: 24, completedAt: 24 }), 'Daily tasks');
    XLSX.utils.book_append_sheet(workbook, createDataSheet(data.socialTrends || [], SOCIAL_TREND_COLUMNS, { id: 38, name: 34, platform: 16, url: 55, views: 18, uses: 18, scope: 18, observedAt: 16, notes: 48, createdAt: 24, updatedAt: 24 }), 'Social trends');
    XLSX.utils.book_append_sheet(workbook, createDataSheet(data.workLinks || [], LINK_COLUMNS, { id: 38, name: 28, url: 55, createdAt: 24, updatedAt: 24 }), 'Links');
    XLSX.utils.book_append_sheet(workbook, createDataSheet(data.scripts || [], SCRIPT_COLUMNS, { id: 38, title: 28, content: 70, createdAt: 24, updatedAt: 24 }), 'Scripts');
    return workbook;
  }

  function exportBackup({ automatic = false } = {}) {
    if (!window.XLSX) { if (!automatic) toast('Excel export is still loading, try again in a moment'); return false; }
    const workbook = buildBackupWorkbook();
    XLSX.writeFile(workbook, `${automatic ? 'jeff-va-auto-backup' : 'jeff-va-export'}-${today()}.xlsx`);
    showActionResult({
      title: automatic ? 'Automatic backup downloaded' : 'Backup downloaded',
      message: automatic ? 'Your scheduled Excel backup was downloaded.' : 'Your Excel backup was downloaded.'
    });
    return true;
  }

  function exportFullWorkspaceBackup() {
    try {
      if (!currentUser || !dataReady || !supabaseDataLoaded) throw new Error('Load your workspace before downloading a backup.');
      const backup = workspaceStore.backup(data, currentUser.id);
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `jeff-va-full-records-${today()}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      toast('Full records backup downloaded. Attached files are not included.');
    } catch (error) { toast(error.message || 'The backup could not be created.'); }
  }

  function canSaveToDocuments() {
    return window.location.protocol.startsWith('http')
      && ['127.0.0.1', 'localhost'].includes(window.location.hostname)
      && Boolean(window.XLSX && currentUser && dataReady && supabaseDataLoaded);
  }

  function documentsBackupTime(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date);
  }

  function updateDocumentsBackupNote(message = '') {
    const note = $('#autoBackupNote');
    const status = $('#documentsBackupStatus');
    if (!note) return;
    if (message) {
      note.textContent = message;
      if (status) status.textContent = 'Waiting for the Documents backup server.';
      return;
    }
    if (documentsBackupUnavailable) {
      note.textContent = 'Automatic Documents backup is unavailable. Start Jeff VA with start-jeff-va.bat, then reopen the app.';
      if (status) status.textContent = 'Documents backup could not be saved.';
      return;
    }
    note.textContent = 'Saved to Documents. Manual downloads go to Downloads.';
    const lastSavedAt = localStorage.getItem(DOCUMENTS_BACKUP_LAST_SAVED_KEY);
    if (status) status.textContent = lastSavedAt
      ? `Documents backup saved at ${documentsBackupTime(lastSavedAt)}.`
      : 'Preparing the first Documents backup.';
  }

  async function saveBackupToDocuments() {
    documentsBackupTimer = null;
    if (!canSaveToDocuments()) return;
    if (documentsBackupInFlight) {
      documentsBackupQueued = true;
      return;
    }
    documentsBackupInFlight = true;
    documentsBackupQueued = false;
    try {
      const workbook = buildBackupWorkbook();
      const file = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
      const response = await fetch(DOCUMENTS_BACKUP_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
        body: file
      });
      if (!response.ok) throw new Error('The local backup server did not accept the Excel file.');
      const result = await response.json();
      if (!result?.ok || result.file !== DOCUMENTS_BACKUP_NAME) throw new Error('The local backup server returned an unexpected response.');
      documentsBackupUnavailable = false;
      localStorage.setItem(DOCUMENTS_BACKUP_LAST_SAVED_KEY, new Date().toISOString());
      updateDocumentsBackupNote();
    } catch (error) {
      documentsBackupUnavailable = true;
      console.warn('Could not save the automatic Documents backup:', error);
      updateDocumentsBackupNote();
    } finally {
      documentsBackupInFlight = false;
      if (documentsBackupQueued) queueDocumentsBackup({ immediate: true });
    }
  }

  function queueDocumentsBackup({ immediate = false } = {}) {
    if (!canSaveToDocuments()) return;
    if (documentsBackupTimer) clearTimeout(documentsBackupTimer);
    documentsBackupTimer = setTimeout(saveBackupToDocuments, immediate ? 0 : 700);
  }

  function scheduleDocumentsBackup() {
    updateDocumentsBackupNote();
    queueDocumentsBackup();
  }

  function autoBackupPeriodKey(frequency) {
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    if (frequency === 'daily') return day;
    if (frequency !== 'weekly') return '';
    const currentDate = new Date(day + 'T12:00:00Z');
    currentDate.setUTCDate(currentDate.getUTCDate() - (currentDate.getUTCDay() + 6) % 7);
    return currentDate.toISOString().slice(0, 10);
  }

  async function requestBackupDownload(action, frequency, claimToken, userId) {
    const auth = requireSupabase().auth;
    let result = await auth.getSession();
    let session = result.data?.session;
    if (result.error || !session?.access_token || session.expires_at <= Date.now() / 1000 + 60) {
      result = await auth.refreshSession();
      session = result.data?.session;
    }
    if (result.error || !session?.access_token || currentUser?.id !== userId || session.user?.id !== userId) throw new Error('Backup session unavailable.');
    const response = await fetch('/api/backup/download', {
      method: 'POST', headers: { authorization: 'Bearer ' + session.access_token, 'content-type': 'application/json' },
      body: JSON.stringify({ action, frequency, ...(claimToken ? { claimToken } : {}) }), signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) throw new Error('Could not verify the scheduled backup history.');
    return response.json();
  }

  async function runAutomaticBackup() {
    if (!currentUser || !dataReady || !supabaseDataLoaded || !window.XLSX || automaticBackupInFlight) return;
    const userId = currentUser.id;
    const frequency = localStorage.getItem(AUTO_BACKUP_FREQUENCY_KEY) || 'off';
    const periodKey = autoBackupPeriodKey(frequency);
    const runKey = userId + ':' + frequency + ':' + periodKey;
    if (!periodKey || localStorage.getItem(AUTO_BACKUP_LAST_RUN_KEY) === runKey) return;
    automaticBackupInFlight = true;
    try {
      const receipt = await requestBackupDownload('claim', frequency, null, userId);
      if (receipt.status !== 'claimed') {
        if (receipt.status === 'downloaded' || receipt.status === 'pending') localStorage.setItem(AUTO_BACKUP_LAST_RUN_KEY, runKey);
        return;
      }
      // A thrown export error can have an uncertain outcome; retain its claim.
      // Only release when no download was started. A lost completion response
      // must retain the shared reservation so another origin cannot duplicate it.
      if (currentUser?.id !== userId || !dataReady || !supabaseDataLoaded
        || (localStorage.getItem(AUTO_BACKUP_FREQUENCY_KEY) || 'off') !== frequency) {
        await requestBackupDownload('release', frequency, receipt.claimToken, userId);
        return;
      }
      const started = exportBackup({ automatic: true });
      if (!started) { await requestBackupDownload('release', frequency, receipt.claimToken, userId); return; }
      localStorage.setItem(AUTO_BACKUP_LAST_RUN_KEY, runKey);
      await requestBackupDownload('complete', frequency, receipt.claimToken, userId);
    } catch (error) {
      console.warn('Scheduled backup skipped or receipt pending:', error);
    } finally { automaticBackupInFlight = false; }
  }

  function scheduleAutomaticBackup() {
    if (automaticBackupTimer) clearInterval(automaticBackupTimer);
    automaticBackupTimer = setInterval(runAutomaticBackup, 60000);
    runAutomaticBackup();
    scheduleDocumentsBackup();
  }

  window.addEventListener('pagehide', () => queueDocumentsBackup({ immediate: true }));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') queueDocumentsBackup({ immediate: true });
  });

  async function restoreBackup(file) {
    if (!file) return;
    if (!window.XLSX) { toast('Excel restore is still loading, try again in a moment'); return; }
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const applicationsSheet = workbook.Sheets['Applications'];
      const activeClientsSheet = workbook.Sheets['Active clients'];
      if (!applicationsSheet || !activeClientsSheet) throw new Error('invalid');
      const applications = XLSX.utils.sheet_to_json(applicationsSheet, { defval: '' }).map(rowToApplication);
      const activeClients = XLSX.utils.sheet_to_json(activeClientsSheet, { defval: '' }).map(rowToApplication).map(item => ({ ...item, status: 'Active client', activePendingDocument: false }));
      let invoices = workbook.Sheets.Invoices ? XLSX.utils.sheet_to_json(workbook.Sheets.Invoices, { defval: '' }).map(rowToInvoice) : data.invoices || [];
      const toApply = workbook.Sheets['To apply'] ? XLSX.utils.sheet_to_json(workbook.Sheets['To apply'], { defval: '' }) : data.toApply || [];
      const dailyTasks = workbook.Sheets['Daily tasks'] ? XLSX.utils.sheet_to_json(workbook.Sheets['Daily tasks'], { defval: '' }).map(rowToDailyTask) : data.dailyTasks || [];
      const socialTrends = workbook.Sheets['Social trends'] ? XLSX.utils.sheet_to_json(workbook.Sheets['Social trends'], { defval: '' }).map(row => ({ ...row, views: Number(row.views) || 0, uses: Number(row.uses) || 0 })) : data.socialTrends || [];
      const workLinks = workbook.Sheets.Links ? XLSX.utils.sheet_to_json(workbook.Sheets.Links, { defval: '' }) : data.workLinks || [];
      const scripts = workbook.Sheets.Scripts ? XLSX.utils.sheet_to_json(workbook.Sheets.Scripts, { defval: '' }) : data.scripts || [];
      const restoredApplications = [...applications, ...activeClients.filter(active => !applications.some(application => application.id === active.id))];
      if(workbook.Sheets['Invoice check'])invoices=invoices.filter(invoice=>!invoice.invoiceDraft).concat(readInvoiceCheckBackup(XLSX.utils.sheet_to_json(workbook.Sheets['Invoice check'],{defval:''}),restoredApplications));
      if (!(await appConfirm(`Replace the current application data with ${applications.length} applications and ${activeClients.length} active clients? Tool data and email history will also be restored.`, { title: 'Replace workspace data', confirmLabel: 'Replace data', danger: true }))) return;
      data = { applications: restoredApplications, toApply, dailyTasks, socialTrends, emails: data.emails, deletedGmailIds: data.deletedGmailIds || [], accountSignInHistory: data.accountSignInHistory || [], alerts: [], clearedNotificationKeys: data.clearedNotificationKeys || [], emailTemplates: data.emailTemplates || [], personalDocuments: data.personalDocuments || [], invoices, scripts, workLinks, walletEntries: data.walletEntries || [], subscriptions: data.subscriptions || [] };
      persist(); renderAll(); showActionResult({ title: 'Backup restored', message: 'Your workspace data was restored from the Excel file.' });
    } catch {
      showActionResult({ title: 'Could not restore backup', message: 'That file is not a valid Jeff VA export.', status: 'error' });
    } finally { $('#backupInput').value = ''; }
  }

  function toast(message) {
    const target = $('#toast');
    target.textContent = message;
    target.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => target.classList.remove('show'), 2800);
  }
