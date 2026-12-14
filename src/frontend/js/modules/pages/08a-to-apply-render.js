  function renderToApplyList() {
    const target = $('#toApplyList');
    if (!target) return;
    const allReminders = data.toApply || [];
    const query = $('#toApplySearch').value.trim().toLowerCase();
    const sort = $('#toApplySort').value;
    const matches = allReminders.filter(item => [item.title, item.link, item.notes].join(' ').toLowerCase().includes(query));
    const currentDate = today();
    const groups = { all: matches, overdue: [], today: [], upcoming: [] };
    matches.forEach(item => {
      if (item.dueDate) groups[item.dueDate < currentDate ? 'overdue' : item.dueDate === currentDate ? 'today' : 'upcoming'].push(item);
    });
    let reminders = matches;
    document.querySelectorAll('#toApplyView [data-deadline]').forEach(button => {
      const group = groups[button.dataset.deadline];
      button.querySelector('span').textContent = group.length;
      if (button.getAttribute('aria-pressed') === 'true') reminders = group;
    });
    reminders.sort((first, second) => {
      if (sort === 'title-asc') return String(first.title || '').localeCompare(String(second.title || ''), undefined, { sensitivity: 'base' });
      const dateOrder = String(first.dueDate || '').localeCompare(String(second.dueDate || ''));
      return sort === 'due-latest' ? -dateOrder : dateOrder;
    });
    $('#toApplyCountLabel').textContent = reminders.length === allReminders.length
      ? plural(reminders.length, 'reminder')
      : `${plural(reminders.length, 'reminder')} of ${plural(allReminders.length, 'reminder')}`;
    target.classList.toggle('is-empty', !reminders.length);
    if (!reminders.length) {
      const filtered = allReminders.length || query || reminders !== matches;
      target.innerHTML = `<div class="to-apply-empty">
        <svg width="140" height="104" viewBox="0 0 140 104" aria-hidden="true">
          <ellipse cx="70" cy="94" rx="53" ry="5" fill="#8594c8" opacity=".16"/>
          <rect x="28" y="16" width="62" height="74" rx="8" fill="#dfe5ff" transform="rotate(-13 59 53)"/>
          <rect x="43" y="10" width="62" height="82" rx="8" fill="white" stroke="#95a5d8" stroke-width="1.5"/>
          <rect x="60" y="5" width="28" height="11" rx="4" fill="#263562"/>
          <path d="M65 33h26M65 50h26M65 67h15" stroke="#bac5e4" stroke-width="4" stroke-linecap="round"/>
          <path d="M52 32l3 3 5-6M52 49l3 3 5-6M52 66l3 3 5-6" fill="none" stroke="#566bd1" stroke-width="2"/>
          <circle cx="102" cy="75" r="19" fill="#4459bd" stroke="white" stroke-width="3"/>
          <path d="M102 65v10l7 4" stroke="white" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        </svg>
        <h2>${filtered ? 'No matching reminders' : 'No application reminders yet'}</h2>
        <p>${filtered ? 'Try another search or clear the deadline filter.' : 'Save a job link and set a deadline to remember when to apply.'}</p>
        ${filtered ? '<button type="button" class="button" data-reset-reminders>Clear filters</button>' : '<button type="button" class="button button-primary" data-add-reminder>Add reminder</button>'}
      </div>`;
      return;
    }
    target.innerHTML = `<div class="application-table-wrap"><table class="application-data-table to-apply-data-table"><thead><tr><th scope="col">Opportunity</th><th scope="col">Deadline</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead><tbody>${reminders.map(item => {
      const overdue = item.dueDate < currentDate;
      const dueToday = item.dueDate === currentDate;
      return `<tr class="to-apply-data-row${overdue ? ' overdue' : dueToday ? ' due-today' : ''}">
        <td><div class="to-apply-opportunity"><span class="application-client-avatar" aria-hidden="true">${escapeHtml(clientInitials(item.title || 'Reminder'))}</span><div class="application-client-copy"><strong title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</strong>${item.link ? `<a href="${escapeHtml(normalizeUrl(item.link))}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(item.link)}">${escapeHtml(item.link)}</a>` : ''}</div></div></td>
        <td><time datetime="${escapeHtml(item.dueDate)}">${escapeHtml(formatDate(item.dueDate))}</time>${overdue || dueToday ? `<small class="to-apply-deadline-status">${overdue ? 'Missed' : 'Apply today'}</small>` : ''}</td>
        <td><button class="icon-button to-apply-actions-trigger" type="button" data-to-apply-actions="${escapeHtml(item.id)}" aria-haspopup="dialog" aria-label="Actions for ${escapeHtml(item.title)}">⋯</button></td>
      </tr>`;
    }).join('')}</tbody></table></div>`;
  }

  function processDueApplyReminders() {
    const currentDate = today();
    data.toApply = data.toApply || [];
    data.alerts = data.alerts || [];
    let changed = false;
    let remindersDue = 0;
    data.toApply.forEach(item => {
      if (item.dueDate !== currentDate) return;
      const alertId = `to-apply|due|${item.id}|${item.dueDate}`;
      if (isNotificationCleared({ id: alertId }) || data.alerts.some(alert => alert.id === alertId)) return;
      data.alerts.unshift({
        id: alertId,
        type: 'to-apply',
        clientName: 'To apply',
        subject: `Apply today: ${item.title}`,
        from: 'Application reminder',
        date: new Date().toISOString(),
        unread: true
      });
      changed = true;
      remindersDue += 1;
    });
    if (changed) {
      limitAlertHistory();
      persist();
      renderAlerts();
      showActionResult({
        title: 'Application reminders due',
        message: `${plural(remindersDue, 'application reminder')} are due today.`,
        status: 'info',
        label: 'APPLICATION REMINDER',
        actionLabel: 'Open To Apply',
        onAction: () => showView('to-apply')
      });
    }
  }

  function openToApplyModal(id = null) {
    const item = (data.toApply || []).find(reminder => reminder.id === id);
    $('#toApplyForm').reset();
    $('#toApplyId').value = id || '';
    $('#toApplyModalTitle').textContent = id ? 'Edit reminder' : 'Add reminder';
    if (item) {
      $('#toApplyTitle').value = item.title || '';
      $('#toApplyLink').value = item.link || '';
      $('#toApplyDate').value = item.dueDate || '';
      $('#toApplyNotes').value = item.notes || '';
    }
    $('#toApplyModal').showModal();
    setTimeout(() => $('#toApplyTitle').focus(), 30);
  }

  function saveToApply(event) {
    if (event.submitter?.value === 'cancel') return;
    event.preventDefault();
    const form = $('#toApplyForm');
    if (!form.reportValidity()) return;
    data.toApply = data.toApply || [];
    const id = $('#toApplyId').value || uid();
    const reminder = { id, title: $('#toApplyTitle').value.trim(), link: $('#toApplyLink').value.trim(), dueDate: $('#toApplyDate').value, notes: $('#toApplyNotes').value.trim() };
    data.alerts = (data.alerts || []).filter(alert => !alert.id.startsWith(`to-apply|due|${id}|`));
    const existingIndex = data.toApply.findIndex(item => item.id === id);
    if (existingIndex >= 0) data.toApply[existingIndex] = reminder;
    else data.toApply.push(reminder);
    $('#toApplyModal').close();
    processDueApplyReminders();
    persist();
    renderAll();
  }

  async function deleteToApply(id) {
    const item = (data.toApply || []).find(reminder => reminder.id === id);
    if (!item || !(await appConfirm(`Delete the application reminder “${item.title}”?`, { title: 'Delete reminder', confirmLabel: 'Delete', danger: true }))) return;
    data.toApply = data.toApply.filter(reminder => reminder.id !== id);
    data.alerts = (data.alerts || []).filter(alert => !alert.id.startsWith(`to-apply|${id}|`));
    persist();
    renderAll();
  }

  function updatePlatformFilter() {
    const select = $('#platformFilter');
    const selected = select.value;
    const platforms = [...new Set(pipelineApplications().map(item => item.platform).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    select.innerHTML = '<option value="">All platforms</option>' + platforms.map(platform => `<option value="${escapeHtml(platform)}">${escapeHtml(platform)}</option>`).join('');
    select.value = platforms.includes(selected) ? selected : '';
  }

