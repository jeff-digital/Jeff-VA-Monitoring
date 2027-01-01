  // Shared shell only: navigation, dashboard controls, notifications, and layout.
  // Page-specific handlers live beside the page they control.
  document.addEventListener('submit', event => {
    if (event.target?.id === 'loginForm') return;
    if (event.target?.method === 'dialog' || event.target?.getAttribute('method') === 'dialog') return;
    event.preventDefault();
  });

  function isMobileLayout() {
    return window.matchMedia('(max-width: 1100px)').matches;
  }

  function openMobileSidebar() {
    if (!isMobileLayout()) return;
    const sidebar = $('#mainSidebar');
    const backdrop = $('#mobileSidebarBackdrop');
    sidebar.classList.add('open');
    sidebar.setAttribute('aria-hidden', 'false');
    backdrop.hidden = false;
    document.body.classList.add('mobile-sidebar-open');
    $('#mobileMenu').setAttribute('aria-expanded', 'true');
    $('#mobileMenu').setAttribute('aria-label', 'Close navigation');
    requestAnimationFrame(() => $('#mobileSidebarClose').focus());
  }

  function closeMobileSidebar({ restoreFocus = false } = {}) {
    const sidebar = $('#mainSidebar');
    const backdrop = $('#mobileSidebarBackdrop');
    const mobileLayout = isMobileLayout();
    const wasOpen = sidebar.classList.contains('open');
    sidebar.classList.remove('open');
    sidebar.setAttribute('aria-hidden', String(window.matchMedia('(max-width: 720px)').matches));
    backdrop.hidden = true;
    document.body.classList.remove('mobile-sidebar-open');
    $('#mobileMenu').setAttribute('aria-expanded', 'false');
    $('#mobileMenu').setAttribute('aria-label', 'Open navigation');
    $('#utilityMenu').classList.add('hidden');
    $('#utilityMenuButton').setAttribute('aria-expanded', 'false');
    if (restoreFocus && wasOpen && mobileLayout) $('#mobileMenu').focus();
  }

  const quickSearchPages = [
    { id: 'dashboard', label: 'Dashboard', detail: 'Your overview', icon: 'fa-house' },
    { id: 'salary-calculator', label: 'Salary calculator', detail: 'Convert pay and money between currencies, including Philippine pesos', icon: 'fa-calculator' },
    { id: 'applications', label: 'Applications', detail: 'Search and manage your pipeline', icon: 'fa-file-lines' },
    { id: 'inbox', label: 'Email inbox', detail: 'Open your email workspace', icon: 'fa-envelope' },
    { id: 'daily-task', label: 'Daily Tasks', detail: 'Review today’s tasks', icon: 'fa-list-check' },
    { id: 'to-apply', label: 'Application reminders', detail: 'Review application reminders', icon: 'fa-clipboard-list' },
    { id: 'hired', label: 'Clients', detail: 'View active and ended contracts', icon: 'fa-user-check' },
    { id: 'documents', label: 'Career tools', detail: 'Open your tools library', icon: 'fa-toolbox' },
    { id: 'subscriptions', label: 'Account subscriptions', detail: 'Paid accounts, expiry dates and renewal decisions', icon: 'fa-arrows-rotate' },
    { id: 'wallet', label: 'Wallet', detail: 'Income, expenses, salary and account balances', icon: 'fa-wallet' },
    { id: 'weekly-report', label: 'Weekly report', detail: 'Review or export this week’s report', icon: 'fa-calendar-week' },
    { id: 'settings', label: 'Settings', detail: 'Manage your workspace preferences', icon: 'fa-gear' }
  ];

  function renderQuickSearchResults(query = '') {
    const normalizedQuery = query.trim().toLowerCase();
    const matches = [];
    quickSearchPages.filter(page => !normalizedQuery || `${page.label} ${page.detail}`.toLowerCase().includes(normalizedQuery))
      .forEach(page => matches.push(`<button class="quick-search-result" type="button" role="option" data-quick-page="${page.id}"><i class="fa-solid ${page.icon}" aria-hidden="true"></i><span><strong>${escapeHtml(page.label)}</strong><small>${escapeHtml(page.detail)}</small></span><kbd>Page</kbd></button>`));
    const applications = data.applications.filter(item => !normalizedQuery
      ? true
      : [item.clientName, item.contact, item.role, item.platform, item.status].join(' ').toLowerCase().includes(normalizedQuery))
      .slice(0, normalizedQuery ? 6 : 5);
    applications.forEach(item => matches.push(`<button class="quick-search-result" type="button" role="option" data-quick-application="${escapeHtml(item.id)}"><i class="fa-regular fa-building" aria-hidden="true"></i><span><strong>${escapeHtml(item.clientName)}</strong><small>${escapeHtml([item.role, item.platform, item.status].filter(Boolean).join(' · '))}</small></span><kbd>Application</kbd></button>`));
    const emails = normalizedQuery
      ? data.emails.filter(item => [item.from, item.to, item.subject, item.body].join(' ').toLowerCase().includes(normalizedQuery)).slice(0, 5)
      : sortByDate(data.emails, item => item.date).slice(0, 3);
    emails.forEach(item => matches.push(`<button class="quick-search-result" type="button" role="option" data-quick-email="${escapeHtml(item.id)}"><i class="fa-regular fa-envelope" aria-hidden="true"></i><span><strong>${escapeHtml(item.subject || '(No subject)')}</strong><small>${escapeHtml(item.from || item.to || 'Email')}</small></span><kbd>${normalizedQuery ? 'Email' : 'Recent'}</kbd></button>`));
    $('#quickSearchResults').innerHTML = matches.length
      ? matches.join('')
      : '<p class="quick-search-empty">No matching pages, applications, or emails.</p>';
  }

  function openQuickSearch() {
    $('#quickSearchModal').showModal();
    $('#quickSearchInput').value = '';
    renderQuickSearchResults();
    setQuickSearchMode('app');
  }

  $('#openQuickSearch').addEventListener('click', openQuickSearch);
  $('#quickSearchInput').addEventListener('input', event => renderQuickSearchResults(event.target.value));
  function openWeeklyGoalSettings() {
    const savedGoal = normalizeWeeklyActivityGoal(data.weeklyActivityGoal)
      ?? normalizeWeeklyActivityGoal(localStorage.getItem(weeklyActivityGoalStorageKey()));
    $('#weeklyGoalInput').value = savedGoal ?? '';
    $('#saveWeeklyGoal').disabled = !$('#weeklyGoalInput').checkValidity();
    $('#weeklyGoalDialog').showModal();
    requestAnimationFrame(() => $('#weeklyGoalInput').focus());
  }
  $('#openWeeklyGoalDialog').addEventListener('click', openWeeklyGoalSettings);
  $('#weeklyGoalInput').addEventListener('input', event => {
    event.target.setCustomValidity('');
    $('#saveWeeklyGoal').disabled = !event.target.checkValidity();
  });
  $('#closeWeeklyGoalDialog')?.addEventListener('click', () => $('#weeklyGoalDialog').close());
  $('#cancelWeeklyGoal').addEventListener('click', () => $('#weeklyGoalDialog').close());
  $('#weeklyGoalForm').addEventListener('submit', event => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const goal = Number($('#weeklyGoalInput').value);
    if (!Number.isInteger(goal) || goal < 1 || goal > 100) {
      $('#weeklyGoalInput').setCustomValidity('Enter a whole number between 1 and 100.');
      form.reportValidity();
      return;
    }
    data.weeklyActivityGoal = goal;
    localStorage.setItem(weeklyActivityGoalStorageKey(), String(goal));
    $('#weeklyGoalDialog').close();
    if (activeView === 'weekly-report') renderWeeklyReport();
    else renderDashboard();
    persist();
    toast('Weekly application goal saved.');
  });
  $('#showKeyboardShortcuts').addEventListener('click', () => {
    $('#quickSearchModal').close();
    $('#shortcutsModal').showModal();
  });
  $('#closeShortcuts').addEventListener('click', () => $('#shortcutsModal').close());
  document.addEventListener('click', event => {
    const pageResult = event.target.closest('[data-quick-page]');
    const applicationResult = event.target.closest('[data-quick-application]');
    const emailResult = event.target.closest('[data-quick-email]');
    if (!pageResult && !applicationResult && !emailResult) return;
    $('#quickSearchModal').close();
    if (pageResult) {
      if (pageResult.dataset.quickPage === 'weekly-report') {
        showView('weekly-report');
        $('#weeklyReportTitle').focus({ preventScroll: true });
      } else if (pageResult.dataset.quickPage === 'salary-calculator') {
        openWorkspaceCalculator();
      } else if (pageResult.dataset.quickPage === 'settings') {
        openWorkspaceSettings();
      } else {
        showView(pageResult.dataset.quickPage);
      }
    } else if (applicationResult) {
      showView('applications');
      openClientModal(applicationResult.dataset.quickApplication, true);
    } else {
      showView('inbox');
      openEmailDetail(emailResult.dataset.quickEmail);
    }
  });
  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (!$('#quickSearchModal').open) openQuickSearch();
      return;
    }
    if ($('#quickSearchModal').open && !$('#quickAppSearchPanel').hidden && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
      const results = [...$('#quickSearchResults').querySelectorAll('.quick-search-result')];
      if (results.length) {
        event.preventDefault();
        const activeIndex = results.indexOf(document.activeElement);
        const nextIndex = event.key === 'ArrowDown'
          ? (activeIndex + 1) % results.length
          : activeIndex < 0 ? results.length - 1 : (activeIndex - 1 + results.length) % results.length;
        results[nextIndex].focus();
      }
      return;
    }
    const target = event.target;
    const isTyping = target instanceof HTMLElement
      && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
    if (activeView === 'weekly-report' && !isTyping && !event.altKey && !event.ctrlKey && !event.metaKey
      && !document.querySelector('dialog[open]') && (target === document.body || target === $('#weeklyReportTitle'))
      && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault();
      selectWeeklyReportWeek(weeklyReportOffset + (event.key === 'ArrowLeft' ? -1 : 1));
      return;
    }
    if (isTyping || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('dialog[open]')) return;
    if (event.key === '/') {
      event.preventDefault();
      if (activeView !== 'applications') showView('applications');
      $('#applicationSearch').focus();
    } else if (event.key.toLowerCase() === 'n' && activeView === 'wallet') {
      event.preventDefault();
      openWalletEntry();
    } else if (event.key.toLowerCase() === 'n' && !['inbox', 'daily-task'].includes(activeView)) {
      event.preventDefault();
      if (activeView !== 'applications') showView('applications');
      openClientModal();
    }
  });

  $$('.nav-link').forEach(link => link.addEventListener('click', event => {
    event.preventDefault();
    showView(link.dataset.view);
  }));
  $$('[data-go-to]').forEach(button => button.addEventListener('click', () => {
    showView(button.dataset.goTo);
  }));
  $('.brand').addEventListener('click', event => {
    event.preventDefault();
    showView('dashboard');
  });
  $('#openAddModal').addEventListener('click', () => openClientModal());

  document.addEventListener('click', event => {
    const dashboardTab = event.target.closest('[data-dashboard-tab]');
    const previousInterviewMonth = event.target.closest('#previousInterviewMonth');
    const nextInterviewMonth = event.target.closest('#nextInterviewMonth');
    const calendarClientButton = event.target.closest('[data-calendar-client]');
    const notificationFilterButton = event.target.closest('[data-notification-filter]');
    const notificationActionButton = event.target.closest('[data-alert-action]');
    const alertOpenButton = event.target.closest('[data-alert-open]');

    if (dashboardTab) {
      if (dashboardTab.dataset.dashboardTab === 'application') closeClientDashboardDrawer();
      activeDashboardTab = dashboardTab.dataset.dashboardTab;
      $$('[data-dashboard-tab]').forEach(tab => {
        const selected = tab === dashboardTab;
        tab.classList.toggle('active', selected);
        tab.setAttribute('aria-selected', String(selected));
        tab.tabIndex = selected ? 0 : -1;
      });
      $$('[data-dashboard-panel]').forEach(panel => {
        panel.hidden = panel.dataset.dashboardPanel !== activeDashboardTab;
      });
      $('#pageEyebrow').textContent = activeDashboardTab === 'client' ? 'CLIENT WORKSPACE' : 'YOUR PIPELINE';
      $('#pageTitle').textContent = activeDashboardTab === 'client' ? 'Client Dashboard' : 'Application Dashboard';
      updateWorkspaceTitle();
      maybeReviewApplicationProgress();
      return;
    }
    if (notificationFilterButton) {
      setNotificationFilter(notificationFilterButton.dataset.notificationFilter);
      return;
    }
    if (notificationActionButton) {
      handleNotificationAction(notificationActionButton.dataset.alertId, notificationActionButton.dataset.alertAction);
      return;
    }
    if (previousInterviewMonth) {
      interviewCalendarMonth = new Date(interviewCalendarMonth.getFullYear(), interviewCalendarMonth.getMonth() - 1, 1);
      renderInterviewCalendar();
      return;
    }
    if (nextInterviewMonth) {
      interviewCalendarMonth = new Date(interviewCalendarMonth.getFullYear(), interviewCalendarMonth.getMonth() + 1, 1);
      renderInterviewCalendar();
      return;
    }
    if (calendarClientButton) {
      openClientModal(calendarClientButton.dataset.calendarClient, true);
      return;
    }
    if (alertOpenButton) {
      const alert = (data.alerts || []).find(item => item.id === alertOpenButton.dataset.alertOpen);
      if (alert) {
        alert.unread = false;
        persist();
        renderAlerts();
      }
      closeNotifications();
      if (alert?.type === 'invoice-due' || alert?.type === 'invoice-review') {
        const client=data.applications.find(item=>item.id===alert.applicationId);
        if(client){showView('hired');renderHiredDetail(client);selectClientDetailTab('invoices');selectClientInvoiceList(alert.type==='invoice-due'?'unpaid':'drafts');}
      } else if (alert?.type === 'invoice-ready' && alert.invoiceDraftId) {
        const client = data.applications.find(item => item.id === alert.applicationId);
        if (client) { showView('hired'); renderHiredDetail(client); selectClientDetailTab('invoices'); openInvoiceDraftPreview(alert.invoiceDraftId); }
        else toast('The client for this invoice is no longer available.');
      } else if (alert?.type?.startsWith('task-') && alert.taskId) {
        showView('daily-task');
        const taskDate = $('#dailyTaskDate');
        if (taskDate && alert.taskDate) taskDate.value = alert.taskDate;
        renderDailyTasks();
        requestAnimationFrame(() => $(`[data-daily-task-open="${CSS.escape(alert.taskId)}"]`)?.focus());
      } else if (alert?.type?.startsWith('client-task-') && alert.applicationId) {
        const client = data.applications.find(candidate => candidate.id === alert.applicationId);
        if (client) {
          showView('hired');
          renderHiredDetail(client);
          selectClientDetailTab('tasks');
        }
      } else if (alert?.type?.startsWith('contract-ending-') && alert.applicationId) {
        const client = data.applications.find(candidate => candidate.id === alert.applicationId);
        if (client) {
          showView('hired');
          renderHiredDetail(client);
        }
      } else if (alert?.type === 'contract-ended' && alert.applicationId) {
        const item = data.applications.find(candidate => candidate.id === alert.applicationId);
        // perf: let the manual review flow retry a prior failure instead of auto-retrying on every render.
        if (item && alert.emailSent === false && !item.contractEndedEmailSentAt) {
          alert.emailSent = undefined;
          showView('hired');
          renderHiredDetail(item);
          sendContractEndedEmail(item, alert);
          return;
        }
        if (item) {
          showView('hired');
          renderHiredDetail(item);
        }
      } else if (alert?.type === 'to-apply' || alert?.id?.startsWith('to-apply|due|')) {
        showView('to-apply');
      } else if (alert?.type?.startsWith('subscription-')) {
        showView('subscriptions');
        if ((data.subscriptions || []).some(item => item.id === alert.subscriptionId)) openSubscriptionEditor(alert.subscriptionId);
      } else if (alert?.type?.startsWith('wallet-payment-')) {
        showView('wallet');
        renderWallet();
        requestAnimationFrame(() => $(`[data-wallet-actions="${CSS.escape(alert.walletEntryId || '')}"]`)?.focus());
      } else if (['active-client-email', 'active-client-email-review', 'application-email', 'application-email-closed'].includes(alert?.type)) {
        showView('inbox');
        if (data.emails.some(email => email.id === alert.emailId)) openEmailDetail(alert.emailId);
        else if (alert.applicationId) {
          const client = data.applications.find(item => item.id === alert.applicationId);
          if (alert.type === 'active-client-email' && client) {
            showView('hired');
            renderHiredDetail(client);
          } else {
            showView('applications');
            openClientModal(alert.applicationId, true);
          }
        }
      } else if (alert?.type === 'interview' && alert.applicationId) {
        showView('applications');
        openClientModal(alert.applicationId, true);
      } else if ((alert?.type === 'document-email-reminder' || alert?.type === 'onboarding-submission') && alert.applicationId) {
        const client = data.applications.find(item => item.id === alert.applicationId);
        if (client) {
          showView('hired');
          renderHiredDetail(client);
        }
      } else {
        showView('inbox');
      }
    }
  });

  document.addEventListener('keydown', event => {
    const currentTab = event.target.closest('[data-dashboard-tab]');
    if (!currentTab) return;
    const tabs = $$('[data-dashboard-tab]');
    const currentIndex = tabs.indexOf(currentTab);
    let nextIndex = currentIndex;
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabs.length - 1;
    else return;
    event.preventDefault();
    tabs[nextIndex].focus();
    tabs[nextIndex].click();
  });

  $('#notificationButton').addEventListener('click', openNotifications);
  $('#markAlertsRead').addEventListener('click', markAlertsRead);
  $('#clearAlerts').addEventListener('click', clearAlerts);
  $('#utilityMenuButton').addEventListener('click', () => {
    const menu = $('#utilityMenu');
    const willOpen = menu.classList.contains('hidden');
    menu.classList.toggle('hidden', !willOpen);
    $('#utilityMenuButton').setAttribute('aria-expanded', String(willOpen));
  });
  document.addEventListener('click', event => {
    if (!event.target.closest('#notificationMenu')) {
      closeNotifications();
    }
    if (!event.target.closest('.sidebar-utility-menu')) {
      $('#utilityMenu').classList.add('hidden');
      $('#utilityMenuButton').setAttribute('aria-expanded', 'false');
    }
  });

  $('#exportButton').addEventListener('click', exportBackup);
  $('#exportFullWorkspaceBackup').addEventListener('click', exportFullWorkspaceBackup);
  $('#backupInput').addEventListener('change', event => restoreBackup(event.target.files[0]));
  $('#settingsButton').addEventListener('click', openWorkspaceSettings);
  $('#toggleAccountUserId').addEventListener('click', () => setAccountIdVisibility(!accountIdVisible));
  $('#closeSettingsModal').addEventListener('click', () => $('#settingsModal').close());
  $('#settingsModal').addEventListener('close', () => {
    updateWorkspaceTitle();
    setAccountIdVisibility(false);
    lockWorkspaceDataControls();
    const mobileMenu = $('#mobileMenu');
    const focusTarget = mobileMenu && getComputedStyle(mobileMenu).display !== 'none'
      ? mobileMenu
      : $('#utilityMenuButton');
    focusTarget.focus();
  });
  $('#autoBackupFrequency').addEventListener('change', event => {
    localStorage.setItem('jeff-va-auto-backup-frequency-v1', event.target.value);
    localStorage.removeItem('jeff-va-auto-backup-last-run-v1');
    scheduleAutomaticBackup();
  });
  let clearingWorkspace = false;
  $('#unlockDataControlsButton').addEventListener('click', () => {
    $('#clearWorkspaceForm').reset();
    $('#clearWorkspaceError').textContent = '';
    const hasPassword = userHasPasswordIdentity();
    $('#clearWorkspacePassword').disabled = !hasPassword;
    $('#confirmClearWorkspace').disabled = !hasPassword;
    $('#clearWorkspaceHelp').textContent = hasPassword
      ? 'Enter your app account password to continue.'
      : 'Set an app password in Settings → Password before clearing data. Your Google password cannot be used here.';
    $('#clearWorkspaceModal').showModal();
  });
  $('#clearWorkspaceModal').addEventListener('close', () => $('#clearWorkspaceForm').reset());
  $('#clearWorkspaceModal').addEventListener('cancel', event => { if (clearingWorkspace) event.preventDefault(); });
  $('#clearWorkspaceForm').addEventListener('submit', async event => {
    if (event.submitter?.value === 'cancel') return;
    event.preventDefault();
    if (clearingWorkspace) return;
    clearingWorkspace = true;
    $('#confirmClearWorkspace').disabled = true;
    $('#cancelClearWorkspace').disabled = true;
    $('#clearWorkspaceError').textContent = '';
    const password = $('#clearWorkspacePassword').value;
    $('#clearWorkspacePassword').value = '';
    try {
        await unlockWorkspaceDataControls(password);
        $('#clearWorkspaceModal').close();
        $('#clearDataButton').focus();
    } catch (error) {
      $('#clearWorkspaceError').textContent = 'Could not unlock data controls. Check your app password and connection, then try again.';
    } finally {
      clearingWorkspace = false;
      $('#confirmClearWorkspace').disabled = false;
      $('#cancelClearWorkspace').disabled = false;
    }
  });

  $('#clearDataButton').addEventListener('click', async () => {
    if (clearingWorkspace) return;
    if (!(await appConfirm('Clear every application, imported email, and attached document from your account? Export a backup first. This cannot be undone.', { title: 'Clear workspace data', confirmLabel: 'Clear all data', danger: true }))) return;
    if (clearingWorkspace) return;
    clearingWorkspace = true;
    try {
      await clearSupabaseData();
      persist();
      renderAll();
      $('#settingsModal').close();
      showActionResult({ title: 'Workspace data cleared', message: 'All applications, imported email, and attached documents were removed from Supabase.' });
    } catch {
      showActionResult({ title: 'Could not clear workspace data', message: 'Unlock data controls again and check your connection before retrying.', status: 'error' });
    } finally {
      clearingWorkspace = false;
    }
  });

  $('#mobileMenu').addEventListener('click', () => {
    if ($('#mainSidebar').classList.contains('open')) closeMobileSidebar({ restoreFocus: true });
    else openMobileSidebar();
  });
  $('#mobileSidebarClose').addEventListener('click', () => closeMobileSidebar({ restoreFocus: true }));
  $('#mobileSidebarBackdrop').addEventListener('click', () => closeMobileSidebar({ restoreFocus: true }));
  document.addEventListener('click', event => {
    if (!event.target.closest('#exportButton, #backupInput, #settingsButton, #logoutButton')) return;
    closeMobileSidebar();
  });
  // Tablet browser chrome and keyboards can resize the viewport mid-interaction.
  for (const breakpoint of ['(max-width: 720px)', '(max-width: 1100px)']) {
    window.matchMedia(breakpoint).addEventListener('change', () => closeMobileSidebar());
  }
  const desktopSidebarToggle = $('#desktopSidebarToggle');
  desktopSidebarToggle.addEventListener('click', () => {
    const collapsed = document.body.classList.toggle('sidebar-collapsed');
    desktopSidebarToggle.setAttribute('aria-expanded', String(!collapsed));
    desktopSidebarToggle.setAttribute('aria-label', collapsed ? 'Expand sidebar' : 'Minimize sidebar');
    desktopSidebarToggle.textContent = collapsed ? '›' : '‹';
    localStorage.setItem('jeff-va-sidebar-collapsed', String(collapsed));
  });
  if (localStorage.getItem('jeff-va-sidebar-collapsed') === 'true') {
    document.body.classList.add('sidebar-collapsed');
    desktopSidebarToggle.setAttribute('aria-expanded', 'false');
    desktopSidebarToggle.setAttribute('aria-label', 'Expand sidebar');
    desktopSidebarToggle.textContent = '›';
  }

  window.addEventListener('focus', () => {
    if (currentUser && gmailAccessToken) syncGmail(true);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && currentUser && gmailAccessToken) syncGmail(true);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && $('#mainSidebar').classList.contains('open')) {
      event.preventDefault();
      closeMobileSidebar({ restoreFocus: true });
    }
  });

  closeMobileSidebar();
