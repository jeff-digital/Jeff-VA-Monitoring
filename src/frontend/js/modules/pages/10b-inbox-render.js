  const inboxPageSize = 10;
  let inboxPage = 0;
  let inboxPageFilter = '';
  let inboxOpenedAccount;
  let inboxOpenedEmails = new Set();

  function openedInboxEmails() {
    const account = currentUser?.id;
    if (inboxOpenedAccount !== account) {
      inboxOpenedAccount = account;
      inboxOpenedEmails = new Set();
      if (account) try {
        const saved = JSON.parse(localStorage.getItem(`jeff-va-opened-emails:${account}`));
        if (Array.isArray(saved)) inboxOpenedEmails = new Set(saved);
      } catch {}
    }
    return inboxOpenedEmails;
  }

  function markInboxEmailOpened(email) {
    const key = email.gmailId || email.id;
    const opened = openedInboxEmails();
    if (!email.openedInWorkspace && currentUser?.id) {
      email.openedInWorkspace = true;
      persist({ notifyOnError: false }).then(saved => {
        if (!saved) delete email.openedInWorkspace;
      });
    }
    if (opened.has(key)) return;
    opened.add(key);
    if (currentUser?.id) try {
      localStorage.setItem(`jeff-va-opened-emails:${currentUser.id}`, JSON.stringify([...opened]));
    } catch {}
    const row = $('#emailList').querySelector(`[data-email-detail="${CSS.escape(email.id)}"]`);
    row?.classList.remove('is-unread');
    const status = row?.querySelector('.inbox-read-status');
    if (status) {
      status.className = 'inbox-read-status';
      status.textContent = 'Opened';
    }
  }

  function renderEmails() {
    renderGmailSyncStatus();
    renderEmailTaskAiStatus();
    const query = $('#emailSearch').value.trim().toLowerCase();
    const weekOffset = Number(emailDateSort);
    const weekRangeFilter = emailDateSort === 'all' ? null : weekRange(weekOffset);
    $('#emailWeekDate').textContent = emailDateSort === 'all' ? 'All weeks' : weeklyRangeLabel(weekRangeFilter).replace(' – ', ' to ');
    $('#emailDateSort').innerHTML = emailWeekOptions();
    $('#emailDateSort').value = emailDateSort;
    $('#inboxView').dispatchEvent(new Event('application-controls-refresh'));
    const endDate = $('#emailDateEndFilter').value;
    for (const id of ['emailDateFilter', 'emailDateEndFilter']) {
      const field = $('#' + id);
      const text = field.value ? emailDate(field.value) : field.getAttribute('aria-label');
      const button = $(`[data-follow-up-calendar="${id}"]`);
      button.querySelector('span').textContent = text;
      button.setAttribute('aria-label', field.getAttribute('aria-label') + (field.value ? ', ' + text : ''));
    }
    const received = receivedEmails();
    $('#emailReceivedCount').textContent = received.length;
    const sent = data.emails.filter(isSentEmail);
    $('#emailSentCount').textContent = sent.length;
    const emails = emailViewFilter === 'sent' ? sent : data.emails.filter(item => !isSentEmail(item));
    const visibleEmails = sortByDate(emails.filter(item => {
      if (emailDateSort !== 'all' && !isInWeeklyRange(item.date, weekRangeFilter)) return false;
      if (emailDateFilter || endDate) {
        const date = dateKey(item.date);
        if (endDate ? !date || (emailDateFilter && date < emailDateFilter) || date > endDate : date !== emailDateFilter) return false;
      }
      return !query || [item.from, item.to, item.subject, item.body, item.date].join(' ').toLowerCase().includes(query);
    }), item => item.date);
    const filterKey = JSON.stringify([currentUser?.id, emailViewFilter, query, emailDateSort, emailDateFilter, endDate]);
    if (filterKey !== inboxPageFilter) {
      inboxPage = 0;
      $('#emailList').scrollTop = 0;
    }
    inboxPageFilter = filterKey;
    const pageCount = Math.ceil(visibleEmails.length / inboxPageSize);
    inboxPage = Math.max(0, Math.min(inboxPage, pageCount - 1));
    const start = inboxPage * inboxPageSize;
    const pageEmails = visibleEmails.slice(start, start + inboxPageSize);
    $('#inboxPagination').hidden = pageCount <= 1;
    $('#inboxPreviousPage').disabled = inboxPage === 0;
    $('#inboxNextPage').disabled = inboxPage + 1 >= pageCount;
    $('#inboxPageCount').textContent = visibleEmails.length ? `${start + 1}–${start + pageEmails.length} of ${visibleEmails.length}` : '';
    $$('.email-summary-item').forEach(button => {
      const selected = button.dataset.emailView === emailViewFilter;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    const target = $('#emailList');
    const selection = new Set([...target.querySelectorAll('[data-email-select]:checked')].map(input => input.value));
    const focusedRow = target.contains(document.activeElement) ? document.activeElement.closest('.email-row')?.dataset.emailDetail : '';
    const sectionClass = `email-section${emailViewFilter === 'sent' ? ' email-section-sent' : ''}${emailSelectionMode ? ' email-selection-mode' : ''}`;
    const selectionActions = $('#emailSelectionActions');
    if (!selectionActions.children.length) selectionActions.innerHTML = '<div class="email-bulk-actions" hidden><label class="email-select-all-control"><input type="checkbox" data-email-select-all aria-label="Select all visible emails" /><span>Select all</span></label><span class="email-selection-count" data-email-selection-count aria-live="polite">0 selected</span><button class="email-selection-cancel" type="button" data-email-selection-toggle>Cancel</button><button class="button button-danger email-bulk-delete" type="button" data-email-bulk-delete disabled><i class="fa-regular fa-trash-can" aria-hidden="true"></i> Delete</button></div><button class="button button-secondary email-selection-trigger" type="button" data-email-selection-toggle><i class="fa-regular fa-square-check" aria-hidden="true"></i><span>Select emails</span></button>';
    if (!visibleEmails.length) {
      const hasFilters = Boolean(query || emailDateFilter || endDate || emailDateSort !== 'all');
      const disconnected = !gmailAccessToken || gmailReconnectRequired;
      const title = emailViewFilter === 'sent'
        ? (hasFilters ? 'No sent emails found' : 'No sent emails yet')
        : hasFilters
          ? 'No matching emails'
          : disconnected ? 'No saved emails' : 'No emails received yet';
      const copy = hasFilters
        ? 'Try another search term or date range.'
        : emailViewFilter === 'sent'
          ? 'Your saved sent messages will appear here.'
          : disconnected ? 'Connect Gmail to sync your inbox.' : 'Received messages from Gmail will appear here.';
      target.innerHTML = `<section class="${sectionClass}"><div class="email-empty"><i class="fa-regular fa-envelope" aria-hidden="true"></i><h3>${title}</h3><p>${copy}</p>${hasFilters ? '<button class="button button-secondary" type="button" data-inbox-clear-filters>Clear filters</button>' : ''}</div></section>`;
      updateEmailSelectionControls();
      return;
    }
    const opened = openedInboxEmails();
    const renderEmailRows = items => items.map(item => {
      const matches = applicationsRelatedToEmail(item);
      const matchTag = matches.length ? `<span class="client-match-tag" aria-label="${matches.length} application matches" title="Matched to ${matches.length} applications">${matches.length}</span>` : '';
      const rawSender = ((isSentEmail(item) ? item.to : item.from) || 'Unknown sender').trim();
      const platformName = !isSentEmail(item) ? platformNameForSender(item.from) : '';
      const sender = platformName || (rawSender.includes('<')
        ? rawSender.slice(0, rawSender.indexOf('<')).replace(/["']/g, '').trim() || rawSender
        : rawSender);
      const initial = clientInitials(sender) || '?';
      const wasOpened = item.openedInWorkspace || opened.has(item.gmailId || item.id);
      const unread = !isSentEmail(item) && !wasOpened && item.labelIds?.includes('UNREAD');
      const readStatus = unread
        ? '<span class="inbox-read-status inbox-unread-dot" aria-label="Unread"></span>'
        : `<span class="inbox-read-status">${wasOpened ? 'Opened' : !isSentEmail(item) && Array.isArray(item.labelIds) ? 'Read' : ''}</span>`;
      const previewCache = renderEmails.previewCache ??= new WeakMap();
      let cachedPreview = previewCache.get(item);
      if (!cachedPreview || cachedPreview.body !== item.body) {
        const bodyPreview = emailContentText(item.body).replace(/\s+/g, ' ').trim();
        const preview = bodyPreview.length > 110 ? `${bodyPreview.slice(0, 110).trimEnd()}...` : bodyPreview;
        cachedPreview = { body: item.body, preview };
        previewCache.set(item, cachedPreview);
      }
      const { preview } = cachedPreview;
      const previewTitle = `${item.subject || '(No subject)'}${preview ? ` - ${preview}` : ''}`;
      const recipient = extractEmailAddress(isSentEmail(item) ? item.to : item.from);
      const canCompose = isEmailAddress(recipient) && (isSentEmail(item) || matches.length > 0);
      const sentClass = isSentEmail(item) ? ' sent' : '';
      const sentBadge = isSentEmail(item) ? '<span class="sent-email-badge">SENT</span>' : '';
      const dateLabel = isSentEmail(item) ? 'Sent' : 'Received';
      const sentTime = emailTime(item.date);
      const selectionLabel = platformName ? `${platformName} email` : (item.subject || 'email');
      const selectionCheckbox = `<input class="email-select-checkbox" type="checkbox" data-email-select value="${escapeHtml(item.id)}" aria-label="Select ${escapeHtml(selectionLabel)}"${selection.has(item.id) ? ' checked' : ''} />`;
      const previewMarkup = `<p class="email-preview" title="${escapeHtml(previewTitle)}"><strong class="email-subject">${escapeHtml(item.subject || '(No subject)')}</strong><span class="email-snippet">${preview ? ` - ${escapeHtml(preview)}` : ''}</span></p>`;
      return `<article class="email-row${sentClass}${platformName ? ' platform-email-row' : ''}${unread ? ' is-unread' : ''}" tabindex="0" data-email-detail="${escapeHtml(item.id)}">${selectionCheckbox}<span class="email-avatar" aria-hidden="true" style="--inbox-avatar-hue:${clientAvatarHue(sender) * 24}">${escapeHtml(initial)}</span><div class="email-row-content"><div class="email-sender-line"><h3 class="email-from" title="${escapeHtml(sender)}">${escapeHtml(sender)}</h3>${readStatus}${matchTag}${sentBadge}</div>${previewMarkup}</div><time class="email-date" title="${dateLabel}"><span>${escapeHtml(emailDate(item.date))}</span>${sentTime ? `<span class="email-time">${escapeHtml(sentTime)}</span>` : ''}</time><div class="email-row-actions">${canCompose ? `<button class="inbox-compose-icon" type="button" data-email-action="compose" data-email-id="${escapeHtml(item.id)}" aria-label="Send email" title="Send email"><i class="fa-regular fa-envelope" aria-hidden="true"></i></button>` : ''}<div class="email-action-menu"><button class="email-actions-trigger" type="button" data-email-action-trigger="${escapeHtml(item.id)}" aria-label="Actions for ${escapeHtml(item.subject || sender)}" aria-haspopup="menu" aria-expanded="false">⋯</button><div class="email-actions-menu hidden" data-email-actions-menu="${escapeHtml(item.id)}" role="menu">${canCompose ? `<button type="button" role="menuitem" data-email-action="compose" data-email-id="${escapeHtml(item.id)}">Send email</button>` : ''}<button type="button" role="menuitem" class="email-action-delete" data-email-action="delete" data-email-id="${escapeHtml(item.id)}">Delete email</button></div></div></div></article>`;
    }).join('');
    target.innerHTML = `<section class="${sectionClass}">${renderEmailRows(pageEmails)}</section>`;
    updateEmailSelectionControls();
    if (focusedRow) [...target.querySelectorAll(".email-row")].find(row => row.dataset.emailDetail === focusedRow)?.focus({ preventScroll: true });
  }

