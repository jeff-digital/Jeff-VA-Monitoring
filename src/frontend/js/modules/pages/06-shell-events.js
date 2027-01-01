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
    { id: 'dashboard', label: 'Dashboard', detail: 'Your overview', icon: 'house' },
    { id: 'salary-calculator', label: 'Salary calculator', detail: 'Convert pay between currencies', icon: 'calculator' },
    { id: 'applications', label: 'Applications', detail: 'Search and manage your pipeline', icon: 'file-lines' },
    { id: 'inbox', label: 'Email inbox', detail: 'Open your email workspace', icon: 'envelope' },
    { id: 'daily-task', label: 'Daily Tasks', detail: 'Review today’s tasks', icon: 'list-check' },
    { id: 'to-apply', label: 'Application reminders', detail: 'Review application reminders', icon: 'clipboard-list' },
    { id: 'hired', label: 'Clients', detail: 'View active and ended contracts', icon: 'user-check' },
    { id: 'documents', label: 'Career tools', detail: 'Open your tools library', icon: 'toolbox' },
    { id: 'subscriptions', label: 'Account subscriptions', detail: 'Paid accounts, expiry dates and renewal decisions', icon: 'arrows-rotate' },
    { id: 'wallet', label: 'Wallet', detail: 'Income, expenses, salary and account balances', icon: 'wallet' },
    { id: 'weekly-report', label: 'Weekly report', detail: 'Review or export this week’s report', icon: 'calendar-week' },
    { id: 'settings', label: 'Settings', detail: 'Manage your workspace preferences', icon: 'gear' }
  ];

  function quickResultIcon(name) {
    const paths = {
      house: 'M2 11 12 3l10 8M5 9v12h5v-7h4v7h5V9',
      calculator: 'M5 2h14v20H5zM8 6h8M9 11h.1m5.9 0h.1M9 15h.1m5.9 0h.1M9 19h.1m5.9 0h.1',
      'file-lines': 'M5 2h10l4 4v16H5zM14 2v5h5M9 11h6m-6 4h6',
      envelope: 'M2 5h20v14H2zM2 6l10 8L22 6',
      'list-check': 'M2 6l2 2 4-5M2 16l2 2 4-5M11 6h10m-10 10h10',
      'clipboard-list': 'M9 4H5v18h14V4h-4M9 2h6v5H9zM9 12h6m-6 5h6',
      'user-check': 'M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 21a7 7 0 0 1 14 0m-1-10 2 2 5-5',
      toolbox: 'M2 7h20v13H2zM8 7V4h8v3M2 12h20M8 11v3m8-3v3',
      'arrows-rotate': 'M3 10a9 9 0 0 1 17-2l1 1V4m0 5h-5M21 14a9 9 0 0 1-17 2l-1-1v5m0-5h5',
      wallet: 'M20 8H5a2 2 0 0 1 0-4h13v4M3 6v14h17V8M21 12h-6v4h6z',
      'calendar-week': 'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M7 15h10',
      gear: 'M3 6h4m4 0h10M3 18h10m4 0h4M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
      building: 'M4 21V3h11v18M15 10h5v11M2 21h20M8 7h3m-3 4h3m-3 4h3',
      next: 'M9 6l6 6-6 6'
    };
    return `<svg data-icon="${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
  }

  // Keep just the three newest messages. Preserve inbox order for equal dates.
  function recentQuickEmails(emails) {
    const recent = [];
    for (const item of emails) {
      const time = new Date(item.date || 0).getTime() || 0;
      if (recent.length === 3 && time <= recent[2].time) continue;
      let index = recent.length;
      while (index && time > recent[index - 1].time) index--;
      recent.splice(index, 0, { item, time });
      if (recent.length > 3) recent.pop();
    }
    return recent.map(entry => entry.item);
  }

  function quickMatches(items, query, fields, limit) {
    const found = [];
    for (const item of items) {
      if (fields(item).join(' ').toLowerCase().includes(query)) found.push(item);
      if (found.length === limit) break;
    }
    return found;
  }

  function renderQuickSearchResults(query = '') {
    const normalizedQuery = query.trim().toLowerCase();
    const matches = [];
    const group = (title, rows) => {
      if (rows.length) matches.push(`<section class="search-group"><h3>${title}</h3>${rows.join('')}</section>`);
    };
    const pages = quickSearchPages.filter(page => !normalizedQuery || `${page.label} ${page.detail}`.toLowerCase().includes(normalizedQuery));
    group('Pages', pages.map(page => `<button class="quick-search-result" type="button" data-quick-page="${page.id}">${quickResultIcon(page.icon)}<span><strong>${escapeHtml(page.label)}</strong><small>${escapeHtml(page.detail)}</small></span>${quickResultIcon('next')}</button>`));
    const applications = normalizedQuery
      ? quickMatches(data.applications, normalizedQuery, item => [item.clientName, item.contact, item.role, item.platform, item.status], 6)
      : data.applications.slice(0, 5);
    group('Applications', applications.map(item => `<button class="quick-search-result" type="button" data-quick-application="${escapeHtml(item.id)}">${quickResultIcon('building')}<span><strong>${escapeHtml(item.clientName)}</strong><small>${escapeHtml([item.role, item.platform, item.status].filter(Boolean).join(' · '))}</small></span>${quickResultIcon('next')}</button>`));
    const emails = normalizedQuery
      ? quickMatches(data.emails, normalizedQuery, item => [item.from, item.to, item.subject, item.body], 5)
      : recentQuickEmails(data.emails);
    group(normalizedQuery ? 'Emails' : 'Recent emails', emails.map(item => `<button class="quick-search-result" type="button" data-quick-email="${escapeHtml(item.id)}">${quickResultIcon('envelope')}<span><strong>${escapeHtml(item.subject || '(No subject)')}</strong><small>${escapeHtml(item.from || item.to || 'Email')}</small></span>${quickResultIcon('next')}</button>`));
    if ($('#quickSearchModal').open) $('#quickSearchResults').scrollTop = 0;
    $('#quickSearchResults').innerHTML = matches.length
      ? matches.join('')
      : '<p class="quick-search-empty"><strong>No matches found</strong>Try a page name, company, or email subject.</p>';
  }

  function openQuickSearch() {
    const modal = $('#quickSearchModal');
    $('#quickSearchInput').value = '';
    renderQuickSearchResults();
    setQuickSearchMode('app', false, true);
    modal.showModal();
    $('#quickSearchResults').scrollTop = 0;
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
