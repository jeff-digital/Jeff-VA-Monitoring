  function renderNavCount(id, count, description) {
    const badge = $('#' + id);
    const label = `${count} ${description}`;
    badge.textContent = count > 99 ? '99+' : String(count);
    badge.title = label;
    badge.setAttribute('role', 'img');
    badge.setAttribute('aria-label', label);
    badge.closest('.nav-link').title = `${badge.closest('.nav-link').querySelector('.nav-label').textContent} · ${label}`;
  }

  function updateWeekNavigationCounts() {
    const applicationRange = applicationDateSort && applicationDateSort !== 'all' ? weekRange(Number(applicationDateSort)) : null;
    const emailRange = emailDateSort === 'all' ? null : weekRange(Number(emailDateSort));
    const relevantReceivedEmails = receivedEmails();
    const applicationCount = !applicationDateSort || applicationDateSort === 'all'
      ? pipelineApplications().length
      : pipelineApplications().filter(item => isInWeeklyRange(applicationAppliedDate(item), applicationRange)).length;
    const emailCount = emailDateSort === 'all'
      ? relevantReceivedEmails.length
      : relevantReceivedEmails.filter(item => isInWeeklyRange(item.date, emailRange)).length;
    renderNavCount('navApplicationCount', applicationCount, applicationRange ? 'applications in the selected week' : 'applications in the pipeline');
    renderNavCount('navEmailCount', emailCount, emailRange ? 'received emails in the selected week' : 'received emails');
  }

  function updateToApplyAttention() {
    const hasUnfinishedApplications = (data.toApply || []).some(item => item.dueDate && item.dueDate <= today());
    const link = $('[data-view="to-apply"]');
    link.classList.toggle('to-apply-attention', hasUnfinishedApplications);
    link.setAttribute('aria-label', hasUnfinishedApplications ? 'To Apply - action needed' : 'To Apply');
  }

  function renderCurrentView() {
    const viewName = typeof activeView !== 'undefined' ? activeView : (localStorage.getItem(ACTIVE_VIEW_KEY) || 'dashboard');
    workspaceStore.activatePage(viewName === 'weekly-report' ? 'dashboard' : viewName);
    switch (viewName) {
      case 'dashboard':
        renderClientDashboard();
        renderDashboard();
        break;
      case 'weekly-report':
        renderWeeklyReport();
        break;
      case 'daily-task':
        renderDailyTasks();
        break;
      case 'applications':
        renderApplications();
        break;
      case 'to-apply':
        renderToApplyList();
        break;
      case 'hired':
        renderHired();
        break;
      case 'inbox':
        renderEmails();
        break;
      case 'documents':
        renderPersonalDocuments();
        renderScripts();
        renderWorkLinks();
        renderInvoiceList();
        break;
      case 'wallet':
        renderWallet();
        break;
      case 'subscriptions':
        renderSubscriptions();
        void loadBackgroundFollowUpStatus();
        break;
      case 'news':
        if (!newsLoading && (!newsLastLoaded || Date.now() - newsLastLoaded >= 3600000)) loadNews({ reset: true });
        break;
      case 'social-trends':
        renderSocialTrends();
        break;
      case 'account':
        renderAccountPage();
        break;
    }
  }

  const inboxSeenEmailIds = new Map();

  function updateInboxAttention() {
    const dot = $('#navEmailNewDot');
    if (!dot) return;
    if (!currentUser?.id || !dataReady || !supabaseDataLoaded) {
      dot.hidden = true;
      return;
    }
    const userId = currentUser.id;
    const key = `jeff-va-inbox-seen-v1:${userId}`;
    const ids = receivedEmails().map(item => String(item.gmailId || item.id || '')).filter(Boolean);
    if (!inboxSeenEmailIds.has(userId)) {
      let saved;
      try { saved = JSON.parse(localStorage.getItem(key)); } catch {}
      inboxSeenEmailIds.set(userId, Array.isArray(saved) ? new Set(saved) : null);
    }
    // Establish a baseline once; opening the inbox acknowledges every received
    // message regardless of the currently selected date or Sent/Received tab.
    if (!inboxSeenEmailIds.get(userId) || activeView === 'inbox') {
      inboxSeenEmailIds.set(userId, new Set(ids));
      try { localStorage.setItem(key, JSON.stringify(ids)); } catch {}
    }
    const seen = inboxSeenEmailIds.get(userId);
    dot.hidden = !ids.some(id => !seen.has(id));
  }

  function renderAll() {
    if ($('#quickSearchModal')?.open && typeof refreshResearchChatAccount === 'function') refreshResearchChatAccount();
    if (typeof scheduleSavedEmailAiCheck === 'function') scheduleSavedEmailAiCheck();
    // perf: keep match caches until the application snapshot changes, instead of blowing them away on every rerender.
    invalidateApplicationMatchCaches();
    processContractEndedAlerts();
    renderCurrentView();
    updateWeekNavigationCounts();
    updateInboxAttention();
    renderNavCount('navToApplyCount', (data.toApply || []).filter(item => item.dueDate === today()).length, 'application reminders due today');
    updateToApplyAttention();
    renderNavCount('navHiredCount', hiredClients().filter(isActiveContract).length, 'clients with active contracts');
    renderNavCount('navSubscriptionsCount', (data.subscriptions || []).filter(item => ['soon', 'expired'].includes(subscriptionStatus(item).key)).length, 'subscriptions expiring soon or expired');
    $('#settingsAppCount').textContent = data.applications.length;
    $('#settingsEmailCount').textContent = receivedEmails().length;
    const autoBackupFrequency = $('#autoBackupFrequency');
    if (autoBackupFrequency) autoBackupFrequency.value = localStorage.getItem('jeff-va-auto-backup-frequency-v1') || 'off';
    renderAlerts();
    renderWeeklyReportAvailability();
    $$('.nav-count').forEach(count => count.classList.toggle('is-zero', Number(count.textContent) === 0));
  }

  function showView(view, { updateUrl = true, weekStart } = {}) {
    if (view === 'password') view = 'account';
    if (!APP_VIEW_SET.has(view)) view = 'dashboard';
    if (view === 'account' && !hasAccountSettingsAccess()) view = 'dashboard';
    if (view !== 'dashboard') closeClientDashboardDrawer();
    if (view === 'account') {
      localStorage.setItem(ACTIVE_VIEW_KEY, view);
      if (updateUrl && window.location.pathname !== appViewPath(view)) {
        window.history.pushState({ view }, '', appViewPath(view));
      }
      openWorkspaceSettings();
      return;
    }
    const isWeeklyReport = view === 'weekly-report';
    if (isWeeklyReport && weekStart === undefined && !updateUrl) weekStart = weeklyReportStartFromPath(window.location.pathname);
    const path = appViewPath(view, weekStart);
    if (updateUrl && (window.location.pathname !== path || window.location.search || window.location.hash)) {
      window.history.pushState({ view }, '', path);
    } else if (isWeeklyReport && window.location.pathname !== path) {
      window.history.replaceState({ view }, '', `${path}${window.location.search}${window.location.hash}`);
    }
    const wasWeeklyReport = activeView === 'weekly-report';
    localStorage.setItem(ACTIVE_VIEW_KEY, view);
    activeView = view;
    updateInboxAttention();
    if (view === 'applications') {
      applicationDateSort = '0';
      applicationDateFilter = '';
      $('#applicationDateSort').value = '0';
      $('#applicationDateFilter').value = '';
      $('#statusFilter').value = 'Applied';
    }
    if (view === 'hired') {
      showingHiredClientList = true;
      hiredEditingId = null;
    }
    // perf: render the requested view on entry while renderAll skips inactive pages.
    if (view !== 'inbox') renderCurrentView();
    const labels = { dashboard: [activeDashboardTab === 'client' ? 'CLIENT WORKSPACE' : 'YOUR PIPELINE', activeDashboardTab === 'client' ? 'Client Dashboard' : 'Application Dashboard'], 'daily-task': ['', 'Daily Tasks'], applications: ['', 'Applications'], 'to-apply': ['APPLICATION PIPELINE', 'To Apply'], news: ['', 'News'], 'social-trends': ['', 'Social Trends'], hired: ['', 'Active Clients'], inbox: ['', 'Email'], documents: ['', 'Career Tools'], account: ['', 'Account'] };
    labels.wallet = ['', 'Wallet'];
    labels.subscriptions = ['', 'Account subscriptions'];
    labels['weekly-report'] = ['', 'Weekly report'];
    $('#pageEyebrow').textContent = labels[view][0];
    $('#pageTitle').textContent = labels[view][1];
    $('#pageEyebrow').hidden = !labels[view][0];
    $('#pageTitle').hidden = isWeeklyReport;
    $('#hiredCountLabel').hidden = view !== 'hired' || !showingHiredClientList;
    $('#hiredHeaderSummary').hidden = view !== 'hired' || !showingHiredClientList;
    $('#applicationWeekDate').hidden = view !== 'applications';
    $('#toApplyCountLabel').hidden = view !== 'to-apply';
    $('#emailWeekDate').hidden = view !== 'inbox';
    $('#dailyTaskHeaderDate').hidden = view !== 'daily-task';
    $$('.view').forEach(panel => panel.classList.toggle('active', panel.dataset.viewPanel === view));
    if (isWeeklyReport || wasWeeklyReport) watchWeeklyReportSections(isWeeklyReport);
    $$('.nav-link').forEach(link => {
      const isCurrentRoute = link.dataset.view === view;
      link.classList.toggle('active', isCurrentRoute);
      if (isCurrentRoute) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    // The header Add client action belongs exclusively to the Applications view.
    // Keep it hidden everywhere else, including when navigating from the sidebar.
    const addClientButton = $('#openAddModal');
    addClientButton.hidden = activeView !== 'applications';
    addClientButton.setAttribute('aria-hidden', String(activeView !== 'applications'));
    $('#walletAddEntry').hidden = activeView !== 'wallet';
    $('#addSubscription').hidden = activeView !== 'subscriptions';
    $('#addToApplyButton').hidden = activeView !== 'to-apply';
    const gmailHeaderActions = $('#gmailHeaderActions');
    gmailHeaderActions?.classList.toggle('hidden', activeView !== 'inbox');
    closeMobileSidebar({ restoreFocus: window.matchMedia('(max-width: 720px)').matches });
    window.scrollTo({ top: 0, behavior: view === 'inbox' || isWeeklyReport ? 'instant' : 'smooth' });
    if (isWeeklyReport && window.location.hash) {
      const anchor = window.location.hash.slice(1);
      requestAnimationFrame(() => {
        if (activeView === 'weekly-report') scrollToWeeklyReportSection(document.getElementById(anchor), 'instant');
      });
    }
    if (view === 'inbox') {
      const userId = currentUser?.id;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (activeView !== 'inbox' || currentUser?.id !== userId) return;
        renderCurrentView();
        if (userId) requestAnimationFrame(() => {
          if (activeView === 'inbox' && currentUser?.id === userId) void syncGmail(true);
        });
      }));
    }
  }

