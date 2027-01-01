  let subscriptionSaving = false;

  function subscriptionToday() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  }

  function subscriptionDateValue(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return NaN;
    const [year, month, day] = value.split('-').map(Number), time = Date.UTC(year, month - 1, day);
    return year >= 1900 && new Date(time).toISOString().slice(0, 10) === value ? time : NaN;
  }

  function subscriptionStatus(item = {}, reference = subscriptionToday()) {
    item = item || {};
    if (item.completed) return { key: 'completed', label: 'Completed', detail: 'Saved for future records' };
    if (item.tracking === 'cancelled') return { key: 'cancelled', label: 'Cancelled', detail: 'No longer tracked for renewal' };
    const expiry = subscriptionDateValue(item.expiryDate), current = subscriptionDateValue(reference);
    if (!Number.isFinite(expiry) || !Number.isFinite(current)) return { key: 'date-needed', label: 'Date needed', detail: 'Add an expiry date' };
    const days = Math.round((expiry - current) / 86400000);
    return days < 0 ? { key: 'expired', label: 'Expired', detail: `Expired ${plural(-days, 'day')} ago` }
      : days <= 7 ? { key: 'soon', label: days === 0 ? 'Expires today' : 'Expiring soon', detail: days === 0 ? 'Subscription ends today' : `${plural(days, 'day')} remaining` }
        : { key: 'active', label: 'Active', detail: `${plural(days, 'day')} remaining` };
  }

  function validateSubscriptionDraft(input, records = [], editingId = '') {
    const name = String(input.name || '').trim(), account = String(input.account || '').trim();
    if (!name || name.length > 120) return { error: 'Enter an account type or service name within 120 characters.' };
    if (account.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(account)) return { error: 'Enter a valid email address for this account.' };
    const identity = value => String(value || '').normalize('NFKC').trim().toLowerCase();
    if (records.some(item => item && item.id !== editingId && identity(item.name) === identity(name) && identity(item.account) === identity(account))) return { error: 'This service and account are already saved. Edit the existing subscription.' };
    if (!Number.isFinite(subscriptionDateValue(input.expiryDate))) return { error: 'Choose a valid subscription end date.' };
    return { value: { name, account, expiryDate: input.expiryDate } };
  }

  function renderSubscriptions() {
    const records = (data.subscriptions || []).filter(item => item?.id);
    const states = records.map(item => subscriptionStatus(item));
    const query = $('#subscriptionSearch').value.trim().toLowerCase(), filter = $('#subscriptionFilter').value;
    const summary = $('#subscriptionSummary');
    const focusedStatus = summary.contains(document.activeElement) ? document.activeElement.dataset.subscriptionStatus : '';
    const icons = {
      active: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M8 12l3 3 5-6',
      soon: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l3 2',
      expired: 'M12 3 2 21h20L12 3z M12 9v5 M12 17v.1',
      completed: 'M3 4h18v4H3z M5 8v12h14V8 M10 12h4'
    };
    summary.innerHTML = [['active', 'Active (includes expiring soon)', states.filter(state => ['active', 'soon'].includes(state.key)).length],
      ['soon', 'Expiring soon', states.filter(state => state.key === 'soon').length],
      ['expired', 'Expired', states.filter(state => state.key === 'expired').length],
      ['completed', 'Completed', states.filter(state => state.key === 'completed').length]]
      .map(([key, label, count]) => `<button type="button" data-subscription-status="${key}" aria-pressed="${filter === key}"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[key]}"/></svg><span>${label}</span><strong>${count}</strong></button>`).join('');
    if (focusedStatus) summary.querySelector(`[data-subscription-status="${focusedStatus}"]`)?.focus();
    $('#subscriptionsView').dispatchEvent(new Event('application-controls-refresh'));
    const visible = records.filter(item => [item.name, item.account].join(' ').toLowerCase().includes(query))
      .filter(item => filter === 'all' || (filter === 'active' ? ['active', 'soon'].includes(subscriptionStatus(item).key) : subscriptionStatus(item).key === filter))
      .sort((a, b) => Number(a.tracking === 'cancelled') - Number(b.tracking === 'cancelled') || String(a.expiryDate || '9999').localeCompare(String(b.expiryDate || '9999')) || String(a.name).localeCompare(String(b.name)));
    $('#subscriptionCount').textContent = `${plural(visible.length, 'subscription')}${query || filter !== 'all' ? ' shown' : ''}`;
    $('#subscriptionList').innerHTML = visible.length ? visible.map(item => {
      const status = subscriptionStatus(item);
      const name = item.name || 'Untitled account', id = escapeHtml(item.id);
      const end = subscriptionDateValue(item.expiryDate), start = Date.parse(item.createdAt), now = subscriptionDateValue(subscriptionToday());
      const progress = Number.isFinite(start) && end > start ? Math.round(Math.max(0, Math.min(1, (now - start) / (end - start))) * 100) : null;
      return `<article class="subscription-card" data-state="${status.key}"><button class="subscription-card-open" type="button" data-subscription-edit="${id}" aria-label="Edit ${escapeHtml(name)}" aria-haspopup="dialog"></button><div class="subscription-card-heading"><span class="subscription-avatar" aria-hidden="true" style="--subscription-hue:${clientAvatarHue(name) * 24}">${escapeHtml(clientInitials(name.replace(/[()]/g, '')))}</span><div><h2>${escapeHtml(name)}</h2><p>${escapeHtml(item.account || '')}</p></div><details class="subscription-card-menu"><summary aria-label="Actions for ${escapeHtml(name)}">⋯</summary><div><button type="button" data-subscription-edit="${id}">Edit</button><button type="button" data-subscription-renew="${id}">Renew</button><button type="button" data-subscription-complete="${id}">${item.completed ? 'Reopen' : 'Mark complete'}</button><button type="button" data-subscription-delete="${id}">Delete</button></div></details></div>
        <div class="subscription-expiry"><span class="subscription-status">${status.label}</span><strong><span>End date · </span>${Number.isFinite(end) ? escapeHtml(formatDate(item.expiryDate)) : 'Not set'}</strong><small>${escapeHtml(status.detail)}</small></div>
        ${progress !== null && ['active', 'soon'].includes(status.key) ? `<progress class="subscription-renewal-progress" max="100" value="${progress}" aria-label="Time elapsed since this subscription was added"></progress>` : ''}
      </article>`;
    }).join('') : `<div class="subscriptions-empty"><i class="fa-regular fa-credit-card" aria-hidden="true"></i><h2>${records.length ? 'No subscriptions found' : 'No subscriptions yet'}</h2><button class="button button-secondary" type="button" data-subscription-empty-action>${records.length ? 'Clear filters' : 'Add subscription'}</button></div>`;
  }

  function openSubscriptionEditor(id = '') {
    if (subscriptionSaving) return;
    const item = (data.subscriptions || []).find(record => record.id === id);
    if (id && !item) return;
    const form = $('#subscriptionForm'); form.reset();
    form.dataset.userId = currentUser?.id || '';
    $('#subscriptionId').value = item?.id || '';
    $('#subscriptionEditorTitle').textContent = item ? 'Manage subscription' : 'Add subscription';
    for (const [field, value] of Object.entries({ Name: item?.name || '', Account: item?.account || '', Expiry: item?.expiryDate || '' })) $('#subscription' + field).value = value;
    $('#subscriptionFormError').hidden = true;
    $('#deleteSubscription').hidden = !item; $('#completeSubscription').hidden = !item; $('#completeSubscription').textContent = item?.completed ? 'Reopen subscription' : 'Mark complete'; $('#saveSubscription').textContent = 'Save subscription';
    const dialog = $('#subscriptionEditor'); if (!dialog.open) dialog.showModal();
    $('#subscriptionName').focus();
  }

  function subscriptionFormError(message) {
    $('#subscriptionFormError').textContent = message; $('#subscriptionFormError').hidden = false;
  }

  function setSubscriptionSaving(value) {
    subscriptionSaving = value;
    ['saveSubscription', 'deleteSubscription', 'completeSubscription', 'cancelSubscriptionEditor'].forEach(id => { $('#' + id).disabled = value; });
    $('#subscriptionForm').setAttribute('aria-busy', String(value));
  }

  $('#addSubscription').addEventListener('click', () => openSubscriptionEditor());
  $('#subscriptionSearch').addEventListener('input', renderSubscriptions);
  $('#subscriptionFilter').addEventListener('change', renderSubscriptions);
  enhanceWorkspaceSelect($('#subscriptionFilter'), { labelText: 'Filter subscriptions', refreshTarget: $('#subscriptionsView') });
  $('#subscriptionSummary').addEventListener('click', event => {
    const button = event.target.closest('[data-subscription-status]');
    if (!button) return;
    const filter = $('#subscriptionFilter');
    filter.value = filter.value === button.dataset.subscriptionStatus ? 'all' : button.dataset.subscriptionStatus;
    renderSubscriptions();
  });
  $('#cancelSubscriptionEditor').addEventListener('click', () => { if (!subscriptionSaving) $('#subscriptionEditor').close(); });
  $('#completeSubscription').addEventListener('click', () => {
    if (!subscriptionSaving) toggleSubscriptionComplete($('#subscriptionId').value);
  });
  $('#subscriptionEditor').addEventListener('cancel', event => { if (subscriptionSaving) event.preventDefault(); });
  $('#subscriptionList').addEventListener('click', event => {
    const edit = event.target.closest('[data-subscription-edit]');
    if (edit) openSubscriptionEditor(edit.dataset.subscriptionEdit);
    const renew = event.target.closest('[data-subscription-renew]');
    if (renew) { openSubscriptionEditor(renew.dataset.subscriptionRenew); $('#subscriptionExpiry').focus(); }
    const complete = event.target.closest('[data-subscription-complete]');
    if (complete && !subscriptionSaving) toggleSubscriptionComplete(complete.dataset.subscriptionComplete);
    const remove = event.target.closest('[data-subscription-delete]');
    if (remove && !subscriptionSaving) { openSubscriptionEditor(remove.dataset.subscriptionDelete); $('#deleteSubscription').click(); }
    const menu = event.target.closest('.subscription-card-menu');
    if (menu && event.target.closest('button')) menu.open = false;
    if (event.target.closest('[data-subscription-empty-action]')) {
      if (!(data.subscriptions || []).some(item => item?.id)) openSubscriptionEditor();
      else { $('#subscriptionSearch').value = ''; $('#subscriptionFilter').value = 'all'; renderSubscriptions(); $('#subscriptionSearch').focus(); }
    }
  });
  async function toggleSubscriptionComplete(id) {
    if (subscriptionSaving) return;
    const workspace = data, userId = currentUser?.id, item = (workspace.subscriptions || []).find(record => record.id === id);
    if (!userId || !item) return;
    const completing = !item.completed;
    if (!(await appConfirm(`${completing ? 'Mark' : 'Reopen'} ${item.name} ${completing ? 'as completed and keep it in your records' : 'for renewal tracking'}?`, { title: completing ? 'Complete subscription' : 'Reopen subscription', confirmLabel: completing ? 'Mark complete' : 'Reopen' }))) return;
    const previous = { ...item }, now = new Date().toISOString();
    item.completed = completing; item.completedAt = completing ? now : null; item.updatedAt = now;
    setSubscriptionSaving(true);
    let saved = false; try { saved = await persist(); } catch { /* Restore on failure. */ } finally { setSubscriptionSaving(false); }
    if (currentUser?.id !== userId || data !== workspace) return;
    if (!saved) { Object.assign(item, previous); subscriptionFormError('The subscription could not be updated. Please try again.'); return; }
    $('#subscriptionEditor').close(); renderAll(); void loadBackgroundFollowUpStatus(true); toast(completing ? 'Subscription marked complete' : 'Subscription reopened');
  }
  $('#subscriptionForm').addEventListener('submit', async event => {
    event.preventDefault(); if (subscriptionSaving || !event.currentTarget.reportValidity()) return;
    if (!currentUser || event.currentTarget.dataset.userId !== currentUser.id) { subscriptionFormError('Your account changed. Close this form and reopen it.'); return; }
    const workspace = data, userId = currentUser.id, id = $('#subscriptionId').value;
    const existing = (workspace.subscriptions || []).find(item => item.id === id);
    if (id && !existing) { subscriptionFormError('This subscription is no longer available. Reopen the page.'); return; }
    const input = Object.fromEntries(['Name', 'Account', 'Expiry'].map(field => [field === 'Expiry' ? 'expiryDate' : field.toLowerCase(), $('#subscription' + field).value]));
    const validated = validateSubscriptionDraft(input, workspace.subscriptions || [], id);
    if (validated.error) { subscriptionFormError(validated.error); return; }
    const now = new Date().toISOString(), record = { ...existing, ...validated.value, id: id || uid(), createdAt: existing?.createdAt || now, updatedAt: now };
    const previous = workspace.subscriptions || [];
    workspace.subscriptions = id ? previous.map(item => item.id === id ? record : item) : [...previous, record];
    setSubscriptionSaving(true);
    let saved = false; try { saved = await persist(); } catch { /* Retain the form for retry. */ } finally { setSubscriptionSaving(false); }
    if (currentUser?.id !== userId || data !== workspace) return;
    if (!saved) { workspace.subscriptions = previous; subscriptionFormError('The subscription could not be saved. Please try again.'); return; }
    $('#subscriptionEditor').close(); renderAll(); void loadBackgroundFollowUpStatus(true);
    toast(id ? 'Subscription updated' : 'Subscription added');
  });
  $('#deleteSubscription').addEventListener('click', async () => {
    if (subscriptionSaving) return;
    const workspace = data, userId = currentUser?.id, id = $('#subscriptionId').value;
    if (!userId || $('#subscriptionForm').dataset.userId !== userId) return;
    const item = (workspace.subscriptions || []).find(record => record.id === id);
    if (!item || !(await appConfirm(`Remove ${item.name} from your subscription tracker?`, { title: 'Delete subscription', confirmLabel: 'Delete', danger: true }))) return;
    if (currentUser?.id !== userId || data !== workspace || subscriptionSaving) return;
    const previous = workspace.subscriptions; workspace.subscriptions = previous.filter(record => record.id !== id);
    setSubscriptionSaving(true);
    let saved = false; try { saved = await persist(); } catch { /* Restore on failure. */ } finally { setSubscriptionSaving(false); }
    if (currentUser?.id !== userId || data !== workspace) return;
    if (!saved) { workspace.subscriptions = previous; subscriptionFormError('The subscription could not be deleted. Please try again.'); return; }
    $('#subscriptionEditor').close(); renderAll(); toast('Subscription deleted');
  });
