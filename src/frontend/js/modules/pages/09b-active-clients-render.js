  function hiredClients() {
    return sortedApplications().filter(item => item.status === 'Active client' && !item.activePendingDocument && !item.activePendingEmail);
  }

  function normalizeUrl(value) {
    return /^https?:\/\//i.test(value) ? value : `https://${value}`;
  }

  function clientInitials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    return parts.length > 1
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
      : (parts[0]?.slice(0, 2) || '?').toUpperCase();
  }

  function clientAvatarHue(name) {
    return [...String(name || '')].reduce((hue, character) => hue + character.charCodeAt(0), 0) % 6;
  }

  const hiredClientAvatarUrls = new Map();
  const hiredClientAvatarLoads = new Map();

  function cacheHiredClientAvatar(clientId, storagePath, blob) {
    const current = hiredClientAvatarUrls.get(clientId);
    if (current) URL.revokeObjectURL(current.url);
    const url = URL.createObjectURL(blob);
    hiredClientAvatarUrls.set(clientId, { storagePath, url });
  }

  function clearHiredClientAvatar(clientId) {
    const current = hiredClientAvatarUrls.get(clientId);
    if (current) URL.revokeObjectURL(current.url);
    hiredClientAvatarUrls.delete(clientId);
  }

  function renderHiredClientAvatars() {
    $$('[data-client-avatar-path]').forEach(async image => {
      const clientId = image.dataset.clientAvatarId;
      const storagePath = image.dataset.clientAvatarPath;
      const cached = hiredClientAvatarUrls.get(clientId);
      if (cached?.storagePath === storagePath) {
        image.src = cached.url;
        image.hidden = false;
        return;
      }
      try {
        const loadKey = `${clientId}:${storagePath}`;
        let load = hiredClientAvatarLoads.get(loadKey);
        if (!load) {
          load = getDocumentBlob(storagePath).then(blob => {
            const item = data.applications.find(application => application.id === clientId);
            if (!item || item.profileImage?.storagePath !== storagePath) return '';
            cacheHiredClientAvatar(clientId, storagePath, blob);
            return hiredClientAvatarUrls.get(clientId).url;
          }).finally(() => hiredClientAvatarLoads.delete(loadKey));
          hiredClientAvatarLoads.set(loadKey, load);
        }
        const url = await load;
        if (!url || !image.isConnected || image.dataset.clientAvatarPath !== storagePath) return;
        image.src = url;
        image.hidden = false;
      } catch (error) {
        console.error('Could not load client profile photo:', error);
        showActionResult({
          title: 'Profile photo could not be loaded',
          message: 'The client photo is unavailable. The initials avatar will remain visible.',
          status: 'error'
        });
      }
    });
  }

  function formatFileSize(bytes) {
    if (!bytes && bytes !== 0) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }

  function isContractEnded(item) {
    return String(item.contractStatus || '').trim().toLowerCase() === 'contract ended'
      || Boolean(item.contractEndDate && dateKey(item.contractEndDate) < today());
  }

  function isActiveContract(item) {
    return item.status === 'Active client'
      && !isContractEnded(item)
      && String(item.contractStatus || 'Active').trim().toLowerCase() === 'active';
  }

  function contractEndingLabel(item) {
    if (!item.contractEndDate || isContractEnded(item)) return '';
    const endDate = new Date(`${dateKey(item.contractEndDate)}T12:00:00`);
    const currentDate = new Date(`${today()}T12:00:00`);
    const daysRemaining = Math.round((endDate - currentDate) / 86400000);
    if (daysRemaining < 0 || daysRemaining > 7) return '';
    if (daysRemaining === 0) return 'Ends today';
    return `Ends in ${plural(daysRemaining, 'day')}`;
  }

  function clientOnlineStatus(item, now = new Date()) {
    const timeZone = clientTimeZones.get(item.id);
    if (!timeZone) return { className: 'unknown', text: 'Time zone not set', localTime: '', utcOffset: '', country: '' };
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        weekday: 'short',
        hour: 'numeric',
        minute: '2-digit',
        hourCycle: 'h23'
      }).formatToParts(now);
      const part = type => parts.find(value => value.type === type)?.value;
      const weekday = part('weekday');
      const hour = Number(part('hour'));
      if (!weekday || !Number.isInteger(hour)) return { className: 'unknown', text: 'Time zone not set', localTime: '', utcOffset: '', country: '' };
      const localTime = new Intl.DateTimeFormat('en-US', {
        timeZone,
        hour: 'numeric',
        minute: '2-digit'
      }).format(now);
      const offsetLabel = new Intl.DateTimeFormat('en-US', {
        timeZone,
        timeZoneName: 'longOffset'
      }).formatToParts(now).find(value => value.type === 'timeZoneName')?.value || 'GMT';
      const utcOffset = offsetLabel === 'GMT' || offsetLabel === 'UTC'
        ? 'UTC+00:00'
        : offsetLabel.replace(/^GMT/, 'UTC');
      const availabilityMatch = String(item.clientAvailability || '').match(/^\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\s*[–-]\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\s*$/i);
      const validAvailability = availabilityMatch
        && [1, 4].every(index => Number(availabilityMatch[index]) >= 1 && Number(availabilityMatch[index]) <= 12)
        && [2, 5].every(index => !availabilityMatch[index] || Number(availabilityMatch[index]) <= 59);
      const availabilityMinutes = validAvailability ? availabilityMatch.slice(1).map(Number) : null;
      const toMinutes = (hours, minutes, meridiem) => ((hours % 12) + (meridiem.toUpperCase() === 'PM' ? 12 : 0)) * 60 + minutes;
      const parsedStartMinutes = availabilityMinutes
        ? toMinutes(availabilityMinutes[0], availabilityMinutes[1] || 0, availabilityMatch[3])
        : 9 * 60;
      const parsedEndMinutes = availabilityMinutes
        ? toMinutes(availabilityMinutes[3], availabilityMinutes[4] || 0, availabilityMatch[6])
        : 17 * 60;
      const hasAvailability = Boolean(availabilityMinutes && parsedEndMinutes > parsedStartMinutes);
      const startMinutes = hasAvailability ? parsedStartMinutes : 9 * 60;
      const endMinutes = hasAvailability ? parsedEndMinutes : 17 * 60;
      const availability = hasAvailability ? item.clientAvailability : '';
      const localMinutes = hour * 60 + Number(part('minute'));
      const isOnline = !['Sat', 'Sun'].includes(weekday) && localMinutes >= startMinutes && localMinutes < endMinutes;
      const country = String(item.location || '').trim();
      return {
        className: isOnline ? 'online' : 'offline',
        text: `${isOnline ? 'Online now' : 'Offline'} · ${localTime} · ${utcOffset}${country ? ` · ${country}` : ''}${availability ? ` · ${availability}` : ''}`,
        localTime,
        utcOffset,
        country,
        availability
      };
    } catch (error) {
      if (error instanceof RangeError) return { className: 'unknown', text: 'Time zone not set', localTime: '', utcOffset: '', country: '' };
      throw error;
    }
  }

  function clientOnlineStatusTitle(status) {
    return `Estimated from weekdays and the client's submitted work hours${status.availability ? ` (${status.availability})` : ' (9 AM–5 PM default)'}`;
  }

  function renderClientOnlineStatus(item, includeLabel = true) {
    const status = clientOnlineStatus(item);
    return `<span class="client-online-status ${status.className}${includeLabel ? '' : ' status-dot-only'}" title="${includeLabel ? escapeHtml(clientOnlineStatusTitle(status)) : escapeHtml(status.text)}" aria-label="${escapeHtml(status.text)}" data-client-online-status="${escapeHtml(item.id)}" data-status-dot-only="${!includeLabel}">${includeLabel ? escapeHtml(status.text) : ''}</span>`;
  }

  function updateClientOnlineIndicators() {
    document.querySelectorAll('[data-client-online-status]').forEach(indicator => {
      const item = data.applications.find(application => application.id === indicator.dataset.clientOnlineStatus);
      if (!item) return;
      const status = clientOnlineStatus(item);
      indicator.className = `client-online-status ${status.className}${indicator.dataset.statusDotOnly === 'true' ? ' status-dot-only' : ''}`;
      if (indicator.classList.contains('status-dot-only')) {
        indicator.textContent = '';
        indicator.title = status.text;
        indicator.setAttribute('aria-label', status.text);
        const timeZoneText = indicator.closest('.hired-card-timezone')?.querySelector('[data-client-timezone-text]');
        if (timeZoneText && status.localTime) timeZoneText.textContent = `${status.localTime} (${status.utcOffset})${status.country ? ` · ${status.country}` : ''}${status.availability ? ` · ${status.availability}` : ''}`;
      } else {
        indicator.textContent = status.text;
        indicator.title = clientOnlineStatusTitle(status);
      }
    });
    const detailIndicator = $('#hiredDetailOnlineStatus');
    const detailClient = data.applications.find(application => application.id === hiredEditingId);
    if (detailIndicator && detailClient) {
      const status = clientOnlineStatus(detailClient);
      detailIndicator.className = `client-online-status ${status.className}`;
      detailIndicator.textContent = status.text;
      detailIndicator.title = clientOnlineStatusTitle(status);
    }
  }

  setInterval(updateClientOnlineIndicators, 60000);
  window.addEventListener('focus', updateClientOnlineIndicators);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) updateClientOnlineIndicators();
  });

  let showingHiredClientList = false;

  const hiredLayoutKey = 'jeff-va-client-list-layout';
  let endedCardsExpanded = true;
  let hiredListLayout = 'cards';
  try {
    if (localStorage.getItem(hiredLayoutKey) === 'table') hiredListLayout = 'table';
  } catch {}
  let hiredTableSort = { column: '', direction: 1 };

  function renderHired() {
    const allHired = sortByDate(hiredClients(), activeSinceDate, hiredDateSort);
    const query = $('#hiredSearch').value.trim().toLowerCase();
    const filter = $('#hiredStatusFilter').value;
    const clients = allHired.filter(item => {
      const contractStatus = isContractEnded(item) ? 'Contract Ended' : (item.contractStatus || 'Active');
      const searchableText = [
        item.clientName, item.email, item.phone, item.website, item.socialMedia,
        ...normalizeClientSocialLinks(item).flatMap(link => [link.platform, CLIENT_SOCIAL_PLATFORM_LABELS[link.platform], link.url]), item.location,
        item.companyName, item.company, item.role, contractStatus
      ].join(' ').toLowerCase();
      return (filter === 'all' || contractStatus === filter)
        && (!query || searchableText.includes(query));
    });
    const nonEndedClients = clients.filter(item => !isContractEnded(item));
    const endedClients = clients.filter(isContractEnded);
    const target = $('#hiredList');
    const detailPanel = $('#hiredDetailPanel');
    const hiredView = $('#hiredView');
    const panel = target.closest('.hired-panel');
    const allActiveClients = allHired.filter(isActiveContract);
    const allEndedClients = allHired.filter(isContractEnded);
    $('#hiredCountLabel').textContent = `${allHired.length} ${allHired.length === 1 ? 'client' : 'clients'}`;
    $('#hiredAllSummary').textContent = String(allHired.length);
    $('#hiredActiveSummary').textContent = String(allActiveClients.length);
    $('#hiredEndedSummary').textContent = String(allEndedClients.length);
    $$('#hiredHeaderSummary [data-hired-filter]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.hiredFilter === filter));
    });
    const selected = allHired.find(item => item.id === hiredEditingId)
      || allActiveClients[0];
    if (!selected && allHired.length) showingHiredClientList = true;

    if (showingHiredClientList) {
      hiredView.classList.remove('client-focused');
      $('#hiredCountLabel').hidden = false;
      $('#hiredHeaderSummary').hidden = false;
      detailPanel.classList.add('hidden');
      detailPanel.dataset.clientId = '';
      panel.hidden = false;
      target.classList.toggle('hired-table-layout', hiredListLayout === 'table');
      $$('#hiredLayoutToggle button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.hiredLayout === hiredListLayout)));
      if (!clients.length) {
        target.innerHTML = `<div class="application-empty"><h3>${allHired.length ? 'No matching clients' : 'No clients yet'}</h3><p>${allHired.length ? 'Try changing your search or filters.' : 'Clients marked as active in your tracker will appear here.'}</p></div>`;
      } else if (hiredListLayout === 'table') {
        target.innerHTML = renderHiredTable([...nonEndedClients, ...endedClients]);
      } else {
        target.innerHTML = [
          ...nonEndedClients.map(renderActiveClientCard),
          endedClients.length ? `<details class="hired-ended-group" ${endedCardsExpanded || query || !nonEndedClients.length ? 'open' : ''}>
            <summary>Ended contracts <span>${endedClients.length}</span></summary>
            <div class="hired-ended-grid">${endedClients.map(renderActiveClientCard).join('')}</div>
          </details>` : ''
        ].join('');
      }
      target.querySelector('.hired-ended-group')?.addEventListener('toggle', event => {
        if (!query && nonEndedClients.length) endedCardsExpanded = event.currentTarget.open;
      });
      renderHiredClientAvatars();
      return;
    }
    if (selected) {
      renderHiredDetail(selected, false);
      return;
    }
    hiredView.classList.remove('client-focused');
    $('#hiredCountLabel').hidden = false;
    $('#hiredHeaderSummary').hidden = false;
    target.innerHTML = '<div class="application-empty"><h3>No active clients yet</h3><p>Clients with an active contract will appear here.</p></div>';
    panel.hidden = false;
    detailPanel.classList.add('hidden');
    detailPanel.dataset.clientId = '';
  }

  function hiredListDetails(item) {
    const contractEnded = isContractEnded(item);
    const contractStatus = contractEnded ? 'Contract Ended' : (item.contractStatus || 'Active');
    const endingLabel = contractEnded ? 'Contract ended' : contractEndingLabel(item);
    const statusLabel = endingLabel || (contractStatus === 'Not active' ? 'Not active' : 'Active');
    const statusPillClass = contractEnded ? 'contract-ended'
      : (endingLabel ? 'contract-ending-soon' : (contractStatus === 'Not active' ? 'not-active' : 'contract-active'));
    const amount = Number(item.salaryAmount);
    return {
      contractEnded,
      name: item.companyName || item.company || item.clientName || item.contact || 'Active client',
      status: `<span class="client-contract-status ${statusPillClass}">${escapeHtml(statusLabel)}</span>`,
      rate: amount > 0 && ['monthly', 'hourly'].includes(item.salaryType)
        ? `${salaryCurrencySymbol(item.salaryCurrency)}${amount.toLocaleString()} / ${item.salaryType === 'monthly' ? 'month' : 'hour'}` : '',
      end: item.contractEndDate ? formatDate(item.contractEndDate) : 'No end date',
      tasks: getClientTasks(item.id).filter(task => task.status !== 'done' && !task.completedAt).length
    };
  }

  function renderHiredTable(clients) {
    const { column, direction } = hiredTableSort;
    const rows = clients.map(item => ({ item, ...hiredListDetails(item) }));
    const sortValues = {
      name: row => row.name,
      rate: row => row.rate ? Number(row.item.salaryAmount) : null,
      end: row => row.item.contractEndDate || null,
      tasks: row => row.tasks
    };
    if (column) {
      rows.sort((a, b) => {
        const first = sortValues[column](a);
        const second = sortValues[column](b);
        if (first == null || second == null) return Number(first == null) - Number(second == null);
        if (column === 'rate') {
          const currencyOrder = (a.item.salaryCurrency || 'USD').localeCompare(b.item.salaryCurrency || 'USD');
          if (currencyOrder) return currencyOrder;
          const periodOrder = a.item.salaryType.localeCompare(b.item.salaryType);
          if (periodOrder) return periodOrder;
        }
        return direction * (typeof first === 'number' ? first - second : first.localeCompare(second));
      });
    }
    const headers = [['Client', 'name'], ['Role'], ['Status'], ['Rate', 'rate'], ['Contract end', 'end'], ['Open tasks', 'tasks']];
    return `<table class="hired-client-table" aria-label="Clients"><thead><tr>${headers.map(([label, key]) => {
      if (!key) return `<th scope="col">${label}</th>`;
      const current = key === column;
      return `<th scope="col"${current ? ` aria-sort="${direction === 1 ? 'ascending' : 'descending'}"` : ''}><button type="button" data-hired-sort="${key}">${label} <i class="fa-solid fa-${current ? (direction === 1 ? 'sort-up' : 'sort-down') : 'sort'}" aria-hidden="true"></i></button></th>`;
    }).join('')}<th scope="col"><span class="sr-only">Details</span></th></tr></thead><tbody>${rows.map(({ item, ...client }) => {
      return `<tr class="${client.contractEnded ? 'contract-ended-card' : ''}" data-hired-select="${escapeHtml(item.id)}"><td><button type="button" class="hired-table-client">${renderHiredListAvatar(item, client.name)}<span>${escapeHtml(client.name)}</span></button></td><td>${escapeHtml(item.role || '')}</td><td>${client.status}</td><td>${escapeHtml(client.rate || 'Not set')}</td><td>${escapeHtml(client.end)}</td><td>${client.tasks}</td><td><i class="fa-solid fa-chevron-right" aria-hidden="true"></i></td></tr>`;
    }).join('')}</tbody></table>`;
  }

  function renderHiredListAvatar(item, name) {
    const avatarPath = item.profileImage?.storagePath;
    return `<span class="hired-card-avatar" style="--avatar-tone:${clientAvatarHue(name)}" aria-hidden="true"><span>${escapeHtml(clientInitials(name))}</span>${avatarPath ? `<img class="hired-card-avatar-image" data-client-avatar-id="${escapeHtml(item.id)}" data-client-avatar-path="${escapeHtml(avatarPath)}" alt="" hidden />` : ''}</span>`;
  }

  function renderActiveClientCard(item) {
    const docs = item.documents || [];
    const { contractEnded, name: clientDisplayName, status, rate, end, tasks: openTaskCount } = hiredListDetails(item);
    const activeSince = activeSinceDate(item);
    const website = String(item.website || '').trim();
    const websiteMarkup = website && !/^n\/?a$/i.test(website)
      ? `<a class="hired-card-website" href="${escapeHtml(normalizeUrl(website))}" target="_blank" rel="noopener"><i class="fa-solid fa-globe" aria-hidden="true"></i><span>${escapeHtml(website)}</span></a>`
      : `<button class="hired-card-add-field" type="button" data-hired-edit="${escapeHtml(item.id)}"><i class="fa-solid fa-globe" aria-hidden="true"></i>Add website</button>`;
    const missing = label => `<span aria-label="${label} unavailable">—</span>`;
    const matchCount = matchingEmailsForApplication(item)
      .filter(emailItem => !isSentEmail(emailItem)).length;
    const emailLabel = plural(matchCount, 'email');
    const emailIcon = `<i class="fa-regular fa-envelope" aria-hidden="true"></i>${emailLabel}`;
    const matchMarkup = matchCount
      ? `<button class="hired-card-match" type="button" data-application-emails="${escapeHtml(item.id)}" title="${emailLabel}" aria-label="View ${emailLabel} for ${escapeHtml(clientDisplayName)}">${emailIcon}</button>`
      : `<span class="hired-card-match" role="group" title="${emailLabel}" aria-label="${emailLabel}">${emailIcon}</span>`;
    const timeZone = clientTimeZones.has(item.id) ? clientOnlineStatus(item) : null;
    const timeZoneLabel = timeZone?.localTime
      ? `${timeZone.localTime} (${timeZone.utcOffset})${timeZone.country ? ` · ${timeZone.country}` : ''}`
      : followUpTimeZone(item);
    const timeZoneMarkup = timeZoneLabel
      ? `<span class="hired-card-timezone"><i class="fa-regular fa-clock" aria-hidden="true"></i><span data-client-timezone-text>${escapeHtml(timeZoneLabel)}</span>${timeZone?.localTime && !contractEnded ? renderClientOnlineStatus(item, false) : ''}</span>`
      : `<button class="hired-card-add-field" type="button" data-hired-edit="${escapeHtml(item.id)}"><i class="fa-regular fa-clock" aria-hidden="true"></i>Add timezone</button>`;
    const clientSubtitle = [item.contact !== clientDisplayName ? item.contact : '', item.role].filter(Boolean).join(' · ');
    return `<article class="hired-card${contractEnded ? ' contract-ended-card' : ''}" data-hired-select="${escapeHtml(item.id)}">
      <span role="link" tabindex="0" class="hired-card-open" aria-label="View details for ${escapeHtml(clientDisplayName)}"><i class="fa-solid fa-chevron-right" aria-hidden="true"></i></span>
      <span class="hired-card-heading"><span class="hired-card-profile">${renderHiredListAvatar(item, clientDisplayName)}<span class="hired-card-identity"><strong class="client-card-title hired-client-contact-name" title="${escapeHtml(clientDisplayName)}">${escapeHtml(clientDisplayName)}</strong><span class="client-card-subtitle">${clientSubtitle ? escapeHtml(clientSubtitle) : missing('Contact and role')}</span></span></span>${status}</span>
      <span class="hired-card-contract-summary">
        <span><small>${rate ? (item.salaryType === 'hourly' ? 'Hourly rate' : 'Monthly rate') : 'Rate'}</small>
          ${rate ? `<strong>${escapeHtml(rate)}</strong>` : `<button class="hired-card-add-field" type="button" data-hired-edit="${escapeHtml(item.id)}">+ Set rate</button>`}
        </span>
        <span><small>Contract end</small><strong>${escapeHtml(end)}</strong></span>
      </span>
      <span class="hired-card-facts">
        <span class="hired-card-contract"><i class="fa-regular fa-calendar" aria-hidden="true"></i>${activeSince ? 'Since ' + escapeHtml(emailDate(activeSince)) : 'Start date not set'}</span>
        ${websiteMarkup}
        ${timeZoneMarkup}
      </span>
      <span class="hired-card-footer"><span class="hired-card-counts">
        <span class="hired-card-task-count" role="group" aria-label="${plural(openTaskCount, 'open task')}" title="${plural(openTaskCount, 'open task')}"><i class="fa-solid fa-list-check" aria-hidden="true"></i><span aria-hidden="true">${plural(openTaskCount, 'open task')}</span></span>
        <span class="hired-card-files" role="group" title="${escapeHtml(plural(docs.length, 'file'))}" aria-label="${escapeHtml(plural(docs.length, 'file'))}"><i class="fa-regular fa-file" aria-hidden="true"></i><span aria-hidden="true">${plural(docs.length, 'file')}</span></span>${matchMarkup}
      </span></span>
    </article>`;
  }

  $('#backToHiredList').addEventListener('click', () => {
    showingHiredClientList = true;
    renderHired();
  });
  $('#hiredSearch').addEventListener('input', renderHired);
  $('#hiredDateSort').addEventListener('change', event => {
    hiredDateSort = event.target.value;
    hiredTableSort = { column: '', direction: 1 };
    renderHired();
  });
  $('#hiredStatusFilter').addEventListener('change', renderHired);
  $('#hiredLayoutToggle').addEventListener('click', event => {
    const button = event.target.closest('[data-hired-layout]');
    if (!button) return;
    hiredListLayout = button.dataset.hiredLayout;
    try { localStorage.setItem(hiredLayoutKey, hiredListLayout); } catch {}
    renderHired();
  });
  $('#hiredList').addEventListener('click', event => {
    const sortButton = event.target.closest('[data-hired-sort]');
    if (sortButton) {
      const column = sortButton.dataset.hiredSort;
      hiredTableSort = { column, direction: hiredTableSort.column === column ? -hiredTableSort.direction : 1 };
      renderHired();
      $(`[data-hired-sort="${column}"]`).focus({ preventScroll: true });
      return;
    }
    const button = event.target.closest('[data-hired-edit]');
    if (!button) return;
    event.stopPropagation();
    openClientModal(button.dataset.hiredEdit, false, true, false, true);
  });
  $('#hiredHeaderSummary').addEventListener('click', event => {
    const segment = event.target.closest('[data-hired-filter]');
    if (!segment) return;
    const filter = $('#hiredStatusFilter');
    filter.value = segment.dataset.hiredFilter;
    filter.dispatchEvent(new Event('change', { bubbles: true }));
  });
  $('#hiredList').addEventListener('keydown', event => {
    if (!event.target.matches('.hired-card-open') || event.key !== 'Enter') return;
    event.preventDefault();
    event.target.click();
  });
  enhanceWorkspaceSelect($('#hiredDateSort'), { labelText: 'Sort clients by date' });
  enhanceWorkspaceSelect($('#hiredStatusFilter'), { labelText: 'Filter by contract status' });

  function renderHiredDetail(item, scroll = true) {
    if (!item) return;
    showingHiredClientList = false;
    $('#hiredCountLabel').hidden = true;
    $('#hiredHeaderSummary').hidden = true;
    hiredEditingId = item.id;
    $('#hiredView').classList.add('client-focused');
    $('#hiredList').innerHTML = '';
    $('#hiredList').closest('.hired-panel').hidden = true;
    const detailPanel = $('#hiredDetailPanel');
    detailPanel.classList.remove('hidden');
    if (detailPanel.dataset.clientId !== item.id) {
      detailPanel.dataset.clientId = item.id;
      selectClientDetailTab('overview');
    }
    const contractEnded = isContractEnded(item);
    const contractStatus = contractEnded ? 'Contract Ended' : (item.contractStatus || 'Active');
    const contractStatusClass = contractEnded ? 'contract-ended' : (contractStatus === 'Not active' ? 'not-active' : 'contract-active');
    const salaryLabel = item.salaryType === 'monthly' && Number(item.salaryAmount) > 0
      ? `${salaryCurrencySymbol(item.salaryCurrency)}${Number(item.salaryAmount).toLocaleString()} / month`
      : item.salaryType === 'hourly' && Number(item.salaryAmount) > 0 && Number(item.hoursPerWeek) > 0
        ? `${salaryCurrencySymbol(item.salaryCurrency)}${Math.round(Number(item.salaryAmount) * Number(item.hoursPerWeek) * 4).toLocaleString()} / month (estimated)`
        : item.salaryType === 'hourly' && Number(item.salaryAmount) > 0
          ? `${salaryCurrencySymbol(item.salaryCurrency)}${Number(item.salaryAmount).toLocaleString()} / hour`
          : '';
    $('#hiredDetailTitle').textContent = 'Client details';
    $('#hiredDetailSubtitle').textContent = item.role || 'Client workspace';
    $('#hiredDetailStatus').className = `status-pill ${contractStatusClass}`;
    $('#hiredDetailStatus').textContent = contractStatus;
    const onlineStatus = $('#hiredDetailOnlineStatus');
    onlineStatus.dataset.clientOnlineStatus = item.id;
    const clientStatus = clientOnlineStatus(item);
    onlineStatus.className = `client-online-status ${clientStatus.className}`;
    onlineStatus.textContent = clientStatus.text;
    onlineStatus.title = clientOnlineStatusTitle(clientStatus);
    const contactDetails = [
      item.email ? `<a href="mailto:${escapeHtml(item.email)}">${escapeHtml(item.email)}</a>` : '',
      item.phone ? `<a href="tel:${escapeHtml(item.phone)}">${escapeHtml(item.phone)}</a>` : ''
    ].filter(Boolean);
    $('#hiredDetailContact').innerHTML = contactDetails.length
      ? `<span class="hired-detail-contact-separator" aria-hidden="true">·</span>${contactDetails.join('<span class="hired-detail-contact-separator" aria-hidden="true">·</span>')}`
      : '';
    const invoices = (data.invoices || []).filter(invoice => invoice.clientId === item.id && !invoice.invoiceDraft && !invoice.deletedAt).sort((a, b) => new Date(b.sentAt) - new Date(a.sentAt));
    const deletedInvoices = (data.invoices || []).filter(invoice => invoice.clientId === item.id && !invoice.invoiceDraft && invoice.deletedAt)
      .sort((a, b) => new Date(b.deletedAt) - new Date(a.deletedAt));
    const sentEmails = sentEmailsForApplication(item);
    const latestInvoice = invoices[0];
    const latestEmail = sentEmails[0];
    const hasPhone = /[0-9]/.test(item.phone || '');
    const hasWebsite = item.website && !/^n\/?a$/i.test(item.website.trim());
    const profileImagePath = item.profileImage?.storagePath || '';
    const clientDetailName = [item.contact, item.companyName || item.company || item.clientName]
      .map(value => String(value || '').trim()).filter(Boolean).join(' | ') || 'Active client';
    $('#clientOverviewProfile').innerHTML = `
      <article class="client-overview-profile-card">
        <div class="client-overview-profile-main">
          <span class="client-overview-profile-photo" data-client-avatar-control>
            <span class="client-overview-profile-avatar"><span aria-hidden="true">${escapeHtml(clientInitials(item.clientName))}</span>${profileImagePath ? `<img class="client-overview-profile-image" data-client-avatar-id="${escapeHtml(item.id)}" data-client-avatar-path="${escapeHtml(profileImagePath)}" alt="${escapeHtml(item.clientName)} profile photo" hidden />` : ''}</span>
            <button class="client-overview-profile-upload" type="button" data-client-avatar-upload="${escapeHtml(item.id)}" aria-label="${profileImagePath ? 'Change' : 'Upload'} profile photo for ${escapeHtml(item.clientName)}" title="${profileImagePath ? 'Change profile photo' : 'Upload profile photo'}"><svg class="detail-icon" aria-hidden="true" width="16" height="16"><use href="#detail-camera"/></svg></button>
            <input type="file" accept=".jpg,.jpeg,.jpe,.png,.webp,image/jpeg,image/jpg,image/pjpeg,image/png,image/x-png,image/webp" data-client-avatar-input="${escapeHtml(item.id)}" aria-label="Choose a profile photo for ${escapeHtml(item.clientName)}" hidden />
          </span>
          <div class="client-overview-profile-identity"><span>CLIENT PROFILE</span><div class="client-overview-profile-name"><h3 title="${escapeHtml(clientDetailName)}">${escapeHtml(clientDetailName)}</h3><span class="status-pill ${contractStatusClass}">${escapeHtml(contractStatus)}</span></div><p>${escapeHtml(item.role || 'Client workspace')}</p></div>
        </div>
        <div class="client-overview-profile-facts">
          ${item.email ? `<a href="mailto:${escapeHtml(item.email)}"><i class="fa-regular fa-envelope" aria-hidden="true"></i><span>${escapeHtml(item.email)}</span></a>` : ''}
          ${hasPhone ? `<a href="tel:${escapeHtml(item.phone)}"><i class="fa-solid fa-phone" aria-hidden="true"></i><span>${escapeHtml(item.phone)}</span></a>` : ''}
          <span><i class="fa-regular fa-calendar" aria-hidden="true"></i><span>${item.contractEndDate ? `Ends ${escapeHtml(formatDate(item.contractEndDate))}` : 'No end date set'}</span></span>
          ${salaryLabel ? `<span><i class="fa-solid fa-coins" aria-hidden="true"></i><span>${escapeHtml(salaryLabel)}</span></span>` : ''}
        </div>
      </article>`;
    renderHiredClientAvatars();
    $('#clientOverviewSummary').innerHTML = `
      <button type="button" class="client-overview-summary-item" data-client-shortcut="contract-info"><span><svg class="detail-icon" aria-hidden="true" width="16" height="16"><use href="#detail-calendar-days"/></svg>Active since</span><strong>${escapeHtml(emailDate(activeSinceDate(item)))}</strong><small>${escapeHtml(contractStatus)} engagement</small></button>
      <button type="button" class="client-overview-summary-item" data-client-shortcut="onboarding"><span><svg class="detail-icon" aria-hidden="true" width="16" height="16"><use href="#detail-clipboard-check"/></svg>Onboarding</span><strong id="clientOverviewOnboardingStatus">Checking status</strong><small>Client form response</small></button>
      <button type="button" class="client-overview-summary-item" data-client-shortcut="invoices"><span><svg class="detail-icon" aria-hidden="true" width="16" height="16"><use href="#detail-file-invoice"/></svg>Invoices</span><strong>${escapeHtml(plural(invoices.length, 'invoice'))}</strong><small>${latestInvoice ? `Last sent ${escapeHtml(emailDate(latestInvoice.sentAt))}` : 'No invoices sent yet'}</small></button>
      <button type="button" class="client-overview-summary-item" data-client-shortcut="email-history"><span><svg class="detail-icon" aria-hidden="true" width="16" height="16"><use href="#detail-paper-plane"/></svg>Sent emails</span><strong>${escapeHtml(plural(sentEmails.length, 'email'))}</strong><small>${latestEmail ? `Last sent ${escapeHtml(emailDate(latestEmail.date))}` : 'No emails sent yet'}</small></button>`;
    const detailsMarkup = fields => fields.filter(([, value]) => value).map(([label, value]) => `
      <div><dt>${escapeHtml(label)}</dt><dd>${value}</dd></div>`).join('');
    const contactFields = detailsMarkup([
      ['Contact', item.contact && escapeHtml(item.contact)],
      ['Email', item.email && `<a href="mailto:${escapeHtml(item.email)}">${escapeHtml(item.email)}</a>`],
      ['Phone', hasPhone && `<a href="tel:${escapeHtml(item.phone)}">${escapeHtml(item.phone)}</a>`],
      ['Application link', hasWebsite && `<a href="${escapeHtml(normalizeUrl(item.website))}" target="_blank" rel="noopener">${escapeHtml(item.website)}</a>`],
      ['Social media & websites', clientSocialLinksMarkup(item)],
      ['Location', item.location && escapeHtml(item.location)]
    ]);
    const workFields = detailsMarkup([
      ['Position', item.role && escapeHtml(item.role)],
      ['Platform', item.platform && escapeHtml(item.platform)],
      ['Employment type', item.employmentType && escapeHtml(item.employmentType)],
      ['Compensation', salaryLabel && escapeHtml(salaryLabel)],
      ['Hours per week', Number(item.hoursPerWeek) > 0 && escapeHtml(String(item.hoursPerWeek))]
    ]);
    $('#hiredDetailGrid').innerHTML = `
      <section class="hired-detail-info-group">
        <h4><svg class="detail-icon" aria-hidden="true" width="16" height="16"><use href="#detail-address-card"/></svg>Contact information</h4>
        ${contactFields ? `<dl>${contactFields}</dl>` : '<p class="client-detail-empty-copy">No contact information has been added.</p>'}
      </section>
      <section class="hired-detail-info-group">
        <h4><svg class="detail-icon" aria-hidden="true" width="16" height="16"><use href="#detail-briefcase"/></svg>Work information</h4>
        ${workFields ? `<dl>${workFields}</dl>` : '<p class="client-detail-empty-copy">No work information has been added.</p>'}
      </section>
      <section class="hired-detail-info-group hired-detail-timeline">
        <h4><svg class="detail-icon" aria-hidden="true" width="16" height="16"><use href="#detail-clock-rotate-left"/></svg>Client history</h4>
        <dl>${detailsMarkup([
          ['Applied', item.appliedDate && escapeHtml(emailDate(item.appliedDate))],
          ['Added', escapeHtml(emailDate(applicationAddedDate(item)))],
          ['Active since', escapeHtml(emailDate(activeSinceDate(item)))]
        ])}</dl>
      </section>
      ${item.notes ? `<section class="hired-detail-info-group hired-detail-notes"><h4><svg class="detail-icon" aria-hidden="true" width="16" height="16"><use href="#detail-note-sticky"/></svg>Notes</h4><p>${escapeHtml(item.notes)}</p></section>` : ''}`;
    $('#clientContractSummary').innerHTML = `
      <dl class="client-contract-facts">
        <div><dt>Status</dt><dd><span class="status-pill ${contractStatusClass}">${escapeHtml(contractStatus)}</span></dd></div>
        <div><dt>Active since</dt><dd>${escapeHtml(emailDate(activeSinceDate(item)))}</dd></div>
        <div><dt>End date</dt><dd>${item.contractEndDate ? escapeHtml(formatDate(item.contractEndDate)) : 'No end date set'}</dd></div>
        ${item.contractEndDate && contractDuration(item) ? `<div><dt>Duration</dt><dd>${escapeHtml(contractDuration(item))}</dd></div>` : ''}
        ${contractEnded ? `<div><dt>Contract ended email</dt><dd><span class="status-pill ${item.contractEndedEmailSentAt ? 'contract-active' : 'not-active'}">${item.contractEndedEmailSentAt ? 'Sent' : 'Not sent'}</span></dd></div>` : ''}
      </dl>`;
    const invoiceWorkspace = $('#clientInvoiceWorkspace');
    const drafts = clientInvoiceDrafts(item.id);
    const paidCount = invoices.filter(invoice => invoicePaymentStatus(invoice) === 'Paid').length;
    const previousList = invoiceWorkspace.dataset.invoiceClient === item.id
      ? invoiceWorkspace.querySelector('[data-client-invoice-list][aria-pressed="true"]')?.dataset.clientInvoiceList
      : '';
    const activeList = (previousList === 'deleted' && !deletedInvoices.length ? '' : previousList)
      || (!invoices.length && drafts.length ? 'drafts' : 'sent');
    invoiceWorkspace.dataset.invoiceClient = item.id;
    invoiceWorkspace.innerHTML = `
      <section class="invoice-send-panel client-invoice-panel" aria-labelledby="clientInvoicesTitle">
        <div class="invoice-send-heading">
          <h3 id="clientInvoicesTitle">Invoices</h3>
          <div class="billing-actions"><button class="button button-secondary" type="button" data-bill="settings"><i class="fa-solid fa-sliders" aria-hidden="true"></i> Billing settings</button><button class="button button-primary" type="button" data-bill="new"><i class="fa-solid fa-file-invoice" aria-hidden="true"></i> New invoice</button></div>
        </div>
        ${invoicePaymentSummary(invoices)}
        ${billingScheduleBar(item)}
        <div class="client-invoice-switch" role="group" aria-label="Invoice lists">
          <button type="button" data-client-invoice-list="sent" aria-controls="clientInvoiceSentList" aria-pressed="false">All sent <span>${invoices.length}</span></button>
          <button type="button" data-client-invoice-list="unpaid" aria-controls="clientInvoiceSentList" aria-pressed="false">Unpaid <span>${invoices.length - paidCount}</span></button>
          <button type="button" data-client-invoice-list="overdue" aria-controls="clientInvoiceSentList" aria-pressed="false">Overdue <span>${invoices.filter(i=>invoicePaymentStatus(i)==='Overdue').length}</span></button>
          <button type="button" data-client-invoice-list="paid" aria-controls="clientInvoiceSentList" aria-pressed="false">Paid <span>${paidCount}</span></button>
          <button type="button" data-client-invoice-list="drafts" aria-controls="clientInvoiceDraftList" aria-pressed="false">Drafts <span>${drafts.length}</span></button>
          <button type="button" data-client-invoice-list="scheduled" aria-controls="clientInvoiceScheduledList" aria-pressed="false">Scheduled <span>${drafts.filter(d=>d.autoDelivery==='scheduled').length}</span></button>
          <button type="button" data-client-invoice-list="activity" aria-controls="clientInvoiceActivity" aria-pressed="false">Activity</button>
          ${deletedInvoices.length ? `<button type="button" data-client-invoice-list="deleted" aria-controls="clientInvoiceDeletedList" aria-pressed="false">Deleted <span>${deletedInvoices.length}</span></button>` : ''}
        </div>
        <div id="clientInvoiceDraftList" class="client-invoice-draft-list" hidden>
          ${drafts.length ? invoiceDraftRows(item.id, drafts) : '<div class="client-section-empty client-invoice-empty"><h4>No invoice drafts</h4></div>'}
        </div>
        <div id="clientInvoiceScheduledList" class="client-invoice-draft-list" hidden>
          ${drafts.some(d=>d.autoDelivery==='scheduled')?invoiceDraftRows(item.id,drafts.filter(d=>d.autoDelivery==='scheduled')):'<div class="client-section-empty client-invoice-empty"><h4>No scheduled emails</h4></div>'}
        </div>
        <div id="clientInvoiceActivity" hidden>${billingActivity(item.id)}</div>
        <div id="clientInvoiceDeletedList" class="client-invoice-draft-list" hidden>
          ${deletedInvoices.map(invoice => `<article class="invoice-ready-row"><div><strong>${escapeHtml(invoice.invoiceNumber || 'Invoice')}</strong><span>${invoice.sentAt ? `Sent ${escapeHtml(emailDate(invoice.sentAt))} · ` : ''}Deleted ${escapeHtml(emailDate(invoice.deletedAt))}</span></div></article>`).join('')}
        </div>
        <div id="clientInvoiceSentList" hidden>

        <div class="client-invoice-table-wrap"><table class="client-invoice-table"><thead><tr><th scope="col">Invoice</th><th scope="col">Service</th><th scope="col">Period</th><th scope="col">Sent</th><th scope="col">Due</th><th scope="col">Payment</th></tr></thead><tbody>${invoices.map(invoice => {
          const status = invoicePaymentStatus(invoice);
          const paid = status === 'Paid';
          const dueDate = parseInvoiceDate(invoice.dueDate);
          const invoiceNumber = invoice.invoiceNumber || 'Invoice';
          const displayedStatus = status === 'Sent' ? 'Unpaid' : status;
          const statusIcon = { Paid: 'fa-check', Overdue: 'fa-circle-exclamation', Unpaid: 'fa-clock' }[displayedStatus];
          const dueDays = dueDate ? Math.round((new Date(`${dueDate}T00:00:00Z`) - new Date(`${today()}T00:00:00Z`)) / 86400000) : null;
          const dueCopy = dueDays === null ? '' : dueDays < 0 ? `overdue by ${plural(Math.abs(dueDays), 'day')}` : dueDays === 0 ? 'due today' : `in ${plural(dueDays, 'day')}`;
          const paidDate = parseInvoiceDate(invoice.paidAt);
          const paidAmount = invoice.amountReceived === '' || invoice.amountReceived == null ? '' : Number(invoice.amountReceived);
          const paidInfo = [Number.isFinite(paidAmount) ? `${paidAmount.toLocaleString(undefined, { maximumFractionDigits: 2 })}${invoice.paymentCurrency ? ` ${String(invoice.paymentCurrency).toUpperCase()}` : ''}` : '', invoice.paymentMethod || ''].filter(Boolean).join(' · ');
          return `
          <tr data-client-invoice-payment="${displayedStatus.toLowerCase()}">
            <td data-label="Invoice"><div class="client-invoice-reference" title="${escapeHtml(invoice.fileName || 'Invoice document')}"><strong>${escapeHtml(invoiceNumber)}</strong><span class="status-pill client-invoice-status ${displayedStatus.toLowerCase()}"><i class="fa-solid ${statusIcon}" aria-hidden="true"></i>${invoice.paymentStatus==='partial'&&!paid?'Partial'+(status==='Overdue'?' · overdue':''):escapeHtml(displayedStatus)}</span><span class="billing-amount">${invoice.amountInvoiced!=null && invoice.amountInvoiced!==''?escapeHtml(invoice.paymentCurrency || 'USD')+' '+invoiceAmount(invoice.amountInvoiced):''}${invoice.paymentStatus==='partial'?' · '+invoiceAmount(invoice.amountInvoiced-invoice.amountReceived)+' left':''}</span><span class="client-invoice-table-file">${escapeHtml(invoice.fileName || 'Invoice document')}</span></div></td>
            <td data-label="Service"><span class="client-invoice-cell-text" title="${escapeHtml(invoice.service || '')}">${escapeHtml(invoice.service || '—')}</span></td>
            <td data-label="Period"><span class="client-invoice-cell-text" title="${escapeHtml(invoice.billingPeriod || '')}">${escapeHtml(invoice.billingPeriod || '—')}</span></td>
            <td data-label="Sent">${invoice.sentAt ? escapeHtml(emailDate(invoice.sentAt)) : '—'}</td>
            <td data-label="Due" class="${dueDays !== null && dueDays < 0 && !paid ? 'client-invoice-overdue-copy' : ''}" title="${escapeHtml(!paid ? dueCopy : '')}">${dueDate ? escapeHtml(formatDate(dueDate)) : '—'}</td>
            <td data-label="Payment"><div class="client-invoice-table-payment">${paid ? `<span class="client-invoice-cell-text" title="${escapeHtml(paidInfo)}">${escapeHtml(paidDate ? formatDate(paidDate) : emailDate(invoice.paidAt))}</span><button class="button button-secondary" type="button" data-invoice-edit-payment="${escapeHtml(invoice.id)}" aria-label="Edit payment for invoice ${escapeHtml(invoiceNumber)}" title="Edit payment">Edit</button><button class="button button-secondary" type="button" data-invoice-mark-unpaid="${escapeHtml(invoice.id)}" aria-label="Mark invoice ${escapeHtml(invoiceNumber)} as unpaid" title="Mark as unpaid">Mark unpaid</button>` : `<button class="button button-secondary" type="button" data-invoice-mark-paid="${escapeHtml(invoice.id)}" aria-label="Mark invoice ${escapeHtml(invoiceNumber)} as paid">Record payment</button>`}
              <button type="button" class="button button-secondary" data-bill="${paid?'receipt':'remind'}" data-id="${escapeHtml(invoice.id)}">${paid?'Receipt PDF':'Remind'}</button>
              ${paid?'<button type="button" class="button button-secondary" data-bill="email-receipt" data-id="'+escapeHtml(invoice.id)+'">Email receipt</button>':''}
              <button class="button button-secondary client-invoice-delete" type="button" data-invoice-delete="${escapeHtml(invoice.id)}" aria-label="Delete invoice ${escapeHtml(invoiceNumber)}">Delete</button>
            </div></td>
          </tr>`;
        }).join('')}</tbody></table></div>
        <div class="client-section-empty client-invoice-empty" hidden><h4></h4></div>
        </div>
      </section>`;
    selectClientInvoiceList(activeList);
    $('#clientEmailHistoryWorkspace').innerHTML = renderHiredEmailHistory(item);
    $('#clientDocumentActions').innerHTML = contractEnded
      ? '<span class="details-readonly-label">Read only</span>'
      : '<input id="hiredDetailDocumentInput" type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden />';
    $('#clientDocumentBox').classList.toggle('contract-ended-readonly', contractEnded);
    $('#documentsFolderStatus').textContent = 'Files are stored securely in your account.';
    renderHiredDocumentWorkspace(item);
    loadClientOnboardingSubmission(item);
    renderClientTasks(item.id);
    if (scroll) $('#hiredDetailPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function updateHiredClientPhoneDisplay(item) {
    const contactDetails = [
      item.email ? `<a href="mailto:${escapeHtml(item.email)}">${escapeHtml(item.email)}</a>` : '',
      item.phone ? `<a href="tel:${escapeHtml(item.phone)}">${escapeHtml(item.phone)}</a>` : ''
    ].filter(Boolean);
    $('#hiredDetailContact').innerHTML = contactDetails.length
      ? `<span class="hired-detail-contact-separator" aria-hidden="true">·</span>${contactDetails.join('<span class="hired-detail-contact-separator" aria-hidden="true">·</span>')}`
      : '';

    const contactSection = $('#hiredDetailGrid .hired-detail-info-group');
    if (!contactSection) return;
    let details = contactSection.querySelector('dl');
    const phoneRow = [...(details?.children || [])].find(row => row.querySelector('dt')?.textContent === 'Phone');
    if (!/[0-9]/.test(item.phone || '')) {
      phoneRow?.remove();
      return;
    }
    if (!details) {
      contactSection.querySelector('.client-detail-empty-copy')?.remove();
      details = document.createElement('dl');
      contactSection.append(details);
    }
    const row = phoneRow || document.createElement('div');
    if (!phoneRow) {
      const term = document.createElement('dt');
      term.textContent = 'Phone';
      row.append(term, document.createElement('dd'));
      details.append(row);
    }
    const phoneLink = document.createElement('a');
    phoneLink.href = `tel:${item.phone.replace(/[^+\d]/g, '')}`;
    phoneLink.textContent = item.phone;
    row.querySelector('dd').replaceChildren(phoneLink);
  }

  async function loadClientOnboardingSubmission(item) {
    const target = $('#activeOnboardingResponse');
    if (!target) return;
    const submittedAt = $('#activeClientOnboardingDate');
    submittedAt.hidden = true;
    submittedAt.textContent = '';
    target.dataset.clientId = item.id;
    updateClientOnboardingStatus('Checking status', 'pending');
    target.innerHTML = '<p class="client-onboarding-loading">Loading onboarding details…</p>';
    try {
      const submission = await workspaceStore.onboarding('get_client_onboarding_submission', {
        p_client_id: item.id
      });
      if (target.dataset.clientId !== item.id || hiredEditingId !== item.id) return;
      if (!submission) {
        clientTimeZones.delete(item.id);
        updateClientOnlineIndicators();
        updateClientOnboardingStatus('Not submitted', 'empty');
        target.innerHTML = `
          <div class="client-section-empty client-onboarding-empty">
            <span class="client-onboarding-empty-icon" aria-hidden="true"><svg class="detail-icon" aria-hidden="true" width="16" height="16"><use href="#detail-clipboard-check"/></svg></span>
            <h4>No onboarding submission yet</h4>
            <p>Invite this client from <strong>Actions → Send onboarding form</strong>.</p>
          </div>`;
        return;
      }
      const submissionTimestamp = String(submission.submitted_at || '');
      let onboardingDetailsChanged = false;
      const submittedContactName = String(submission.contact_name || '').trim();
      if (submittedContactName && submissionTimestamp && item.onboardingContactSubmissionAppliedAt !== submissionTimestamp) {
        item.contact = submittedContactName;
        item.onboardingContactSubmissionAppliedAt = submissionTimestamp;
        onboardingDetailsChanged = true;
      }
      const submittedPhone = String(submission.phone || '').trim();
      if (submittedPhone && submissionTimestamp && item.onboardingPhoneSubmissionAppliedAt !== submissionTimestamp) {
        item.phone = submittedPhone;
        item.onboardingPhoneSubmissionAppliedAt = submissionTimestamp;
        onboardingDetailsChanged = true;
      }
      const submittedAvailability = String(submission.availability || '').trim();
      if (submittedAvailability && submissionTimestamp && item.onboardingAvailabilitySubmissionAppliedAt !== submissionTimestamp) {
        item.clientAvailability = submittedAvailability;
        item.onboardingAvailabilitySubmissionAppliedAt = submissionTimestamp;
        onboardingDetailsChanged = true;
      }
      if (onboardingDetailsChanged) {
        item.updatedAt = new Date().toISOString();
        const profileName = $('#clientOverviewProfile .client-overview-profile-name h3');
        if (profileName) {
          profileName.textContent = [item.contact, item.companyName || item.company || item.clientName]
            .map(value => String(value || '').trim()).filter(Boolean).join(' | ') || 'Active client';
          profileName.title = profileName.textContent;
        }
        if (submittedPhone) updateHiredClientPhoneDisplay(item);
        await persist();
        if (target.dataset.clientId !== item.id || hiredEditingId !== item.id) return;
      }
      if (submission.timezone) clientTimeZones.set(item.id, submission.timezone);
      else clientTimeZones.delete(item.id);
      updateClientOnlineIndicators();
      const onboardingParts = [
        {
          title: 'Contact and company',
          details: [
            ['Client contact', submission.contact_name],
            ['Email', submission.client_email],
            ['Phone', submission.phone],
            ['Company or business name', submission.details?.companyName],
            ['Role or title', submission.details?.role]
          ]
        },
        {
          title: 'Services and communication',
          details: [
            ['Services needed', Array.isArray(submission.details?.services) ? submission.details.services.join(', ') : ''],
            ['Expected hours per week', submission.details?.hoursPerWeek],
            ['Desired start date', submission.details?.startDate],
            ['Communication channel', submission.details?.preferredChannel],
            ['Expected response time', submission.details?.responseTime]
          ]
        },
        {
          title: 'Schedule',
          details: [
            ['Time zone', submission.timezone],
            ['Availability and preferred working hours', submission.availability],
            ['Holidays or blackout dates', submission.details?.blackoutDates]
          ]
        },
        {
          title: 'Tools, access, and backup contacts',
          details: [
            ['Tools or platforms', submission.tools],
            ['First-week priorities', submission.priorities],
            ['Access sharing method', submission.details?.accessMethod],
            ['Backup contact name', submission.details?.backupName],
            ['Backup contact email', submission.details?.backupEmail],
            ['Backup contact phone', submission.details?.backupPhone],
            ['Approval preferences', submission.details?.approval],
            ['Confidentiality and terms agreement', submission.details?.agreement ? 'Agreed' : '']
          ]
        }
      ];
      target.replaceChildren();
      updateClientOnboardingStatus('Submitted', 'complete');
      const submittedDate = new Date(submissionTimestamp);
      if (Number.isFinite(submittedDate.getTime())) {
        submittedAt.textContent = submittedDate.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
        submittedAt.hidden = false;
      }
      const parts = document.createElement('div');
      parts.className = 'active-client-onboarding-parts';
      onboardingParts.forEach(part => {
        const section = document.createElement('section');
        section.className = 'active-client-onboarding-part';
        const heading = document.createElement('h4');
        heading.textContent = part.title;
        const list = document.createElement('dl');
        list.className = 'active-client-onboarding-details';
        part.details.forEach(([label, value]) => {
          const wrapper = document.createElement('div');
          const answer = String(value ?? '').trim();
          if (answer.length > 100 || answer.includes('\n')) wrapper.classList.add('onboarding-answer-wide');
          if (!answer) wrapper.classList.add('onboarding-answer-empty');
          const term = document.createElement('dt');
          const description = document.createElement('dd');
          term.textContent = label;
          description.textContent = answer || 'Not provided';
          wrapper.append(term, description);
          list.append(wrapper);
        });
        section.append(heading, list);
        parts.append(section);
      });
      target.append(parts);
    } catch (error) {
      console.error('Could not load client onboarding response:', error);
      if (target.dataset.clientId === item.id && hiredEditingId === item.id) {
        updateClientOnboardingStatus('Unavailable', 'error');
        target.innerHTML = '<div class="client-section-empty"><h4>Onboarding could not be loaded</h4><p>Check your connection and try again.</p></div>';
      }
    }
  }

  function updateClientOnboardingStatus(label, state) {
    ['#clientOverviewOnboardingStatus', '#clientOnboardingStatus'].forEach(selector => {
      const status = $(selector);
      if (!status) return;
      status.className = `client-onboarding-status ${state}`;
      status.textContent = label;
    });
  }

  function selectClientInvoiceList(list) {
    const workspace = $('#clientInvoiceWorkspace');
    workspace.querySelectorAll('[data-client-invoice-list]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.clientInvoiceList === list));
    });
    const draftsSelected = list === 'drafts';
    const deletedSelected = list === 'deleted';
    const sentList = $('#clientInvoiceSentList');
    $('#clientInvoiceDraftList').hidden = !draftsSelected;
    $('#clientInvoiceDeletedList').hidden = !deletedSelected;
    $('#clientInvoiceScheduledList').hidden = list !== 'scheduled';
    $('#clientInvoiceActivity').hidden = list !== 'activity';
    sentList.hidden = draftsSelected || deletedSelected || list === 'scheduled' || list === 'activity';
    if (sentList.hidden) return;

    let hasMatches = false;
    sentList.querySelectorAll('[data-client-invoice-payment]').forEach(row => {
      const matches = list === 'sent' || row.dataset.clientInvoicePayment === list || (list==='unpaid' && row.dataset.clientInvoicePayment==='overdue');
      row.hidden = !matches;
      if (matches) hasMatches = true;
    });
    sentList.querySelector('.client-invoice-table-wrap').hidden = !hasMatches;
    const empty = sentList.querySelector('.client-invoice-empty');
    empty.hidden = hasMatches;
    empty.querySelector('h4').textContent = `No ${list} invoices`;
  }

  function selectClientDetailTab(tabName, focus = false) {
    const detailPanel = $('#hiredDetailPanel');
    if (!detailPanel) return;
    detailPanel.querySelectorAll('[data-client-detail-tab]').forEach(tab => {
      const isSelected = tab.dataset.clientDetailTab === tabName;
      tab.classList.toggle('active', isSelected);
      tab.setAttribute('aria-selected', String(isSelected));
      tab.tabIndex = isSelected ? 0 : -1;
      if (isSelected && focus) tab.focus();
    });
    detailPanel.querySelectorAll('[data-client-detail-panel]').forEach(panel => {
      panel.hidden = panel.dataset.clientDetailPanel !== tabName;
    });
    $('#hiredUploadSection').scrollTop = 0;
    if (tabName === 'tasks') renderClientTasks(hiredEditingId);
  }

  function closeHiredDetail(render = true) {
    hiredEditingId = null;
    $('#hiredView').classList.remove('client-focused');
    $('#hiredDetailPanel').classList.add('hidden');
    $('#hiredDetailPanel').dataset.clientId = '';
    if (render) renderHired();
  }

