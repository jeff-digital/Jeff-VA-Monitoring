  // Year in Review uses saved event dates. Rebuild on demand without storing a second copy of the workspace.
  const reviewMetrics = {
    applications: 'Applications', interviews: 'Interviews scheduled',
    offers: 'Applications now at offer', rejected: 'Applications now rejected',
    clients: 'New clients', ended: 'Contract end dates',
    daily: 'Daily tasks done', clientTasks: 'Client tasks done',
    hours: 'Hours logged', follow: 'Follow-ups sent',
    sent: 'Emails sent', replies: 'Mail from saved contacts',
    paid: 'Invoices paid', unpaid: 'Sent invoices still unpaid',
    expiries: 'Subscription end dates', completed: 'Subscriptions completed',
    income: 'Other income', salary: 'Salary received',
    expense: 'Expenses', payable: 'To be paid', net: 'Net earnings'
  };
  const reviewMonths = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const reviewMoney = new Set(['income', 'salary', 'expense', 'payable', 'net', 'received']);
  function reviewFormat(key, value) {
    const digits = reviewMoney.has(key) ? 2 : key === 'hours' ? 1 : 0;
    return (value / (reviewMoney.has(key) ? 100 : key === 'hours' ? 3600000 : 1))
      .toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }

  function yearReviewData(source, year, asOf) {
    const end = asOf.startsWith(year + '-') ? asOf : year + '-12-31';
    const months = Array.from({ length: Number(end.slice(5,7)) }, () =>
      Object.fromEntries(Object.keys(reviewMetrics).map(key => [key, 0])));
    function add(key, value, count = 1) {
      const day = dateKey(value);
      if (!day.startsWith(year + '-') || day > end) return;
      const month = months[Number(day.slice(5,7)) - 1];
      if (month && Number.isFinite(count)) month[key] += count;
    }
    const contacts = new Set();
    for (const a of source.applications || []) {
      add('applications', a.appliedDate);
      if (a.status === 'Offer') add('offers', a.appliedDate);
      if (['Rejected', 'Not selected'].includes(a.status)) add('rejected', a.appliedDate);
      add('interviews', a.interviewDate);
      add('follow', a.followUpSentAt);
      if (a.activeAt || a.status === 'Active client') {
        add('clients', a.activeAt || a.appliedDate);
        add('ended', a.contractEndDate);
      }
      if (a.email) contacts.add(String(a.email).trim().toLowerCase());
    }
    for (const list of ['dailyTasks', 'clientTasks']) {
      for (const task of source[list] || []) {
        add(list === 'dailyTasks' ? 'daily' : 'clientTasks', task.completedAt);
        for (const entry of task.timeEntries || []) add('hours', entry.start, Math.max(0, Number(entry.durationMs)));
      }
    }
    const deleted = new Set(source.deletedGmailIds || []);
    for (const mail of source.emails || []) {
      if (deleted.has(mail.gmailId)) continue;
      if (mail.direction === 'sent' || mail.source === 'sent') add('sent', mail.date);
      else {
        const from = String(mail.from || '').toLowerCase();
        if (contacts.has((from.match(/<([^>]+)>/)?.[1] || from).trim())) add('replies', mail.date);
      }
    }
    for (const sub of source.subscriptions || []) {
      if (sub.tracking !== 'cancelled') add('expiries', sub.expiryDate);
      add('completed', sub.completedAt);
    }
    for (const item of source.walletEntries || []) {
      if (['income','salary','expense','payable'].includes(item.type) && Number.isSafeInteger(item.cents) && item.cents > 0)
        add(item.type, item.date, item.cents);
    }
    const seen = new Set();
    for (const invoice of source.invoices || []) {
      if (invoice.deletedAt || invoice.invoiceDraft || (invoice.id && seen.has(invoice.id))) continue;
      if (invoice.id) seen.add(invoice.id);
      if (!invoice.paidAt) { add('unpaid', invoice.sentAt); continue; }
      const paid = parseInvoiceDate(invoice.paidAt);
      add('paid', paid);
      const php = invoice.amountReceivedPhp;
      const amount = php !== '' && php != null ? php : String(invoice.paymentCurrency).toUpperCase() === 'PHP' ? invoice.amountReceived : 0;
      const cents = Math.round(Number(amount) * 100);
      if (Number.isSafeInteger(cents) && cents > 0) add('salary', paid, cents);
    }
    for (const m of months) {
      m.tasks = m.daily + m.clientTasks;
      m.received = m.income + m.salary;
      m.net = m.received - m.expense;
    }
    const totals = Object.fromEntries(Object.keys(months[0]).map(key => [key, months.reduce((n,m) => n + m[key], 0)]));
    return { year, end, months, totals };
  }

  const reviewNotes = [
    'Based on saved records. Outcomes reflect current status. Net excludes opening balances and unpaid items.',
    'Salary includes paid invoices with recorded PHP amounts. Subscription dates are not a renewal history.'
  ];
  const reviewColumns = ['applications','tasks','hours','sent','received','expense','net'];
  const reviewHeaders = ['Month','Applied','Tasks','Hours','Sent','Income + salary','Expenses','Net'];

  function drawYearReview(pdf, report, logo) {
    const navy = '#192747', muted = '#52627d', blue = '#355cc8', green = '#087454', pale = '#f1f5fc';
    function rect(x,y,w,h,color) {
      pdf.setFillColor(color);
      pdf.rect(x,y,w,h,'F');
    }
    function print(value,x,y,size,color,bold=false,right=false,max=523) {
      pdf.setFont('helvetica', bold ? 'bold' : 'normal');
      pdf.setFontSize(size);
      pdf.setTextColor(color);
      const width = pdf.getTextWidth(value);
      if (width > max) pdf.setFontSize(size * max / width);
      pdf.text(value,x,y,{align:right ? 'right' : 'left'});
    }
    rect(0,0,595,104,navy);
    pdf.addImage(logo,'PNG',35,28,48,48);
    print('JEFF VA   /   ANNUAL REPORT',98,41,9,'#bdd2ff',true);
    print(report.year+' Year in Review',98,71,24,'#ffffff',true);
    print('Through '+report.end,558,53,10,'#ffffff',true,true);
    print('Amounts in PHP',558,70,9,'#dce7ff',false,true);
    print('Your year at a glance',36,132,15,navy,true);
    Object.entries(reviewMetrics).filter(([key]) => key !== 'net').forEach(([key,title],i) => {
      const x=36+i%2*268, row=Math.floor(i/2), y=145+row*20;
      if (row%2===0) rect(x,y,255,20,pale);
      print(title,x+7,y+14,9,muted,false,false,149);
      print(reviewFormat(key,report.totals[key]),x+248,y+14,10,navy,true,true,89);
    });
    rect(36,353,523,33,navy);
    print('Net earnings',45,374,11,'#ffffff',true);
    print('PHP '+reviewFormat('net',report.totals.net),550,375,14,'#ffffff',true,true,290);
    print('Monthly activity',36,416,15,navy,true);
    rect(357,408,8,8,blue);
    print('Applications',371,416,9,muted);
    rect(455,408,8,8,green);
    print('Tasks done',469,416,9,muted);
    const max = Math.max(1,...report.months.flatMap(m=>[m.applications,m.tasks]));
    report.months.forEach((m,i)=>{
      const x=36+i*44, a=68*m.applications/max, b=68*m.tasks/max;
      rect(x+6,503-a,11,a,blue);
      rect(x+20,503-b,11,b,green);
    });
    rect(36,503,523,1,'#d5deec');
    reviewMonths.forEach((name,i)=>print(name,44+i*44,518,9,muted));
    const edges=[43,132,183,232,274,380,464,552];
    rect(36,533,523,20,navy);
    reviewHeaders.forEach((name,i)=>print(name,edges[i],547,9,'#ffffff',true,i>0));
    report.months.forEach((m,i)=>{
      const y=553+i*17;
      if(i%2===0) rect(36,y,523,17,pale);
      print(reviewMonths[i],43,y+12,9,navy);
      reviewColumns.forEach((key,j)=>print(reviewFormat(key,m[key]),edges[j+1],y+12,9,navy,key==='net',true,edges[j+1]-edges[j]-9));
    });
    reviewNotes.forEach((note,i)=>print(note,36,779+i*14,9,muted));
    print('JEFF VA    /    '+report.year,36,819,9,blue,true);
    print('Generated '+today(),559,819,9,muted,false,true);
  }

  const reviewDialog = $('#yearReviewDialog');
  const reviewYearSelect = $('#yearReviewYear');
  const reviewSession = new Map();
  let reviewReport = null;
  let reviewTimer = 0;
  const lastReviewYear = () => Number(today().slice(0,4)) - 1;
  const reviewKey = year => 'jeff-va-review:' + currentUser.id + ':' + year;
  function rememberReview(year, until) {
    const key = reviewKey(year);
    reviewSession.set(key, until);
    try { localStorage.setItem(key, String(until)); } catch { /* Session fallback */ }
  }
  function reviewDue() {
    if (!currentUser?.id || !dataReady || !supabaseDataLoaded || passwordRecoveryMode || activeView !== 'dashboard') return false;
    const key = reviewKey(lastReviewYear());
    let until = reviewSession.get(key) || 0;
    try { until = Number(localStorage.getItem(key)) || until; } catch { /* Storage disabled */ }
    return Date.now() >= until;
  }
  function scheduleYearReview() {
    if (!reviewDue()) return false;
    if (!reviewTimer) reviewTimer = setTimeout(() => {
      reviewTimer = 0;
      if (!reviewDue() || document.hidden || document.querySelector('dialog[open]') ||
          document.body.classList.contains('workspace-starting') || !$('#welcomeTransition').hidden) return;
      openYearReview(true);
    }, 1200);
    return true;
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) scheduleYearReview(); });
  document.addEventListener('close', () => scheduleYearReview(), true);

  function renderYearReview() {
    const report = yearReviewData(data, Number(reviewYearSelect.value), today());
    reviewReport = report;
    $('#yearReviewPeriod').textContent = 'Jan 1 – ' + formatDate(report.end) + ' · All amounts in PHP';
    $('#yearReviewNet').textContent = 'PHP ' + reviewFormat('net',report.totals.net);
    $('#yearReviewStats').innerHTML = Object.entries(reviewMetrics).filter(([key]) => key !== 'net')
      .map(([key,title]) => '<div><dt>' + title + '</dt><dd>' + reviewFormat(key,report.totals[key]) + '</dd></div>').join('');
    $('#yearReviewMonths').innerHTML = '<thead><tr>' + reviewHeaders.map(label=>'<th scope="col">'+label+'</th>').join('') +
      '</tr></thead><tbody>' + report.months.map((m,i)=>'<tr><th scope="row">'+reviewMonths[i]+'</th>'+
        reviewColumns.map(key=>'<td>'+reviewFormat(key,m[key])+'</td>').join('')+'</tr>').join('')+'</tbody>';
    $('#yearReviewNotice').textContent = '';
  }
  function openYearReview(automatic = false) {
    if (!currentUser || !dataReady || reviewDialog.open) return;
    const year = lastReviewYear();
    reviewYearSelect.replaceChildren();
    for(let i=year+1;i>=1900;i--) reviewYearSelect.add(new Option(i===year+1 ? i+' to date' : String(i),String(i)));
    reviewYearSelect.value = String(year);
    $('#yearReviewLater').hidden = !automatic;
    $('#yearReviewNotes').textContent = reviewNotes.join(' ');
    renderYearReview();
    reviewDialog.showModal();
    reviewDialog.scrollTop = 0;
    rememberReview(year, Number.MAX_SAFE_INTEGER);
  }
  reviewYearSelect.addEventListener('change',renderYearReview);
  $('#yearReviewMenu').addEventListener('click',()=>{closeMobileSidebar();openYearReview();});
  $('#yearReviewWeekly').addEventListener('click',()=>openYearReview());
  $('#yearReviewClose').addEventListener('click',()=>reviewDialog.close());
  $('#yearReviewLater').addEventListener('click',()=>{
    rememberReview(lastReviewYear(), Date.now()+86400000);
    reviewDialog.close();
  });
  reviewDialog.addEventListener('close',()=>{
    reviewReport=null;
    $('#yearReviewStats').replaceChildren();
    $('#yearReviewMonths').replaceChildren();
    $('#yearReviewNet').textContent='';
  });
  $('#yearReviewDownload').addEventListener('click', async event=>{
    const button = event.currentTarget, snapshot = reviewReport;
    button.disabled = reviewYearSelect.disabled = true;
    try {
      const Pdf = window.jspdf?.jsPDF || window.jsPDF;
      if (!Pdf) throw new Error('PDF library unavailable');
      const logo = $('#yearReviewLogo');
      await logo.decode();
      if (!reviewDialog.open || snapshot !== reviewReport) return;
      const pdf = new Pdf({unit:'pt',format:[595,842],orientation:'portrait'});
      drawYearReview(pdf,snapshot,logo);
      pdf.save('Jeff-VA-Year-in-Review-'+snapshot.year+'.pdf');
      $('#yearReviewNotice').textContent = 'Download started.';
    } catch {
      $('#yearReviewNotice').textContent = 'Could not create the PDF. Check your connection and reload to try again.';
    } finally { button.disabled = reviewYearSelect.disabled = false; }
  });
