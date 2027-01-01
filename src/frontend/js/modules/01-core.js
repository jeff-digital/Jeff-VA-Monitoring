  const STORAGE_KEY = 'client-compass-data-v1'; // Legacy key name retained only for migration detection; app data is no longer stored in localStorage.
  const ACTIVE_VIEW_KEY = 'jeff-va-active-view-v1';
  const APPLICATION_DRAFT_KEY = 'jeff-va-new-application-draft-v1';
  const SUPABASE_BUCKET = 'client-documents';
  const STORAGE_PLAN_KEY = 'jeff-va-storage-plan-v1';
  const CUSTOM_STORAGE_QUOTA_KEY = 'jeff-va-custom-storage-quota-gb-v1';
  const AUTH_PROVIDER_SESSION_KEY = 'jeff-va-auth-provider-v1';
  const AUTH_TAB_READY_KEY = 'jeff-va-auth-tab-ready-v1';
  const WORKSPACE_READY_NOTICE_KEY = 'jeff-va-workspace-ready-v1';
  const APP_VIEWS = ['dashboard', 'weekly-report', 'daily-task', 'applications', 'to-apply', 'news', 'social-trends', 'hired', 'inbox', 'documents', 'subscriptions', 'wallet', 'account'];
  const APP_VIEW_SET = new Set(APP_VIEWS);
  const appViewPath = (view, weekStart) => view === 'weekly-report'
    ? weeklyReportPath(weekStart)
    : `/${APP_VIEW_SET.has(view) ? view : 'dashboard'}`;
  function appViewFromLocation() {
    if (/^\/reports\/weekly(?:\/|$)/.test(window.location.pathname)) return 'weekly-report';
    const hashView = window.location.hash.slice(1);
    if (APP_VIEW_SET.has(hashView)) return hashView;
    const pathView = window.location.pathname.split('/').filter(Boolean).pop() || '';
    return APP_VIEW_SET.has(pathView) ? pathView : '';
  }
  const emptyData = () => ({ applications: [], toApply: [], dailyTasks: [], clientTasks: [], socialTrends: [], emails: [], deletedGmailIds: [], alerts: [], clearedNotificationKeys: [], onboardingSubmissionIds: [], emailTemplates: [], personalDocuments: [], invoices: [], scripts: [], workLinks: [], walletEntries: [], subscriptions: [], accountSignInHistory: [], weeklyActivityGoal: null });
  let supabaseClient = null;
  let rememberedSupabaseAuth = null;
  let currentUser = null;
  let accountIdVisible = false;
  let activeAuthProvider = null;
  let appStateChannel = null;
  let gmailSyncTimer = null;
  let gmailSyncInFlight = false;
  let applyReminderTimer = null;
  let initializingUserId = null;
  let welcomeTransitionStartedAt = 0;
  let persistChain = Promise.resolve();
  let persistWritePending = false;
  let pendingPersistWrites = 0;
  let saveIndicatorTimer = null;
  const MAX_LOCAL_WRITE_STAMPS = 20;
  const lastLocalWriteStamps = new Set();
  let dataReady = false;
  let supabaseDataLoaded = false;
  let projectStorageUsedBytes = null;
  let projectStorageFileCount = 0;
  let passwordRecoveryMode = false;
  const STATUS_COLORS = {
    'To Apply': '#69717d', Ongoing: '#16756f', Replied: '#16756f', Applied: '#2563a6',
    'To Proceed': '#2f6f9f', Interview: '#7550a3', Offer: '#187443',
    'Active client': '#187443', Rejected: '#ad343d', 'Not selected': '#ad343d', Ghosted: '#8a6331'
  };
  const STATUS_CLASS = { 'To Apply': 'to-apply', Ongoing: 'ongoing', Replied: 'responded', Applied: 'applied', 'To Proceed': 'to-proceed', 'To Proceeding': 'to-proceed', Interview: 'interview', Offer: 'offer', 'Active client': 'active-client', Rejected: 'rejected', 'Not selected': 'not-selected', Ghosted: 'ghosted' };
  const STATUS_LABELS = { 'Not selected': 'Rejected', 'To Proceeding': 'To Proceed' };
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
  function setButtonLoading(button, loading) {
    if (!button) return;
    button.classList.toggle('is-loading', loading);
    button.toggleAttribute('aria-busy', loading);
    button.disabled = loading;
  }

  function showButtonFeedback(button) {
    if (!button || button.disabled) return;
    button.classList.remove('is-pressed');
    void button.offsetWidth;
    button.classList.add('is-pressed');
    window.setTimeout(() => button.classList.remove('is-pressed'), 180);
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('button, .button');
    if (button) showButtonFeedback(button);
  });

  document.addEventListener('submit', event => {
    const submitter = event.submitter;
    if (!submitter || submitter.disabled || submitter.value === 'cancel') return;
    submitter.classList.add('is-submitting');
    window.setTimeout(() => submitter.classList.remove('is-submitting'), 520);
  });
  let appConfirmResolve = null;
  function appConfirm(message, { title = 'Confirm action', confirmLabel = 'Continue', danger = false, showCloseButton = true } = {}) {
    return new Promise(resolve => {
      const modal = $('#appConfirmModal');
      if (modal.open) {
        resolve(false);
        return;
      }
      $('#appConfirmTitle').textContent = title;
      $('#appConfirmMessage').textContent = message;
      $('.app-confirm-close')?.toggleAttribute('hidden', !showCloseButton);
      const acceptButton = $('#appConfirmAccept');
      acceptButton.textContent = confirmLabel;
      acceptButton.className = `button ${danger ? 'button-danger' : 'button-primary'}`;
      appConfirmResolve = resolve;
      modal.returnValue = '';
      modal.showModal();
      acceptButton.focus();
    });
  }
  $('#appConfirmAccept').addEventListener('click', () => $('#appConfirmModal').close('confirm'));
  $('#appConfirmModal').addEventListener('close', () => {
    const resolve = appConfirmResolve;
    appConfirmResolve = null;
    resolve?.($('#appConfirmModal').returnValue === 'confirm');
  });
  const actionResultQueue = [];
  let actionResultAction = null;
  let actionResultAccept = null;
  const actionResultModal = $('#emailActionResultModal');
  $('#emailActionResultAction')?.addEventListener('click', () => {
    const action = actionResultAction;
    actionResultModal.close('action');
    action?.();
  });
  actionResultModal?.addEventListener('close', () => {
    const accept = actionResultModal.returnValue === 'ok' ? actionResultAccept : null;
    actionResultAction = null;
    actionResultAccept = null;
    accept?.();
    const nextResult = actionResultQueue.shift();
    if (nextResult) setTimeout(() => showActionResult(nextResult), 0);
  });

  function showActionResult({ title = 'Action complete', message = '', status = 'success', label = '', actionLabel = '', onAction = null, onAccept = null, details = [], showCloseButton = true } = {}) {
    const modal = $('#emailActionResultModal');
    if (!modal) {
      toast(message);
      return;
    }
    if (modal.open) {
      actionResultQueue.push({ title, message, status, label, actionLabel, onAction, onAccept, details, showCloseButton });
      return;
    }
    const isError = status === 'error';
    const isInfo = status === 'info';
    modal.dataset.status = isError ? 'error' : isInfo ? 'info' : 'success';
    $('#emailActionResultEyebrow').textContent = label || (isError ? 'ACTION FAILED' : isInfo ? 'NOTICE' : 'SUCCESS');
    $('#emailActionResultTitle').textContent = title;
    $('#emailActionResultMessage').textContent = message;
    $('.email-result-close')?.toggleAttribute('hidden', !showCloseButton);
    const detailList = $('#emailActionResultDetails');
    detailList.replaceChildren(...details.map(detail => {
      const item = document.createElement('article');
      item.className = 'client-email-alert-item';
      item.setAttribute('role', 'listitem');
      if (detail.matchType) {
        const category = document.createElement('span');
        category.className = 'client-email-alert-category';
        category.dataset.kind = detail.matchType === 'Active client' ? 'active-client' : detail.matchType === 'Ended client' ? 'ended-client' : 'application';
        category.textContent = detail.matchType;
        item.append(category);
      }

      const heading = document.createElement('div');
      heading.className = 'client-email-alert-heading';
      const client = document.createElement('strong');
      client.textContent = detail.clientName || 'Client';
      const date = document.createElement('time');
      date.textContent = detail.date ? emailDate(detail.date) : '';
      heading.append(client, date);

      const subject = document.createElement('span');
      subject.className = 'client-email-alert-subject';
      subject.textContent = detail.subject || '(No subject)';

      const sender = document.createElement('small');
      if (detail.kind === 'application-rejection') {
        date.textContent = detail.date ? `Applied ${emailDate(detail.date)}` : '';
        sender.textContent = 'Status changed to Rejected after one calendar month';
      } else {
        sender.textContent = `From ${detail.from || 'Unknown sender'}${detail.taskCreated ? ' · Task created automatically' : ''}`;
      }
      item.append(heading, subject, sender);
      return item;
    }));
    detailList.hidden = details.length === 0;
    const badge = $('#emailActionResultBadge');
    badge.classList.toggle('error', isError);
    badge.classList.toggle('info', isInfo);
    badge.classList.toggle('success', !isError && !isInfo);
    const icon = document.createElement('i');
    icon.className = `fa-solid ${isError ? 'fa-triangle-exclamation' : isInfo ? 'fa-circle-info' : 'fa-check'}`;
    icon.setAttribute('aria-hidden', 'true');
    badge.replaceChildren(icon);
    actionResultAction = typeof onAction === 'function' ? onAction : null;
    actionResultAccept = onAccept;
    const actionButton = $('#emailActionResultAction');
    actionButton.hidden = !actionResultAction;
    actionButton.textContent = actionLabel || 'Open';
    modal.returnValue = '';
    modal.showModal();
    $('#emailActionResultAccept').focus();
  }

  function showEmailActionResult(options = {}) {
    showActionResult({ ...options, label: 'EMAIL STATUS' });
  }

  function showApplicationRejectionNotice(applications) {
    showActionResult({
      title: 'Applications automatically rejected',
      message: 'These applications were still marked Ongoing or Applied one calendar month after their Applied date.',
      status: 'info',
      label: 'APPLICATION STATUS',
      details: applications.map(application => ({
        kind: 'application-rejection',
        clientName: application.clientName || 'Untitled application',
        date: application.appliedDate,
        subject: application.role || 'Role not specified'
      }))
    });
  }

  function userHasPasswordIdentity(user = currentUser) {
    return Boolean(user?.app_metadata?.provider === 'email'
      || user?.app_metadata?.providers?.includes('email')
      || user?.identities?.some(identity => identity.provider === 'email'));
  }

  function resolveAuthProvider(session) {
    if (session?.provider_token) return 'google';
    const savedProvider = sessionStorage.getItem(AUTH_PROVIDER_SESSION_KEY);
    if (savedProvider === 'google' || savedProvider === 'email') return savedProvider;
    const provider = session?.user?.app_metadata?.provider;
    if (provider === 'email' || provider === 'google') return provider;
    if (userHasPasswordIdentity(session?.user)) return 'email';
    return session?.user?.identities?.some(identity => identity.provider === 'google') ? 'google' : null;
  }

  function hasAccountSettingsAccess() {
    return Boolean(currentUser);
  }

  function renderAccountAccess() {
    const settingsButton = $('#settingsButton');
    if (settingsButton) settingsButton.disabled = !hasAccountSettingsAccess();
  }

  function renderPasswordPage() {
    const isGoogleSession = activeAuthProvider === 'google';
    const unknownProvider = !activeAuthProvider && !passwordRecoveryMode;
    const hasPassword = userHasPasswordIdentity() && !isGoogleSession;
    $('#accountGooglePasswordNotice').hidden = !isGoogleSession;
    $('#passwordSettingsSection').hidden = isGoogleSession || unknownProvider;
    $('#passwordRecoverySection').hidden = isGoogleSession || !hasPassword;
    $('#currentPasswordField').hidden = isGoogleSession || passwordRecoveryMode || !hasPassword;
    $('#currentPassword').required = !isGoogleSession && !passwordRecoveryMode && hasPassword;
    $('#saveNewPasswordButton').textContent = hasPassword ? 'Save password' : passwordRecoveryMode ? 'Reset password' : 'Set password';
    $('#passwordRecoveryNotice').classList.toggle('hidden', !passwordRecoveryMode);
  }

  function formatAccountTimestamp(value) {
    if (!value) return 'Not available';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? 'Not available'
      : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
  }

  function recordAccountSignIn(user, provider) {
    const signedInAt = user.last_sign_in_at || new Date().toISOString();
    const history = Array.isArray(data.accountSignInHistory) ? data.accountSignInHistory : [];
    if (history.some(entry => entry.userId === user.id && entry.signedInAt === signedInAt)) return false;
    data.accountSignInHistory = [{
      id: `${user.id}:${signedInAt}`,
      userId: user.id,
      signedInAt,
      provider: provider === 'google' ? 'Google' : provider === 'email' ? 'Email and password' : 'Unknown'
    }, ...history].slice(0, 20);
    return true;
  }

  function setAccountIdVisibility(visible = false) {
    const id = currentUser?.id || '';
    accountIdVisible = Boolean(visible && id);
    $('#accountUserId').textContent = id ? (accountIdVisible ? id : '••••••••') : 'Not available';
    const toggle = $('#toggleAccountUserId');
    const label = accountIdVisible ? 'Hide account ID' : 'Show account ID';
    toggle.disabled = !id;
    toggle.setAttribute('aria-label', label);
    toggle.setAttribute('aria-pressed', String(accountIdVisible));
    toggle.title = label;
    toggle.querySelector('i').className = `fa-solid ${accountIdVisible ? 'fa-eye-slash' : 'fa-eye'}`;
  }

  function renderAccountPage() {
    if (!currentUser) return;
    const provider = activeAuthProvider === 'google' ? 'Google' : activeAuthProvider === 'email' ? 'Email and password' : 'Unknown';
    const projectHost = (() => {
      try { return new URL(window.SUPABASE_URL).host; } catch { return 'Not configured'; }
    })();
    const supabaseStatus = !supabaseConfigured()
      ? 'Not configured'
      : !navigator.onLine
        ? 'Offline'
        : 'Configured';
    const gmailSyncMessage = $('#accountGmailSyncStatus').textContent;
    const gmailNeedsAttention = /failed|expired|not set up|unavailable|paused|needs.*cloudflare/i.test(gmailSyncMessage);
    const gmailStatus = !navigator.onLine
      ? 'Offline'
      : !gmailConfigured()
        ? 'Not configured'
        : gmailReconnectRequired
          ? 'Permission required'
          : gmailNeedsAttention
            ? 'Needs attention'
            : gmailAccessToken
              ? 'Connected'
              : 'Not connected';
    $('#accountEmail').textContent = currentUser.email || 'Not available';
    setAccountIdVisibility(accountIdVisible);
    $('#accountSignInProvider').textContent = provider;
    $('#accountSupabaseStatus').textContent = supabaseStatus;
    $('#accountSupabaseProject').textContent = projectHost;
    $('#accountDatabaseStatus').textContent = !navigator.onLine ? 'Offline'
      : supabaseDataLoaded ? (workspaceStore.backend === 'd1' ? 'Cloudflare D1 · Connected' : 'Supabase · Connected')
      : dataReady ? 'Unavailable' : 'Connecting';
    $('#accountNetworkStatus').textContent = navigator.onLine ? 'Online' : 'Offline';
    $('#accountGmailStatus').textContent = gmailStatus;
    updateGmailConnectionUI(Boolean(gmailAccessToken && !gmailReconnectRequired));
    $('#accountLastSignIn').textContent = formatAccountTimestamp(currentUser.last_sign_in_at);
    $('#accountCreatedAt').textContent = formatAccountTimestamp(currentUser.created_at);
  }

  function renderAccountSignInHistory() {
    const history = Array.isArray(data.accountSignInHistory) ? data.accountSignInHistory : [];
    const list = $('#accountSignInHistory');
    list.replaceChildren();
    $('#accountNoSignIns').hidden = history.length > 0;
    history.forEach(entry => {
      const item = document.createElement('li');
      const method = document.createElement('span');
      method.textContent = entry.provider || 'Sign-in';
      const timestamp = document.createElement('time');
      timestamp.dateTime = entry.signedInAt || '';
      timestamp.textContent = formatAccountTimestamp(entry.signedInAt);
      item.append(method, timestamp);
      list.append(item);
    });
  }

  function selectedStorageQuotaBytes() {
    const plan = $('#accountStoragePlan').value;
    if (plan === 'free') return 1_000_000_000;
    if (plan === 'pro-team') return 100_000_000_000;
    if (plan === 'custom') {
      const customQuotaGb = Number($('#accountStorageCustomQuota').value);
      return Number.isFinite(customQuotaGb) && customQuotaGb > 0 ? customQuotaGb * 1_000_000_000 : null;
    }
    return null;
  }

  function formatStorageQuota(bytes) {
    if (bytes >= 1_000_000_000) {
      const gigabytes = bytes / 1_000_000_000;
      const roundedGigabytes = Math.round(gigabytes * 10) / 10;
      return `${Number.isInteger(roundedGigabytes) ? roundedGigabytes : roundedGigabytes.toFixed(1)} GB`;
    }
    if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
    return formatFileSize(bytes);
  }

  function renderProjectStorageSummary() {
    const plan = $('#accountStoragePlan').value;
    const quotaBytes = selectedStorageQuotaBytes();
    const quotaLabels = { free: '1 GB', 'pro-team': '100 GB' };
    const quotaLabel = quotaLabels[plan] || (quotaBytes ? formatStorageQuota(quotaBytes) : 'Select plan');
    $('#accountProjectStorageQuota').textContent = quotaLabel;
    if (projectStorageUsedBytes === null) {
      $('#accountProjectStorageUsage').textContent = 'Unavailable';
    } else if (quotaBytes) {
      const usedPercent = (projectStorageUsedBytes / quotaBytes) * 100;
      const percentLabel = usedPercent > 0 && usedPercent < 1 ? '<1%' : `${Math.round(usedPercent)}%`;
      $('#accountProjectStorageUsage').textContent = `${formatStorageQuota(projectStorageUsedBytes)} / ${quotaLabel} (${percentLabel}) · ${plural(projectStorageFileCount, 'file')}`;
    } else {
      $('#accountProjectStorageUsage').textContent = `${formatFileSize(projectStorageUsedBytes)} across ${plural(projectStorageFileCount, 'file')}`;
    }
    if (projectStorageUsedBytes === null) {
      $('#accountProjectStorageAvailable').textContent = 'Usage unavailable';
    } else if (!quotaBytes) {
      $('#accountProjectStorageAvailable').textContent = plan === 'custom' ? 'Enter custom quota' : 'Select plan';
    } else {
      const remainingBytes = quotaBytes - projectStorageUsedBytes;
      if (remainingBytes >= 0) {
        const remainingPercent = Math.max(0, (remainingBytes / quotaBytes) * 100);
        const percentLabel = remainingPercent > 0 && remainingPercent < 1 ? '<1%' : `${Math.round(remainingPercent)}%`;
        $('#accountProjectStorageAvailable').textContent = `${formatStorageQuota(remainingBytes)} (${percentLabel})`;
      } else {
        $('#accountProjectStorageAvailable').textContent = `${formatStorageQuota(Math.abs(remainingBytes))} over quota`;
      }
    }
  }

  const storagePlanControl = $('#accountStoragePlan');
  const customStorageQuotaControl = $('#accountStorageCustomQuota');
  const customStorageQuotaField = $('#accountStorageCustomQuotaField');
  storagePlanControl.value = localStorage.getItem(STORAGE_PLAN_KEY) || 'free';
  customStorageQuotaControl.value = localStorage.getItem(CUSTOM_STORAGE_QUOTA_KEY) || '';
  customStorageQuotaField.hidden = storagePlanControl.value !== 'custom';
  storagePlanControl.addEventListener('change', () => {
    if (storagePlanControl.value) localStorage.setItem(STORAGE_PLAN_KEY, storagePlanControl.value);
    else localStorage.removeItem(STORAGE_PLAN_KEY);
    customStorageQuotaField.hidden = storagePlanControl.value !== 'custom';
    renderProjectStorageSummary();
  });
  customStorageQuotaControl.addEventListener('input', () => {
    if (customStorageQuotaControl.value) localStorage.setItem(CUSTOM_STORAGE_QUOTA_KEY, customStorageQuotaControl.value);
    else localStorage.removeItem(CUSTOM_STORAGE_QUOTA_KEY);
    renderProjectStorageSummary();
  });
  renderProjectStorageSummary();

  function renderAccountStorageBreakdown(usage, userId) {
    const files = Array.isArray(usage.files) ? new Map(usage.files.map(file => [file.path, file.bytes])) : null;
    const encoder = new TextEncoder();
    const bytes = records => records.reduce((sum, record) => sum + encoder.encode(JSON.stringify(record)).length, 0);
    const filePaths = records => records.map(record => record?.storagePath || (record?.id ? userId + '/' + record.id : '')).filter(Boolean);
    const fileBytes = paths => [...new Set(paths)].reduce((sum, path) => sum + (files.get(path) || 0), 0);
    const applications = data.applications || [];
    const clients = hiredClients();
    const clientIds = new Set(clients.map(client => client.id));
    const jobApplications = applications.filter(item => !clientIds.has(item.id));
    const clientFiles = client => filePaths([...(client.documents || []), client.profileImage]);
    const sections = [
      ['Applications', jobApplications, jobApplications.flatMap(clientFiles)],
      ['Active Clients', clients, clients.flatMap(clientFiles)],
      ['To Apply', data.toApply || []],
      ['Tasks', [...(data.dailyTasks || []), ...(data.clientTasks || [])]],
      ['Email', data.emails || []],
      ['Invoices', data.invoices || []],
      ['Career Tools', [...(data.personalDocuments || []), ...(data.scripts || []), ...(data.workLinks || []), ...(data.emailTemplates || [])], (data.personalDocuments || []).map(doc => doc.storagePath || personalDocumentPath(doc.id))],
      ['Wallet', data.walletEntries || []],
      ['Subscriptions', data.subscriptions || []],
      ['Social Trends', data.socialTrends || []]
    ];
    if (files) {
      const linked = new Set();
      for (const section of sections) {
        if (!section[2]) continue;
        section[2] = section[2].filter(path => {
          if (linked.has(path)) return false;
          linked.add(path);
          return true;
        });
      }
      const other = [...files.keys()].filter(path => !linked.has(path));
      if (other.length) sections.push(['Other files', [], other]);
    }
    const renderRows = (selector, rows) => {
      $(selector).replaceChildren(...rows.map(([label, records, paths = []]) => {
        const row = document.createElement('div');
        const title = document.createElement('dt');
        const value = document.createElement('dd');
        title.textContent = label;
        value.textContent = `${formatFileSize(bytes(records))} records${files ? ` · ${formatFileSize(fileBytes(paths))} files` : ''}`;
        row.append(title, value);
        return row;
      }));
    };
    $('#accountStorageSections').replaceChildren(...sections.map(([label, records, paths = []]) => {
      const row = document.createElement('tr');
      const title = document.createElement('th');
      title.scope = 'row';
      title.textContent = label;
      row.append(title);
      row.insertCell().textContent = formatFileSize(bytes(records));
      row.insertCell().textContent = files ? formatFileSize(fileBytes(paths)) : 'Unavailable';
      return row;
    }));
    renderRows('#accountStorageClientRows', clients.map(client => [
      client.companyName || client.company || client.clientName || 'Client',
      [client, ...(data.clientTasks || []).filter(task => task.clientId === client.id),
        ...(data.invoices || []).filter(invoice => invoice.clientId === client.id),
        ...(data.emails || []).filter(email => email.applicationId === client.id || email.activeClientId === client.id)],
      clientFiles(client)
    ]));
    $('#accountStorageClients').hidden = !clients.length;
    $('#accountStorageBreakdownNote').textContent = files
      ? 'Record sizes are estimates based on workspace data. File sizes come from Cloudflare R2.'
      : 'Record sizes are estimates based on workspace data. File sizes by section are unavailable.';
    $('#accountStorageBreakdown').hidden = false;
  }

  async function refreshAccountStorageUsage() {
    const output = $('#accountStorageUsage'), button = $('#refreshAccountStorageUsage');
    const headroom = $('#accountStorageHeadroom');
    if (!currentUser || !output || button.disabled) return;
    const userId = currentUser.id;
    button.disabled = true; output.textContent = 'Checking…';
    headroom.textContent = 'Checking…';
    $('#accountStorageBreakdown').hidden = true;
    try {
      const usage = await (await privateFileRequest({ action: 'usage', breakdown: '1' })).json();
      if (currentUser?.id !== userId) return;
      output.textContent = `${formatFileSize(usage.bytes)} · ${plural(usage.count, 'file')}`;
      const remainingGb = Math.max(0, 10 - usage.bytes / 1e9);
      headroom.textContent = remainingGb > 0 && remainingGb < 0.01 ? '< 0.01 GB' : `${Number(remainingGb.toFixed(2))} GB`;
      $('#accountProjectStorageUsage').textContent = 'Cloudflare R2 · Private';
      renderAccountStorageBreakdown(usage, userId);
    } catch (error) {
      if (currentUser?.id === userId) {
        output.textContent = error.message || 'Usage unavailable';
        headroom.textContent = 'Unavailable';
      }
    } finally { button.disabled = false; }
  }

  $('#refreshAccountStorageUsage').addEventListener('click', refreshAccountStorageUsage);

  let settingsStorageLoaded = false;

  function selectWorkspaceSettingsSection(section = 'account') {
    const titles = { account: 'Account', appearance: 'Appearance', backups: 'Data & backups', automations: 'Automations', security: 'Security' };
    if (!Object.hasOwn(titles, section)) section = 'account';
    $('#settingsSectionTitle').textContent = titles[section];
    const descriptions = {
      account: 'Manage your personal account and connected services.',
      appearance: 'Make your workspace feel like your own.',
      backups: 'Keep your work organized, backed up, and in your control.',
      automations: 'Keep things moving, even when you step away.',
      security: 'Manage your password and review recent account activity.'
    };
    $('#settingsSectionDescription').textContent = descriptions[section];
    document.querySelectorAll('#settingsModal [data-settings-panel]').forEach(panel => { panel.hidden = panel.dataset.settingsPanel !== section; });
    document.querySelectorAll('#settingsModal [data-settings-section]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.settingsSection === section));
    });
    $('#settingsAccountContent').scrollTop = 0;
    if (section === 'backups' && !settingsStorageLoaded) {
      settingsStorageLoaded = true;
      void refreshAccountStorageUsage();
    }
    if (section === 'automations') void loadBackgroundFollowUpStatus();
    if (section === 'security') {
      renderAccountSignInHistory();
      void loadLoginActivity();
    }
  }
  document.querySelectorAll('#settingsModal [data-settings-section]').forEach(button => {
    button.addEventListener('click', () => selectWorkspaceSettingsSection(button.dataset.settingsSection));
  });

  function openWorkspaceSettings() {
    setAccountIdVisibility(false);
    lockWorkspaceDataControls();
    const accountView = $('#accountView');
    const content = $('#settingsAccountContent');
    if (accountView.parentElement !== content) {
      for (const child of accountView.children) {
        child.dataset.settingsPanel = child.matches('.account-identity-section, .account-overview-grid') ? 'account'
          : child.matches('.account-storage-section') ? 'backups'
          : child.querySelector('#backgroundFollowUpTitle') ? 'automations' : 'security';
      }
      content.append(accountView);
    }
    accountView.classList.add('active');
    renderPasswordPage();
    renderAccountPage();
    settingsStorageLoaded = false;
    selectWorkspaceSettingsSection(passwordRecoveryMode ? 'security' : 'account');
    const modal = $('#settingsModal');
    if (!modal.open) modal.showModal();
    updateWorkspaceTitle();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (modal.open) renderGmailSyncStatus();
    }));
  }

  function setPasswordRecoveryMode(value) {
    passwordRecoveryMode = Boolean(value);
  }

  function openPasswordPage({ recovery = false } = {}) {
    passwordRecoveryMode = recovery;
    $('#changePasswordForm').reset();
    $('#changePasswordError').textContent = '';
    renderPasswordPage();
    showView('account');
    selectWorkspaceSettingsSection('security');
    $('#newPassword').focus();
  }
  const today = () => {
    const date = new Date();
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    return date.toISOString().slice(0, 10);
  };
  const localDateKey = date => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
  const addDays = (date, days) => {
    const result = new Date(`${date}T12:00:00`);
    result.setDate(result.getDate() + days);
    return result.toISOString().slice(0, 10);
  };
  const uid = () => (crypto?.randomUUID?.() || `id-${Date.now()}-${Math.random().toString(16).slice(2)}`);

  const SESSION_KEY = 'jeff-va-session-v1';
  const EMAIL_WEEK_FILTER_KEY = 'jeff-va-email-week-filter-v1';
  function weeklyActivityGoalStorageKey() {
    return `jeff-va-weekly-activity-goal-v1:${currentUser?.id || 'anonymous'}`;
  }
  function normalizeWeeklyActivityGoal(value) {
    const goal = Number(value);
    return Number.isInteger(goal) && goal >= 1 && goal <= 100 ? goal : null;
  }
  let data = emptyData();
  let clientTimeZones = new Map();
  let activeView = 'dashboard';
  let activeDashboardTab = 'client';
  let emailViewFilter = 'client';
  let emailSelectionMode = false;
  let applicationDateSort = 'all';
  let applicationViewMode = localStorage.getItem('jeff-va-application-view-v1') === 'board' ? 'board' : 'table';

  const selectedApplicationIds = new Set();
  let hiredDateSort = 'newest';
  let emailDateSort = localStorage.getItem(EMAIL_WEEK_FILTER_KEY) || 'all';
  let applicationDateFilter = '';
  let emailDateFilter = '';
  let interviewCalendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const contractEndedEmailSending = new Set();
  let pendingActiveClientId = null;
  let editingId = null;
  let hiredEditingId = null;
  let pendingDocumentFile = null;
  let pendingDocumentPreviewUrl = null;
  let pendingInvoiceFile = null;
  let pendingInvoiceClientId = null;
  let pendingInvoiceDetails = {};
  let pendingActivation = null;
  let toastTimer;
  let viewingClientDetails = false;

  function isAuthenticated() {
    return Boolean(currentUser);
  }

  function setAuthenticated(value) {
    $('#workspaceShell').hidden = !value;
    if (value) document.body.classList.add('authenticated');
    else {
      document.body.classList.remove('authenticated');
      if ($('#yearReviewDialog')?.open) $('#yearReviewDialog').close();
    }
  }

  function supabaseConfigured() {
    return Boolean(window.SUPABASE_URL && window.SUPABASE_ANON_KEY && window.supabase?.createClient);
  }

  function createRememberedAuthStorage() {
    const memory = new Map();
    const projectRef = new URL(window.SUPABASE_URL).hostname.split('.')[0];
    const storageKey = `jeff-va-auth-remembered-${projectRef}-v1`;
    const storage = {
      getItem(key) {
        try {
          return window.localStorage.getItem(key);
        } catch {}
        return memory.get(key) ?? null;
      },
      setItem(key, value) {
        memory.set(key, value);
        try { window.localStorage.setItem(key, value); } catch {}
      },
      removeItem(key) {
        memory.delete(key);
        try { window.localStorage.removeItem(key); } catch {}
      }
    };
    // Carry the current tab's login forward once. Remove the old copy so logout
    // cannot restore an obsolete session when the page opens again.
    try {
      const tabIdKey = 'jeff-va-auth-tab-id-v1';
      const tabId = window.sessionStorage.getItem(tabIdKey);
      if (tabId) {
        const oldKey = `jeff-va-auth-${tabId}`;
        const previous = window.sessionStorage.getItem(oldKey);
        if (!storage.getItem(storageKey) && previous) storage.setItem(storageKey, previous);
        window.sessionStorage.removeItem(oldKey);
        window.sessionStorage.removeItem(tabIdKey);
      }
      window.localStorage.removeItem(`sb-${projectRef}-auth-token`);
    } catch {}
    return { storage, storageKey };
  }

  function requireSupabase() {
    if (!supabaseConfigured()) throw new Error('Account sign-in is unavailable. Check the app configuration.');
    if (!supabaseClient) {
      rememberedSupabaseAuth = createRememberedAuthStorage();
      supabaseClient = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY, {
        auth: {
          persistSession: true,
          storage: rememberedSupabaseAuth.storage,
          storageKey: rememberedSupabaseAuth.storageKey,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      });
    }
    return supabaseClient;
  }

  function dedupeEmails(items = []) {
    const seen = new Set();
    return items.filter(item => {
      const key = item.source === 'gmail' && item.gmailId
        ? `gmail:${item.gmailId}`
        : `email:${item.id || `${item.from}|${item.to}|${item.subject}|${item.date}`}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  async function loadDataFromSupabase() {
    if (!currentUser) return emptyData();
    return workspaceStore.load();
  }

  function normalizeSavedWorkspace(saved) {
    const deletedGmailIds = Array.isArray(saved.deletedGmailIds) ? saved.deletedGmailIds : [];
    const deletedGmailIdSet = new Set(deletedGmailIds);
    const weeklyActivityGoal = normalizeWeeklyActivityGoal(saved.weeklyActivityGoal)
      ?? normalizeWeeklyActivityGoal(localStorage.getItem(weeklyActivityGoalStorageKey()));
    return {
      applications: Array.isArray(saved.applications) ? saved.applications : [],
      toApply: Array.isArray(saved.toApply) ? saved.toApply : [],
      dailyTasks: Array.isArray(saved.dailyTasks) ? saved.dailyTasks : [],
      clientTasks: Array.isArray(saved.clientTasks) ? saved.clientTasks : [],
      emailTaskAiUsage: saved.emailTaskAiUsage || null,
      socialTrends: Array.isArray(saved.socialTrends) ? saved.socialTrends : [],
      emails: dedupeEmails(Array.isArray(saved.emails) ? saved.emails : []).filter(item => !(item.source === 'gmail' && deletedGmailIdSet.has(item.gmailId))),
      deletedGmailIds,
      accountSignInHistory: Array.isArray(saved.accountSignInHistory) ? saved.accountSignInHistory : [],
      alerts: Array.isArray(saved.alerts) ? saved.alerts : [],
      clearedNotificationKeys: Array.isArray(saved.clearedNotificationKeys) ? saved.clearedNotificationKeys.filter(key => typeof key === 'string') : [],
      onboardingSubmissionIds: Array.isArray(saved.onboardingSubmissionIds) ? saved.onboardingSubmissionIds : [],
      emailTemplates: Array.isArray(saved.emailTemplates) ? saved.emailTemplates : [],
      personalDocuments: Array.isArray(saved.personalDocuments) ? saved.personalDocuments : [],
      invoices: Array.isArray(saved.invoices) ? saved.invoices : [],
      scripts: Array.isArray(saved.scripts) ? saved.scripts : [],
      workLinks: Array.isArray(saved.workLinks) ? saved.workLinks : [],
      walletEntries: Array.isArray(saved.walletEntries) ? saved.walletEntries : [],
      subscriptions: Array.isArray(saved.subscriptions) ? saved.subscriptions : [],
      weeklyActivityGoal
    };
  }

  function rememberLocalWriteStamp(updatedAt) {
    if (!updatedAt) return;
    lastLocalWriteStamps.add(updatedAt);
    if (lastLocalWriteStamps.size > MAX_LOCAL_WRITE_STAMPS) {
      const oldestStamp = lastLocalWriteStamps.values().next().value;
      if (oldestStamp !== undefined) lastLocalWriteStamps.delete(oldestStamp);
    }
  }

  function updateSaveIndicator(state) {
    const indicator = $('#saveIndicator');
    const label = $('#saveIndicatorText');
    if (!indicator || !label) return;
    if (saveIndicatorTimer) {
      clearTimeout(saveIndicatorTimer);
      saveIndicatorTimer = null;
    }
    indicator.className = `local-indicator is-${state}`;
    indicator.hidden = false;
    label.textContent = state === 'saving' ? 'Saving…' : state === 'saved' ? 'Changes saved' : 'Save failed';
    if (state === 'saved') {
      saveIndicatorTimer = setTimeout(() => {
        indicator.hidden = true;
        indicator.className = 'local-indicator';
        label.textContent = '';
        saveIndicatorTimer = null;
      }, 2200);
    }
  }

  function persist({ notifyOnError = true } = {}) {
    if (!currentUser || !supabaseClient || !dataReady || !supabaseDataLoaded) {
      console.warn('Skipped cloud save because the workspace is not ready.');
      if (currentUser) updateSaveIndicator('error');
      return Promise.resolve(false);
    }
    const snapshot = JSON.parse(JSON.stringify(data));
    const userId = currentUser.id;
    const client = supabaseClient;
    pendingPersistWrites += 1;
    persistWritePending = true;
    updateSaveIndicator('saving');
    let saved = false;
    const write = persistChain.then(async () => {
      if (!client || !userId) return;
      let lastError = null;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        let error = null;
        try { await workspaceStore.save(snapshot, userId); } catch (failure) { error = failure; }
        if (!error) {
          saved = true;
          return;
        }
        lastError = error;
        if (error.status === 409) break;
        if (attempt < 2) await new Promise(resolve => window.setTimeout(resolve, 350 * (attempt + 1)));
      }
      console.error('Workspace save failed:', lastError);
      if (notifyOnError) showActionResult({ title: 'Cloud save failed', message: lastError?.message || 'Your change could not be saved. Check your connection and try again.', status: 'error' });
      throw lastError || new Error('Cloud save failed.');
    });
    const result = write.then(() => true).catch(() => false).finally(() => {
      pendingPersistWrites = Math.max(0, pendingPersistWrites - 1);
      persistWritePending = pendingPersistWrites > 0;
      if (!pendingPersistWrites) updateSaveIndicator(saved ? 'saved' : 'error');
    });
    // Keep the queue alive after a failure, while allowing the caller that
    // initiated this save to know whether its snapshot reached the database.
    persistChain = result.then(() => undefined);
    // Keep the local Documents Excel copy current too. The function debounces
    // rapid edits, so this does not create a file for every keystroke.
    queueDocumentsBackup({ immediate: true });
    return result;
  }

  function startAuthTransition(title, copy, name = '') {
    const transition = $('#welcomeTransition');
    if (!transition || !transition.hidden) return;
    const titleElement = $('#welcomeTransitionTitle');
    titleElement.firstChild.textContent = title;
    const nameElement = $('#welcomeTransitionName');
    nameElement.hidden = !name;
    nameElement.textContent = name;
    $('#welcomeTransitionCopy').textContent = copy;
    transition.classList.remove('is-visible', 'is-leaving');
    transition.hidden = false;
    document.body.classList.add('auth-loading');
    welcomeTransitionStartedAt = performance.now();
    transition.classList.add('is-visible');
  }

  function startWelcomeTransition(user) {
    const metadata = user.user_metadata || {};
    const metadataName = [metadata.full_name, metadata.name, metadata.display_name]
      .find(value => typeof value === 'string' && value.trim());
    const displayName = metadataName || user.email?.split('@')[0] || 'there';
    startAuthTransition('Welcome back, ', 'Getting your workspace ready…', displayName.trim().split(/\s+/)[0] || 'there');
  }

  async function finishWelcomeTransition() {
    const transition = $('#welcomeTransition');
    if (!transition || transition.hidden) return;
    // Keep the welcome state visible long enough for its entrance animation to
    // complete, while still moving into the workspace quickly.
    const minimumDuration = 900;
    const elapsed = performance.now() - welcomeTransitionStartedAt;
    await new Promise(resolve => setTimeout(resolve, Math.max(0, minimumDuration - elapsed)));
    transition.classList.remove('is-visible');
    transition.classList.add('is-leaving');
    // Wait for the overlay itself, never the looping spinner inside it.
    const fades = transition.getAnimations().filter(animation => animation.transitionProperty === 'opacity');
    await Promise.allSettled(fades.map(animation => animation.finished));
    transition.hidden = true;
    transition.classList.remove('is-leaving');
    document.body.classList.remove('auth-loading');
  }

  async function waitForWorkspaceData(promise, timeoutMs = 15000) {
    let timeoutId;
    try {
      return await Promise.race([
        promise,
        new Promise((_, reject) => {
          timeoutId = window.setTimeout(() => reject(new Error('The workspace data request took too long.')), timeoutMs);
        })
      ]);
    } finally {
      if (timeoutId) window.clearTimeout(timeoutId);
    }
  }

  async function initializeSupabaseForUser(user, { showLoading = true, recordSignIn = false, showOverview = false } = {}) {
    if (!user) return;
    if (initializingUserId === user.id) {
      if (showLoading) startWelcomeTransition(user);
      return;
    }
    if (currentUser?.id === user.id && dataReady) {
      if (showLoading) {
        startWelcomeTransition(user);
        await finishWelcomeTransition();
      }
      return;
    }
    initializingUserId = user.id;
    const startupMessage = $('#workspaceStartup:not([hidden]) #workspaceStartupMessage');
    if (startupMessage) startupMessage.textContent = 'Loading workspace data…';
    if (showLoading) startWelcomeTransition(user);
    currentUser = user;
    clientTimeZones.clear();
    renderAccountAccess();
    dataReady = false;
    supabaseDataLoaded = false;
    if (showOverview && activeView !== 'weekly-report') showView('dashboard');
    subscribeToAppState(user.id);
    if (!applyReminderTimer) applyReminderTimer = setInterval(() => {
      if (!currentUser) return;
      if (dataReady && supabaseDataLoaded) {
        const autoRejectedApplications = processStaleApplications();
        if (autoRejectedApplications.length) {
          renderAll();
          persist();
          showApplicationRejectionNotice(autoRejectedApplications);
        }
      }
      scheduleYearReview();
      processDueApplyReminders();
      processDueInterviews();
      processDueDocumentEmailReminders();
      processContractEndedAlerts();
      refreshClientOnboardingAlerts();
    }, 60000);
    const loginStatus = $('#loginGoogleStatus');
    if (loginStatus) loginStatus.textContent = 'Signed in successfully. Loading your dashboard…';
    try {
      data = await waitForWorkspaceData(loadDataFromSupabase());
    } catch (error) {
      if (currentUser?.id !== user.id) return;
      console.error('Could not load workspace data:', error);
      data = emptyData();
      dataReady = false;
      supabaseDataLoaded = false;
      await finishWelcomeTransition();
      if (currentUser?.id !== user.id) return;
      initializingUserId = null;
      showActionResult({
        title: 'Could not load workspace data',
        message: `The request for your saved account data failed${error?.message ? `: ${error.message}` : '.'} Select OK to sign out, then sign in to try again.`,
        status: 'error',
        onAccept: () => {
          if (currentUser?.id === user.id) void signOutWorkspace({ scope: 'local' });
        }
      });
      renderAll();
      renderAccountPage();
      return;
    }

    supabaseDataLoaded = true;
    dataReady = true;
    if(workspaceStore.backend === 'd1') subscribeToAppState(user.id);
    let autoRejectedApplications = [];
    let workspaceRenderFailed = false;
    try {
      startNotificationRefreshTimer();
      startSavedEmailAiChecks();
      if (recordSignIn) recordAccountSignIn(user, activeAuthProvider);
      if (recordSignIn) void recordVerifiedLoginActivity();
      autoRejectedApplications = processStaleApplications();
      renderAll();
      renderAccountPage();
      void loadBackgroundFollowUpStatus(true);
    } catch (error) {
      workspaceRenderFailed = true;
      console.error('Workspace rendering failed after sign-in:', error);
      try {
        showActionResult({
          title: 'Dashboard could not finish loading',
          message: `You are signed in, but the dashboard could not finish rendering${error?.message ? `: ${error.message}` : '.'} Refresh the page to try again.`,
          status: 'error'
        });
      } catch (noticeError) {
        console.error('Could not show the dashboard loading error:', noticeError);
      }
    } finally {
      // Never leave the welcome screen or initialization lock active when an
      // optional dashboard renderer fails after authentication succeeds.
      await finishWelcomeTransition();
      initializingUserId = null;
    }
    if (currentUser?.id !== user.id) return;
    setAuthenticated(true);
    if (workspaceRenderFailed) return;
    scheduleYearReview();
    if (startupMessage) {
      startupMessage.textContent = 'Restoring your workspace…';
      // Let recovered fields receive focus while the loader still covers the page.
      $$('#workspaceShell > .content > .view').forEach(view => { view.inert = false; });
    }
    const resumedDraft=typeof browserDrafts!=='undefined'?await browserDrafts.restore():false;
    if (!passwordRecoveryMode && !resumedDraft && activeView==='applications' && localStorage.getItem(`${APPLICATION_DRAFT_KEY}:${user.id}`)) openClientModal();

    // Everything below is useful refresh work, but none of it is required to
    // enter the dashboard. Keep it outside the login critical path.
    window.setTimeout(async () => {
      let startupStage = 'processing workspace reminders';
      try {
        if (!currentUser || currentUser.id !== user.id) return;
        await processDueFollowUps();
        processDueApplyReminders();
        processDueInterviews();
        processDueDocumentEmailReminders();
        processContractEndedAlerts();
        renderAll();
        renderAccountPage();
        startupStage = 'refreshing client onboarding alerts';
        await refreshClientOnboardingAlerts();
        if (gmailAccessToken) {
          startupStage = 'syncing Gmail';
          startGmailSyncTimer();
          await syncGmail(true);
        }
        startupStage = 'saving workspace changes';
        await persist();
        scheduleAutomaticBackup();
        if (autoRejectedApplications.length) showApplicationRejectionNotice(autoRejectedApplications);
      } catch (error) {
        console.error(`Workspace refresh failed while ${startupStage}:`, error);
      }
    }, 0);
  }

  function subscribeToAppState(userId) {
    if (!supabaseClient || !userId) return;
    if (appStateChannel) supabaseClient.removeChannel(appStateChannel);
    if(typeof stopWorkspaceD1Sync === 'function') stopWorkspaceD1Sync();
    if(workspaceStore.backend === 'd1') { appStateChannel=null;startWorkspaceD1Sync(userId);return; }
    let refreshTimer = null, refreshing = false, refreshAgain = false;
    const active = () => dataReady && currentUser?.id === userId && appStateChannel === channel;
    const refresh = async () => {
      if (!active() || workspaceStore.backend === 'd1') return;
      if (refreshing) { refreshAgain = true; return; }
      refreshing = true;
      try {
        do {
          refreshAgain = false;
          const refreshed = await loadDataFromSupabase();
          if (!active() || persistWritePending) return;
          data = refreshed;
          renderAll();
        } while (refreshAgain && active());
      } catch (error) {
        console.error('Could not refresh live app state:', error);
      } finally { refreshing = false; }
    };
    const channel = supabaseClient.channel(`app-state-${userId}`).on('postgres_changes', {
      event: '*', schema: 'public', table: 'app_state', filter: `user_id=eq.${userId}`,
      // Local writes need only an acknowledgement, not another entire workspace.
      select: ['user_id', 'updated_at']
    }, (payload) => {
      if (!active()) return;
      const owner = payload?.new?.user_id || payload?.old?.user_id;
      if (owner && owner !== userId) return;
      const updatedAt = payload?.new?.updated_at;
      // perf: ignore the realtime echo from our own local write and any queued local save still in flight.
      if (updatedAt && lastLocalWriteStamps.has(updatedAt)) return;
      if (persistWritePending) return;
      // Older Realtime servers may still send the full row. Reuse it instead
      // of downloading the same workspace a second time.
      if (payload?.new?.data && typeof payload.new.data === 'object' && !Array.isArray(payload.new.data)) {
        data = workspaceStore.adopt(payload.new.data, userId);
        renderAll();
        return;
      }
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => { refreshTimer = null; void refresh(); }, 150);
    }).subscribe();
    appStateChannel = channel;
  }

  async function restoreSupabaseSession() {
    if (!supabaseConfigured()) return;
    const isFirstLoadInTab = sessionStorage.getItem(AUTH_TAB_READY_KEY) !== '1';
    sessionStorage.setItem(AUTH_TAB_READY_KEY, '1');
    const callbackParams = new URLSearchParams(`${window.location.search}&${window.location.hash.slice(1)}`);
    const isPasswordRecovery = callbackParams.get('type') === 'recovery';
    if(isPasswordRecovery)setPasswordRecoveryMode(true);
    const isAuthenticationCallback = callbackParams.has('code')
      || (callbackParams.has('access_token') && callbackParams.has('refresh_token'));
    const callbackKeys = ['error', 'error_description', 'access_token', 'refresh_token', 'code', 'type'];
    const hasCallbackParams = callbackKeys.some(key => callbackParams.has(key));
    const reportWeek = callbackParams.get('report_week');
    const callbackView = reportWeek && !isPasswordRecovery ? 'weekly-report' : 'dashboard';
    if (hasCallbackParams) {
      window.history.replaceState({ view: callbackView }, document.title, appViewPath(callbackView, reportWeek));
    }
    if (callbackParams.get('error')) {
      const description = callbackParams.get('error_description') || callbackParams.get('error');
      $('#loginError').textContent = description.includes('exchange external code')
        ? 'Google sign-in could not complete the authorization exchange. Check the OAuth client configuration.'
        : `Google sign-in failed: ${description}`;
      $('#loginGoogleStatus').textContent = 'Sign-in could not be completed. You can try again after correcting the provider settings.';
      return;
    }
    try {
      const client = requireSupabase();
      const accessToken = callbackParams.get('access_token');
      const refreshToken = callbackParams.get('refresh_token');
      const callbackCode = callbackParams.get('code');
      let callbackProviderSession = null;
      let { data: sessionData, error } = await client.auth.getSession();
      if (error) throw error;
      if (accessToken && refreshToken) {
        const callbackResult = await client.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
        if (callbackResult.error) throw callbackResult.error;
        callbackProviderSession = callbackResult.data?.session;
        ({ data: sessionData, error } = await client.auth.getSession());
        if (error) throw error;
      }
      if (callbackCode && !accessToken) {
        const exchangeResult = await client.auth.exchangeCodeForSession(callbackCode);
        if (exchangeResult.error) throw exchangeResult.error;
        callbackProviderSession = exchangeResult.data?.session;
        ({ data: sessionData, error } = await client.auth.getSession());
        if (error) throw error;
      }
      // Supabase's setSession restores dashboard credentials, but may omit
      // Google's provider tokens from the returned session. Keep the provider
      // grant from this callback before removing it from the URL.
      const googleSession = sessionData.session ? {
        ...sessionData.session,
        provider_token: callbackParams.get('provider_token') || callbackProviderSession?.provider_token || sessionData.session.provider_token,
        provider_refresh_token: callbackParams.get('provider_refresh_token') || callbackProviderSession?.provider_refresh_token || sessionData.session.provider_refresh_token
      } : null;
      captureGoogleSession(googleSession, isAuthenticationCallback);
      if (sessionData.session?.user) {
        activeAuthProvider = isPasswordRecovery ? 'email' : resolveAuthProvider(sessionData.session);
        if (isAuthenticationCallback && !isPasswordRecovery) {
          showView(callbackView, { updateUrl: false });
        }
        await initializeSupabaseForUser(sessionData.session.user, {
          showLoading: !isPasswordRecovery && isAuthenticationCallback,
          recordSignIn: isAuthenticationCallback && !isPasswordRecovery,
          showOverview: isAuthenticationCallback && !isPasswordRecovery
        });
        if (isPasswordRecovery) openPasswordPage({ recovery: true });
      }
      client.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_OUT' && currentUser) {
          clearGmailSession(currentUser.id);
          if(typeof browserDrafts!=='undefined')browserDrafts.signOut();
          dataReady = false;
          setAuthenticated(false);
          window.location.reload();
          return;
        }
        if (event !== 'SIGNED_IN' || !session?.user) return;
        // Password sign-in and OAuth callback restoration initialize the session
        // directly. Defer this fallback so those paths cannot start a second load.
        window.setTimeout(() => {
          if (currentUser || initializingUserId) return;
          activeAuthProvider = resolveAuthProvider(session);
          captureGoogleSession(session, true);
          initializeSupabaseForUser(session.user, {
            showLoading: !isPasswordRecovery && isFirstLoadInTab,
            recordSignIn: !isPasswordRecovery,
            showOverview: isAuthenticationCallback && !isPasswordRecovery
          });
        }, 0);
      });
    } catch (error) {
      console.error('Could not restore Supabase session:', error);
      $('#loginError').textContent = 'Google sign-in returned, but the session could not be restored. Check the authentication redirect URL.';
      $('#loginGoogleStatus').textContent = 'Sign-in could not be completed.';
    }
  }

  async function verifyPasswordForDataClear(password) {
    const userId = currentUser?.id, email = currentUser?.email;
    if (!userId || !email || !userHasPasswordIdentity() || !password) throw new Error('Enter your app account password.');
    const verifier = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'workspace-clear-verification' }
    });
    try {
      const result = await verifier.auth.signInWithPassword({ email, password });
      if (result.error || result.data?.user?.id !== userId) throw new Error('Password could not be verified. Check it and try again.');
      if (currentUser?.id !== userId) throw new Error('Your account changed. Close this window and try again.');
    } finally {
      await verifier.auth.signOut({ scope: 'local' }).catch(() => {});
    }
    return userId;
  }

  let workspaceDataClearGrant = null;
  let workspaceDataClearTimer;
  function lockWorkspaceDataControls() {
    workspaceDataClearGrant = null;
    clearTimeout(workspaceDataClearTimer);
    $('#clearDataButton').hidden = true;
    $('#unlockDataControlsButton').hidden = false;
  }

  async function unlockWorkspaceDataControls(password) {
    const userId = await verifyPasswordForDataClear(password);
    if (!$('#settingsModal').open) return;
    workspaceDataClearGrant = { userId, expiresAt: Date.now() + 120000 };
    $('#clearDataButton').hidden = false;
    $('#unlockDataControlsButton').hidden = true;
    workspaceDataClearTimer = setTimeout(lockWorkspaceDataControls, 120000);
  }

  async function clearSupabaseData() {
    const grant = workspaceDataClearGrant;
    lockWorkspaceDataControls();
    if (!grant || grant.expiresAt <= Date.now() || grant.userId !== currentUser?.id) throw new Error('Unlock data controls with your password first.');
    const verifiedUserId = grant.userId;
    if (!supabaseClient || currentUser?.id !== verifiedUserId) throw new Error('Sign in again before clearing data.');
    const paths = new Set();
    const collect = value => {
      if (!value || typeof value !== 'object') return;
      if (typeof value.storagePath === 'string' && value.storagePath.startsWith(verifiedUserId + '/')) paths.add(value.storagePath);
      Object.values(value).forEach(collect);
    };
    collect(data);
    for (const application of data.applications || []) for (const doc of application.documents || []) paths.add(doc.storagePath || `${verifiedUserId}/${doc.id}`);
    for (const path of paths) await deleteDocumentBlob(path);
    await workspaceStore.clear();
    if (currentUser?.id !== verifiedUserId) throw new Error('Your account changed. Reload to view the current workspace.');
    data = workspaceStore.adopt({}, verifiedUserId);
    supabaseDataLoaded = true;
  }

  function escapeHtml(value = '') {
    return String(value).replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
  }

  function formatDate(value) {
    if (!value) return 'No date';
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(value))
      ? new Date(`${value}T12:00:00`)
      : new Date(value);
    return Number.isNaN(date.getTime())
      ? String(value)
      : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
  }

  function relativeDate(value) {
    if (!value) return 'No date';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(date);
  }

  const inboxDateFormatter = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const inboxTimeFormatter = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

  function emailDate(value) {
    if (!value) return 'No date';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : inboxDateFormatter.format(date);
  }

  function emailTime(value) {
    if (!value) return '';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : inboxTimeFormatter.format(date);
  }

  function applicationAddedDate(item) {
    return item.createdAt || item.updatedAt || item.appliedDate;
  }

  function applicationAppliedDate(item) {
    return item.appliedDate || applicationAddedDate(item);
  }

  function activeSinceDate(item) {
    return item.activeAt || item.appliedDate;
  }

  function sortByDate(items, getDate, direction = 'newest') {
    const multiplier = direction === 'oldest' ? 1 : -1;
    return [...items].sort((a, b) => {
      const firstDate = new Date(getDate(a) || 0).getTime();
      const secondDate = new Date(getDate(b) || 0).getTime();
      const first = Number.isNaN(firstDate) ? 0 : firstDate;
      const second = Number.isNaN(secondDate) ? 0 : secondDate;
      return (first - second) * multiplier;
    });
  }

  function dateKey(value) {
    if (!value) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return String(value);
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : localDateKey(date);
  }

  function plural(number, word) { return `${number} ${word}${number === 1 ? '' : 's'}`; }

  function receivedEmails() {
    const deletedGmailIds = new Set(data.deletedGmailIds || []);
    return data.emails.filter(item => !isSentEmail(item)
      && !(item.source === 'gmail' && deletedGmailIds.has(item.gmailId)));
  }

  function isSentEmail(item) {
    if (item.direction === 'sent' || item.source === 'sent' || item.labelIds?.includes('SENT')) return true;
    const sender = extractEmailAddress(item.from);
    const ownAddresses = [currentUser?.email, ...(currentUser?.identities || []).map(identity => identity.identity_data?.email)]
      .filter(Boolean).map(email => String(email).trim().toLowerCase());
    return Boolean(sender && ownAddresses.includes(sender));
  }

  function manualApplicationStatusTimestamp(existing, nextStatus, now = new Date().toISOString()) {
    return existing && existing.status !== nextStatus ? now : existing?.manualStatusChangedAt || '';
  }

  function statusPill(status) {
    return `<span class="status-pill ${STATUS_CLASS[status] || ''}">${escapeHtml(STATUS_LABELS[status] || status)}</span>`;
  }

  function salaryCurrencySymbol(currency = 'USD') {
    return currency === 'PHP' ? '₱' : '$';
  }

  function formatSalaryAmount(amount, currency = 'USD', type = 'monthly', hoursPerWeek = 0) {
    const numeric = Number(amount || 0);
    const symbol = salaryCurrencySymbol(currency);
    if (!Number.isFinite(numeric) || numeric <= 0) return `${symbol}0`;
    if (type === 'hourly' && Number(hoursPerWeek) > 0) {
      return `${symbol}${Math.round(numeric * Number(hoursPerWeek) * 4).toLocaleString()} / month`;
    }
    return `${symbol}${Math.round(numeric).toLocaleString()}${type === 'monthly' ? ' / month' : ' / hour'}`;
  }

  function isInterviewToday(item) {
    return item.status === 'Interview' && dateKey(item.interviewDate) === today();
  }

  function isToProceedStatus(item) {
    return item.status === 'To Proceed' || item.status === 'To Proceeding';
  }

  function sortedApplications() {
    return [...data.applications].sort((a, b) => Number(Boolean(b.interviewPriority)) - Number(Boolean(a.interviewPriority)) || new Date(b.updatedAt || b.appliedDate) - new Date(a.updatedAt || a.appliedDate));
  }

  // Once a client's status is "Active client", they move to the Active Clients page and drop out
  // of the Applications tracker — this is the shared list both the Dashboard's recent table and
  // the Applications page itself pull from, so they stay in sync with each other.
  function pipelineApplications() {
    return data.applications.filter(item => item.status !== 'Active client' || item.activePendingDocument || item.activePendingEmail);
  }

  function processStaleApplications() {
    const todayDate = new Date(`${today()}T00:00:00`);
    const updatedAt = new Date().toISOString();
    const changedApplications = [];
    for (const application of data.applications) {
      if (!['Ongoing', 'Applied'].includes(application.status)) continue;
      const appliedDateKey = dateKey(application.appliedDate);
      if (!appliedDateKey) continue;
      const [year, month, day] = appliedDateKey.split('-').map(Number);
      const appliedDate = new Date(year, month - 1, day);
      if (Number.isNaN(appliedDate.getTime())
        || appliedDate.getFullYear() !== year
        || appliedDate.getMonth() !== month - 1
        || appliedDate.getDate() !== day) continue;
      const nextMonth = month;
      const lastDayOfNextMonth = new Date(year, nextMonth + 1, 0).getDate();
      const rejectionDate = new Date(year, nextMonth, Math.min(day, lastDayOfNextMonth));
      if (todayDate < rejectionDate) continue;
      application.status = 'Not selected';
      application.updatedAt = updatedAt;
      changedApplications.push(application);
    }
    return changedApplications;
  }

  function sortedPipelineApplications() {
    return sortByDate(pipelineApplications(), applicationAppliedDate);
  }
