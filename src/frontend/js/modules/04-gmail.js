  // --- Gmail sync ---
  // Interactive inbox sync calls Gmail directly from the browser. Optional
  // background follow-ups use encrypted offline authorization on the Worker;
  // see 04b-background-follow-ups.js and docs/background-follow-ups.md.
  const GMAIL_SCOPE = [
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/gmail.send'
  ].join(' ');
  const GMAIL_SEND_ENDPOINT = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
  const DOCUMENT_TEMPLATE_DEFINITIONS = {
    'blank-email': {
      name: 'Empty email',
      subject: '',
      body: ''
    },
    'contract-signing': {
      name: 'Contract signing',
      subject: 'Contract for Your Review: Jeffrey S. Almocera',
      body: 'Hi {{contact}},\n\nThank you for choosing to move forward together. Please find attached the service contract for **{{role}}** outlining the scope of work, rate, and terms we discussed.\n\nKindly review the details at your convenience. Once everything looks good, please sign and return a copy so we can get started. Let me know if you have any questions or if any adjustments are needed.\n\nBest regards,\nJeffrey S. Almocera\nalmocerajeffreys@gmail.com | +63 975-683-4839'
    },
    'follow-up': {
      name: 'Follow-up',
      subject: 'Application for {{role}}',
      body: 'Hi {{contact}},\n\nI wanted to follow up on my application for the **{{role}}** role, which I submitted on {{applicationDate}}{{applicationPlatform}}. I would welcome any updates regarding my application status or the next steps in the application process.\n\nThank you for your time and consideration.\n\nBest regards,\n{{senderName}}\n{{senderEmail}}'
    },
    'subscription-expiry-reminder': {
      name: 'Subscription expiry reminder',
      subject: '{{subscriptionName}} expires {{expiryTiming}}',
      body: 'Hi {{senderName}},\n\nThis is your subscription reminder: {{subscriptionName}} expires {{expiryTiming}} ({{expiryDate}}).\n{{subscriptionAccountLine}}\n\nYou can review or update this subscription in Jeff VA.\n\nJeff VA'
    },
    'proceed-application': {
      name: 'Share contact details with hiring team',
      subject: 'Application for {{role}}',
      body: 'Dear Hiring Team,\n\nThank you for the opportunity to move forward with my application for the {{role}} position. I am sharing my contact details below for your reference.\n\nFull name: Jeffrey S. Almocera\nEmail: almocerajeffreys@gmail.com\nPhone: +63 975 683 4839\nWebsite: jeffdigi.com\n\nPlease let me know if you need any additional information. I look forward to hearing from you about the next steps.\n\nBest regards,\nJeffrey S. Almocera\nalmocerajeffreys@gmail.com | +63 975-683-4839'
    },
    'contract-ended': {
      name: 'Contract ended',
      subject: 'Wrapping Up Our Engagement: Jeffrey S. Almocera',
      body: 'Hi {{contact}},\n\nAs we reach the end of our contract period, I wanted to reach out and thank you for the opportunity to work with you over the past **{{duration}}** on **{{role}}**.\n\nIf there is any handover or documentation you need from my end before we close things out, please let me know and I will take care of it.\n\nShould you ever need support again in the future, I would welcome the chance to work together again.\n\nThank you again for the trust and the opportunity.\n\nBest regards,\nJeffrey S. Almocera\nalmocerajeffreys@gmail.com | +63 975-683-4839'
    },
    'send-new-contract': {
      name: 'Send new contract',
      subject: 'New Contract for {{clientName}}: Jeffrey S. Almocera',
      body: 'Hi {{contact}},\n\nThank you for the opportunity to continue working together. Please find attached the latest contract for **{{role}}**.\n\nPlease review it at your convenience and let me know if you need any adjustments before we proceed.\n\nBest regards,\nJeffrey S. Almocera\nalmocerajeffreys@gmail.com | +63 975-683-4839'
    },
    'invoice': {
      name: 'Invoice',
      subject: 'Invoice for {{role}}: {{invoiceNumber}} / {{billingPeriod}}',
      body: 'Hi {{contact}},\n\nI hope this message finds you well. Please find attached the invoice for the **{{role}}** services provided.\n\nInvoice Number: {{invoiceNumber}}\nDate of Issue: {{issueDate}}\nBilling Period: {{billingPeriod}}\nDue Date: {{dueDate}}\n\nKindly review at your convenience, and let me know if you have any questions.\n\nThank you for the continued opportunity to work with you.\n\nBest regards,\nJeffrey S. Almocera\nalmocerajeffreys@gmail.com | +63 975-683-4839'
    },
    'updated-contract': {
      name: 'Updated contract',
      subject: 'Updated Contract Of Agreement',
      body: 'Dear {{contactPerson}},\n\nPlease find attached the updated Contract of Agreement for your review and records.\n\nShould you have any questions or require further clarification, please feel free to contact me.\n\nThank you.\n\nBest regards,\n**Jeffrey S. Almocera**\nalmocerajeffreys@gmail.com | +63 975-683-4839'
    }
  };

  let gmailAccessToken = null;
  let composeAttachment = null;
  let composeAttachmentFile = null;
  let composeClientId = null;
  let composeActivationClientId = null;
  let composeInvoiceDraft = null;
  let composeDocumentUpdateClientId = null;
  let composeContractEmailMode = false;
  let contractEmailSendPending = false;
  let composeRequiresConfirmation = false;
  let gmailTokenRequest = null;
  let gmailAuthorizationRecovery = null;
  let gmailReconnectRequired = false;
  let gmailFailureSignOutPending = false;
  let gmailSyncTriggerTimer = null;
  let sentHistoryAddressSignature = '';
  let sentHistoryPageToken = '';
  let sentHistoryQueue = [];
  let sentHistoryLoaded = false;
  let inboxHistoryLoaded = false;
  let inboxHistoryPageToken = '';
  let inboxHistoryQueue = [];
  const GMAIL_CONNECTED_KEY = 'jeff-va-gmail-connected-v1';
  const GMAIL_TOKEN_SESSION_KEY = 'jeff-va-gmail-token-session-v1';
  const GMAIL_RECONNECT_REQUIRED_KEY = 'jeff-va-gmail-reconnect-required-v1';
  const GMAIL_CREDENTIALS_KEY = 'jeff-va-gmail-credentials-v2:';
  let gmailCredentialGeneration = 0;

  function clearGmailSession(userId) {
    gmailCredentialGeneration++;
    clearInterval(gmailSyncTimer);
    clearTimeout(gmailSyncTriggerTimer);
    gmailSyncTimer = null;
    gmailSyncTriggerTimer = null;
    gmailAccessToken = null;
    gmailReconnectRequired = false;
    if (userId) localStorage.removeItem(`${GMAIL_CREDENTIALS_KEY}${userId}`);
    sessionStorage.removeItem(GMAIL_TOKEN_SESSION_KEY);
    sessionStorage.removeItem(GMAIL_CONNECTED_KEY);
    sessionStorage.removeItem(GMAIL_RECONNECT_REQUIRED_KEY);
  }

  function saveGmailCredentials(userId, token, refreshToken, expiresIn = 3600) {
    if (!userId || !token) return;
    const previous = readGmailCredentials(userId);
    const credentials = { token, refreshToken: refreshToken || previous?.refreshToken || '',
      expiresAt: Date.now() + Math.max(0, Number(expiresIn) || 3600) * 1000 };
    localStorage.setItem(`${GMAIL_CREDENTIALS_KEY}${userId}`, JSON.stringify(credentials));
    gmailAccessToken = token;
    gmailReconnectRequired = false;
    gmailFailureSignOutPending = false;
    sessionStorage.removeItem(GMAIL_RECONNECT_REQUIRED_KEY);
    sessionStorage.setItem(GMAIL_CONNECTED_KEY, '1');
  }

  function readGmailCredentials(userId = currentUser?.id) {
    if (!userId) return null;
    try { return JSON.parse(localStorage.getItem(`${GMAIL_CREDENTIALS_KEY}${userId}`) || 'null'); }
    catch { return null; }
  }

  function captureGoogleSession(session, freshLogin = false) {
    const saved = readGmailCredentials(session?.user?.id);
    if (session?.provider_token && (freshLogin || !saved)) {
      saveGmailCredentials(session.user.id, session.provider_token, session.provider_refresh_token,
        freshLogin ? 3600 : 1);
    } else if (saved) {
      gmailAccessToken = saved.token;
      gmailReconnectRequired = false;
    }
  }

  async function renewGmailAccess() {
    const userId = currentUser?.id;
    const generation = gmailCredentialGeneration;
    const saved = readGmailCredentials();
    if (!saved?.refreshToken) {
      const error = new Error('Connect Gmail once to enable automatic renewal. Saved emails remain available.');
      error.reconnect = true;
      throw error;
    }
    const { data: auth, error: authError } = await requireSupabase().auth.getSession();
    if (authError || !auth?.session?.access_token) throw new Error('Your dashboard session could not be renewed. Try again when online.');
    const response = await fetch('/api/gmail/refresh', {
      method: 'POST', headers: { authorization: `Bearer ${auth.session.access_token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken: saved.refreshToken }), signal: AbortSignal.timeout(15000)
    });
    const result = await response.json().catch(() => ({}));
    if (!userId || currentUser?.id !== userId || generation !== gmailCredentialGeneration) {
      throw new Error('The session ended while Gmail was reconnecting.');
    }
    if (!response.ok || !result.access_token) {
      const error = new Error(result.error || 'Automatic Gmail renewal is unavailable on this server.');
      error.reconnect = result.reconnect === true;
      throw error;
    }
    saveGmailCredentials(userId, result.access_token, saved.refreshToken, result.expires_in);
    return gmailAccessToken;
  }

  $('#emailComposeModal').addEventListener('close', () => {
    if (composeContractEmailMode) {
      composeContractEmailMode = false;
      contractEmailSendPending = false;
      composeAttachment = null;
      composeAttachmentFile = null;
      composeClientId = null;
      composeActivationClientId = null;
      composeInvoiceDraft = null;
      composeDocumentUpdateClientId = null;
      composeRequiresConfirmation = false;
      updateComposeAttachmentDisplay();
      return;
    }
    if (!composeDocumentUpdateClientId) return;
    composeDocumentUpdateClientId = null;
    toast('Contract saved. Email not sent yet.');
  });

  function renderDocumentTemplateOptions(selectedId = 'contract-signing') {
    const select = $('#documentTemplateSelect');
    if (!select) return;
    select.innerHTML = Object.entries(DOCUMENT_TEMPLATE_DEFINITIONS)
      .map(([templateId, template]) => `<option value="${escapeHtml(templateId)}">${escapeHtml(template.name)}</option>`)
      .join('');
    select.value = selectedId;
  }

  function escapeHtmlForEmail(value = '') {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function htmlEmailBodyFromText(value = '') {
    const plain = String(value || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
    const escaped = escapeHtmlForEmail(plain)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)/gi, '<a href="$2" style="color:#245c9c;text-decoration:underline;" rel="noopener noreferrer">$1</a>');

    const paragraphs = escaped
      .split(/\n\s*\n/)
      .filter(Boolean)
      .map(paragraph => {
        const lines = paragraph.split('\n');
        if (lines.every(line => /^-\s+/.test(line))) {
          return `<ul style="margin:0 0 18px;padding-left:22px;line-height:1.7;font-size:17px;color:#1f2a2d;">${lines.map(line => `<li style="margin-bottom:8px;">${line.replace(/^-\s+/, '')}</li>`).join('')}</ul>`;
        }
        return `<p style="margin:0 0 18px; line-height:1.7; font-size:17px; color:#1f2a2d;">${paragraph.replace(/\n/g, '<br>')}</p>`;
      })
      .join('');

    const content = paragraphs || '<p style="margin:0; line-height:1.7; font-size:17px; color:#1f2a2d;">&nbsp;</p>';
    return `
      <div style="background:#f3efe9; padding:32px 16px; font-family:Arial, Helvetica, sans-serif;">
        <div style="max-width:640px; margin:0 auto; background:#ffffff; border:1px solid #e6dfd7; border-radius:18px; box-shadow:0 8px 22px rgba(27,24,20,0.06); overflow:hidden;">
          <div style="padding:28px 32px 20px;">
            ${content}
          </div>
          <div style="background:rgb(26, 35, 64); padding:16px 24px; text-align:center; font-size:13px; color:#ffffff; letter-spacing:0.02em; border-top:1px solid rgba(255,255,255,0.15);">
            <div>Copyright © 2026 Jeffrey S. Almocera</div>
            <div style="margin-top:4px; font-weight:600;">jeffdigi.com</div>
          </div>
        </div>
      </div>
    `;
  }

  function buildRawEmailMessage({ to, subject, body, attachmentName = '', attachmentType = 'application/octet-stream', attachmentBase64 = '' }) {
    const safeRecipient = String(to || '').replace(/[\r\n]+/g, '');
    const safeSubject = String(subject || '').replace(/[\r\n]+/g, ' ');
    const safeAttachmentName = String(attachmentName || 'attachment')
      .replace(/[\r\n"\\]/g, '_')
      .replace(/[^\x20-\x7E]/g, '_')
      .slice(0, 180) || 'attachment';
    const safeAttachmentType = /^[a-z\d.+-]+\/[a-z\d.+-]+$/i.test(attachmentType)
      ? attachmentType
      : 'application/octet-stream';
    const mixedBoundary = `jeff-va-${uid()}`;
    const altBoundary = `jeff-va-alt-${uid()}`;
    const htmlBody = htmlEmailBodyFromText(body);
    if (!attachmentBase64) {
      return [
        `To: ${safeRecipient}`,
        `Subject: ${safeSubject}`,
        'MIME-Version: 1.0',
        `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
        '',
        `--${altBoundary}`,
        'Content-Type: text/plain; charset="UTF-8"',
        '',
        body,
        `--${altBoundary}`,
        'Content-Type: text/html; charset="UTF-8"',
        '',
        htmlBody,
        `--${altBoundary}--`
      ].join('\r\n');
    }

    return [
      `To: ${safeRecipient}`,
      `Subject: ${safeSubject}`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/mixed; boundary="${mixedBoundary}"`,
      '',
      `--${mixedBoundary}`,
      `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
      '',
      `--${altBoundary}`,
      'Content-Type: text/plain; charset="UTF-8"',
      '',
      body,
      `--${altBoundary}`,
      'Content-Type: text/html; charset="UTF-8"',
      '',
      htmlBody,
      `--${altBoundary}--`,
      `--${mixedBoundary}`,
      `Content-Type: ${safeAttachmentType}; name="${safeAttachmentName}"`,
      'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${safeAttachmentName}"`,
      '',
      attachmentBase64,
      `--${mixedBoundary}--`
    ].join('\r\n');
  }

  function documentTemplateExample(platform = 'Direct client') {
    const expiryDate = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    return {
      application: { clientName: 'Acme Studio', contact: 'Jordan Lee', role: 'Social Media Management Services', appliedDate: '2026-10-21', platform },
      details: { duration: '3 months', invoiceNumber: 'INV-2026-104', billingPeriod: 'September 2026', issueDate: '2026-09-24', dueDate: '2026-10-08',
        subscriptionName: 'ChatGPT Plus', subscriptionAccountLine: `Account: ${currentUser?.email || 'almocerajeffreys@gmail.com'}`,
        expiryTiming: 'in 3 days', expiryDate: new Intl.DateTimeFormat('en-PH', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${expiryDate}T12:00:00Z`)) }
    };
  }

  async function sendDocumentTemplateTestEmail(templateType = 'contract-signing', platform = 'Direct client') {
    const template = DOCUMENT_TEMPLATE_DEFINITIONS[templateType] || DOCUMENT_TEMPLATE_DEFINITIONS['contract-signing'];
    const example = documentTemplateExample(platform);
    const rendered = buildDocumentEmailTemplate(templateType, example.application, example.details);
    const recipient = String(currentUser?.email || 'almocerajeffreys@gmail.com').trim();
    const rawMessage = buildRawEmailMessage({
      to: recipient,
      subject: rendered.subject,
      body: rendered.body
    });

    try {
      await sendGmailRaw(rawMessage);
      showEmailActionResult({ title: 'Test email sent successfully', message: `The template test was sent to ${recipient}.` });
    } catch (error) {
      console.error('Template test failed:', error);
      showEmailActionResult({ title: 'Test email could not be sent', message: `Could not send the ${template.name} test email. Check Gmail access.`, status: 'error' });
    }
  }

  function getDocumentTemplateCatalog() {
    return Object.entries(DOCUMENT_TEMPLATE_DEFINITIONS).map(([templateId, template]) => ({ id: templateId, ...template }));
  }

  function buildDocumentEmailTemplate(templateType, application = {}, additional = {}) {
    const sender = typeof currentUser === 'undefined' ? null : currentUser;
    const senderEmail = String(sender?.email || '').trim();
    const senderName = String(sender?.user_metadata?.full_name || sender?.user_metadata?.name || senderEmail || 'Your name').replace(/[\r\n]+/g, ' ').trim().slice(0, 200);
    const template = DOCUMENT_TEMPLATE_DEFINITIONS[templateType] || DOCUMENT_TEMPLATE_DEFINITIONS['contract-signing'];
    const clientName = application.clientName || 'Client';
    const contactName = application.contact || clientName;
    const contactPerson = application.contact || 'Client';
    const roleName = String(additional.role || application.role || '').trim() || (templateType === 'follow-up' ? 'position' : 'your project');
    const platform = String(application.platform || '').trim();
    const applied = new Date(String(application.appliedDate || '').slice(0, 10) + 'T12:00:00');
    const applicationDate = Number.isFinite(applied.getTime()) ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(applied) : 'an earlier date';
    const duration = additional.duration || contractDuration(application) || 'the project period';
    const invoiceNumber = additional.invoiceNumber || 'INV-000';
    const billingPeriod = additional.billingPeriod || 'this period';
    const issueDate = additional.issueDate || new Date().toISOString().slice(0, 10);
    const dueDate = additional.dueDate || new Date().toISOString().slice(0, 10);
    const subscriptionName = additional.subscriptionName || 'ChatGPT Plus';
    const subscriptionAccountLine = additional.subscriptionAccountLine ?? `Account: ${senderEmail || 'almocerajeffreys@gmail.com'}`;
    const expiryTiming = additional.expiryTiming || 'in 3 days';
    const expiryDate = additional.expiryDate || new Intl.DateTimeFormat('en-PH', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(Date.now() + 3 * 86400000));
    const subject = (additional.subject || template.subject)
      .replace(/{{senderName}}/g, () => senderName)
      .replace(/{{senderEmail}}/g, () => senderEmail)
      .replace(/{{clientName}}/g, clientName)
      .replace(/{{contact}}/g, contactName)
      .replace(/{{contactPerson}}/g, contactPerson)
      .replace(/{{role}}/g, () => roleName)
      .replace(/{{platform}}/g, () => platform)
      .replace(/{{platformSuffix}}/g, () => platform ? ' — ' + platform : '')
      .replace(/{{applicationPlatform}}/g, () => platform ? (platform.toLowerCase() === 'direct client' ? ' using the email address provided in the job description' : ' through ' + platform) : '')
      .replace(/{{applicationDate}}/g, () => applicationDate)
      .replace(/{{duration}}/g, duration)
      .replace(/{{invoiceNumber}}/g, invoiceNumber)
      .replace(/{{billingPeriod}}/g, billingPeriod)
      .replace(/{{issueDate}}/g, issueDate)
      .replace(/{{dueDate}}/g, dueDate);
    const fullSubject = subject
      .replace(/{{subscriptionName}}/g, () => subscriptionName)
      .replace(/{{subscriptionAccountLine}}/g, () => subscriptionAccountLine)
      .replace(/{{expiryTiming}}/g, () => expiryTiming)
      .replace(/{{expiryDate}}/g, () => expiryDate);
    const body = (additional.body || template.body)
      .replace(/{{senderName}}/g, () => senderName)
      .replace(/{{senderEmail}}/g, () => senderEmail)
      .replace(/{{clientName}}/g, clientName)
      .replace(/{{contact}}/g, contactName)
      .replace(/{{contactPerson}}/g, contactPerson)
      .replace(/{{role}}/g, () => roleName)
      .replace(/{{platform}}/g, () => platform)
      .replace(/{{platformSuffix}}/g, () => platform ? ' — ' + platform : '')
      .replace(/{{applicationPlatform}}/g, () => platform ? (platform.toLowerCase() === 'direct client' ? ' using the email address provided in the job description' : ' through ' + platform) : '')
      .replace(/{{applicationDate}}/g, () => applicationDate)
      .replace(/{{duration}}/g, duration)
      .replace(/{{invoiceNumber}}/g, invoiceNumber)
      .replace(/{{billingPeriod}}/g, billingPeriod)
      .replace(/{{issueDate}}/g, issueDate)
      .replace(/{{dueDate}}/g, dueDate)
      .replace(/{{subscriptionName}}/g, () => subscriptionName)
      .replace(/{{subscriptionAccountLine}}/g, () => subscriptionAccountLine)
      .replace(/{{expiryTiming}}/g, () => expiryTiming)
      .replace(/{{expiryDate}}/g, () => expiryDate);
    return { subject: fullSubject, body };
  }

  function renderEmailTemplateOptions(selectedId = '') {
    const select = $('#emailTemplateSelect');
    const deleteButton = $('#deleteEmailTemplateButton');
    if (!select || !deleteButton) return;
    select.innerHTML = '<option value="">Start from scratch</option>' + (data.emailTemplates || []).map(template => `<option value="${escapeHtml(template.id)}">${escapeHtml(template.name)}</option>`).join('');
    select.value = selectedId;
    deleteButton.hidden = !selectedId;
  }

  function updateComposeAttachmentDisplay() {
    const fileName = composeAttachmentFile?.name || composeAttachment?.name || '';
    const label = $('#composeAttachmentName');
    const removeButton = $('#removeComposeAttachmentButton');
    if (label) label.textContent = fileName ? `Attachment: ${fileName}` : '';
    if(label)label.title=fileName;
    if(label?.dataset)label.dataset.fileType=(fileName.match(/\.([a-z0-9]{1,5})$/i)?.[1] || 'file').toUpperCase();
    if (removeButton) removeButton.hidden = !fileName;
  }

  function setEmailComposeStatus(message, type = 'info') {
    const form=$('#emailComposeForm');if(form?.dataset)form.dataset.invoiceCompose=composeInvoiceDraft?'true':'false';
    if($('#emailComposeTitle'))$('#emailComposeTitle').textContent=composeInvoiceDraft?'Invoice email':'Write an email';
    const status = $('#emailComposeStatus');
    if (!status) return;
    const classType = type === 'error' ? 'alert' : type;
    status.textContent = message;
    status.className = `compose-status status-${classType}`;
  }

  function openEmailComposer(emailId) {
    const emailItem = data.emails.find(item => item.id === emailId);
    if (!emailItem) return;
    const matches = matchApplicationsForEmail(emailItem);
    const matchedClient = matches[0];
    const recipient = isEmailAddress(matchedClient?.email) ? matchedClient.email : extractEmailAddress(emailItem.from);
    composeClientId = null;
    composeActivationClientId = null;
    composeAttachment = null;
    composeAttachmentFile = null;
    composeInvoiceDraft = null;
    composeDocumentUpdateClientId = null;
    composeContractEmailMode = false;
    composeRequiresConfirmation = false;
    $('#composeAttachmentInput').value = '';
    $('#composeTo').value = recipient;
    $('#composeSubject').value = emailItem.subject?.toLowerCase().startsWith('re:') ? emailItem.subject : `Re: ${emailItem.subject || ''}`.trim();
    $('#composeBody').value = '';
    $('#emailTemplateName').value = '';
    setEmailComposeStatus(gmailAccessToken ? 'Ready to send through Gmail.' : 'Gmail will connect automatically when you send.');
    updateComposeAttachmentDisplay();
    renderEmailTemplateOptions();
    $('#emailComposeModal').showModal();
    $('#composeBody').focus();
  }

  function openClientEmailComposer(application) {
    if (!application?.email) {
      toast('Add a client email before sending a message.');
      return;
    }
    $('#composeTo').value = application.email;
    composeClientId = application.id;
    composeActivationClientId = application.activePendingEmail ? application.id : null;
    composeAttachmentFile = null;
    composeInvoiceDraft = null;
    composeDocumentUpdateClientId = null;
    composeContractEmailMode = false;
    composeRequiresConfirmation = false;
    $('#composeAttachmentInput').value = '';
    const document = application.documents?.[application.documents.length - 1];
    composeAttachment = document || null;
    const template = buildDocumentEmailTemplate('contract-signing', application);
    $('#composeSubject').value = template.subject;
    $('#composeBody').value = template.body;
    $('#emailTemplateName').value = '';
    setEmailComposeStatus(gmailAccessToken
      ? `Review the details, then send through Gmail. Attachment: ${document?.name || 'none'}`
      : 'Gmail will connect automatically when you send.');
    updateComposeAttachmentDisplay();
    renderEmailTemplateOptions();
    $('#emailComposeModal').showModal();
    $('#composeBody').focus();
  }

  function openPlainClientEmailComposer(application, preferDrawer = false, sidePanel = false) {
    if (!application?.email) {
      toast('Add a client email before sending a message.');
      return;
    }
    $('#emailComposeForm').classList.remove('onboarding-email-compose');
    $('#composeExtraOptions').open = true;
    composeClientId = application.id;
    composeActivationClientId = null;
    composeAttachment = null;
    composeAttachmentFile = null;
    composeInvoiceDraft = null;
    composeDocumentUpdateClientId = null;
    composeContractEmailMode = false;
    composeRequiresConfirmation = false;
    $('#composeAttachmentInput').value = '';
    $('#composeTo').value = application.email;
    $('#composeSubject').value = '';
    $('#composeBody').value = '';
    $('#emailTemplateName').value = '';
    setEmailComposeStatus(gmailAccessToken
      ? 'Ready to send through Gmail.'
      : 'Gmail will connect automatically when you send.');
    updateComposeAttachmentDisplay();
    renderEmailTemplateOptions();
    $('#emailComposeModal').classList.toggle('email-compose-side-panel', sidePanel);
    if (preferDrawer || isActiveClientDrawerOpen()) {
      showActiveClientDrawerView('email');
      markActiveClientDrawerFormClean('email');
    } else {
      $('#emailComposeModal').showModal();
    }
    $('#composeSubject').focus();
  }

  function openProceedEmailComposer(application) {
    if (!application?.email) {
      toast('Add a client email before sending a message.');
      return;
    }
    if (!String(application.role || '').trim()) {
      toast('Add a role or service before sending the proceed email.');
      return;
    }
    composeClientId = application.id;
    composeActivationClientId = null;
    composeAttachment = null;
    composeAttachmentFile = null;
    composeInvoiceDraft = null;
    composeDocumentUpdateClientId = null;
    composeContractEmailMode = false;
    composeRequiresConfirmation = true;
    $('#composeAttachmentInput').value = '';
    const template = buildDocumentEmailTemplate('proceed-application', application);
    $('#composeTo').value = application.email;
    $('#composeSubject').value = template.subject;
    $('#composeBody').value = template.body;
    $('#emailTemplateName').value = '';
    setEmailComposeStatus(gmailAccessToken
      ? 'Review the application email before sending through Gmail. You can attach a resume or CV if needed.'
      : 'Review the application email. Gmail will connect when you send. You can attach a resume or CV if needed.');
    updateComposeAttachmentDisplay();
    renderEmailTemplateOptions();
    $('#emailComposeModal').showModal();
    $('#composeBody').focus();
  }

  function openInvoiceComposer(application, file, invoice, preferDrawer=false) {
    composeClientId = null;
    composeActivationClientId = null;
    composeDocumentUpdateClientId = null;
    composeContractEmailMode = false;
    composeRequiresConfirmation = false;
    composeAttachment = null;
    composeAttachmentFile = file;
    $('#composeAttachmentInput').value = '';
    composeInvoiceDraft = { ...invoice, clientId: application.id, fileName: file.name };
    updateComposeAttachmentDisplay();
    const template = buildDocumentEmailTemplate('invoice', application, {
      invoiceNumber: invoice.invoiceNumber,
      billingPeriod: invoice.billingPeriod,
      issueDate: invoice.issueDate,
      dueDate: invoice.dueDate,
      role: invoice.service || application.role || 'services'
    });
    $('#composeTo').value = application.email;
    $('#composeSubject').value = template.subject;
    $('#composeBody').value = template.body;
    $('#emailTemplateName').value = '';
    setEmailComposeStatus(`Review the invoice email, then send through Gmail. Attachment: ${file.name}`);
    renderEmailTemplateOptions();
    if(preferDrawer && typeof isActiveClientDrawerOpen==='function' && isActiveClientDrawerOpen()){
      showActiveClientDrawerView('email');markActiveClientDrawerFormClean('email');
    }else $('#emailComposeModal').showModal();
    $('#composeBody').focus();
  }

  function openUpdatedDocumentEmailComposer(application, documentId = null) {
    const document = application?.documents?.find(item => item.id === documentId) || application?.documents?.[application.documents.length - 1];
    if (!application || !document) return;
    composeClientId = null;
    composeActivationClientId = null;
    composeInvoiceDraft = null;
    composeDocumentUpdateClientId = application.id;
    composeContractEmailMode = false;
    composeAttachment = document;
    composeAttachmentFile = null;
    composeRequiresConfirmation = false;
    $('#composeAttachmentInput').value = '';
    const template = buildDocumentEmailTemplate('updated-contract', application);
    $('#composeTo').value = application.email || '';
    $('#composeSubject').value = template.subject;
    $('#composeBody').value = template.body;
    $('#emailTemplateName').value = '';
    const status = `Review the updated document email, then send through Gmail. Attachment: ${document.name}`;
    setEmailComposeStatus(gmailAccessToken ? status : `${status} Gmail will connect automatically when you send.`);
    updateComposeAttachmentDisplay();
    renderEmailTemplateOptions();
    $('#emailComposeModal').showModal();
    $('#composeBody').focus();
  }

  function openContractEmailComposer(application, file) {
    if (!application?.email || !file) return;
    composeClientId = null;
    composeActivationClientId = null;
    composeInvoiceDraft = null;
    composeDocumentUpdateClientId = application.id;
    composeAttachment = null;
    composeAttachmentFile = file;
    composeContractEmailMode = true;
    composeRequiresConfirmation = false;
    $('#composeAttachmentInput').value = '';
    const template = buildDocumentEmailTemplate('updated-contract', application);
    $('#composeTo').value = application.email;
    $('#composeSubject').value = template.subject;
    $('#composeBody').value = template.body;
    $('#emailTemplateName').value = '';
    const status = `Review the updated document email, then send through Gmail. Attachment: ${file.name}`;
    setEmailComposeStatus(gmailAccessToken ? status : `${status} Gmail will connect automatically when you send.`);
    updateComposeAttachmentDisplay();
    renderEmailTemplateOptions();
    $('#emailComposeModal').showModal();
    $('#composeBody').focus();
  }

  function openEmailDetail(emailId) {
    const emailItem = data.emails.find(item => item.id === emailId);
    if (!emailItem) return;
    if ($('#applicationEmailsModal').open) $('#applicationEmailsModal').close();
    if ($('#clientModal').open) $('#clientModal').close();
    const isSent = isSentEmail(emailItem);
    const replyAddress = extractEmailAddress(emailItem.from);
    const canReply = !isSent && isEmailAddress(replyAddress) && !/^no[._-]?reply@/i.test(replyAddress);
    $('#emailDetailTitle').textContent = emailItem.subject || '(No subject)';
    $('#emailDetailFrom').textContent = isSent ? 'You' : (emailItem.from || 'Unknown sender');
    $('#emailDetailTo').textContent = emailItem.to || 'Not available';
    $('#emailDetailDateLabel').textContent = isSent ? 'Sent' : 'Received';
    $('#emailDetailDate').textContent = [emailDate(emailItem.date), emailTime(emailItem.date)].filter(Boolean).join(' · ');
    const body = $('#emailDetailBody');
    const message = emailContentText(emailItem.body).replace(/\r\n?/g, '\n').replace(/\n(?:[\t ]*\n){2,}/g, '\n\n').trim();
    body.textContent = `${message || 'No message text is saved.'}${emailItem.attachmentName ? `\n\nAttachment: ${emailItem.attachmentName}` : ''}`;
    body.scrollTop = 0;
    const applicationAnalysis = isSent ? null : emailItem.applicationAiAnalysis;
    const analysis = isSent ? null : applicationAnalysis || emailItem.taskAiAnalysis;
    const assessmentMatches = !isSent && !analysis && typeof applicationAiSkipReason === 'function'
      ? matchApplicationsForEmail(emailItem) : null;
    const pendingApplication = assessmentMatches?.find(app => APPLICATION_AI_PENDING_STATUSES.includes(app.status));
    const pendingAssessment = pendingApplication
      ? `AI application check: ${applicationAiSkipReason(emailItem, pendingApplication, data.emails)
        || (emailAiRetryState()?.until > Date.now() ? emailAiRetryState().message : 'Matched and waiting for AI analysis during Gmail sync.')}`
      : assessmentMatches?.length === 0 ? 'AI check: no saved application or active client is matched to this email.' : '';
    const outcomeApplication = applicationAnalysis && data.applications.find(app => app.id === applicationAnalysis.applicationId
      || app.emailClosure?.emailRecordId === emailItem.id);
    const outcomeSaved = outcomeApplication?.status === 'Not selected'
      && outcomeApplication.emailClosure?.emailId === (emailItem.gmailId || emailItem.id);
    const outcomeBlockedReason = outcomeApplication && !outcomeSaved && typeof applicationAiSkipReason === 'function'
      ? applicationAiSkipReason(emailItem, outcomeApplication, data.emails)
        || (outcomeApplication.emailClosure?.emailId === (emailItem.gmailId || emailItem.id) ? 'Your later manual stage change is retained.' : '') : '';
    const analysisStatus = $('#emailDetailAiStatus');
    analysisStatus.hidden = !analysis && !pendingAssessment;
    analysisStatus.textContent = applicationAnalysis
      ? `AI application assessment: ${applicationAnalysis.outcome === 'uncertain' ? 'Outcome unclear; status unchanged' : applicationAnalysis.rejectApplication
        ? outcomeSaved ? 'Automatically marked Rejected' : outcomeBlockedReason ? `Closure confirmed; status unchanged: ${outcomeBlockedReason}` : 'Closure confirmed; automatic status update pending'
        : 'No rejection confirmed'} — ${applicationAnalysis.reason}${applicationAnalysis.evidence ? ` · From the email: “${applicationAnalysis.evidence}”` : ''}`
      : analysis ? `AI: ${analysis.purpose === 'work_task' && analysis.createTask ? 'Job-related work request' : analysis.purpose === 'uncertain' ? 'Needs your review' : analysis.purpose} — ${analysis.reason}` : pendingAssessment;
    const composeButton = $('#emailDetailComposeButton');
    composeButton.hidden = !canReply;
    composeButton.dataset.composeEmail = emailItem.id;
    $('#emailDetailModal').showModal();
    markInboxEmailOpened(emailItem);
  }

  function applyEmailTemplate(templateId) {
    const template = (data.emailTemplates || []).find(item => item.id === templateId);
    $('#deleteEmailTemplateButton').hidden = !template;
    if (!template) return;
    $('#composeSubject').value = template.subject;
    $('#composeBody').value = template.body;
  }

  function saveEmailTemplate() {
    const name = $('#emailTemplateName').value.trim();
    const subject = $('#composeSubject').value.trim();
    const body = $('#composeBody').value.trim();
    if (!name || !subject || !body) {
      setEmailComposeStatus('Add a template name, subject, and message first.', 'error');
      return;
    }
    data.emailTemplates = data.emailTemplates || [];
    const existing = data.emailTemplates.find(template => template.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      existing.subject = subject;
      existing.body = body;
      renderEmailTemplateOptions(existing.id);
    } else {
      const template = { id: uid(), name, subject, body };
      data.emailTemplates.push(template);
      renderEmailTemplateOptions(template.id);
    }
    persist();
    $('#emailTemplateName').value = '';
    setEmailComposeStatus('Template saved.', 'success');
  }

  async function deleteEmailTemplate() {
    const templateId = $('#emailTemplateSelect').value;
    if (!templateId || !(await appConfirm('Delete this email template?', { title: 'Delete email template', confirmLabel: 'Delete', danger: true }))) return;
    data.emailTemplates = (data.emailTemplates || []).filter(template => template.id !== templateId);
    persist();
    renderEmailTemplateOptions();
    setEmailComposeStatus('Template deleted.', 'success');
  }

  function encodeBase64Url(value) {
    return encodeBase64UrlBytes(new TextEncoder().encode(value));
  }

  function encodeBase64UrlBytes(bytes) {
    let binary = '';
    bytes.forEach(byte => { binary += String.fromCharCode(byte); });
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function encodeBase64(bytes) {
    let binary = '';
    const chunkSize = 0x8000;
    for (let index = 0; index < bytes.length; index += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
    }
    return btoa(binary);
  }

  function wrapBase64(value) {
    return value.match(/.{1,76}/g)?.join('\r\n') || '';
  }

  function decodeGmailBody(value) {
    if (!value) return '';
    const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }

  function emailContentText(value = '') {
    if (!value) return '';
    if (!/<[a-z][\s\S]*>/i.test(value)) return value.trim();
    const parsed = new DOMParser().parseFromString(value, 'text/html');
    parsed.querySelectorAll('script, style, noscript, template, comment').forEach(node => node.remove());
    parsed.querySelectorAll('br').forEach(node => node.replaceWith('\n'));
    parsed.querySelectorAll('p, div, li, tr, h1, h2, h3, h4, h5, h6').forEach(node => {
      node.before('\n');
      node.after('\n');
    });
    return (parsed.body?.textContent || '')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n[ \t]+/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function collectGmailMessageBodies(payload, bodies) {
    if (!payload) return;
    if (payload.body?.data) {
      const content = emailContentText(decodeGmailBody(payload.body.data));
      if (content) {
        if (payload.mimeType === 'text/html') bodies.html.push(content);
        else if (!payload.mimeType || payload.mimeType.startsWith('text/')) bodies.plain.push(content);
      }
    }
    for (const part of payload.parts || []) collectGmailMessageBodies(part, bodies);
  }

  function gmailMessageBody(payload) {
    const bodies = { plain: [], html: [] };
    collectGmailMessageBodies(payload, bodies);
    const plainBody = bodies.plain.join('\n\n').trim();
    const htmlBody = bodies.html.join('\n\n').trim();
    return plainBody || htmlBody;
  }

  function requestGmailAccessToken(prompt = '') {
    if (!window.google?.accounts?.oauth2 || !gmailConfigured()) return Promise.reject(new Error('Gmail is not configured.'));
    if (gmailTokenRequest) return gmailTokenRequest;
    const userId = currentUser?.id;
    const generation = gmailCredentialGeneration;
    gmailTokenRequest = new Promise((resolve, reject) => {
      const tokenClient = google.accounts.oauth2.initTokenClient({
        client_id: window.GMAIL_CLIENT_ID,
        scope: GMAIL_SCOPE,
        callback: response => {
          if (!userId || currentUser?.id !== userId || generation !== gmailCredentialGeneration) {
            reject(new Error('The session ended while Gmail was connecting.'));
            return;
          }
          if (response.error || !response.access_token) {
            reject(new Error(response.error_description || response.error || 'Gmail authorization was not completed.'));
            return;
          }
          gmailAccessToken = response.access_token;
          saveGmailCredentials(userId, response.access_token, '', response.expires_in);
          sessionStorage.setItem(GMAIL_CONNECTED_KEY, '1');
          sessionStorage.removeItem(GMAIL_RECONNECT_REQUIRED_KEY);
          gmailReconnectRequired = false;
          gmailFailureSignOutPending = false;
          updateGmailConnectionUI(true);
          updateLoginGoogleUI(true, 'Google account connected for this browser session.');
          resolve(response.access_token);
        },
        error_callback: error => reject(new Error(error.message || 'Google authorization was closed or blocked.'))
      });
      tokenClient.requestAccessToken({ prompt });
    }).finally(() => { gmailTokenRequest = null; });
    return gmailTokenRequest;
  }

  async function ensureGmailAccessToken() {
    const saved = readGmailCredentials();
    if (gmailAccessToken && !gmailReconnectRequired && (!saved || saved.expiresAt > Date.now() + 60000)) return gmailAccessToken;
    if (saved?.refreshToken) return refreshGmailAuthorization();
    try {
      return await requestGmailAccessToken('');
    } catch {
      return requestGmailAccessToken('consent');
    }
  }

  async function requestFollowUpReservation(item, scheduledDate, action, receipt = {}) {
    const userId = currentUser?.id;
    if (!userId) throw new Error('Sign in before sending follow-ups.');
    const auth = requireSupabase().auth;
    let current = await auth.getSession();
    let session = current.data?.session;
    if (current.error || !session?.access_token || session.expires_at <= Date.now() / 1000 + 60) {
      current = await auth.refreshSession();
      session = current.data?.session;
    }
    if (current.error || !session?.access_token || currentUser?.id !== userId || (session.user?.id && session.user.id !== userId)) {
      throw new Error('Could not verify your session. No new follow-up was sent.');
    }
    const response = await fetch('/api/follow-up/delivery', {
      method: 'POST', headers: { authorization: `Bearer ${session.access_token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ applicationId: item.id, scheduledDate, action, ...receipt }), signal: AbortSignal.timeout(15000)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'Send protection is unavailable. Automatic sending is paused.');
    return result;
  }

  async function findGmailSentFollowUp(item, scheduledDate, subject) {
    // Search from the earliest possible local midnight, then verify each
    // result against the client's actual local date below.
    const after = Math.floor(new Date(`${scheduledDate}T00:00:00+14:00`).getTime() / 1000) - 1;
    const recipient = extractEmailAddress(item.email);
    const root = 'https://gmail.googleapis.com/gmail/v1/users/me/messages';
    const q = `in:sent to:${recipient} after:${after} {subject:follow "I wanted to follow up on my application"}`;
    const subjects = [subject, ...(String(item.role || '').trim() ? [item.role.trim(), 'Application for ' + item.role.trim()] : []), ...(item.clientName ? ['Follow-up: ' + item.clientName.trim()] : [])].map(value => value.toLowerCase());
    const list = await fetchGmailJson(`${root}?${new URLSearchParams({ q, maxResults: '100' })}`);
    for (const message of list.messages || []) {
      const email = await fetchGmailJson(`${root}/${encodeURIComponent(message.id)}?format=metadata&metadataHeaders=To&metadataHeaders=Subject`);
      const header = name => email.payload?.headers?.find(value => value.name.toLowerCase() === name)?.value || '';
      const sentAt = Number(email.internalDate);
      let matches = subjects.includes(header('subject').trim().toLowerCase());
      if (matches && !/^follow(?:ing)?[\s-]*up\b/i.test(header('subject'))) {
        const full = await fetchGmailJson(`${root}/${encodeURIComponent(message.id)}?format=full`);
        matches = /I wanted to follow up on my application/i.test(gmailMessageBody(full.payload));
      }
      if (extractEmailAddress(header('to')) === recipient && matches
        && Number.isFinite(sentAt) && sentAt >= after * 1000
        && followUpLocalDate(item, new Date(sentAt)) >= scheduledDate
        && sentAt >= (Date.parse(item.appliedDate || '') || 0)) {
        return { sentAt: new Date(sentAt).toISOString(), gmailId: email.id, recovered: true };
      }
    }
    if (list.nextPageToken) throw new Error('Sent history needs review. Automatic sending is paused to avoid duplicates.');
    return null;
  }

  async function sendAutomaticFollowUpOnce(item, scheduledDate, subject, body, { manual = false, rawMessage = null } = {}) {
    if (!followUpTimeZone(item)) throw new Error('Set the client country or timezone before sending a follow-up.');
    if (!isFollowUpSendTime(item, scheduledDate)) throw new Error('Follow-ups send Monday–Friday, 8:00 AM–5:00 PM in the client timezone. This follow-up remains scheduled for the next sending window.');
    const userId = currentUser?.id;
    await ensureGmailAccessToken();
    // Read Gmail directly before claiming; do not depend on an old tab's cache.
    const existing = await findGmailSentFollowUp(item, scheduledDate, subject);
    if (currentUser?.id !== userId) throw new Error('Account changed. No follow-up was sent.');
    const preparedMessage = rawMessage || buildRawEmailMessage({ to: item.email, subject, body });
    const claim = await requestFollowUpReservation(item, scheduledDate, 'claim', manual ? { manual: true } : {});
    if (claim.status === 'sent') return claim;
    if (existing) {
      // Keep Gmail recovery in the shared ledger as well as this tab's state.
      // A pending claim stays locked if its token belongs to another sender.
      if (claim.status === 'claimed' && claim.claimToken) {
        await requestFollowUpReservation(item, scheduledDate, 'complete', { claimToken: claim.claimToken, sentAt: existing.sentAt, gmailId: existing.gmailId }).catch(error => {
          console.error('Recovered follow-up; shared receipt save pending:', error);
        });
      }
      return existing;
    }
    if (claim.status !== 'claimed' || !claim.claimToken) {
      const error = new Error(claim.error || 'The app is checking whether this follow-up was already sent.');
      error.followUpDeliveryState = claim.startedAt && Date.now() - Date.parse(claim.startedAt) < 120000 ? 'sending' : 'uncertain';
      throw error;
    }
    if (currentUser?.id !== userId) throw new Error('Account changed. Automatic sending was paused.');
    let gmail;
    try {
      if (!isFollowUpSendTime(item, scheduledDate)) throw Object.assign(new Error('Sending is paused until the next client-local sending window.'), { gmailNotSent: true });
      gmail = await sendGmailRaw(preparedMessage, { timeoutMs: 15000 });
    }
    catch (error) {
      if ((error.gmailRejected || error.gmailNotSent) && currentUser?.id === userId) {
        await requestFollowUpReservation(item, scheduledDate, 'release', { claimToken: claim.claimToken }).catch(() => {});
      }
      const failure = new Error(error.gmailRejected || error.gmailNotSent
        ? (error.gmailRejected ? 'Gmail rejected the follow-up; it will retry automatically. ' : 'The follow-up was not sent and will retry automatically. ') + error.message
        : 'Delivery is uncertain. The app will check Gmail Sent before allowing another send.');
      failure.followUpDeliveryState = error.gmailRejected || error.gmailNotSent ? 'retry' : 'uncertain';
      throw failure;
    }
    const delivery = { sentAt: new Date().toISOString(), gmailId: gmail?.id || '' };
    if (currentUser?.id !== userId) throw new Error('Account changed. Check Gmail Sent to confirm delivery.');
    // A failed receipt save leaves the durable reservation locked, never open
    // for another send. Gmail history can recover this delivery on the next run.
    await requestFollowUpReservation(item, scheduledDate, 'complete', { claimToken: claim.claimToken, ...delivery }).catch(error => {
      console.error('Follow-up sent; shared receipt save pending:', error);
    });
    return delivery;
  }

  async function sendGmailRaw(rawMessage, { timeoutMs = 0 } = {}) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try { await ensureGmailAccessToken(); } catch (error) { error.gmailNotSent = true; throw error; }
      const response = await fetch(GMAIL_SEND_ENDPOINT, {
        method: 'POST',
        ...(timeoutMs ? { signal: AbortSignal.timeout(timeoutMs) } : {}),
        headers: { Authorization: `Bearer ${gmailAccessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw: encodeBase64Url(rawMessage) })
      });
      if (response.ok) return response.json();
      if (response.status === 401 && attempt === 0) {
        try { await refreshGmailAuthorization(); } catch (error) { error.gmailNotSent = true; throw error; }
        continue;
      }
      if (response.status === 401) handleGmailAuthorizationFailure();
      const errorData = await response.json().catch(() => ({}));
      const error = new Error(errorData.error?.message || `Gmail returned ${response.status}`);
      error.gmailRejected = [400, 401, 403, 404, 429].includes(response.status);
      throw error;
    }
    throw new Error('Gmail could not send the message.');
  }

  let composeEmailSendPending = false;
  async function sendComposedEmail() {
    if (composeEmailSendPending) return;
    composeEmailSendPending = true;
    try { return await runComposedEmail(); }
    finally { composeEmailSendPending = false; }
  }

  async function runComposedEmail() {
    const to = $('#composeTo').value.trim();
    const subject = $('#composeSubject').value.trim().replace(/[\r\n]+/g, ' ');
    const body = $('#composeBody').value.trim();
    const followUpApplication = (/^follow(?:ing)?[\s-]*up\b/i.test(subject) || /I wanted to follow up on my application/i.test(body))
      ? data.applications.find(item => item.id === composeClientId && extractEmailAddress(item.email) === extractEmailAddress(to))
      : null;
    const followUpSchedule = followUpApplication?.followUpDate || today();
    const contractEmailMode = composeContractEmailMode;
    const contractEmailApplication = contractEmailMode
      ? data.applications.find(item => item.id === composeDocumentUpdateClientId)
      : null;
    const contractEmailFile = contractEmailMode ? composeAttachmentFile : null;
    const attachment = composeAttachment;
    const attachmentFile = composeAttachmentFile;
    const composedInvoice = composeInvoiceDraft ? {...composeInvoiceDraft} : null;
    if(composedInvoice){
      if(!attachment && !attachmentFile){setEmailComposeStatus('Attach the invoice file before sending.','error');return;}
      if(invoiceAlreadySent(composedInvoice.clientId,composedInvoice.invoiceNumber)){
        setEmailComposeStatus('This invoice was already sent. Review invoice history before sending again.','error');return;
      }
      if(composedInvoice.sourceDraftId){
        const saved=(data.invoices || []).find(item=>item.id===composedInvoice.sourceDraftId);
        if(!saved || saved.autoDelivery || saved.draftStatus==='sent' || saved.updatedAt!==composedInvoice.sourceDraftUpdatedAt){setEmailComposeStatus('This invoice changed. Reopen its preview and prepare the email again.','error');return;}
        if(!attachmentFile || attachmentFile.name!==composedInvoice.fileName || (attachmentFile.type || documentContentType(attachmentFile))!==(composedInvoice.sourceAttachmentType || 'application/pdf')){setEmailComposeStatus('The invoice file must be attached. Reopen the invoice to prepare the email again.','error');return;}
      }
    }
    if (!to || !subject || !body || !isEmailAddress(to)) {
      setEmailComposeStatus('Enter a valid recipient, subject, and message.', 'error');
      return;
    }
    if (contractEmailMode && !contractEmailFile) {
      setEmailComposeStatus('Attach the contract file before sending.', 'error');
      return;
    }
    if (composeDocumentUpdateClientId) {
      if (contractEmailMode && contractEmailSendPending) return;
      if (contractEmailMode) contractEmailSendPending = true;
      const confirmation = contractEmailMode
        ? await appConfirm(`Send this contract to ${to}?`, { title: 'Send contract', confirmLabel: 'Send' })
        : await appConfirm('Send the updated document to this client now?', { title: 'Send updated document', confirmLabel: 'Send' });
      if (!confirmation) {
        contractEmailSendPending = false;
        return;
      }
    }
    if (composeRequiresConfirmation && !(await appConfirm(`Send this application email to ${to}?`, { title: 'Confirm email', confirmLabel: 'Send' }))) return;
    const sendButton = $('#sendEmailButton');
    setButtonLoading(sendButton, true);
    setEmailComposeStatus('Sending through Gmail...');
    let gmailAccepted = false;
    try {
      let rawMessage;
      if (attachment || attachmentFile) {
        const attachmentBlob = attachmentFile || await getDocumentBlob(attachment.storagePath || attachment.id);
        const attachmentBytes = new Uint8Array(await attachmentBlob.arrayBuffer());
        const attachmentName = attachment?.name || attachmentFile?.name || 'attachment';
        const attachmentType = attachment?.type || attachmentBlob.type || 'application/octet-stream';
        const attachmentBase64 = wrapBase64(encodeBase64(attachmentBytes));
        rawMessage = buildRawEmailMessage({
          to,
          subject,
          body,
          attachmentName,
          attachmentType,
          attachmentBase64
        });
      } else {
        rawMessage = buildRawEmailMessage({ to, subject, body });
      }
      const followUpDelivery = followUpApplication
        ? await sendAutomaticFollowUpOnce(followUpApplication, followUpSchedule, subject, body, { manual: true, rawMessage })
        : null;
      const gmailMessage = followUpDelivery ? { id: followUpDelivery.gmailId } : await sendGmailRaw(rawMessage);
      gmailAccepted = true;
      if(typeof browserDrafts!=='undefined')browserDrafts.clearForm('emailComposeForm');
      const gmailId = gmailMessage?.id || '';
      const sentEmailRecord = {
        id: gmailId ? `gmail-${gmailId}` : uid(),
        gmailId,
        applicationId: contractEmailMode
          ? contractEmailApplication?.id || ''
          : composeClientId || composeActivationClientId || composeDocumentUpdateClientId || composedInvoice?.clientId || '',
        from: 'You',
        to,
        subject,
        body,
        date: followUpDelivery?.sentAt || new Date().toISOString(),
        importedAt: new Date().toISOString(),
        source: gmailId ? 'gmail' : 'sent',
        direction: 'sent',
        attachmentName: attachment?.name || attachmentFile?.name || ''
      };
      if (followUpApplication) sentEmailRecord.emailType = 'follow-up';
      if (!gmailId || !data.emails.some(email => email.gmailId === gmailId)) data.emails.unshift(sentEmailRecord);
      if (followUpDelivery) {
        const application = data.applications.find(item => item.id === followUpApplication.id);
        if (application) {
          application.followUpSentAt = followUpDelivery.sentAt;
          application.followUpGmailId = gmailId;
          if (application.followUpDate === followUpSchedule) {
            application.followUpDate = '';
            application.automaticFollowUp = false;
          }
        }
        reconcileSentFollowUpAlerts();
      }
      if (composedInvoice) {
        data.invoices = data.invoices || [];
        const sentAt=new Date().toISOString(), sentInvoice={id:uid(),...composedInvoice,sentAt,recipient:to.trim().toLowerCase()};
        data.invoices.unshift(sentInvoice);
        const source=data.invoices.find(item=>item.id===composedInvoice.sourceDraftId && item.invoiceDraft);
        if(source){source.draftStatus='sent';source.sentInvoiceId=sentInvoice.id;source.sentAt=sentAt;source.updatedAt=sentAt;}
      }
      const activationCandidate = composeActivationClientId && data.applications.find(item => item.id === composeActivationClientId);
      const activatingClient = activationCandidate?.activePendingEmail
        && composeClientId === activationCandidate.id
        && activationCandidate.email?.trim().toLowerCase() === to.toLowerCase()
        ? activationCandidate
        : null;
      const updatingClient = contractEmailMode
        ? contractEmailApplication
        : composeDocumentUpdateClientId && data.applications.find(item => item.id === composeDocumentUpdateClientId);
      if (activatingClient?.activePendingEmail) {
        activatingClient.activePendingEmail = false;
        activatingClient.updatedAt = new Date().toISOString();
        clearActivationRollback();
      }
      if (updatingClient?.documentEmailPending && !contractEmailMode) {
        updatingClient.documentEmailPending = false;
        updatingClient.documentEmailReminderDate = '';
        updatingClient.documentEmailReminderAlertedDate = '';
        updatingClient.updatedAt = new Date().toISOString();
      }
      if (contractEmailMode) await saveSentContractFile(contractEmailApplication, contractEmailFile);
      const savePromise = persist();
      let successMessage = 'Email sent successfully through Gmail.';
      if (contractEmailMode) {
        successMessage = 'Contract email sent successfully.';
      } else if (activatingClient) {
        successMessage = 'Email sent successfully. Client moved to Clients.';
      } else if (updatingClient) {
        successMessage = 'Updated document email sent successfully.';
      }
      if (composedInvoice) successMessage = 'Invoice sent successfully and added to this client\'s history.';
      savePromise.catch(error => {
        console.error('Gmail accepted the email, but the app could not save its history:', error);
      });
      renderAll();
      if ($('#clientModal').open && sentEmailRecord.applicationId === editingId) {
        const application = data.applications.find(item => item.id === editingId);
        if (application) renderClientEmailHistory(application);
      }
      if (isActiveClientDrawerOpen()) closeActiveClientActionsDrawer(true);
      else $('#emailComposeModal').close();
      if (activatingClient) {
        showView('hired');
        renderHiredDetail(activatingClient);
      }
      showEmailActionResult({ title: 'Email sent successfully', message: successMessage });
      composeAttachmentFile = null;
      composeInvoiceDraft = null;
      composeClientId = null;
      composeActivationClientId = null;
      composeDocumentUpdateClientId = null;
      composeContractEmailMode = false;
      composeRequiresConfirmation = false;
    } catch (error) {
      console.error(error);
      if (gmailAccepted) {
        if (isActiveClientDrawerOpen()) closeActiveClientActionsDrawer(true);
        else $('#emailComposeModal').close();
        showEmailActionResult({
          title: 'Email sent, but history could not update',
          message: 'Gmail accepted the message. Reload the app to refresh the email and invoice history.',
          status: 'error'
        });
      } else {
        const failureMessage = `${error.message} Google authorization may be required.`;
        setEmailComposeStatus(failureMessage, 'error');
        showEmailActionResult({ title: 'Email could not be sent', message: failureMessage, status: 'error' });
      }
    } finally {
      if (gmailAccepted) {
        composeAttachmentFile = null;
        composeInvoiceDraft = null;
        composeClientId = null;
        composeActivationClientId = null;
        composeDocumentUpdateClientId = null;
        composeContractEmailMode = false;
        composeRequiresConfirmation = false;
      }
      contractEmailSendPending = false;
      setButtonLoading(sendButton, false);
    }
  }

  function gmailConfigured() {
    const clientId = window.GMAIL_CLIENT_ID;
    return Boolean(clientId && !clientId.includes('YOUR_CLIENT_ID'));
  }

  function updateGmailConnectionUI(connected) {
    if (typeof updateApplicationGmailWarning === 'function') updateApplicationGmailWarning(connected);
    const reconnectButton = $('#gmailReconnectButton');
    if (reconnectButton) {
      reconnectButton.hidden = connected || !currentUser || !gmailConfigured();
      reconnectButton.textContent = gmailReconnectRequired ? 'Reconnect Gmail' : 'Connect Gmail';
    }
  }

  function updateLoginGoogleUI(connected, message) {
    const button = $('#loginGoogleButton');
    const status = $('#loginGoogleStatus');
    if (button) {
      const label = $('#loginGoogleLabel');
      if (label) label.textContent = connected ? 'Google account connected' : 'Log in with Google';
      button.classList.toggle('button-secondary', !connected);
      button.classList.toggle('button-success', connected);
    }
    if (status && typeof message === 'string') status.textContent = message;
  }

  let gmailSyncDisplay = { userId: '', state: 'checking' };

  function setGmailSyncDisplay(state) {
    gmailSyncDisplay = { userId: currentUser?.id || '', state };
    renderGmailSyncStatus();
  }

  function gmailLastSyncKey() {
    return `jeff-va-gmail-last-sync-v1:${currentUser?.id || ''}`;
  }

  function recordGmailSyncSuccess() {
    try { localStorage.setItem(gmailLastSyncKey(), new Date().toISOString()); } catch (_) { /* Status storage may be unavailable. */ }
    setGmailSyncDisplay('synced');
  }

  function renderGmailSyncStatus() {
    const summary = $('#gmailSyncSummary');
    if (!summary) return;
    summary.hidden = !currentUser;
    if (!currentUser) return;
    const connected = Boolean(gmailAccessToken || readGmailCredentials()?.refreshToken) && !gmailReconnectRequired;
    const state = navigator.onLine === false ? 'offline' : !connected ? 'permission'
      : gmailSyncDisplay.userId === currentUser.id ? gmailSyncDisplay.state : 'checking';
    const labels = { checking: 'Checking Gmail connection', syncing: 'Syncing Gmail…', renewing: 'Renewing Gmail connection…',
      synced: 'Gmail synced', partial: 'Some messages could not load · retrying automatically',
      paused: 'Gmail sync interrupted · retrying automatically', offline: 'Offline · showing saved emails',
      permission: 'Gmail permission needed · showing saved emails' };
    let lastSync = '';
    try { lastSync = localStorage.getItem(gmailLastSyncKey()) || ''; } catch (_) { /* Keep the status usable. */ }
    const date = new Date(lastSync);
    const lastSyncLabel = lastSync && !Number.isNaN(date.getTime()) ? `Last synced ${date.toLocaleString()}` : 'No successful sync yet';
    const compactLabels = { checking: 'Gmail connecting', syncing: 'Gmail syncing…', renewing: 'Gmail reconnecting…',
      synced: 'Gmail synced', partial: 'Gmail sync incomplete', paused: 'Gmail retrying', offline: 'Gmail offline', permission: 'Gmail permission needed' };
    $('#gmailSyncStatusText').textContent = compactLabels[state] || compactLabels.checking;
    summary.title = `${labels[state] || labels.checking} · ${lastSyncLabel}`;
    const accountDetails = $('#accountGmailSyncDetails');
    if (accountDetails) accountDetails.textContent = summary.title;
    const accountConnection = $('#accountGmailStatus');
    if (accountConnection) accountConnection.textContent = ({ synced: 'Connected', syncing: 'Syncing',
      renewing: 'Reconnecting', checking: 'Checking connection', permission: 'Permission required',
      offline: 'Offline', partial: 'Sync incomplete', paused: 'Retrying connection' })[state] || 'Checking connection';
    const time = $('#gmailSyncTime');
    time.hidden = !lastSync || Number.isNaN(date.getTime());
    time.textContent = time.hidden ? '' : date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', hour12: true });
    time.dateTime = time.hidden ? '' : date.toISOString();
    time.title = lastSyncLabel;
    summary.dataset.state = state;
    const connectButton = $('#gmailSyncConnectButton');
    connectButton.hidden = state !== 'permission' || !gmailConfigured();
    connectButton.textContent = gmailReconnectRequired ? 'Reconnect Gmail' : 'Connect Gmail';
    connectButton.onclick = reconnectGmailWithGoogle;
  }

  function setGmailStatus(message) {
    const status = $('#gmailStatus');
    if (status) status.textContent = message;
    const accountStatus = $('#accountGmailSyncStatus');
    if (accountStatus) accountStatus.textContent = message;
    renderAccountPage();
    renderGmailSyncStatus();
  }

  function initGmail() {
    sessionStorage.removeItem(GMAIL_TOKEN_SESSION_KEY);
    setGmailSyncDisplay('checking');
    gmailReconnectRequired = sessionStorage.getItem(GMAIL_RECONNECT_REQUIRED_KEY) === '1';
    updateGmailConnectionUI(false);
    updateLoginGoogleUI(false, '');
    const loginGoogleButton = $('#loginGoogleButton');
    loginGoogleButton.disabled = !supabaseConfigured();
    // Supabase sign-in and Worker token renewal do not need the popup SDK.
    // A blocked or slow Google script must not prevent restoring this inbox.
    if (!gmailConfigured()) {
      setGmailStatus('Gmail not set up yet — you can still log in with Google to open the dashboard.');
      loginGoogleButton.disabled = !supabaseConfigured();
      return;
    }
    $('#gmailReconnectButton').onclick = reconnectGmailWithGoogle;
    loginGoogleButton.disabled = false;
    const saved = readGmailCredentials();
    if (saved) {
      gmailAccessToken = saved.token;
      gmailReconnectRequired = false;
      updateGmailConnectionUI(true);
      setGmailStatus('Gmail connected — checking for new messages…');
      startGmailSyncTimer();
      syncGmail(true);
    } else {
      setGmailStatus('Saved emails remain available. Connect Gmail to enable automatic updates.');
      updateGmailConnectionUI(false);
    }
  }

  function reconnectGmailWithGoogle() {
    return loginWithGoogle({ reconnectGmail: true });
  }

  async function loginWithGoogle({ reconnectGmail = false } = {}) {
    if (!supabaseConfigured()) {
      $('#loginError').textContent = 'Sign-in is unavailable. Check the app configuration.';
      return;
    }
    const loginGoogleButton = $('#loginGoogleButton');
    setButtonLoading(loginGoogleButton, true);
    $('#loginGoogleStatus').textContent = 'Opening Google sign-in…';
    activeAuthProvider = 'google';
    sessionStorage.setItem(AUTH_PROVIDER_SESSION_KEY, activeAuthProvider);
    try {
      const { error } = await requireSupabase().auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/?auth_view=dashboard${activeView === 'weekly-report' ? `&report_week=${weekRange(weeklyReportOffset).start}` : ''}`,
          scopes: GMAIL_SCOPE,
          queryParams: { access_type: 'offline', prompt: reconnectGmail ? 'select_account consent' : 'select_account' }
        }
      });
      if (error) throw error;
    } catch (error) {
      activeAuthProvider = null;
      sessionStorage.removeItem(AUTH_PROVIDER_SESSION_KEY);
      console.error(error);
      const providerDisabled = error?.error_code === 'validation_failed' && error?.msg?.includes('provider is not enabled');
      $('#loginError').textContent = providerDisabled
        ? 'Google sign-in is not enabled. Check the authentication provider settings, then try again.'
        : 'Google sign-in could not start. Check the authentication provider settings.';
      $('#loginGoogleStatus').textContent = '';
      setButtonLoading(loginGoogleButton, false);
    }
  }

  function handleGmailAuthorizationFailure() {
    if (gmailFailureSignOutPending) return;
    gmailFailureSignOutPending = true;
    gmailAccessToken = null;
    sessionStorage.removeItem(GMAIL_TOKEN_SESSION_KEY);
    gmailReconnectRequired = true;
    setGmailSyncDisplay('permission');
    sessionStorage.setItem(GMAIL_RECONNECT_REQUIRED_KEY, '1');
    updateGmailConnectionUI(false);
    updateLoginGoogleUI(false, 'Gmail authorization expired. Signing you out for security.');
    setGmailStatus('Gmail authorization expired. Signing out…');
    const signOutButton = $('#logoutButton');
    if (signOutButton) signOutButton.click();
    else {
      gmailFailureSignOutPending = false;
      setGmailStatus('Gmail authorization expired. Sign out, then sign in again.');
    }
  }

  function startGmailSyncTimer() {
    if (gmailSyncTimer) clearInterval(gmailSyncTimer);
    gmailSyncTimer = setInterval(() => {
      if (currentUser && (gmailAccessToken || readGmailCredentials()?.refreshToken) && !gmailReconnectRequired) syncGmail(true);
    }, 30000);
  }

  function scheduleGmailSync({ silent = true } = {}) {
    renderGmailSyncStatus();
    if (!currentUser || !(gmailAccessToken || readGmailCredentials()?.refreshToken) || gmailReconnectRequired || gmailSyncInFlight) return;
    if (gmailSyncTriggerTimer) clearTimeout(gmailSyncTriggerTimer);
    gmailSyncTriggerTimer = setTimeout(() => {
      gmailSyncTriggerTimer = null;
      syncGmail(silent);
    }, 200);
  }

  async function refreshGmailAuthorization() {
    if (gmailAuthorizationRecovery) return gmailAuthorizationRecovery;
    gmailAuthorizationRecovery = renewGmailAccess()
      .catch(error => {
        if (error.reconnect) handleGmailAuthorizationFailure(error);
        throw error;
      })
      .finally(() => { gmailAuthorizationRecovery = null; });
    return gmailAuthorizationRecovery;
  }

  async function fetchGmailJson(url) {
    const makeRequest = () => fetch(url, {
      signal: AbortSignal.timeout(20000),
      headers: { Authorization: `Bearer ${gmailAccessToken}` }
    });
    const saved = readGmailCredentials();
    if (saved && saved.expiresAt <= Date.now() + 60000) await refreshGmailAuthorization();
    let response = await makeRequest();
    if (response.status === 401) {
      await refreshGmailAuthorization();
      response = await makeRequest();
    }
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const error = new Error(errorData.error?.message || `Gmail returned ${response.status}`);
      error.status = response.status;
      error.reason = errorData.error?.errors?.[0]?.reason || '';
      if (response.status === 401) handleGmailAuthorizationFailure(error);
      throw error;
    }
    return response.json();
  }

  async function syncGmail(silent = false) {
    // Do not let a restored Gmail session sync against the empty startup state.
    // The authenticated startup flow triggers the first sync after saved deletions load.
    if (gmailSyncInFlight || !currentUser || !dataReady || !supabaseDataLoaded) return;
    if (navigator.onLine === false) { setGmailSyncDisplay('offline'); return; }
    const syncUserId = currentUser.id;
    if (gmailReconnectRequired) return;
    const saved = readGmailCredentials();
    if (!gmailAccessToken && !saved?.refreshToken) return;
    gmailSyncInFlight = true;
    try {
      if (!gmailAccessToken || (saved?.refreshToken && saved.expiresAt <= Date.now() + 60000)) {
        setGmailSyncDisplay('renewing');
        await refreshGmailAuthorization();
        if (currentUser?.id !== syncUserId) return;
      }
      setGmailSyncDisplay('syncing');
      if (!silent) setGmailStatus('Checking Gmail for new messages…');
      const fetchMessageList = async params => {
        return fetchGmailJson(`https://gmail.googleapis.com/gmail/v1/users/me/messages?${params}`);
      };
      const directClientEmailList = [...new Set(data.applications
        .filter(application => isDirectClientApplication(application) || isEmailTaskActiveClient(application))
        .map(application => String(application.email || '').trim().toLowerCase())
        .filter(isEmailAddress))].sort();
      const directClientEmails = new Set(directClientEmailList);
      const nextSentHistorySignature = directClientEmailList.join('|');
      if (nextSentHistorySignature !== sentHistoryAddressSignature) {
        sentHistoryAddressSignature = nextSentHistorySignature;
        sentHistoryPageToken = '';
        sentHistoryQueue = [];
        sentHistoryLoaded = directClientEmails.size === 0;
      }
      const inboxParams = new URLSearchParams({ maxResults: '30', labelIds: 'INBOX' });
      const historyParams = new URLSearchParams({ maxResults: '500', labelIds: 'INBOX' });
      const portfolioSubmissionParams = new URLSearchParams({
        maxResults: '30',
        q: 'from:submissions@formsubmit.co'
      });
      const recentSentParams = directClientEmails.size
        ? new URLSearchParams({ maxResults: '30', labelIds: 'SENT', q: `{${[...directClientEmails].map(email => `to:${email}`).join(' ')}}` })
        : null;
      const sentHistoryParams = directClientEmails.size && !sentHistoryLoaded && sentHistoryQueue.length < 30
        ? new URLSearchParams({ maxResults: '500', labelIds: 'SENT', q: `{${[...directClientEmails].map(email => `to:${email}`).join(' ')}}` })
        : null;
      if (inboxHistoryPageToken) historyParams.set('pageToken', inboxHistoryPageToken);
      if (sentHistoryPageToken && sentHistoryParams) sentHistoryParams.set('pageToken', sentHistoryPageToken);
      const [inboxList, historyList, portfolioSubmissionList, recentSentList, sentHistoryList] = await Promise.all([
        fetchMessageList(inboxParams),
        !inboxHistoryLoaded && inboxHistoryQueue.length < 30 ? fetchMessageList(historyParams) : Promise.resolve({ messages: [] }),
        fetchMessageList(portfolioSubmissionParams),
        recentSentParams ? fetchMessageList(recentSentParams) : Promise.resolve({ messages: [] }),
        sentHistoryParams ? fetchMessageList(sentHistoryParams) : Promise.resolve({ messages: [] })
      ]);
      const listedMessages = [...(inboxList.messages || []), ...(portfolioSubmissionList.messages || [])];
      if (!inboxHistoryLoaded && inboxHistoryQueue.length < 30) {
        const firstHistoryPage = !inboxHistoryPageToken;
        const historyMessages = historyList.messages || [];
        inboxHistoryQueue.push(...historyMessages.slice(firstHistoryPage ? 30 : 0).map(message => message.id));
        inboxHistoryPageToken = historyList.nextPageToken || '';
        inboxHistoryLoaded = !inboxHistoryPageToken;
      }
      listedMessages.push(...inboxHistoryQueue.slice(0, 30).map(id => ({ id })));
      if (directClientEmails.size) {
        listedMessages.push(...(recentSentList.messages || []));
        if (!sentHistoryLoaded && sentHistoryQueue.length < 30) {
          const firstHistoryPage = !sentHistoryPageToken;
          const sentHistoryMessages = sentHistoryList.messages || [];
          sentHistoryQueue.push(...sentHistoryMessages.slice(firstHistoryPage ? 30 : 0).map(message => message.id));
          sentHistoryPageToken = sentHistoryList.nextPageToken || '';
          sentHistoryLoaded = !sentHistoryPageToken;
        }
        listedMessages.push(...sentHistoryQueue.slice(0, 30).map(id => ({ id })));
      }
      const deletedGmailIds = new Set(data.deletedGmailIds || []);
      const ids = [...new Set(listedMessages.map(message => message.id))].filter(id => !deletedGmailIds.has(id));
      const previousGmailIds = new Set(data.emails.filter(item => item.source === 'gmail').map(item => item.gmailId));
      const newIds = ids.filter(id => !previousGmailIds.has(id));
      const newIdSet = new Set(newIds);
      const latestInboxMessageIds = new Set((inboxList.messages || []).map(message => message.id));
      const incompleteGmailIds = new Set(data.emails
        .filter(item => item.source === 'gmail'
          && item.gmailId
          && item.bodyLoaded !== true
          && !String(item.body || '').trim()
          && !deletedGmailIds.has(item.gmailId))
        .map(item => item.gmailId));
      const messageIdsToFetch = [...new Set([
        ...ids.filter(id => newIdSet.has(id) || incompleteGmailIds.has(id)),
        ...[...incompleteGmailIds].slice(0, 30)
      ])];
      let matchedExistingSentMessages = false;
      const fetchedResults = await Promise.allSettled(messageIdsToFetch.map(async id => {
        const msg = await fetchGmailJson(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=full`);
        if (currentUser?.id !== syncUserId) return null;
        const headers = msg.payload?.headers || [];
        const header = name => headers.find(item => item.name === name)?.value || '';
        const rawDate = header('Date');
        const date = rawDate && !Number.isNaN(Date.parse(rawDate)) ? new Date(rawDate).toISOString() : new Date().toISOString();
        const to = header('To');
        const isSent = isSentEmail({ from: header('From'), labelIds: msg.labelIds || [] });
        const recipient = extractEmailAddress(to);
        if (isSent && !directClientEmails.has(recipient)) return null;
        const subject = header('Subject') || '(No subject)';
        const body = gmailMessageBody(msg.payload);
        if (isSent) {
          const existingSentMessage = data.emails.find(email => email.direction === 'sent'
            && !email.gmailId
            && extractEmailAddress(email.to) === recipient
            && String(email.subject || '').trim() === subject.trim()
            && String(email.body || '').trim() === body.trim());
          if (existingSentMessage) {
            existingSentMessage.id = `gmail-${id}`;
            existingSentMessage.gmailId = id;
            existingSentMessage.source = 'gmail';
            existingSentMessage.bodyLoaded = true;
            matchedExistingSentMessages = true;
            return null;
          }
        }
        const previousEmail = data.emails.find(email => email.gmailId === id);
        const newInboxEmail = !isSent && newIdSet.has(id) && latestInboxMessageIds.has(id);
        return {
          ...previousEmail,
          id: `gmail-${id}`,
          gmailId: id,
          from: header('From') || 'Unknown sender',
          to,
          subject,
          body,
          date,
          importedAt: new Date().toISOString(),
          source: 'gmail',
          bodyLoaded: true,
          labelIds: msg.labelIds || [],
          direction: isSent ? 'sent' : 'received',
          automatedMessage: Boolean(header('List-Id') || header('List-Unsubscribe')
            || /^(?:bulk|list|junk)$/i.test(header('Precedence').trim())
            || (header('Auto-Submitted') && !/^no$/i.test(header('Auto-Submitted').trim()))),
          autoTaskPending: Boolean(previousEmail?.autoTaskPending || newInboxEmail),
          clientEmailNotificationPending: Boolean(previousEmail?.clientEmailNotificationPending || newInboxEmail)
        };
      }));
      if (currentUser?.id !== syncUserId) return;
      if (fetchedResults.some(result => result.status === 'rejected' && result.reason?.status === 401)) {
        handleGmailAuthorizationFailure();
        throw new Error('Gmail authorization needs to be refreshed.');
      }
      const failedMessageFetches = fetchedResults.filter(result => result.status === 'rejected');
      const fetchedMessages = fetchedResults
        .filter(result => result.status === 'fulfilled')
        .map(result => result.value)
        .filter(Boolean);
      // A user can delete an email while this sync is fetching message details.
      // Re-read the deletion list before merging so an older response cannot revive it.
      const currentDeletedGmailIds = new Set(data.deletedGmailIds || []);
      const activeIds = ids.filter(id => !currentDeletedGmailIds.has(id));
      const openedGmailIds = new Set(data.emails.filter(item => item.openedInWorkspace && item.gmailId).map(item => item.gmailId));
      const fetchedOnes = fetchedMessages.filter(item => !currentDeletedGmailIds.has(item.gmailId));
      fetchedOnes.forEach(item => {
        if (openedGmailIds.has(item.gmailId)) item.openedInWorkspace = true;
      });
      const fetchedGmailIds = new Set(fetchedOnes.map(item => item.gmailId));
      const existingGmailMessages = data.emails.filter(item => item.source === 'gmail'
        && activeIds.includes(item.gmailId)
        && !fetchedGmailIds.has(item.gmailId));
      const newOnes = fetchedOnes.filter(item => newIdSet.has(item.gmailId));
      const emailCountBeforeMerge = data.emails.length;
      data.emails = dedupeEmails([
        ...data.emails.filter(item => item.source !== 'gmail'
          || (!activeIds.includes(item.gmailId)
            && !currentDeletedGmailIds.has(item.gmailId)
            && !fetchedGmailIds.has(item.gmailId))),
        ...fetchedOnes,
        ...existingGmailMessages,
      ]).filter(item => !(item.source === 'gmail' && currentDeletedGmailIds.has(item.gmailId)));
      const portfolioAlertsAdded = alertPortfolioSubmissionEmails(data.emails);
      const followUpStatusChanged = reconcileSentFollowUpAlerts();
      const savedGmailIds = new Set(data.emails.filter(item => item.source === 'gmail').map(item => item.gmailId));
      inboxHistoryQueue = inboxHistoryQueue.filter(id => !savedGmailIds.has(id) && !currentDeletedGmailIds.has(id));
      sentHistoryQueue = sentHistoryQueue.filter(id => !savedGmailIds.has(id) && !currentDeletedGmailIds.has(id));
      if (fetchedOnes.length || matchedExistingSentMessages || data.emails.length !== emailCountBeforeMerge || portfolioAlertsAdded || followUpStatusChanged) {
        await persist();
        renderAll();
      }
      // Inbox fetching is complete; AI progress has its own independent status.
      updateGmailConnectionUI(true);
      if (failedMessageFetches.length) setGmailSyncDisplay('partial');
      else recordGmailSyncSuccess();
      sessionStorage.setItem(GMAIL_CONNECTED_KEY, '1');
      setGmailStatus(`Connected — ${plural(activeIds.length, 'message')}${newOnes.length ? ` · ${plural(newOnes.length, 'new message')} just now` : ''}${failedMessageFetches.length ? ` · ${plural(failedMessageFetches.length, 'message')} failed to load` : ''}`);
      if (currentUser?.id !== syncUserId) return;
      const notificationEmails = [...new Map([...newOnes,
        ...data.emails.filter(email => email.clientEmailNotificationPending)]
        .map(email => [email.gmailId || email.id, email])).values()];
      const hasNewMatches = alertNewMatches(notificationEmails);
      if (typeof scheduleSavedEmailAiCheck === 'function') scheduleSavedEmailAiCheck();
      if (!silent) {
        if (failedMessageFetches.length) {
          showActionResult({ title: 'Gmail sync incomplete', message: `${plural(failedMessageFetches.length, 'message')} could not be loaded. Gmail will retry on the next sync.`, status: 'error' });
        } else if (!hasNewMatches) {
          showActionResult({ title: 'Gmail synced', message: `${plural(activeIds.length, 'message')} are available in the inbox.` });
        }
      }
    } catch (error) {
      if (currentUser?.id !== syncUserId) return;
      if (!gmailReconnectRequired) setGmailSyncDisplay('paused');
      const message = error?.message || 'Unknown Gmail API error';
      if (!gmailReconnectRequired) setGmailStatus(`Gmail sync failed: ${message}`);
      if (!silent) showActionResult({ title: 'Gmail sync failed', message, status: 'error' });
    } finally {
      gmailSyncInFlight = false;
    }
  }

  // perf: debounce visibility, focus, and online events so one queued Gmail sync replaces a burst of duplicate triggers.
  window.addEventListener('online', () => scheduleGmailSync({ silent: true }));
  window.addEventListener('offline', () => renderGmailSyncStatus());
  window.addEventListener('focus', () => scheduleGmailSync({ silent: true }));
  document.addEventListener('visibilitychange', () => {
    if (currentUser && document.visibilityState === 'visible') scheduleGmailSync({ silent: true });
  });
