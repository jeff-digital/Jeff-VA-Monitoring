  const CONTRACT_FIELDS = [
    ['Parties and dates', [
      ['effectiveDate', 'Effective date', 'date'], ['clientName', 'Client legal name or company'], ['clientAddress', 'Client street address'],
      ['clientLocation', 'Client city, region, country, and postal code'], ['clientEmail', 'Client email', 'email'],
      ['contractorName', 'Contractor legal name'], ['contractorAddress', 'Contractor street address'],
      ['contractorLocation', 'Contractor city, region, country, and postal code'], ['contractorEmail', 'Contractor email', 'email'],
      ['signatory', 'Client signatory name', 'text', 'Uses the client name when blank.'], ['signatoryTitle', 'Client signatory title', 'text', 'Optional.'],
      ['signatureDate', 'Client signature date', 'date', 'Leave blank for signing.']
    ]],
    ['Availability and term', [
      ['availability', 'Work hours and timezone', 'area'], ['term', 'Initial term'], ['renewal', 'Renewal terms', 'area'],
      ['notice', 'Termination notice period'], ['cure', 'Time to correct a breach'], ['finalPayment', 'Final payment period']
    ]],
    ['Compensation and payment', [
      ['compensation', 'Rate, currency, and billing basis', 'area'], ['paymentSchedule', 'Payment schedule'],
      ['invoiceDestination', 'Where to send invoices'], ['paymentMethod', 'Payment method'], ['fees', 'Who pays transfer fees', 'area'],
      ['gracePeriod', 'Late payment grace period'], ['lateFee', 'Late fee'], ['suspension', 'Overdue period before services may be suspended'],
      ['expenses', 'Additional equipment or expense terms', 'area', 'Optional.']
    ]],
    ['Client policies and legal terms', [
      ['aiRestrictions', 'AI tool restrictions', 'area', 'Optional.'], ['portfolio', 'Portfolio rights', 'area'],
      ['confidentiality', 'Confidentiality duration'], ['liabilityPeriod', 'Liability lookback period'],
      ['negotiationPeriod', 'Negotiation period'], ['mediator', 'Mediation provider'],
      ['governingLaw', 'Governing law'], ['disputeVenue', 'Where or how proceedings will take place'],
      ['nonSolicitation', 'Non-solicitation duration', 'text', 'Leave blank to omit this clause.']
    ]],
    ['Exhibit A · Scope of services', [
      ['services', 'Service description and responsibilities', 'area'],
      ['deliverables', 'Deliverables, reporting, and time tracking', 'area', 'Optional.'],
      ['tools', 'Tools and systems access', 'area', 'Optional.'],
      ['communication', 'Communication, response times, and check-ins', 'area', 'Optional.'],
      ['additional', 'Additional client-specific description', 'area', 'Optional.']
    ]]
  ];
  const contractMakerForm = $('#contractMakerForm');
  const contractMakerLabels = Object.fromEntries(CONTRACT_FIELDS.flatMap(([, fields]) => fields.map(([name, label]) => [name, label])));
  const contractMakerDraft = $('#contractMakerDraft');
  const contractMakerStatus = $('#contractMakerStatus');
  const contractMakerLogoMode = $('#contractMakerLogoMode');
  const contractMakerLogoFile = $('#contractMakerLogoFile');
  let contractMakerOwner = '';
  let activeContractDraft = '';
  let contractMakerDirty = false;
  let contractMakerBranding = { mode: 'default', image: '' };

  function contractMakerLogoSource(branding) {
    if (branding.mode === 'default') return '/images/tab.png';
    if (branding.mode === 'custom' && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(branding.image || '')) return branding.image;
    return '';
  }

  function contractMakerFields() {
    return Object.fromEntries([...new FormData(contractMakerForm)].map(([key, value]) => [key, value.trim()]));
  }

  const CONTRACT_MAKER_TITLE = 'INDEPENDENT CONTRACTOR AGREEMENT';

  function contractMakerLetterhead(values) {
    const defaults = COVER_LETTER_DEFAULTS;
    return {
      name: values.contractorName || 'Jeffrey S. Almocera',
      contact: [values.contractorEmail || defaults.email, defaults.phone, values.contractorLocation || defaults.location, defaults.website].filter(Boolean).join(' | ')
    };
  }

  function contractMakerBlocks(values) {
    const blocks = [...CONTRACT_AGREEMENT];
    const blankTemplate = !Object.values(values).some(Boolean);
    const fields = { ...values, signatory: values.signatory || values.clientName };
    for (const key of ['effectiveDate', 'signatureDate']) if (fields[key]) fields[key] = formatDate(fields[key]);
    blocks.push(
      ['heading', 'SIGNATURES'],
      ['body', 'IN WITNESS WHEREOF, the Parties have executed this Agreement as of the Effective Date.'],
      ['signature', 'CLIENT\nSignature: __________________________________\nName: {{signatory}}' + (fields.signatoryTitle || blankTemplate ? '\nTitle: {{signatoryTitle}}' : '') + '\nDate: ' + (fields.signatureDate ? '{{signatureDate}}' : '___________________')],
      ['signature', 'CONTRACTOR\nSignature: __________________________________\nName: {{contractorName}}\nTitle: Virtual Assistant\nDate: ___________________'],
      ['exhibit', 'EXHIBIT A · SCOPE OF SERVICES'],
      ['body', 'This Exhibit A is attached to and made part of the Independent Contractor Agreement dated {{effectiveDate}} between {{clientName}} ("Client") and {{contractorName}} ("Contractor").'],
      ['heading', '1. SERVICES TO BE PROVIDED'], ['body', '{{services}}']
    );
    for (const [key, label] of [
      ['deliverables', 'DELIVERABLES AND REPORTING'], ['tools', 'TOOLS AND SYSTEMS ACCESS'],
      ['communication', 'COMMUNICATION PROTOCOLS'], ['additional', 'ADDITIONAL CLIENT DETAILS']
    ]) {
      if (fields[key] || blankTemplate) blocks.push(['heading', label], ['body', `{{${key}}}`]);
    }
    blocks.push(['heading', 'ACKNOWLEDGED AND AGREED:'], ['signature', 'CLIENT: _______________________________   Signature / Date'], ['signature', 'CONTRACTOR: __________________________   Signature / Date']);
    return blocks.filter(([kind]) => {
      if (kind.startsWith('nonSolicitation')) return blankTemplate || Boolean(fields.nonSolicitation);
      if (kind === 'optionalAI') return blankTemplate || Boolean(fields.aiRestrictions);
      return true;
    }).map(([kind, template]) => ({
      kind: kind === 'nonSolicitationHeading' ? 'heading' : kind,
      parts: template.split(/({{\w+}})/).map(value => {
        const key = /^{{(\w+)}}$/.exec(value)?.[1];
        if (!key) return { value };
        return { value: fields[key] || (key === 'expenses' && !blankTemplate ? '' : `[${contractMakerLabels[key] || key}]`), editable: true };
      })
    }));
  }

  function renderContractMaker() {
    const preview = $('#contractMakerPreview');
    const values = contractMakerFields();
    for (const { fields, progress, terms } of contractSections) {
      const count = fields.filter(([key]) => values[key]).length;
      progress.textContent = (terms && !count ? 'Using default terms · ' : '') + count + '/' + fields.length + ' filled';
    }
    const header = document.createElement('header');
    header.className = 'contract-maker-letterhead';
    const heading = document.createElement('div');
    const title = document.createElement('h4');
    const letterhead = contractMakerLetterhead(values);
    title.textContent = letterhead.name;
    const contact = document.createElement('div');
    contact.className = 'contract-maker-letterhead-contact';
    contact.textContent = letterhead.contact;
    heading.append(title, contact);
    header.append(heading);
    const agreementTitle = document.createElement('h5');
    agreementTitle.className = 'contract-maker-agreement-title';
    agreementTitle.textContent = CONTRACT_MAKER_TITLE;
    preview.replaceChildren(header, agreementTitle, ...contractMakerBlocks(values).map(({ kind, parts }) => {
      const element = document.createElement(kind === 'heading' || kind === 'exhibit' ? 'h5' : 'p');
      if (kind === 'signature') element.className = 'contract-maker-signature';
      for (const part of parts) {
        if (!part.editable) { element.append(part.value); continue; }
        const value = document.createElement('span');
        value.className = 'contract-maker-editable';
        value.textContent = part.value;
        element.append(value);
      }
      return element;
    }));
    const source = contractMakerLogoSource(contractMakerBranding);
    if (source) {
      const logo = document.createElement('img');
      logo.className = 'contract-maker-logo';
      logo.src = source;
      logo.alt = contractMakerBranding.mode === 'default' ? 'Jeff VA logo' : 'Contract logo';
      header.prepend(logo);
    }
  }

  function readContractMakerDrafts() {
    if (!contractMakerOwner) return [];
    try {
      const drafts = JSON.parse(localStorage.getItem(`jeff-va-contract-drafts-v1:${contractMakerOwner}`) || '[]');
      return Array.isArray(drafts) ? drafts.filter(draft => draft?.id && draft.fields?.clientName) : [];
    } catch { return []; }
  }

  function refreshContractMakerDraftList(drafts = readContractMakerDrafts()) {
    contractMakerDraft.replaceChildren(new Option('New contract', ''), ...drafts.map(draft => new Option(draft.fields.clientName, draft.id)));
    contractMakerDraft.value = activeContractDraft;
  }

  function loadContractMakerDraft(id = '') {
    const draft = readContractMakerDrafts().find(item => item.id === id);
    showContractPane(false);
    openContractSection(contractSections[0].inputs);
    activeContractDraft = draft?.id || '';
    contractMakerDraft.value = activeContractDraft;
    const mode = draft?.branding?.mode;
    contractMakerBranding = { mode: ['custom', 'none'].includes(mode) ? mode : 'default', image: draft?.branding?.image || '' };
    contractMakerLogoMode.value = contractMakerBranding.mode;
    contractMakerLogoFile.value = '';
    $('#contractMakerLogoField').hidden = contractMakerBranding.mode !== 'custom';
    let saved = {};
    if (!draft && contractMakerOwner) {
      try { saved = JSON.parse(localStorage.getItem(contractDetailsKey()) || '{}') || {}; } catch { /* Keep the template usable without storage. */ }
    }
    for (const field of contractMakerForm.querySelectorAll('[name]')) {
      field.value = draft ? draft.fields[field.name] || '' : (field.name.startsWith('contractor') && typeof saved[field.name] === 'string' ? saved[field.name] : '');
      field.setCustomValidity('');
    }
    contractMakerDirty = false;
    contractMakerStatus.textContent = draft ? 'Draft loaded from this device.' : 'Drafts save on this device.';
    renderContractMaker();
  }

  function refreshContractMaker() {
    const owner = currentUser?.id || '';
    if (owner === contractMakerOwner) return;
    contractMakerOwner = owner;
    activeContractDraft = '';
    refreshContractMakerDraftList();
    loadContractMakerDraft();
  }

  const contractSections = [];
  const contractDetailsKey = () => 'jeff-va-contract-details-v1:' + contractMakerOwner;
  const contractSwitch = $('#contractMakerPanel .contract-switch');
  const contractBranding = $('#contractMakerPanel .contract-maker-branding');
  function showContractPane(preview) {
    $('#contractMakerPanel').classList.toggle('show-preview', preview);
    for (const button of contractSwitch.children) {
      button.setAttribute('aria-pressed', String(preview === (button.getAttribute('aria-controls') === 'contractPreviewPane')));
    }
  }
  for (const [i, button] of [...contractSwitch.children].entries()) {
    button.addEventListener('click', () => showContractPane(i === 1));
  }

  function openContractSection(target) {
    for (const { inputs, heading } of contractSections) {
      inputs.hidden = inputs !== target;
      heading.setAttribute('aria-expanded', String(!inputs.hidden));
    }
  }
  function revealContractField(field) {
    showContractPane(false);
    openContractSection(field.closest('.contract-maker-fields'));
    field.focus();
  }

  // Keep the original field labels for the PDF and old draft keys.
  const partyFields = CONTRACT_FIELDS[0][1];
  const contractorFields = partyFields.filter(([key]) => key.startsWith('contractor'));
  const contractGroups = [
    ['Parties and dates', partyFields.filter(field => !contractorFields.includes(field))],
    ['Your details (saved)', contractorFields],
    ...CONTRACT_FIELDS.slice(1)
  ];
  for (const [index, [section, fields]] of contractGroups.entries()) {
    const group = document.createElement('section');
    const heading = document.createElement('button');
    heading.type = 'button';
    heading.className = 'contract-section-toggle';
    const progress = document.createElement('small');
    const action = document.createElement('span');
    action.className = 'contract-action';
    action.textContent = 'Edit';
    heading.append(section, progress, action);
    const inputs = document.createElement('div');
    inputs.className = 'contract-maker-fields';
    inputs.id = 'contractSection' + index;
    heading.setAttribute('aria-controls', inputs.id);
    heading.addEventListener('click', () => openContractSection(inputs.hidden ? inputs : null));
    contractSections.push({ fields, inputs, heading, progress, terms: index > 1 });
    for (const [key, label, type = 'text', optional] of fields) {
      const wrapper = document.createElement('label');
      wrapper.className = 'form-field';
      const title = document.createElement('span');
      const shortLabel = {
        clientName: 'Client name or company',
        clientLocation: 'City, region, postal code, country', contractorLocation: 'City, region, postal code, country',
        expenses: 'Equipment and expenses', deliverables: 'Deliverables and reporting',
        communication: 'Communication and check-ins', additional: 'Other client details',
        suspension: 'Overdue period before suspension', disputeVenue: 'Dispute venue or process'
      }[key] || label;
      title.textContent = shortLabel + (optional ? ' (optional)' : '');
      if (shortLabel.length > 26 || optional) wrapper.classList.add('contract-maker-wide');
      const input = document.createElement(type === 'area' ? 'textarea' : 'input');
      input.name = key;
      if (type === 'area') {
        wrapper.classList.add('contract-maker-wide');
        input.rows = 3;
        input.maxLength = 6000;
      } else {
        input.type = type;
        input.maxLength = 300;
      }
      wrapper.append(title, input);
      if (optional && optional !== 'Optional.') {
        const help = document.createElement('small');
        help.id = 'contractHelp-' + key;
        input.setAttribute('aria-describedby', help.id);
        help.textContent = key === 'signatureDate' ? 'Leave blank for signing' : optional;
        wrapper.append(help);
      }
      inputs.append(wrapper);
    }
    if (index === 0) inputs.append(contractBranding);
    if (fields === contractorFields) {
      const save = document.createElement('button');
      save.type = 'button';
      save.className = 'button button-secondary contract-maker-wide';
      save.textContent = 'Save details for new contracts';
      save.addEventListener('click', () => {
        if (!contractMakerOwner || currentUser?.id !== contractMakerOwner) return;
        const values = contractMakerFields();
        const details = Object.fromEntries(fields.map(([key]) => [key, values[key]]));
        const email = contractMakerForm.elements.namedItem('contractorEmail');
        if (!email.reportValidity()) return;
        try {
          localStorage.setItem(contractDetailsKey(), JSON.stringify(details));
          contractMakerStatus.textContent = 'Details saved for new contracts on this device.';
        } catch { contractMakerStatus.textContent = 'Could not save details on this device.'; }
      });
      inputs.append(save);
    }
    group.append(heading, inputs);
    contractMakerForm.append(group);
  }

  openContractSection(contractSections[0].inputs);

  function markContractMakerDirty() {
    contractMakerDirty = true;
    contractMakerStatus.textContent = 'Unsaved changes';
    renderContractMaker();
  }
  contractMakerForm.addEventListener('input', event => {
    event.target.setCustomValidity('');
    markContractMakerDirty();
  });
  contractMakerLogoMode.addEventListener('change', () => {
    contractMakerBranding.mode = contractMakerLogoMode.value;
    $('#contractMakerLogoField').hidden = contractMakerBranding.mode !== 'custom';
    markContractMakerDirty();
  });
  contractMakerLogoFile.addEventListener('change', async () => {
    const file = contractMakerLogoFile.files[0];
    contractMakerLogoFile.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      contractMakerStatus.textContent = 'Choose a PNG or JPG up to 5 MB.';
      return;
    }
    const branding = contractMakerBranding;
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const scale = Math.min(1, 400 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      if (contractMakerBranding !== branding) return;
      branding.image = canvas.toDataURL('image/png');
      markContractMakerDirty();
    } catch {
      if (contractMakerBranding === branding) contractMakerStatus.textContent = 'This logo could not be opened.';
    } finally { URL.revokeObjectURL(url); }
  });
  async function switchContractMakerDraft(id) {
    contractMakerDraft.value = activeContractDraft;
    if (contractMakerDirty && !await appConfirm('Switch contracts and discard unsaved changes?', { title: 'Unsaved contract', confirmLabel: 'Discard changes' })) return;
    loadContractMakerDraft(id);
  }
  contractMakerDraft.addEventListener('change', () => void switchContractMakerDraft(contractMakerDraft.value));
  $('#newContractMakerDraft').addEventListener('click', () => void switchContractMakerDraft(''));
  $('#saveContractMakerDraft').addEventListener('click', () => {
    if (!currentUser?.id || currentUser.id !== contractMakerOwner) return;
    const fields = contractMakerFields();
    if (!fields.clientName) {
      const clientName = contractMakerForm.elements.namedItem('clientName');
      revealContractField(clientName);
      contractMakerStatus.textContent = 'Enter a client name to save this draft. You can still download a blank template.';
      return;
    }
    const id = activeContractDraft || uid();
    try {
      const drafts = [{ id, fields, branding: contractMakerBranding }, ...readContractMakerDrafts().filter(draft => draft.id !== id)];
      localStorage.setItem(`jeff-va-contract-drafts-v1:${contractMakerOwner}`, JSON.stringify(drafts));
      activeContractDraft = id;
      contractMakerDirty = false;
      refreshContractMakerDraftList(drafts);
      contractMakerStatus.textContent = 'Draft saved on this device.';
    } catch {
      contractMakerStatus.textContent = 'Could not save the draft on this device.';
    }
  });

  async function downloadContractMakerPdf(values, branding) {
    const Pdf = window.jspdf?.jsPDF || window.jsPDF;
    if (!Pdf) throw new Error('The PDF tool is still loading. Try again in a moment.');
    const pdf = new Pdf({ orientation: 'portrait', unit: 'pt', format: 'letter' });
    const width = pdf.internal.pageSize.getWidth();
    const height = pdf.internal.pageSize.getHeight();
    const margin = 54;
    const bottom = height - 55;
    const contentWidth = width - 2 * margin;
    let y = margin;
    const source = contractMakerLogoSource(branding);
    if (branding.mode === 'custom' && !source) throw new Error('Upload a custom logo or choose another logo option.');
    let titleX = margin;
    const logoBox = 42;
    const logoGap = 11;
    if (source) {
      const image = new Image();
      image.src = source;
      await image.decode();
      const scale = Math.min(logoBox / image.naturalWidth, logoBox / image.naturalHeight);
      const logoWidth = image.naturalWidth * scale;
      const logoHeight = image.naturalHeight * scale;
      pdf.addImage(image, 'PNG', margin + (logoBox - logoWidth) / 2, y + (logoBox - logoHeight) / 2, logoWidth, logoHeight);
      titleX += logoBox + logoGap;
    }
    const headerWidth = width - margin - titleX;
    const letterhead = contractMakerLetterhead(values);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(12);
    pdf.setTextColor(20, 27, 42);
    const name = pdf.splitTextToSize(letterhead.name, headerWidth);
    pdf.text(name, titleX, y + 13, { lineHeightFactor: 1.25 });
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(85, 94, 108);
    const contact = pdf.splitTextToSize(letterhead.contact, headerWidth);
    const contactY = y + 15 + name.length * 15;
    pdf.text(contact, titleX, contactY, { lineHeightFactor: 1.25 });
    y = Math.max(y + (source ? logoBox : 0), contactY + (contact.length - 1) * 15) + 11;
    pdf.setDrawColor(217, 224, 233);
    pdf.setLineWidth(.65);
    pdf.line(margin, y, width - margin, y);
    y += 13;
    const addPage = () => { pdf.addPage(); y = margin; };
    const blocks = [{ kind: 'title', parts: [{ value: CONTRACT_MAKER_TITLE }] }, ...contractMakerBlocks(values)];
    const fontSize = 12;
    const lineHeight = fontSize * 1.4;
    const layout = blocks.map(({ kind, parts }) => {
      const value = parts.map(part => part.value).join('').trim();
      const title = kind === 'title' || kind === 'exhibit';
      const heading = kind === 'heading';
      const weight = title || heading ? 'bold' : 'normal';
      pdf.setFont('helvetica', weight);
      pdf.setFontSize(fontSize);
      const lines = value.split('\n').flatMap(paragraph => {
        const wrapped = pdf.splitTextToSize(paragraph, contentWidth);
        return wrapped.map((line, index) => ({ line, justify: !title && !heading && kind !== 'signature' && index < wrapped.length - 1 && line.includes(' ') }));
      });
      return { kind, title, heading, weight, lines, gap: title ? 14 : heading ? 6 : 7, value };
    });
    for (const [index, block] of layout.entries()) {
      const { kind, title, heading, weight, lines, gap, value } = block;
      if (kind === 'exhibit' && y > margin) addPage();
      pdf.setFont('helvetica', weight);
      pdf.setTextColor(20, 27, 42);
      const keepTogether = kind === 'signature' ? lines.length : title || heading ? lines.length + 2 : Math.min(lines.length, 2);
      const signatureGroupSize = value === 'SIGNATURES' ? 4 : value === 'ACKNOWLEDGED AND AGREED:' ? 3 : 0;
      const minimumSpace = signatureGroupSize
        ? layout.slice(index, index + signatureGroupSize).reduce((total, item) => total + item.lines.length * lineHeight + item.gap, 0)
        : keepTogether * lineHeight + (title || heading ? gap : 0);
      if (y + minimumSpace > bottom && y > margin) addPage();
      for (const { line, justify } of lines) {
        if (y + lineHeight > bottom) addPage();
        if (justify) {
          // jsPDF leaves the last line ragged. The empty line lets a wrapped line justify independently of pagination.
          pdf.text([line, ''], margin, y + fontSize, { align: 'justify', maxWidth: contentWidth });
        } else {
          pdf.text(line, title ? width / 2 : margin, y + fontSize, { align: title ? 'center' : 'left' });
        }
        y += lineHeight;
      }
      y += gap;
    }
    const pages = pdf.getNumberOfPages();
    for (let page = 1; page <= pages; page++) {
      pdf.setPage(page);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(12);
      pdf.setTextColor(90);
      pdf.text(`Page ${page} of ${pages}`, width / 2, height - 30, { align: 'center' });
    }
    const client = values.clientName.replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').slice(0, 80).trim();
    pdf.save(client ? `contract-${client}.pdf` : 'contract-template.pdf');
  }

  contractMakerForm.addEventListener('submit', async event => {
    event.preventDefault();
    for (const field of contractMakerForm.elements) {
      if (field.validity.valid) continue;
      revealContractField(field);
      field.reportValidity();
      return;
    }
    await exportContract($('#contractMakerDownload'), contractMakerFields(), { ...contractMakerBranding });
  });
  $('#contractBlank').addEventListener('click', event => {
    void exportContract(event.currentTarget, { clientName: '' }, { mode: 'default', image: '' });
  });
  async function exportContract(button, values, branding) {
    if (button.disabled) return;
    button.disabled = true;
    try {
      await downloadContractMakerPdf(values, branding);
      contractMakerStatus.textContent = 'Contract PDF downloaded.';
    } catch (error) {
      contractMakerStatus.textContent = error.message || 'Could not create the PDF.';
    } finally { button.disabled = false; }
  }
