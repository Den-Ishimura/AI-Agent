const messagesEl = document.getElementById('messages');
const form = document.getElementById('composer');
const input = document.getElementById('input');
const sendBtn = document.getElementById('send');
const stopBtn = document.getElementById('stop');
const newChatBtn = document.getElementById('newChat');
let selectedReasoningEffort = 'default';

(function initializeTheme() {
  const toggle = document.getElementById('themeToggle');
  let theme = 'light';
  try {
    theme = localStorage.getItem('local-agent-theme') === 'dark' ? 'dark' : 'light';
  } catch (error) {
    console.warn('Could not read the saved theme preference:', error);
  }

  function applyTheme(value) {
    theme = value === 'light' ? 'light' : 'dark';
    document.body.dataset.theme = theme;
    toggle.setAttribute('aria-pressed', String(theme === 'light'));
    toggle.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    toggle.title = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
    try {
      localStorage.setItem('local-agent-theme', theme);
    } catch (error) {
      console.warn('Could not save the theme preference:', error);
    }
  }

  applyTheme(theme);
  toggle.addEventListener('click', () => applyTheme(theme === 'dark' ? 'light' : 'dark'));
})();

const tabsEl = document.getElementById('tabs');
const addTabBtn = document.getElementById('addTab');
const webArea = document.getElementById('webArea');
const webEmpty = document.getElementById('webEmpty');
const urlForm = document.getElementById('urlForm');
const urlInput = document.getElementById('url');
const backBtn = document.getElementById('back');
const forwardBtn = document.getElementById('forward');
const reloadBtn = document.getElementById('reload');
const webPane = document.getElementById('webPane');
const webPanelContent = document.getElementById('webPanelContent');
const documentPanelContent = document.getElementById('documentPanelContent');
const documentEditor = document.getElementById('documentEditor');
const docxPreview = document.getElementById('docxPreview');
const wordEditorWorkspace = document.getElementById('wordEditorWorkspace');
const documentTitleInput = document.getElementById('documentTitle');
const documentStatus = document.getElementById('documentStatus');
const spreadsheetWorkspace = document.getElementById('spreadsheetWorkspace');
const spreadsheetGrid = document.getElementById('spreadsheetGrid');
const spreadsheetTitleInput = document.getElementById('spreadsheetTitle');
const spreadsheetStatus = document.getElementById('spreadsheetStatus');
const outputsList = document.getElementById('outputsList');
let currentDocument = null;
let currentAttachmentPreview = null;
let documentDirty = false;
let currentSpreadsheet = null;
let spreadsheetDirty = false;

document.getElementById('titlebarBack').addEventListener('click', () => backBtn.click());
document.getElementById('titlebarForward').addEventListener('click', () => forwardBtn.click());
document.getElementById('webPaneToggle').addEventListener('click', event => {
  const isOpening = webPane.classList.contains('collapsed');
  if (isOpening) revealWebPane();
  else webPane.classList.add('collapsed');
  event.currentTarget.setAttribute('aria-pressed', String(isOpening));
});
document.querySelectorAll('.titlebar-menu').forEach(button => {
  if (button.dataset.menu) {
    button.addEventListener('click', () => window.agent.openWindowMenu(button.dataset.menu));
  }
});
const llamaPanelContent = document.getElementById('llamaPanelContent');
const llamaChatFrame = document.getElementById('llamaChatFrame');
const llamaPanelStatus = document.getElementById('llamaPanelStatus');
let llamaChatLoaded = false;

// Llama Chat lives inside the Local Agent workspace as a panel, so the app
// stays in one window instead of navigating away to a separate page.
function openLlamaPanel() {
  setPanelMode('llama');
  if (!llamaChatLoaded) {
    llamaChatLoaded = true;
    llamaPanelStatus.textContent = 'Loading Llama Chat…';
    llamaChatFrame.src = '/llama-chat/index.html';
    llamaChatFrame.addEventListener('load', () => {
      llamaPanelStatus.textContent = '';
    }, { once: true });
  }
}

document.getElementById('titlebarLlamaChat')?.addEventListener('click', () => {
  openLlamaPanel();
});

// Clears the remembered name only; it never locks the app behind a login page.
document.getElementById('titlebarSignOut')?.addEventListener('click', async () => {
  try {
    await window.agent.signOut();
  } catch (error) {
    console.error('Could not clear the saved name:', error);
    alert(error.message || 'Could not clear the saved name.');
  }
});

document.getElementById('showLlamaPanel')?.addEventListener('click', () => openLlamaPanel());

// The File menu / shortcut asks for Llama Chat: show it in this workspace panel,
// keeping a single window, instead of navigating to the standalone page.
window.agent.onOpenLlamaChat(() => openLlamaPanel());

document.getElementById('llamaPanelReload')?.addEventListener('click', () => {
  llamaPanelStatus.textContent = 'Reloading Llama Chat…';
  if (!llamaChatLoaded) {
    openLlamaPanel();
  } else {
    llamaChatFrame.src = '/llama-chat/index.html';
    llamaChatFrame.addEventListener('load', () => {
      llamaPanelStatus.textContent = '';
    }, { once: true });
  }
});

const securityPanel = document.getElementById('securityPanel');
const securityStatus = document.getElementById('securityStatus');
const securityCards = document.getElementById('securityCards');
const securityErrors = document.getElementById('securityErrors');
const securityButton = document.getElementById('sidebarSecurity');
const chatPane = document.getElementById('chatPane');
const splitter = document.getElementById('splitter');
const refreshSecurityButton = document.getElementById('refreshSecurityAudit');
const quickScanButton = document.getElementById('startSecurityQuickScan');
function setSecurityView(open) {
  securityPanel.classList.toggle('security-view-hidden', !open);
  chatPane.classList.toggle('security-view-hidden', open);
  webPane.classList.toggle('security-view-hidden', open);
  splitter.classList.toggle('security-view-hidden', open);
  securityButton.classList.toggle('active', open);
  securityButton.setAttribute('aria-pressed', String(open));
  securityButton.setAttribute('aria-label', open ? 'Return to chats' : 'Open local security review');
  document.getElementById('railHome').classList.toggle('active', !open);
}

function renderSecurityCard(title, entries) {
  const card = document.createElement('section');
  card.className = 'security-card';
  const heading = document.createElement('h2');
  heading.textContent = title;
  card.appendChild(heading);
  if (!entries.length) {
    const empty = document.createElement('p');
    empty.className = 'security-empty';
    empty.textContent = 'No items reported.';
    card.appendChild(empty);
    return card;
  }
  const list = document.createElement('ul');
  entries.forEach(entry => {
    const item = document.createElement('li');
    item.textContent = Object.entries(entry)
      .filter(([, value]) => value !== null && value !== undefined && value !== '')
      .map(([key, value]) => `${key}: ${value}`)
      .join(' · ');
    list.appendChild(item);
  });
  card.appendChild(list);
  return card;
}

function renderSecurityReport(report) {
  const defender = report.defender || {};
  const defenderEntries = defender.available
    ? [
      { setting: 'Antivirus enabled', value: defender.antivirusEnabled },
      { setting: 'Real-time protection', value: defender.realTimeProtectionEnabled },
      { setting: 'Behavior monitoring', value: defender.behaviorMonitorEnabled },
      { setting: 'Signatures updated', value: defender.signaturesUpdated || 'Not reported' },
      { setting: 'Last quick scan', value: defender.quickScanStart || 'Not reported' },
      { setting: 'Last full scan', value: defender.fullScanStart || 'Not reported' },
      { setting: 'Recorded detections', value: defender.detectionCount || 0 }
    ]
    : [{ status: 'Microsoft Defender status unavailable' }];
  const cards = [
    renderSecurityCard('Microsoft Defender', defenderEntries),
    renderSecurityCard('Recorded detections', defender.recentDetections || []),
    renderSecurityCard(`Running processes (showing up to 50 of ${report.processCount || 0})`, report.processes || []),
    renderSecurityCard(`Startup entries (showing up to 50 of ${report.startupCount || 0})`, report.startupEntries || []),
    renderSecurityCard(`Scheduled tasks (showing up to 50 of ${report.scheduledTaskCount || 0})`, report.scheduledTasks || []),
    renderSecurityCard(`Automatic services (showing up to 50 of ${report.automaticServiceCount || 0})`, report.automaticServices || []),
    renderSecurityCard(`TCP connections (showing up to 50 of ${report.networkConnectionCount || 0})`, report.networkConnections || []),
    renderSecurityCard(`Devices with issues (${report.deviceIssueCount || 0})`, report.devicesWithIssues || []),
    renderSecurityCard('TPM', report.tpm ? [report.tpm] : [{ status: 'Unavailable' }]),
    renderSecurityCard('Secure Boot', [{ enabled: report.secureBoot === null ? 'Unavailable' : report.secureBoot }])
  ];
  securityCards.replaceChildren(...cards);
  securityErrors.hidden = !(report.errors && report.errors.length);
  securityErrors.textContent = report.errors && report.errors.length
    ? `Some checks were unavailable: ${report.errors.join(' | ')}`
    : '';
  securityStatus.textContent = `Review collected ${new Date(report.generatedAt).toLocaleString()}. This is an inventory, not a clean bill of health.`;
}

async function refreshSecurityAudit() {
  refreshSecurityButton.disabled = true;
  securityStatus.textContent = 'Collecting read-only local security information...';
  securityErrors.hidden = true;
  try {
    const report = await window.agent.runSecurityAudit();
    renderSecurityReport(report);
  } catch (error) {
    securityStatus.textContent = `Security review failed: ${error.message || error}`;
    securityErrors.hidden = true;
  } finally {
    refreshSecurityButton.disabled = false;
  }
}

securityButton.addEventListener('click', () => {
  const isOpening = securityPanel.classList.contains('security-view-hidden');
  setSecurityView(isOpening);
  if (isOpening && !securityCards.childElementCount) refreshSecurityAudit();
});
refreshSecurityButton.addEventListener('click', refreshSecurityAudit);
quickScanButton.addEventListener('click', async () => {
  quickScanButton.disabled = true;
  securityStatus.textContent = 'Waiting for scan confirmation...';
  try {
    const result = await window.agent.startSecurityQuickScan();
    securityStatus.textContent = result.started
      ? 'Defender quick scan request submitted. Refresh the review later to check updated scan status.'
      : 'Quick scan cancelled.';
  } catch (error) {
    securityStatus.textContent = `Could not start the Defender quick scan: ${error.message || error}`;
  } finally {
    quickScanButton.disabled = false;
  }
});

const agentGuideDialog = document.getElementById('agentGuideDialog');
document.getElementById('agentGuideToggle').addEventListener('click', () => agentGuideDialog.showModal());
document.getElementById('closeAgentGuide').addEventListener('click', () => agentGuideDialog.close());
agentGuideDialog.querySelectorAll('[data-agent-prompt]').forEach(button => {
  button.addEventListener('click', () => {
    input.value = button.dataset.agentPrompt;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    agentGuideDialog.close();
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  });
});

let history = [];
let currentChatId = null;
let activeRun = null;
stopBtn.addEventListener('click', () => {
  if (!activeRun || stopBtn.disabled) return;
  stopBtn.disabled = true;
  stopBtn.title = 'Stopping...';
  stopBtn.setAttribute('aria-label', 'Stopping request');
  activeRun.statusEl.textContent = activeRun.currentStep
    ? 'Stop requested; the current action may finish first.'
    : 'Stopping the model response...';
  window.agent.cancelChat();
});
const historyEl = document.getElementById('history');
function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

// Each tab: { id, title, url, el (tab button), view (webview) }
const tabs = [];
let activeTab = null;

function normalizeUrl(raw) {
  let url = raw.trim();
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  // Looks like a domain (has a dot, no spaces): add https://
  if (!/\s/.test(url) && /\.[a-z]{2,}(\/|$)/i.test(url)) return `https://${url}`;
  // Otherwise treat it as a search
  return `https://www.google.com/search?q=${encodeURIComponent(url)}`;
}

function setActive(tab) {
  activeTab = tab;
  tabs.forEach(t => {
    const on = t === tab;
    t.el.classList.toggle('active', on);
    t.view.classList.toggle('hidden', !on);
  });
  webEmpty.classList.toggle('hidden', !!tab);
  urlInput.value = tab ? tab.url : '';
  backBtn.disabled = !(tab && tab.view.canGoBack && tab.view.canGoBack());
  forwardBtn.disabled = !(tab && tab.view.canGoForward && tab.view.canGoForward());
}

function labelFor(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return 'New tab'; }
}

function createTab(url) {
  const view = document.createElement('webview');
  view.className = 'web-view hidden';
  view.setAttribute('allowpopups', '');
  view.src = url;
  webArea.appendChild(view);

  const el = document.createElement('div');
  el.className = 'tab';
  const title = document.createElement('span');
  title.className = 'tab-title';
  title.textContent = labelFor(url);
  const close = document.createElement('button');
  close.className = 'tab-close';
  close.textContent = '×';
  close.title = 'Close tab';
  el.append(title, close);
  tabsEl.insertBefore(el, addTabBtn);

  const tab = { url, el, view, title };
  tabs.push(tab);

  el.addEventListener('click', e => {
    if (e.target === close) return;
    setActive(tab);
  });
  close.addEventListener('click', e => {
    e.stopPropagation();
    closeTab(tab);
  });

  view.addEventListener('did-navigate', e => {
    tab.url = e.url;
    title.textContent = labelFor(e.url);
    if (tab === activeTab) urlInput.value = e.url;
    setActive(tab);
  });
  view.addEventListener('did-navigate-in-page', e => {
    tab.url = e.url;
    if (tab === activeTab) urlInput.value = e.url;
  });
  view.addEventListener('page-title-updated', e => {
    title.textContent = e.title.slice(0, 30) || labelFor(tab.url);
  });

  setActive(tab);
  return tab;
}

function closeTab(tab) {
  const i = tabs.indexOf(tab);
  if (i === -1) return;
  tabs.splice(i, 1);
  tab.el.remove();
  tab.view.remove();
  if (activeTab === tab) {
    setActive(tabs[i] || tabs[i - 1] || null);
  }
}

function revealWebPane() {
  webPane.classList.remove('collapsed');
  const w = parseFloat(webPane.style.getPropertyValue('--web-width'));
  if (!w || w < 380) webPane.style.setProperty('--web-width', '46%');
  document.getElementById('webPaneToggle').setAttribute('aria-pressed', 'true');
}

function setPanelMode(mode) {
  const showWeb = mode === 'web';
  const showDocuments = mode === 'documents';
  const showLlama = mode === 'llama';
  webPanelContent.classList.toggle('hidden', !showWeb);
  documentPanelContent.classList.toggle('hidden', !showDocuments);
  llamaPanelContent.classList.toggle('hidden', !showLlama);
  document.getElementById('showWebPanel').classList.toggle('active', showWeb);
  document.getElementById('showWebPanel').setAttribute('aria-selected', String(showWeb));
  document.getElementById('showDocumentsPanel').classList.toggle('active', showDocuments);
  document.getElementById('showDocumentsPanel').setAttribute('aria-selected', String(showDocuments));
  document.getElementById('showLlamaPanel').classList.toggle('active', showLlama);
  document.getElementById('showLlamaPanel').setAttribute('aria-selected', String(showLlama));
  revealWebPane();
}

function setOutputWorkspace(kind) {
  const isSpreadsheet = kind === 'spreadsheet';
  document.getElementById('wordEditorWorkspace').classList.toggle('hidden', isSpreadsheet);
  spreadsheetWorkspace.classList.toggle('hidden', !isSpreadsheet);
  setPanelMode('documents');
}

function openUrl(raw) {
  const url = normalizeUrl(raw);
  if (!url) return;
  setPanelMode('web');
  if (activeTab) {
    activeTab.view.src = url;
    activeTab.url = url;
    activeTab.title.textContent = labelFor(url);
    urlInput.value = url;
    webEmpty.classList.add('hidden');
  } else {
    createTab(url);
  }
}

urlForm.addEventListener('submit', e => {
  e.preventDefault();
  openUrl(urlInput.value);
});

urlInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    e.preventDefault();
    openUrl(urlInput.value);
  }
});

addTabBtn.addEventListener('click', () => {
  // New tab: deselect current and show the start page
  setActive(null);
  urlInput.value = '';
  urlInput.focus();
});

backBtn.addEventListener('click', () => {
  if (activeTab && activeTab.view.canGoBack()) activeTab.view.goBack();
});
forwardBtn.addEventListener('click', () => {
  if (activeTab && activeTab.view.canGoForward()) activeTab.view.goForward();
});
reloadBtn.addEventListener('click', () => {
  if (activeTab) activeTab.view.reload();
});

document.querySelectorAll('.web-links button').forEach(btn => {
  btn.addEventListener('click', () => openUrl(btn.dataset.url));
});

document.getElementById('showWebPanel').addEventListener('click', () => {
  closeOutputsMenu();
  setPanelMode('web');
});
document.getElementById('showDocumentsPanel').addEventListener('click', () => setPanelMode('documents'));

const allowedDocumentTags = new Set(['p', 'br', 'strong', 'b', 'em', 'i', 'u', 'h1', 'h2', 'h3', 'ol', 'ul', 'li', 'blockquote', 'pre', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'img', 'a', 'font']);

function sanitizeDocumentHtml(html) {
  const parsed = new DOMParser().parseFromString(String(html || ''), 'text/html');
  function copyNode(node) {
    if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.nodeValue || '');
    if (node.nodeType !== Node.ELEMENT_NODE) return document.createDocumentFragment();
    const tag = node.tagName.toLowerCase();
    if (!allowedDocumentTags.has(tag)) {
      const fragment = document.createDocumentFragment();
      Array.from(node.childNodes).forEach(child => fragment.appendChild(copyNode(child)));
      return fragment;
    }
    const copy = document.createElement(tag);
    if (tag === 'font') {
      const face = node.getAttribute('face') || '';
      const size = node.getAttribute('size') || '';
      if (/^[A-Za-z0-9 ,_-]{1,60}$/.test(face)) copy.setAttribute('face', face);
      if (/^[1-7]$/.test(size)) copy.setAttribute('size', size);
    }
    if (tag === 'img' && /^data:image\/(?:png|jpe?g|gif|bmp);base64,/i.test(node.getAttribute('src') || '')) {
      copy.src = node.getAttribute('src');
      copy.alt = node.getAttribute('alt') || '';
    }
    Array.from(node.childNodes).forEach(child => copy.appendChild(copyNode(child)));
    return copy;
  }
  const fragment = document.createDocumentFragment();
  Array.from(parsed.body.childNodes).forEach(child => fragment.appendChild(copyNode(child)));
  return fragment;
}

function setDocumentStatus(text, isError) {
  documentStatus.textContent = text;
  documentStatus.classList.toggle('error', isError === true);
}

function markDocumentDirty() {
  if (!currentDocument) return;
  documentDirty = true;
  setDocumentStatus('Unsaved changes', false);
}

function confirmDiscardDocumentChanges() {
  if (documentDirty && !window.confirm('Discard unsaved Word document changes?')) return false;
  if (spreadsheetDirty && !window.confirm('Discard unsaved spreadsheet changes?')) return false;
  return true;
}

function setOpenDocument(data) {
  currentDocument = { path: data.path, name: data.name, attachmentPreview: false };
  currentAttachmentPreview = null;
  document.getElementById('editAttachmentCopy').classList.add('hidden');
  currentSpreadsheet = null;
  documentDirty = false;
  spreadsheetDirty = false;
  wordEditorWorkspace.classList.remove('attachment-preview');
  documentTitleInput.disabled = false;
  documentEditor.contentEditable = 'true';
  documentEditor.classList.remove('hidden');
  docxPreview.classList.add('hidden');
  docxPreview.replaceChildren();
  docxPreview.style.zoom = '';
  documentTitleInput.value = String(data.name || 'Untitled document').replace(/\.docx$/i, '');
  documentEditor.replaceChildren(sanitizeDocumentHtml(data.html));
  setOutputWorkspace('document');
  setDocumentStatus(data.warnings && data.warnings.length
    ? 'Opened with ' + data.warnings.length + ' import warning(s)'
    : 'Ready to edit', false);
}

function base64ToArrayBuffer(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

let pdfJsModule;
async function renderPdfPreview(base64) {
  pdfJsModule = pdfJsModule || import('../node_modules/pdfjs-dist/legacy/build/pdf.mjs');
  const pdfjs = await pdfJsModule;
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    '../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs',
    window.location.href
  ).href;
  const pdf = await pdfjs.getDocument({ data: base64ToArrayBuffer(base64) }).promise;
  if (pdf.numPages > 100) {
    await pdf.destroy();
    throw new Error('This PDF has more than 100 pages and cannot be previewed here.');
  }
  docxPreview.replaceChildren();
  docxPreview.classList.remove('hidden');
  documentEditor.classList.add('hidden');
  docxPreview.style.zoom = documentZoom + '%';
  let totalPixels = 0;
  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      const container = document.createElement('section');
      container.className = 'pdf-preview-page';
      container.setAttribute('aria-label', 'Page ' + pageNumber);
      container.style.width = viewport.width + 'px';
      container.style.height = viewport.height + 'px';
      const canvas = document.createElement('canvas');
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.ceil(viewport.width * ratio);
      canvas.height = Math.ceil(viewport.height * ratio);
      totalPixels += canvas.width * canvas.height;
      if (canvas.width * canvas.height > 8_000_000 || totalPixels > 50_000_000) {
        page.cleanup();
        throw new Error('This PDF exceeds the preview rendering limits.');
      }
      canvas.style.width = viewport.width + 'px';
      canvas.style.height = viewport.height + 'px';
      container.appendChild(canvas);
      docxPreview.appendChild(container);
      await page.render({
        canvasContext: canvas.getContext('2d'),
        viewport,
        transform: ratio === 1 ? null : [ratio, 0, 0, ratio, 0, 0]
      }).promise;
      page.cleanup();
    }
  } finally {
    await pdf.destroy();
  }
}

async function openAttachmentPreview(attachment) {
  if (!confirmDiscardDocumentChanges()) return false;
  const escapedText = String(attachment.text || '').replace(/[&<>]/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;'
  })[character]);
  const paragraphs = escapedText.split(/\r?\n/).map(line => '<p>' + (line || '&nbsp;') + '</p>').join('');
  currentDocument = { path: null, name: attachment.name, attachmentPreview: true };
  currentAttachmentPreview = attachment;
  currentSpreadsheet = null;
  documentDirty = false;
  spreadsheetDirty = false;
  documentTitleInput.value = String(attachment.name || 'Attachment').replace(/\.(docx|pdf)$/i, '');
  setOutputWorkspace('document');
  wordEditorWorkspace.classList.add('attachment-preview');
  documentTitleInput.disabled = true;
  documentEditor.contentEditable = 'false';
  documentEditor.replaceChildren();
  document.getElementById('editAttachmentCopy').classList.toggle('hidden', !/\.docx$/i.test(attachment.name));

  if (attachment.pdfData) {
    try {
      await renderPdfPreview(attachment.pdfData);
      setDocumentStatus(/\.docx$/i.test(attachment.name)
        ? 'Microsoft Word layout preview'
        : 'PDF preview', false);
      return true;
    } catch (error) {
      docxPreview.classList.add('hidden');
      docxPreview.replaceChildren();
      documentEditor.classList.remove('hidden');
      if (/\.docx$/i.test(attachment.name)) {
        setDocumentStatus('PDF layout preview failed; trying Word renderer: ' + error.message, true);
      } else {
        setDocumentStatus('Could not render PDF: ' + error.message, true);
      }
    }
  }

  if (/\.docx$/i.test(attachment.name) && attachment.docxData && window.docx && window.docx.renderAsync) {
    docxPreview.replaceChildren();
    docxPreview.classList.remove('hidden');
    documentEditor.classList.add('hidden');
    docxPreview.style.zoom = documentZoom + '%';
    try {
      await window.docx.renderAsync(
        base64ToArrayBuffer(attachment.docxData),
        docxPreview,
        docxPreview,
        {
          ignoreLastRenderedPageBreak: false,
          renderHeaders: true,
          renderFooters: true,
          experimental: true,
          useBase64URL: true
        }
      );
      const firstPage = docxPreview.querySelector('section.docx');
      if (firstPage) attachment.previewPage = firstPage.cloneNode(true);
      setDocumentStatus(attachment.previewError || 'Word layout preview (browser fallback)', Boolean(attachment.previewError));
      return true;
    } catch (error) {
      docxPreview.classList.add('hidden');
      documentEditor.classList.remove('hidden');
      setDocumentStatus('Could not render Word layout; showing extracted text: ' + error.message, true);
    }
  } else {
    docxPreview.classList.add('hidden');
    docxPreview.replaceChildren();
    documentEditor.classList.remove('hidden');
    if (/\.docx$/i.test(attachment.name)) {
      setDocumentStatus(attachment.previewError || 'Word layout renderer unavailable; showing extracted text', true);
    }
  }

  documentEditor.replaceChildren(sanitizeDocumentHtml(paragraphs));
  if (!/\.docx$/i.test(attachment.name)) {
    setDocumentStatus('PDF text preview - original PDF layout is not available', true);
  }
  return true;
}

function startAttachmentEditCopy() {
  const attachment = currentAttachmentPreview;
  if (!attachment || !/\.docx$/i.test(attachment.name)) return false;
  if (!attachment.editableHtml) {
    setDocumentStatus(attachment.editCopyError || 'This Word document cannot be opened as an editable copy.', true);
    return false;
  }
  currentDocument = { path: null, name: attachment.name, attachmentPreview: false, attachmentCopy: true };
  document.getElementById('editAttachmentCopy').classList.add('hidden');
  currentSpreadsheet = null;
  documentDirty = true;
  spreadsheetDirty = false;
  wordEditorWorkspace.classList.remove('attachment-preview');
  documentTitleInput.disabled = false;
  documentEditor.contentEditable = 'true';
  documentEditor.classList.remove('hidden');
  docxPreview.classList.add('hidden');
  docxPreview.replaceChildren();
  docxPreview.style.zoom = '';
  documentTitleInput.value = String(attachment.name).replace(/\.docx$/i, '') + ' - copy';
  documentEditor.replaceChildren(sanitizeDocumentHtml(attachment.editableHtml));
  setOutputWorkspace('document');
  setDocumentStatus('Editable copy - the attached original remains unchanged. Save to keep your changes.', false);
  documentEditor.focus();
  return true;
}

function createDocument() {
  if (!confirmDiscardDocumentChanges()) return;
  currentSpreadsheet = null;
  spreadsheetDirty = false;
  currentDocument = { path: null, name: 'Untitled document.docx', attachmentPreview: false };
  currentAttachmentPreview = null;
  document.getElementById('editAttachmentCopy').classList.add('hidden');
  documentDirty = true;
  wordEditorWorkspace.classList.remove('attachment-preview');
  documentTitleInput.disabled = false;
  documentEditor.contentEditable = 'true';
  documentEditor.classList.remove('hidden');
  docxPreview.classList.add('hidden');
  docxPreview.replaceChildren();
  docxPreview.style.zoom = '';
  documentTitleInput.value = 'Untitled document';
  documentEditor.replaceChildren();
  setOutputWorkspace('document');
  setDocumentStatus('New document - save when ready', false);
  documentEditor.focus();
}

async function openWordDocument() {
  if (!confirmDiscardDocumentChanges()) return;
  try {
    const data = await window.agent.openDocument();
    if (data) setOpenDocument(data);
  } catch (error) {
    setDocumentStatus('Could not open document: ' + error.message, true);
  }
}

function setSpreadsheetStatus(text, isError) {
  spreadsheetStatus.textContent = text;
  spreadsheetStatus.classList.toggle('error', isError === true);
}

function spreadsheetColumnName(index) {
  let name = '';
  for (let value = index + 1; value > 0; value = Math.floor((value - 1) / 26)) {
    name = String.fromCharCode(65 + (value - 1) % 26) + name;
  }
  return name;
}

function renderSpreadsheetGrid(rows) {
  if (!Array.isArray(rows) || rows.length > 200 || rows.some(row => !Array.isArray(row) || row.length > 50)) {
    throw new Error('The spreadsheet editor supports up to 200 rows and 50 columns.');
  }
  const rowCount = Math.max(20, rows.length);
  const columnCount = Math.max(8, ...rows.map(row => row.length));
  const head = document.createElement('thead');
  const headerRow = document.createElement('tr');
  const corner = document.createElement('th');
  corner.setAttribute('aria-hidden', 'true');
  headerRow.appendChild(corner);
  for (let column = 0; column < columnCount; column += 1) {
    const header = document.createElement('th');
    header.scope = 'col';
    header.textContent = spreadsheetColumnName(column);
    headerRow.appendChild(header);
  }
  head.appendChild(headerRow);

  const body = document.createElement('tbody');
  for (let rowIndex = 0; rowIndex < rowCount; rowIndex += 1) {
    const row = document.createElement('tr');
    const rowHeader = document.createElement('th');
    rowHeader.scope = 'row';
    rowHeader.textContent = String(rowIndex + 1);
    row.appendChild(rowHeader);
    for (let column = 0; column < columnCount; column += 1) {
      const cell = document.createElement('td');
      cell.contentEditable = 'true';
      cell.spellcheck = false;
      cell.dataset.row = String(rowIndex);
      cell.dataset.column = String(column);
      cell.setAttribute('aria-label', spreadsheetColumnName(column) + (rowIndex + 1));
      cell.textContent = String(rows[rowIndex] && rows[rowIndex][column] != null ? rows[rowIndex][column] : '');
      row.appendChild(cell);
    }
    body.appendChild(row);
  }
  spreadsheetGrid.replaceChildren(head, body);
}

function spreadsheetRows() {
  return Array.from(spreadsheetGrid.tBodies[0].rows, row =>
    Array.from(row.querySelectorAll('td[contenteditable="true"]'), cell => cell.textContent || '')
  );
}

function addSpreadsheetDimension(kind) {
  if (!currentSpreadsheet) {
    setSpreadsheetStatus('Create or open a spreadsheet first.', true);
    return;
  }
  const rows = spreadsheetRows();
  if (kind === 'row') {
    if (rows.length >= 200) {
      setSpreadsheetStatus('The spreadsheet editor is limited to 200 rows.', true);
      return;
    }
    rows.push(Array(rows[0].length).fill(''));
  } else {
    if (rows[0].length >= 50) {
      setSpreadsheetStatus('The spreadsheet editor is limited to 50 columns.', true);
      return;
    }
    rows.forEach(row => row.push(''));
  }
  renderSpreadsheetGrid(rows);
  markSpreadsheetDirty();
  const target = kind === 'row'
    ? spreadsheetGrid.tBodies[0].rows[rows.length - 1].querySelector('td[contenteditable="true"]')
    : spreadsheetGrid.tBodies[0].rows[0].querySelector('td[contenteditable="true"]:last-child');
  target.focus();
}

function markSpreadsheetDirty() {
  if (!currentSpreadsheet) return;
  spreadsheetDirty = true;
  setSpreadsheetStatus('Unsaved changes', false);
}

function setOpenSpreadsheet(data) {
  currentSpreadsheet = { path: data.path, name: data.name };
  currentDocument = null;
  spreadsheetDirty = false;
  documentDirty = false;
  spreadsheetTitleInput.value = String(data.name || 'Untitled spreadsheet').replace(/\.xlsx$/i, '');
  renderSpreadsheetGrid(data.rows);
  setOutputWorkspace('spreadsheet');
  setSpreadsheetStatus('Ready to edit', false);
}

function createSpreadsheet() {
  if (!confirmDiscardDocumentChanges()) return;
  currentDocument = null;
  documentDirty = false;
  currentSpreadsheet = { path: null, name: 'Untitled spreadsheet.xlsx' };
  spreadsheetDirty = true;
  spreadsheetTitleInput.value = 'Untitled spreadsheet';
  renderSpreadsheetGrid([]);
  setOutputWorkspace('spreadsheet');
  setSpreadsheetStatus('New spreadsheet - save when ready', false);
  spreadsheetGrid.querySelector('td[contenteditable="true"]').focus();
}

async function openSpreadsheet() {
  if (!confirmDiscardDocumentChanges()) return;
  try {
    const data = await window.agent.openSpreadsheet();
    if (data) setOpenSpreadsheet(data);
  } catch (error) {
    setSpreadsheetStatus('Could not open spreadsheet: ' + error.message, true);
  }
}

async function saveOpenSpreadsheet(saveAs) {
  if (!currentSpreadsheet) {
    setSpreadsheetStatus('Create or open a spreadsheet first.', true);
    return;
  }
  try {
    const saved = await window.agent.saveSpreadsheet({
      path: currentSpreadsheet.path,
      title: spreadsheetTitleInput.value,
      rows: spreadsheetRows(),
      saveAs: saveAs === true
    });
    if (!saved) return;
    currentSpreadsheet = { path: saved.path, name: saved.name };
    spreadsheetTitleInput.value = saved.name.replace(/\.xlsx$/i, '');
    spreadsheetDirty = false;
    setSpreadsheetStatus('Saved ' + saved.name, false);
    refreshOutputs();
  } catch (error) {
    setSpreadsheetStatus('Could not save spreadsheet: ' + error.message, true);
  }
}

function collectInlineRuns(node, state, runs) {
  if (node.nodeType === Node.TEXT_NODE) {
    if (node.nodeValue) runs.push({
      text: node.nodeValue,
      bold: state.bold,
      italic: state.italic,
      underline: state.underline,
      font: state.font,
      size: state.size
    });
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const tag = node.tagName.toLowerCase();
  if (tag === 'br') {
    runs.push({ text: '\n', bold: state.bold, italic: state.italic, underline: state.underline, font: state.font, size: state.size });
    return;
  }
  if (tag === 'img') {
    const image = node.getAttribute('src') || '';
    const alt = node.getAttribute('alt') || 'Document image';
    if (/^data:image\/(?:png|jpe?g|gif|bmp);base64,/i.test(image)) {
      runs.push({
        image,
        alt,
        width: node.naturalWidth || 400,
        height: node.naturalHeight || 300
      });
    } else {
      runs.push({ text: '[' + alt + ']', bold: state.bold, italic: state.italic, underline: state.underline, font: state.font, size: state.size });
    }
    return;
  }
  const next = {
    bold: state.bold || tag === 'b' || tag === 'strong',
    italic: state.italic || tag === 'i' || tag === 'em',
    underline: state.underline || tag === 'u',
    font: tag === 'font' ? (node.getAttribute('face') || state.font) : state.font,
    size: tag === 'font' && node.getAttribute('size')
      ? ({ 1: 16, 2: 20, 3: 24, 4: 28, 5: 36, 6: 48, 7: 72 }[node.getAttribute('size')] || state.size)
      : state.size
  };
  Array.from(node.childNodes).forEach(child => collectInlineRuns(child, next, runs));
}

function documentBlocks() {
  const blocks = [];
  function addBlock(element, type, inheritedAlign) {
    const runs = [];
    collectInlineRuns(element, { bold: false, italic: false, underline: false, font: null, size: null }, runs);
    const text = runs.map(run => run.text).join('');
    blocks.push({ type, text, runs, align: inheritedAlign || (element.style && element.style.textAlign) });
  }
  function visit(element, inheritedAlign, inheritedListType) {
    if (element.nodeType === Node.TEXT_NODE) {
      if (element.nodeValue.trim()) addBlock(element, 'p', inheritedAlign);
      return;
    }
    if (element.nodeType !== Node.ELEMENT_NODE) return;
    const tag = element.tagName.toLowerCase();
    const alignment = (element.style && element.style.textAlign) || inheritedAlign;
    const listType = tag === 'ol' ? 'number' : tag === 'ul' ? 'bullet' : inheritedListType;
    if (tag === 'table') {
      const rows = Array.from(element.querySelectorAll('tr')).map(row =>
        Array.from(row.children).filter(cell => ['TH', 'TD'].includes(cell.tagName)).map(cell => {
          const runs = [];
          collectInlineRuns(cell, { bold: false, italic: false, underline: false, font: null, size: null }, runs);
          return { text: runs.map(run => run.text || run.alt || '').join(''), runs };
        })
      ).filter(row => row.length);
      if (rows.length) blocks.push({ type: 'table', rows });
      return;
    }
    if (['p', 'h1', 'h2', 'h3', 'li', 'blockquote', 'pre'].includes(tag)) {
      addBlock(element, tag === 'li' ? (listType === 'number' ? 'number' : 'li') : tag, alignment);
      return;
    }
    Array.from(element.childNodes).forEach(child => visit(child, alignment, listType));
  }
  Array.from(documentEditor.childNodes).forEach(visit);
  return blocks.length ? blocks : [{ type: 'p', text: '', runs: [] }];
}

async function saveOpenDocument(saveAs) {
  if (!currentDocument) {
    setDocumentStatus('Create or open a Word document first.', true);
    return;
  }
  try {
    const saved = await window.agent.saveDocument({
      path: currentDocument.path,
      title: documentTitleInput.value,
      blocks: documentBlocks(),
      saveAs: saveAs === true
    });
    if (!saved) return;
    currentDocument = { path: saved.path, name: saved.name, attachmentPreview: false };
    documentTitleInput.value = saved.name.replace(/\.docx$/i, '');
    documentDirty = false;
    setDocumentStatus('Saved ' + saved.name, false);
    refreshOutputs();
  } catch (error) {
    setDocumentStatus('Could not save document: ' + error.message, true);
  }
}

async function refreshOutputs() {
  try {
    const outputs = await window.agent.listOutputs();
    outputsList.replaceChildren();
    if (!outputs.length) {
      const empty = document.createElement('span');
      empty.className = 'outputs-empty';
      empty.textContent = 'Create an output';
      outputsList.appendChild(empty);
      return;
    }
    outputs.forEach(output => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'output-item';
      item.textContent = output.name;
      item.title = 'Open ' + output.name;
      item.addEventListener('click', async () => {
        if (!confirmDiscardDocumentChanges()) return;
        try {
          if (output.kind === 'spreadsheet') {
            setOpenSpreadsheet(await window.agent.openSpreadsheetOutput(output.path));
          } else {
            setOpenDocument(await window.agent.openOutput(output.path));
          }
        } catch (error) {
          if (output.kind === 'spreadsheet') setSpreadsheetStatus('Could not open output: ' + error.message, true);
          else setDocumentStatus('Could not open output: ' + error.message, true);
        }
      });
      outputsList.appendChild(item);
    });
  } catch (error) {
    outputsList.textContent = 'Could not load outputs: ' + error.message;
  }
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function plainTextToDocumentHtml(text) {
  const lines = String(text).replace(/\r/g, '').split('\n');
  return lines.map(line => {
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) return '<h' + heading[1].length + '>' + escapeHtml(heading[2]) + '</h' + heading[1].length + '>';
    if (!line.trim()) return '<p><br></p>';
    return '<p>' + escapeHtml(line) + '</p>';
  }).join('');
}

const outputsMenu = document.getElementById('outputsMenu');
const outputsMenuToggle = document.getElementById('outputsMenuToggle');
const outputsCard = document.getElementById('outputsCard');
const outputsPanelToggle = document.getElementById('outputsPanelToggle');
function closeOutputsMenu() {
  outputsMenu.classList.add('hidden');
  outputsMenuToggle.setAttribute('aria-expanded', 'false');
}
function setOutputsExpanded(expanded) {
  outputsCard.classList.toggle('expanded', expanded);
  outputsCard.classList.toggle('collapsed', !expanded);
  outputsCard.setAttribute('aria-hidden', String(!expanded));
  outputsPanelToggle.setAttribute('aria-expanded', String(expanded));
  if (!expanded) closeOutputsMenu();
}
outputsPanelToggle.addEventListener('click', event => {
  event.preventDefault();
  event.stopPropagation();
  setOutputsExpanded(outputsPanelToggle.getAttribute('aria-expanded') !== 'true');
});
outputsMenuToggle.addEventListener('click', () => {
  const opening = outputsMenu.classList.contains('hidden');
  outputsMenu.classList.toggle('hidden', !opening);
  outputsMenuToggle.setAttribute('aria-expanded', String(opening));
});
document.addEventListener('click', event => {
  if (!outputsMenu.contains(event.target) && !outputsMenuToggle.contains(event.target)) closeOutputsMenu();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeOutputsMenu();
});
document.getElementById('createDocument').addEventListener('click', () => {
  closeOutputsMenu();
  createDocument();
});
document.getElementById('createSpreadsheet').addEventListener('click', () => {
  closeOutputsMenu();
  createSpreadsheet();
});
document.getElementById('openDocument').addEventListener('click', () => {
  closeOutputsMenu();
  openWordDocument();
});
document.getElementById('editAttachmentCopy').addEventListener('click', startAttachmentEditCopy);
document.getElementById('openSpreadsheet').addEventListener('click', () => {
  closeOutputsMenu();
  openSpreadsheet();
});
document.getElementById('saveDocument').addEventListener('click', () => saveOpenDocument(false));
document.getElementById('saveAsDocument').addEventListener('click', () => saveOpenDocument(true));
document.getElementById('saveSpreadsheet').addEventListener('click', () => saveOpenSpreadsheet(false));
document.getElementById('saveSpreadsheetAs').addEventListener('click', () => saveOpenSpreadsheet(true));
document.getElementById('addSpreadsheetRow').addEventListener('click', () => addSpreadsheetDimension('row'));
document.getElementById('addSpreadsheetColumn').addEventListener('click', () => addSpreadsheetDimension('column'));
documentTitleInput.addEventListener('input', markDocumentDirty);
documentEditor.addEventListener('input', markDocumentDirty);
spreadsheetTitleInput.addEventListener('input', markSpreadsheetDirty);
spreadsheetGrid.addEventListener('input', markSpreadsheetDirty);
let savedEditorRange = null;
let documentZoom = 100;
function rememberEditorSelection() {
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount || !documentEditor.contains(selection.anchorNode)) return;
  savedEditorRange = selection.getRangeAt(0).cloneRange();
}
function restoreEditorSelection() {
  if (!savedEditorRange) {
    documentEditor.focus();
    return;
  }
  const selection = window.getSelection();
  documentEditor.focus();
  selection.removeAllRanges();
  selection.addRange(savedEditorRange);
}
documentEditor.addEventListener('mouseup', rememberEditorSelection);
documentEditor.addEventListener('keyup', rememberEditorSelection);
document.querySelectorAll('.document-format-toolbar button').forEach(button => {
  button.addEventListener('mousedown', event => event.preventDefault());
});
document.querySelectorAll('.document-format-toolbar button[data-command]').forEach(button => {
  button.addEventListener('click', () => {
    restoreEditorSelection();
    document.execCommand(button.dataset.command, false);
    markDocumentDirty();
  });
});
document.querySelectorAll('.document-ribbon-tabs button').forEach(button => {
  button.addEventListener('click', () => {
    const showInsert = button.dataset.ribbonTab === 'insert';
    document.querySelectorAll('.document-ribbon-tabs button').forEach(tab => {
      const active = tab === button;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', String(active));
    });
    document.getElementById('homeRibbon').classList.toggle('hidden', showInsert);
    document.getElementById('insertRibbon').classList.toggle('hidden', !showInsert);
  });
});
document.querySelectorAll('#documentFont, #documentFontSize, #documentBlockStyle').forEach(select => {
  select.addEventListener('mousedown', rememberEditorSelection);
});
document.getElementById('documentFont').addEventListener('change', event => {
  restoreEditorSelection();
  document.execCommand('fontName', false, event.currentTarget.value);
  markDocumentDirty();
});
document.getElementById('documentFontSize').addEventListener('change', event => {
  restoreEditorSelection();
  document.execCommand('fontSize', false, event.currentTarget.value);
  markDocumentDirty();
});
document.getElementById('documentBlockStyle').addEventListener('change', event => {
  restoreEditorSelection();
  document.execCommand('formatBlock', false, event.currentTarget.value);
  markDocumentDirty();
});
document.getElementById('insertDocumentImage').addEventListener('click', () => {
  if (!currentDocument) createDocument();
  if (!currentDocument) return;
  rememberEditorSelection();
  document.getElementById('documentImageInput').click();
});
document.getElementById('documentImageInput').addEventListener('change', event => {
  const file = event.currentTarget.files && event.currentTarget.files[0];
  if (!file) return;
  if (file.size > 6 * 1024 * 1024) {
    setDocumentStatus('Choose an image smaller than 6 MB.', true);
    event.currentTarget.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    restoreEditorSelection();
    document.execCommand('insertHTML', false, '<img src="' + String(reader.result) + '" alt="' + escapeHtml(file.name) + '">');
    markDocumentDirty();
    event.currentTarget.value = '';
  };
  reader.onerror = () => {
    setDocumentStatus('Could not read the selected image.', true);
    event.currentTarget.value = '';
  };
  reader.readAsDataURL(file);
});
document.getElementById('insertDocumentTable').addEventListener('click', () => {
  if (!currentDocument) createDocument();
  if (!currentDocument) return;
  const rowsInput = window.prompt('Number of rows (1-10)', '3');
  if (rowsInput === null) return;
  const columnsInput = window.prompt('Number of columns (1-8)', '2');
  if (columnsInput === null) return;
  const rows = Number.parseInt(rowsInput, 10);
  const columns = Number.parseInt(columnsInput, 10);
  if (!Number.isInteger(rows) || rows < 1 || rows > 10 || !Number.isInteger(columns) || columns < 1 || columns > 8) {
    setDocumentStatus('Table size must be 1-10 rows and 1-8 columns.', true);
    return;
  }
  rememberEditorSelection();
  const tableHtml = '<table><tbody>' + Array.from({ length: rows }, () =>
    '<tr>' + Array.from({ length: columns }, () => '<td><br></td>').join('') + '</tr>'
  ).join('') + '</tbody></table><p><br></p>';
  restoreEditorSelection();
  document.execCommand('insertHTML', false, tableHtml);
  markDocumentDirty();
});
function applyDocumentZoom() {
  const target = wordEditorWorkspace.classList.contains('attachment-preview') ? docxPreview : documentEditor;
  target.style.zoom = documentZoom + '%';
  document.getElementById('zoomLevel').textContent = documentZoom + '%';
}
function setDocumentZoom(value) {
  documentZoom = Math.max(50, Math.min(200, value));
  applyDocumentZoom();
}
document.getElementById('zoomOut').addEventListener('click', () => setDocumentZoom(documentZoom - 10));
document.getElementById('zoomIn').addEventListener('click', () => {
  setDocumentZoom(documentZoom + 10);
});
document.getElementById('fitDocumentWidth').addEventListener('click', () => {
  const target = wordEditorWorkspace.classList.contains('attachment-preview') ? docxPreview : documentEditor;
  const page = target.querySelector('section.docx, .pdf-preview-page') || target;
  const pageWidth = Number.parseFloat(page.style.width) || page.clientWidth;
  const availableWidth = document.getElementById('documentViewport').clientWidth - 48;
  if (pageWidth > 0 && availableWidth > 0) setDocumentZoom(Math.round(availableWidth / pageWidth * 100));
});
document.getElementById('documentViewport').addEventListener('wheel', event => {
  if (!event.ctrlKey) return;
  event.preventDefault();
  setDocumentZoom(documentZoom + (event.deltaY < 0 ? 10 : -10));
}, { passive: false });
window.agent.onDocumentEdit(({ id, content }) => {
  if (!currentDocument) {
    window.agent.replyDocumentEdit(id, 'No Word document is open. Create or open one first.');
    return;
  }
  if (currentDocument.attachmentPreview) {
    if (!startAttachmentEditCopy()) {
      window.agent.replyDocumentEdit(id, 'The attached Word document is open as a read-only preview and could not be opened as an editable copy. Use the Edit a copy button or open another document first.');
      return;
    }
  }
  documentEditor.replaceChildren(sanitizeDocumentHtml(plainTextToDocumentHtml(content)));
  documentDirty = true;
  setDocumentStatus(currentDocument.attachmentCopy
    ? 'AI updated the editable copy - the attached original remains unchanged. Save to keep the changes.'
    : 'Agent edits are ready to review - save to keep them', false);
  setPanelMode('documents');
  window.agent.replyDocumentEdit(id, 'Updated the open document in the editor. The user can review and save it.');
});
refreshOutputs();

// Chat
function clearEmpty() {
  const empty = messagesEl.querySelector('.empty');
  if (!empty || empty.classList.contains('leaving')) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    empty.remove();
    return;
  }
  empty.classList.remove('entering');
  empty.classList.add('leaving');
  setTimeout(() => {
    if (empty.isConnected) empty.remove();
  }, 850);
}

const fetchedImageUrls = new Set();

function appendMessageInline(parent, text) {
  const pattern = /!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|\*\*(.+?)\*\*|`([^`]+)`|(https?:\/\/[^\s<>"']+)/gi;
  const content = String(text);
  let cursor = 0;
  let match;
  while ((match = pattern.exec(content))) {
    parent.appendChild(document.createTextNode(content.slice(cursor, match.index)));
    if (match[1] !== undefined) {
      const url = match[2].replace(/[),.!?;]+$/, '');
      if (fetchedImageUrls.has(url)) {
        const figure = document.createElement('span');
        figure.className = 'chat-image';
        const image = document.createElement('img');
        image.src = url;
        image.alt = match[1] || 'Illustration from the referenced page';
        image.loading = 'lazy';
        image.referrerPolicy = 'no-referrer';
        figure.appendChild(image);
        if (match[1]) {
          const caption = document.createElement('span');
          caption.textContent = match[1];
          figure.appendChild(caption);
        }
        parent.appendChild(figure);
      } else {
        parent.appendChild(document.createTextNode(match[0]));
      }
    } else if (match[3] !== undefined || match[7] !== undefined) {
      const rawUrl = match[4] || match[7];
      const url = rawUrl.replace(/[),.!?;]+$/, '');
      let parsedUrl;
      try {
        parsedUrl = new URL(url);
      } catch {
        parent.appendChild(document.createTextNode(match[0]));
        cursor = pattern.lastIndex;
        continue;
      }
      if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
        parent.appendChild(document.createTextNode(match[0]));
        cursor = pattern.lastIndex;
        continue;
      }
      const link = document.createElement('a');
      link.href = parsedUrl.href;
      link.textContent = match[3] || url;
      link.addEventListener('click', event => {
        event.preventDefault();
        openUrl(parsedUrl.href);
      });
      parent.appendChild(link);
      if (rawUrl.length > url.length) parent.appendChild(document.createTextNode(rawUrl.slice(url.length)));
    } else if (match[5] !== undefined) {
      const strong = document.createElement('strong');
      strong.textContent = match[5];
      parent.appendChild(strong);
    } else {
      const code = document.createElement('code');
      code.textContent = match[6];
      parent.appendChild(code);
    }
    cursor = pattern.lastIndex;
  }
  parent.appendChild(document.createTextNode(content.slice(cursor)));
}

function appendPlainMessage(parent, text) {
  const content = String(text);
  const pattern = /https?:\/\/[^\s<>"']+/gi;
  let cursor = 0;
  let match;
  while ((match = pattern.exec(content))) {
    const url = match[0].replace(/[),.!?;]+$/, '');
    parent.appendChild(document.createTextNode(content.slice(cursor, match.index)));
    let parsedUrl;
    try {
      parsedUrl = new URL(url);
    } catch {
      parent.appendChild(document.createTextNode(match[0]));
      cursor = pattern.lastIndex;
      continue;
    }
    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      parent.appendChild(document.createTextNode(match[0]));
      cursor = pattern.lastIndex;
      continue;
    }
    const link = document.createElement('a');
    link.href = parsedUrl.href;
    link.textContent = url;
    link.addEventListener('click', event => {
      event.preventDefault();
      openUrl(parsedUrl.href);
    });
    parent.appendChild(link);
    if (match[0].length > url.length) parent.appendChild(document.createTextNode(match[0].slice(url.length)));
    cursor = pattern.lastIndex;
  }
  parent.appendChild(document.createTextNode(content.slice(cursor)));
}

function renderAssistantMessage(parent, content) {
  const lines = String(content).split(/\r?\n/);
  const isTableRow = line => /^\s*\|.+\|\s*$/.test(line);
  const isTableDivider = line => isTableRow(line) && line.split('|').filter(Boolean).every(cell => /^\s*:?-{3,}:?\s*$/.test(cell));
  const cells = line => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim());
  const isHorizontalRule = line => /^\s*(?:-{3,}|_{3,}|\*{3,})\s*$/.test(line);
  let recommendationSection = false;
  let activeStepCard = null;
  const startsBlock = index => /^#{1,3}\s|^\s*(?:\d+\.|[-*])\s|^\s*```/.test(lines[index]) ||
    isHorizontalRule(lines[index]) ||
    (isTableRow(lines[index]) && isTableDivider(lines[index + 1] || ''));

  for (let index = 0; index < lines.length;) {
    const line = lines[index];
    if (!line.trim()) {
      index += 1;
      continue;
    }
    if (isTableRow(line) && isTableDivider(lines[index + 1] || '')) {
      const wrapper = document.createElement('div');
      wrapper.className = 'chat-table-wrap';
      const table = document.createElement('table');
      table.className = 'chat-table';
      const head = document.createElement('thead');
      const headerRow = document.createElement('tr');
      const headers = cells(line);
      if (headers.some(value => /^setting$/i.test(value)) &&
          headers.some(value => /^(?:your|new) value$/i.test(value))) {
        table.classList.add('chat-table-profile');
      }
      headers.forEach(value => {
        const cell = document.createElement('th');
        appendMessageInline(cell, value);
        headerRow.appendChild(cell);
      });
      head.appendChild(headerRow);
      table.appendChild(head);
      const body = document.createElement('tbody');
      index += 2;
      while (index < lines.length && isTableRow(lines[index])) {
        const row = document.createElement('tr');
        cells(lines[index]).forEach(value => {
          const cell = document.createElement('td');
          appendMessageInline(cell, value);
          row.appendChild(cell);
        });
        body.appendChild(row);
        index += 1;
      }
      table.appendChild(body);
      wrapper.appendChild(table);
      if (recommendationSection) {
        const card = document.createElement('section');
        card.className = 'chat-table-card';
        const badgeCandidate = parent.lastElementChild;
        let badge = null;
        if (badgeCandidate && badgeCandidate.tagName === 'P' && badgeCandidate.querySelector('code') &&
            badgeCandidate.textContent.trim().length <= 72) {
          badge = badgeCandidate;
        }
        const title = badge ? badge.previousElementSibling : parent.lastElementChild;
        if (title && title.tagName === 'P' && title.querySelector('strong')) {
          title.className = 'chat-card-title';
          card.appendChild(title);
        }
        if (badge) {
          badge.className = 'chat-card-badge';
          card.appendChild(badge);
        }
        card.appendChild(wrapper);
        parent.appendChild(card);
      } else {
        (activeStepCard || parent).appendChild(wrapper);
      }
      continue;
    }
    if (isHorizontalRule(line)) {
      const divider = document.createElement('hr');
      divider.className = 'chat-divider';
      (activeStepCard || parent).appendChild(divider);
      index += 1;
      continue;
    }
    const fence = line.match(/^\s*```\s*([^\s`]*)?.*$/);
    if (fence) {
      const codeLines = [];
      index += 1;
      while (index < lines.length && !/^\s*```\s*$/.test(lines[index])) {
        codeLines.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      const wrapper = document.createElement('section');
      wrapper.className = 'chat-code-block';
      const toolbar = document.createElement('div');
      toolbar.className = 'chat-code-toolbar';
      const language = document.createElement('span');
      language.className = 'chat-code-language';
      const codeText = codeLines.join('\n');
      const isGcode = /^(?:M\d{3}|G\d{1,3}|SET_INPUT_SHAPER)\b/m.test(codeText);
      language.textContent = isGcode ? 'gcode' : fence[1] || 'Code';
      const copyButton = document.createElement('button');
      copyButton.className = 'chat-code-copy';
      copyButton.type = 'button';
      copyButton.textContent = 'Copy';
      copyButton.setAttribute('aria-label', 'Copy code');
      copyButton.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(codeText);
          copyButton.textContent = 'Copied';
        } catch {
          copyButton.textContent = 'Copy failed';
        }
        setTimeout(() => { copyButton.textContent = 'Copy'; }, 1500);
      });
      toolbar.append(language, copyButton);
      const pre = document.createElement('pre');
      pre.textContent = codeText;
      wrapper.append(toolbar, pre);
      (activeStepCard || parent).appendChild(wrapper);
      continue;
    }
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      const headingText = heading[2].replace(/[*`]/g, '');
      recommendationSection = /recommendation|recommended starting settings|printer profile/i.test(headingText);
      const stepHeading = /^(?:test|step)\s*\d+\b/i.test(headingText);
      activeStepCard = stepHeading ? document.createElement('section') : null;
      if (activeStepCard) activeStepCard.className = 'chat-step-card';
      const element = document.createElement(heading[1].length === 1 ? 'h2' : 'h3');
      appendMessageInline(element, heading[2]);
      if (activeStepCard) {
        activeStepCard.appendChild(element);
        parent.appendChild(activeStepCard);
      } else {
        parent.appendChild(element);
      }
      index += 1;
      continue;
    }
    const listMatch = line.match(/^\s*(\d+\.|[-*])\s+(.+)$/);
    if (listMatch) {
      const ordered = /^\d/.test(listMatch[1]);
      const list = document.createElement(ordered ? 'ol' : 'ul');
      while (index < lines.length) {
        const item = lines[index].match(/^\s*(\d+\.|[-*])\s+(.+)$/);
        if (!item || /^\d/.test(item[1]) !== ordered) break;
        const entry = document.createElement('li');
        appendMessageInline(entry, item[2]);
        list.appendChild(entry);
        index += 1;
      }
      (activeStepCard || parent).appendChild(list);
      continue;
    }
    const paragraph = document.createElement('p');
    const paragraphLines = [];
    while (index < lines.length && lines[index].trim() && !startsBlock(index)) {
      paragraphLines.push(lines[index]);
      index += 1;
    }
    appendMessageInline(paragraph, paragraphLines.join(' '));
    if (activeStepCard && paragraph.children.length === 1 &&
        paragraph.firstElementChild.tagName === 'CODE' && paragraph.textContent.length <= 72) {
      paragraph.className = 'chat-card-badge';
    }
    (activeStepCard || parent).appendChild(paragraph);
  }
}

function rememberFetchedImages(name, result) {
  if (name !== 'web_fetch') return;
  const section = String(result).split(/Images found in the article:\s*/i)[1];
  if (!section) return;
  for (const match of section.matchAll(/https?:\/\/\S+/gi)) {
    const url = match[0].replace(/[),.!?;]+$/, '');
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:') fetchedImageUrls.add(parsed.href);
    } catch {}
  }
}

function addMessage(role, text) {
  clearEmpty();
  const div = document.createElement('div');
  div.className = `msg ${role}`;
  if (role === 'assistant') renderAssistantMessage(div, text);
  else appendPlainMessage(div, text);
  messagesEl.appendChild(div);
  messagesEl.scrollTop = messagesEl.scrollHeight;
  return div;
}

function formatElapsed(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours} hr${hours === 1 ? '' : 's'}${minutes ? ` ${minutes} min${minutes === 1 ? '' : 's'}` : ''}`;
  if (minutes > 0) return `${minutes} min${minutes === 1 ? '' : 's'} ${seconds} sec`;
  return `${seconds} sec`;
}

function updateRunStatus(run) {
  const stepLabel = `${run.steps} step${run.steps === 1 ? '' : 's'}`;
  run.statusEl.textContent = ` · ${formatElapsed(performance.now() - run.startedAt)} · ${stepLabel}`;
}

function activityDescription(action) {
  const descriptions = {
    list_directory: 'Checking files and folders',
    read_file: 'Reading a file',
    web_fetch: 'Fetching webpage content',
    open_url: 'Opening a website',
    read_page: 'Reading the current webpage',
    find_on_page: 'Finding text on the page',
    move_cursor: 'Selecting the requested item',
    type_text: 'Entering the requested text',
    press_key: 'Pressing a key on the page',
    click_search: 'Submitting the page search',
    edit_file: 'Editing a file',
    run_shell: 'Running a command',
    docker: 'Managing Docker containers and volumes',
    minikube: 'Managing the Minikube cluster',
    kubernetes: 'Managing Kubernetes resources',
    hide_cursor: 'Hiding the cursor'
  };
  return descriptions[action] || 'Performing a requested action';
}

function addActivity(run, description, state, detail) {
  const item = document.createElement('div');
  item.className = `work-step ${state}`;
  const label = document.createElement('span');
  label.textContent = description;
  item.appendChild(label);
  if (detail) {
    const command = document.createElement('code');
    command.className = 'work-command';
    command.textContent = detail;
    item.appendChild(command);
  }
  run.activityList.appendChild(item);
  messagesEl.scrollTop = messagesEl.scrollHeight;
  return item;
}

function actionDetail(action, args) {
  if (action === 'run_shell' && args && typeof args.cmd === 'string') return args.cmd.slice(0, 240);
  if (action === 'edit_file' && args && typeof args.path === 'string') return args.path.slice(0, 240);
  if (['docker', 'minikube', 'kubernetes'].includes(action) && args) {
    return [args.action, args.resource, args.name || args.volume || args.pod || args.image || args.path]
      .filter(Boolean)
      .join(' ')
      .slice(0, 240);
  }
  return '';
}

function finishRun(run, completed) {
  if (run.currentStep) run.currentStep.classList.replace('active', completed ? 'complete' : 'stopped');
  if (!run.activityList.children.length) {
    run.placeholder.textContent = completed ? 'Preparing a response' : 'Request stopped';
    run.placeholder.classList.replace('processing', completed ? 'complete' : 'stopped');
  } else {
    run.placeholder.remove();
  }
  const duration = formatElapsed(performance.now() - run.startedAt);
  const steps = `${run.steps} step${run.steps === 1 ? '' : 's'}`;
  run.titleEl.textContent = completed
    ? (run.steps ? `Completed ${steps} in ${duration}` : `Completed in ${duration}`)
    : (run.steps ? `Stopped after ${steps} in ${duration}` : `Stopped in ${duration}`);
  run.statusEl.remove();
  run.details.open = false;
  run.message.classList.remove('thinking');
  run.message.classList.add('run-summary');
}

window.agent.onProgress(({ steps, phase, action, message, args }) => {
  if (!activeRun || !Number.isInteger(steps)) return;
  activeRun.steps = steps;
  if (phase === 'update' && typeof message === 'string') {
    const update = message.trim().slice(0, 160);
    if (update) addActivity(activeRun, update, 'plan');
  } else if (phase === 'started') {
    activeRun.placeholder.remove();
    activeRun.currentStep = addActivity(activeRun, activityDescription(action), 'active', actionDetail(action, args));
    activeRun.currentAction = action;
    activeRun.currentStepStartedAt = performance.now();
  } else if (phase === 'completed' && activeRun.currentStep) {
    const finishedStep = activeRun.currentStep;
    finishedStep.classList.replace('active', 'complete');
    const duration = document.createElement('span');
    duration.className = 'work-duration';
    duration.textContent = ` · ${formatElapsed(performance.now() - activeRun.currentStepStartedAt)}`;
    finishedStep.appendChild(duration);
    activeRun.lastStep = finishedStep;
    activeRun.lastAction = activeRun.currentAction;
    activeRun.currentStep = null;
    activeRun.currentAction = null;
  }
  updateRunStatus(activeRun);
});

window.agent.onTool(({ name, args, result }) => {
  rememberFetchedImages(name, result);
  if (activeRun && activeRun.lastStep && activeRun.lastAction === name) {
    const output = document.createElement('details');
    output.className = 'work-output';
    output.open = ['run_shell', 'docker', 'minikube', 'kubernetes'].includes(name);
    const summary = document.createElement('summary');
    summary.textContent = 'Output';
    const content = document.createElement('pre');
    content.textContent = String(result).slice(0, name === 'web_fetch' ? 6000 : 2000);
    output.append(summary, content);
    activeRun.lastStep.appendChild(output);
    activeRun.lastStep = null;
    activeRun.lastAction = null;
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return;
  }
  addMessage('tool', `[tool: ${name}] ${JSON.stringify(args)}\n${result}`);
});

function addFileChangeCard(change) {
  clearEmpty();
  const card = document.createElement('article');
  card.className = 'msg file-change-card';
  card.setAttribute('aria-label', `Edited file ${change.path}`);

  const heading = document.createElement('div');
  heading.className = 'file-change-heading';
  const icon = document.createElement('span');
  icon.className = 'file-change-icon';
  icon.setAttribute('aria-hidden', 'true');
  const names = document.createElement('div');
  names.className = 'file-change-names';
  const fileName = document.createElement('strong');
  fileName.className = 'file-change-name';
  fileName.textContent = change.fileName || change.path;
  const filePath = document.createElement('span');
  filePath.className = 'file-change-path';
  filePath.textContent = change.path;
  names.append(fileName, filePath);

  const stats = document.createElement('span');
  stats.className = 'file-change-stats';
  const added = document.createElement('span');
  added.className = 'file-change-added';
  added.textContent = `+${Number(change.added) || 0}`;
  const removed = document.createElement('span');
  removed.className = 'file-change-removed';
  removed.textContent = `-${Number(change.removed) || 0}`;
  stats.append(added, document.createTextNode(' '), removed);
  heading.append(icon, names, stats);

  const footer = document.createElement('div');
  footer.className = 'file-change-footer';
  const status = document.createElement('span');
  status.className = 'file-change-status';
  const actions = document.createElement('div');
  actions.className = 'file-change-actions';
  const undo = document.createElement('button');
  undo.type = 'button';
  undo.className = 'file-change-action';
  undo.textContent = 'Undo';
  const view = document.createElement('button');
  view.type = 'button';
  view.className = 'file-change-action';
  view.textContent = 'View changes';
  view.setAttribute('aria-expanded', 'false');
  actions.append(undo, view);
  footer.append(status, actions);

  const diff = document.createElement('div');
  diff.className = 'file-change-diff';
  diff.hidden = true;
  const appendLines = (text, marker, className) => {
    if (!text) return;
    const lines = String(text).split(/\r\n|\r|\n/);
    if (lines[lines.length - 1] === '') lines.pop();
    lines.forEach(line => {
      const row = document.createElement('div');
      row.className = `file-change-diff-line ${className}`;
      const sign = document.createElement('span');
      sign.className = 'file-change-diff-sign';
      sign.textContent = marker;
      const content = document.createElement('code');
      content.textContent = line;
      row.append(sign, content);
      diff.appendChild(row);
    });
  };
  appendLines(change.removedText, '-', 'removed');
  appendLines(change.addedText, '+', 'added');

  view.addEventListener('click', () => {
    diff.hidden = !diff.hidden;
    view.textContent = diff.hidden ? 'View changes' : 'Hide changes';
    view.setAttribute('aria-expanded', String(!diff.hidden));
  });
  undo.addEventListener('click', async () => {
    undo.disabled = true;
    status.textContent = 'Undoing...';
    try {
      const outcome = await window.agent.undoFileChange(change.id);
      if (outcome && outcome.ok) {
        card.classList.add('undone');
        status.textContent = 'Undone';
        undo.textContent = 'Undone';
      } else {
        status.textContent = outcome && outcome.error ? outcome.error : 'Undo failed.';
        undo.disabled = false;
      }
    } catch (error) {
      status.textContent = `Undo failed: ${error.message || String(error)}`;
      undo.disabled = false;
    }
  });

  card.append(heading, footer, diff);
  messagesEl.appendChild(card);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

window.agent.onFileChange(addFileChangeCard);

window.agent.onOpenUrl(url => {
  openUrl(url);
});

form.addEventListener('submit', async e => {
  e.preventDefault();
  if (activeRun) return;
  const attachment = window.__peekAttachment ? window.__peekAttachment() : null;
  const text = input.value.trim();
  if (window.__attachmentBusy && window.__attachmentBusy()) return;
  if (!text && !attachment) return;
  const prompt = text || 'Please read and summarize the attached file.';
  input.value = '';
  addMessage('user', attachment ? prompt + '\n\nAttached: ' + attachment.name : prompt);
  history.push({ role: 'user', content: prompt });
  sendBtn.disabled = true;
  sendBtn.classList.add('hidden');
  stopBtn.classList.remove('hidden');
  stopBtn.disabled = false;
  stopBtn.title = 'Stop agent';
  stopBtn.setAttribute('aria-label', 'Stop agent');
  const thinking = addMessage('assistant', '');
  thinking.classList.add('thinking');
  const details = document.createElement('details');
  details.className = 'work-details';
  details.open = true;
  const summary = document.createElement('summary');
  summary.className = 'work-summary';
  const title = document.createElement('span');
  title.className = 'work-title letters';
  title.innerHTML = 'Thinking'.split('').map(c => `<span>${c}</span>`).join('');
  const dots = document.createElement('span');
  dots.className = 'dots';
  dots.innerHTML = '<span>.</span><span>.</span><span>.</span>';
  const status = document.createElement('span');
  status.className = 'run-status';
  summary.append(title, dots, status);
  const activityList = document.createElement('div');
  activityList.className = 'work-steps';
  details.append(summary, activityList);
  thinking.appendChild(details);
  const run = {
    startedAt: performance.now(),
    steps: 0,
    statusEl: status,
    titleEl: title,
    details,
    message: thinking,
    activityList,
    placeholder: addActivity({ activityList }, 'Processing your request', 'processing'),
    currentStep: null
  };
  activeRun = run;
  updateRunStatus(run);
  const timer = setInterval(() => updateRunStatus(run), 1000);
  try {
    const previewingAttachedDocument = attachment &&
      currentDocument &&
      currentDocument.attachmentPreview &&
      currentDocument.name === attachment.name;
    const imageDescriptions = Array.from(documentEditor.querySelectorAll('img'))
      .map(image => image.alt ? '[Embedded image: ' + image.alt + ']' : '[Embedded image]')
      .join('\n');
    const documentText = currentDocument && !previewingAttachedDocument
      ? ('Document title: ' + documentTitleInput.value + '\nContent:\n' + documentEditor.innerText + (imageDescriptions ? '\n' + imageDescriptions : '')).slice(0, 6000)
      : '';
    const documentImages = currentDocument && !previewingAttachedDocument
      ? Array.from(documentEditor.querySelectorAll('img'))
        .map(image => image.src.match(/^data:image\/(?:png|jpe?g);base64,(.+)$/i))
        .filter(Boolean)
        .slice(0, 4)
        .map(match => match[1])
      : [];
    const sentAttachment = window.__takeAttachment ? window.__takeAttachment() : null;
    const attachedImage = sentAttachment && sentAttachment.image;
    const attachmentText = sentAttachment && sentAttachment.text
      ? 'File name: ' + sentAttachment.name + '\nContent:\n' + sentAttachment.text
      : '';
    const { reply, history: newHistory, cancelled } = await window.agent.chat(
      history,
      attachedImage,
      documentText,
      documentImages,
      attachmentText,
      sentAttachment && sentAttachment.mimeType,
      selectedReasoningEffort
    );
    history = newHistory;
    finishRun(run, !cancelled);
    addMessage('assistant', reply || '(no response)');
    persistChat();
  } catch (err) {
    finishRun(run, false);
    addMessage('assistant', `Error: ${err.message}`);
  } finally {
    clearInterval(timer);
    activeRun = null;
    sendBtn.disabled = false;
    sendBtn.classList.remove('hidden');
    stopBtn.classList.add('hidden');
    stopBtn.disabled = false;
    stopBtn.title = 'Stop agent';
    stopBtn.setAttribute('aria-label', 'Stop agent');
    input.focus();
  }
});

input.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    if (/^\/see_back(?:g)?round$/i.test(input.value.trim())) {
      window.__showBackgroundFocus();
      return;
    }
    form.requestSubmit();
  }
});

newChatBtn.addEventListener('click', () => startNewChat());
window.agent.onNewChat(() => newChatBtn.click());

setActive(null);

// ---- Agent cursor: the agent moves a visible pointer to elements in the active page ----
const agentCursor = document.getElementById('agentCursor');

// Find an element in the active webview by visible text or CSS selector, return its center.
// Find elements even inside shadow DOM (YouTube's search box lives inside web components).
function __deepQueryAll(root) {
  const out = [];
  const walk = node => {
    if (!node) return;
    if (!node.querySelectorAll) return;
    const elements = node.querySelectorAll('*');
    for (let i = 0; i < elements.length; i++) {
      out.push(elements[i]);
      if (elements[i].shadowRoot) walk(elements[i].shadowRoot);
    }
  };
  walk(root);
  return out;
}
// Build a page script that finds an element and returns its viewport coordinates.
function locateScript(target) {
  return `(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    // Sites like YouTube render results a little after the spinner stops, so retry briefly.
    const deadline = Date.now() + 6000;
    while (!document.readyState || document.readyState === 'loading') {
      if (Date.now() > deadline) break;
      await sleep(150);
    }
    (function(){ var __deepQueryAll = function(root){ var out=[]; var walk=function(n){ if(!n||!n.querySelectorAll) return; var elements=n.querySelectorAll("*"); for(var i=0;i<elements.length;i++){ out.push(elements[i]); if(elements[i].shadowRoot) walk(elements[i].shadowRoot); } }; walk(root); return out; }; window.__deepQueryAll = __deepQueryAll; })();
    const t = ${JSON.stringify(String(target || ''))};
    const BS = String.fromCharCode(92);
    const SP = new RegExp(BS + 's+', 'g');
    const norm = s => (s || '').replace(/[\u2018\u2019\u02bc\u0060\u00b4]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(SP, ' ').trim().toLowerCase();
    // Only treat a target as a CSS selector if it actually looks like one.
    const looksLikeSelector = /^[#.:\[]/.test(t) || /^[a-z][a-z0-9-]*[#.:\[]/i.test(t);
    // If the model passed a made-up pseudo-selector like a:contains-text('den ishimura') or
    // #channel-name-denishimura, pull the human-readable words out and match on text instead.
    const humanText = (() => {
      const q = t.indexOf("'");
      const dq = t.indexOf('"');
      const start = q !== -1 ? q : dq;
      if (start !== -1) {
        const end = t.indexOf(t[start], start + 1);
        if (end > start + 1) return norm(t.slice(start + 1, end)).toLowerCase();
      }
      const CATS = ['channel', 'name', 'video', 'item', 'link', 'btn', 'button', 'search', 'card', 'title', 'element', 'div', 'span', 'a'];
      const words = t.replace(/^[#.]/, '').split(new RegExp('[-_' + BS + 's]+')).filter(Boolean);
      while (words.length && CATS.includes(words[0].toLowerCase())) words.shift();
      const spaced = words.join(' ').trim();
      if (spaced.length >= 3) return norm(spaced).toLowerCase();
      return '';
    })();
    // Use the salvaged text whenever we have it; otherwise use the raw target as the text.
    const want = humanText || norm(t);
    const wantCompact = want.replace(SP, '');
    const visible = n => {
      try { if (!n.isConnected || n.getClientRects().length === 0) return false; return getComputedStyle(n).visibility !== 'hidden' && getComputedStyle(n).display !== 'none'; } catch (e) { return false; }
    };
    const label = n => norm(n.innerText || n.textContent || n.value || n.getAttribute('aria-label') || n.title || '');
    const labelCompact = n => label(n).replace(SP, '');
    const QUERY = 'a, button, input, textarea, [role=button], [role=link], [onclick], [aria-label]';
    const clickable = () => __deepQueryAll(document).filter(n => n.matches && n.matches(QUERY) && visible(n));

    const exists = () => {
      if (looksLikeSelector) {
        try { if (document.querySelector(t)) return true; } catch (e) {}
        try { if (__deepQueryAll(document).some(n => n.matches && n.matches(t))) return true; } catch (e) {}
      }
      if (want.length >= 2) {
        // Match within a clickable element (not raw text nodes, which caused the matcher to throw).
        if (clickable().some(n => label(n).includes(want) || (wantCompact.length >= 4 && labelCompact(n).includes(wantCompact)))) return true;
      }
      return false;
    };

    // Wait for the element to appear on a page that is still rendering.
    while (!exists() && Date.now() < deadline) await sleep(250);

    let el = null;
    if (looksLikeSelector) {
      try { el = document.querySelector(t); } catch (e) {}
      if (el && !visible(el)) el = null;
      if (!el) {
        try { el = __deepQueryAll(document).find(n => n.matches && n.matches(t) && visible(n)); } catch (e) {}
      }
    }
    if (!el && want.length >= 2) {
      const nodes = clickable();
      const exact = nodes.filter(n => label(n) === want);
      // If several elements share the text (e.g. a video title also showing as a channel name),
      // prefer the one with the most detail, which is usually the specific item the user meant.
      el = exact.sort((a, b) => label(a).length - label(b).length)[0] || null;
      if (!el) {
        const partial = nodes.filter(n => label(n).includes(want));
        // Best = element whose text contains the phrase, prefer richer (longer) labels so
        // 'The Spectre remastered cover...' wins over a bare 'Den Ishimura' link.
        partial.sort((a, b) => label(b).length - label(a).length);
        el = partial.find(n => visible(n)) || partial[0] || null;
      }
      if (!el && wantCompact.length >= 4) {
        // Space-insensitive match: lets 'denishimura' find 'Den Ishimura' and vice versa.
        const compact = nodes.filter(n => labelCompact(n).includes(wantCompact));
        compact.sort((a, b) => label(a).length - label(b).length);
        el = compact.find(n => visible(n)) || compact[0] || null;
      }
    }
    if (!el) return { error: 'Element not found: ' + t };
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    await sleep(50);
    const actionEl = el.closest && el.closest('a, button, [role=button], [role=link]') || el;
    const r = actionEl.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, label: (actionEl.innerText || actionEl.textContent || el.value || actionEl.tagName || '').replace(SP, ' ').trim().slice(0, 60) };
  })()`;
}

// Try the exact target first. If a multi-word target is not found (e.g. a title is split across
// several elements, or the wording is slightly off), retry with the most distinctive word so the
// agent clicks the intended item instead of giving up.
async function locateInPage(target, tab = activeTab) {
  if (!tab) return { error: 'No website is open.' };
  const first = await tab.view.executeJavaScript(locateScript(target));
  if (first && !first.error) return first;
  const words = String(target || '').replace(/'[^']*'|"[^"]*"/g, m => m.slice(1, -1)).split(/\s+/).filter(w => w.length > 2);
  if (words.length > 1) {
    // Prefer the rarer (longer) word, which is usually the unique bit of the title.
    const key = words.slice().sort((a, b) => b.length - a.length)[0];
    const second = await tab.view.executeJavaScript(locateScript(key));
    if (second && !second.error) return second;
  }
  return first;
}

async function locateAndAct(target, shouldClick) {
  const tab = activeTab;
  const found = await locateInPage(target, tab);
  if (found.error) return found;
  if (activeTab !== tab) return { error: 'The active website changed before the target could be used.' };

  movePointer(found.x, found.y, shouldClick);
  if (shouldClick) {
    await new Promise(resolve => setTimeout(resolve, 420));
    if (activeTab !== tab) return { error: 'The active website changed before the click.' };
    const { view } = tab;
    view.focus();
    await view.sendInputEvent({ type: 'mouseMove', x: found.x, y: found.y });
    await view.sendInputEvent({ type: 'mouseDown', x: found.x, y: found.y, button: 'left', clickCount: 1 });
    await new Promise(resolve => setTimeout(resolve, 60));
    await view.sendInputEvent({ type: 'mouseUp', x: found.x, y: found.y, button: 'left', clickCount: 1 });
  }
  return found;
}

// Show the agent pointer over the live web panel, gliding it to (x, y) in page coordinates.
// The pointer is an overlay in the app window (not inside the site), so it stays visible.
const agentPointer = document.getElementById('agentPointer');

function movePointer(x, y, clicked) {
  const areaRect = webArea.getBoundingClientRect();
  const viewRect = activeTab.view.getBoundingClientRect();
  const left = viewRect.left - areaRect.left + x;
  const top = viewRect.top - areaRect.top + y;
  agentPointer.classList.remove('hidden');
  agentPointer.classList.add('pulse');
  agentPointer.style.transform = `translate(${left}px, ${top}px)`;
  if (clicked) {
    setTimeout(() => {
      const ripple = document.createElement('div');
      ripple.className = 'agent-ripple';
      ripple.style.left = `${left}px`;
      ripple.style.top = `${top}px`;
      webArea.appendChild(ripple);
      setTimeout(() => ripple.remove(), 700);
    }, 650);
  }
}

function hidePointer() {
  agentPointer.classList.add('hidden');
  agentPointer.classList.remove('pulse');
}
// Called by the main process when the agent wants to move the cursor.
window.agent.onMoveCursor(async ({ target, click }) => {
  let found;
  try {
    found = await locateAndAct(target, click);
  } catch (err) {
    window.agent.reportCursor('Could not interact with the page: ' + (err && err.message ? err.message : String(err)));
    return;
  }
  if (found.error) {
    window.agent.reportCursor(found.error);
    return;
  }
  movePointer(found.x, found.y, click);
  window.agent.reportCursor(click ? 'Clicked ' + found.label.split(/\n/)[0].slice(0,40) : 'Pointing at ' + found.label.split(/\n/)[0].slice(0,40));
});

// ---- Typing and key presses inside the active page ----
async function typeInPage(target, text) {
  if (!activeTab) return 'No website is open.';
  const script = `(async () => {
    const t = ${JSON.stringify(target)};
    const val = ${JSON.stringify(text)};
    function deepAll(root) {
      const out = [];
      const walk = n => {
        if (!n || !n.querySelectorAll) return;
        const elements = n.querySelectorAll('*');
        for (let i = 0; i < elements.length; i++) {
          out.push(elements[i]);
          if (elements[i].shadowRoot) walk(elements[i].shadowRoot);
        }
      };
      walk(root);
      return out;
    }
    let el = null;
    try { el = document.querySelector(t); } catch (e) {}
    const fields = deepAll(document).filter(n =>
      (n.tagName === 'INPUT' || n.tagName === 'TEXTAREA') && n.getClientRects().length > 0
    );
    if (!el) {
      try { el = fields.find(n => n.matches(t)); } catch (e) {}
    }
    if (!el) {
      const want = t.toLowerCase();
      el = fields.find(n => {
        const label = ((n.getAttribute('aria-label') || '') + ' ' + (n.placeholder || '') + ' ' + (n.name || '') + ' ' + (n.id || '')).toLowerCase();
        return label.includes(want);
      });
    }
    if (!el && t.toLowerCase().includes('search')) {
      el = fields.find(n => n.matches('textarea[name=q], input[name=q], input[name=search_query], input#search, input[type=search]'));
    }
    if (!el) return 'No text field found for: ' + t;
    el.focus();
    el.click();
    el.select && el.select();
    let ok = false;
    try { ok = document.execCommand('insertText', false, val); } catch (e) {}
    if (!ok || el.value !== val) {
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value');
      if (setter && setter.set) setter.set.call(el, val); else el.value = val;
    }
    el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText', data: val }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise(r => setTimeout(r, 150));
    return el.value === val ? 'Typed ' + val + ' into the search field.' : 'Field value is "' + el.value + '", expected "' + val + '".';
  })()`;
  return activeTab.view.executeJavaScript(script);
}

async function pressKeyInPage(key) {
  if (!activeTab) return 'No website is open.';
  const script = `(() => {
    let el = document.activeElement;
    while (el && el.shadowRoot && el.shadowRoot.activeElement) el = el.shadowRoot.activeElement;
    if (!el || el === document.body) return 'No active field found to receive the key.';
    el.focus();
    const key = ${JSON.stringify(key)};
    if (key === 'Enter' && el.form && typeof el.form.requestSubmit === 'function') {
      el.form.requestSubmit();
      return 'Submitted the active field form with Enter.';
    }
    const options = { key, bubbles: true, cancelable: true, composed: true };
    el.dispatchEvent(new KeyboardEvent('keydown', options));
    if (key.length === 1 || key === 'Enter') el.dispatchEvent(new KeyboardEvent('keypress', options));
    el.dispatchEvent(new KeyboardEvent('keyup', options));
    return 'Pressed ' + key + '.';
  })()`;
  return activeTab.view.executeJavaScript(script);
}

function titleFrom(text) {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length > 40 ? t.slice(0, 40) + '…' : t || 'New chat';
}

function renderMessagesFromHistory(msgs) {
  messagesEl.innerHTML = '';
  if (!msgs.length) {
    messagesEl.innerHTML = emptyStateMarkup();
    return;
  }
  msgs.forEach(m => {
    if (m.role === 'user' || m.role === 'assistant') addMessage(m.role, m.content);
  });
}

function emptyStateMarkup() {
  const text = 'Hello there';
  const letters = text.split('').map((char, i) =>
    `<span style="--i:${i}"><span class="empty-letter">${char === ' ' ? '&nbsp;' : char}</span></span>`
  ).join('');
  const bubbles = Array.from({ length: 7 }, () => '<span class="empty-bubble"></span>').join('');
  return `<div class="empty entering"><div class="empty-logo-wrap"><img class="empty-logo" src="assets/local-agent-robot.gif" alt="" aria-hidden="true"></div><div class="empty-text" aria-label="${text}">${letters}</div><div class="empty-subtitle">What can I help you with today?</div><div class="empty-bubbles" aria-hidden="true">${bubbles}</div></div>`;
}

async function refreshHistory() {
  const list = await window.agent.listChats();
  historyEl.innerHTML = '';
  list.forEach(c => {
    const row = document.createElement('div');
    row.className = 'history-item' + (c.id === currentChatId ? ' active' : '');
    const title = document.createElement('span');
    title.className = 'history-title';
    title.textContent = c.title;
    const del = document.createElement('button');
    del.className = 'history-del';
    del.textContent = '×';
    del.title = 'Delete chat';
    row.append(title, del);
    row.addEventListener('click', e => {
      if (e.target === del) return;
      loadChat(c.id);
    });
    del.addEventListener('click', async e => {
      e.stopPropagation();
      await window.agent.deleteChat(c.id);
      if (currentChatId === c.id) startNewChat();
      else refreshHistory();
    });
    historyEl.appendChild(row);
  });
}

async function loadChat(id) {
  const chat = await window.agent.getChat(id);
  if (!chat) return;
  setSecurityView(false);
  currentChatId = chat.id;
  history = chat.messages.slice();
  renderMessagesFromHistory(history);
  refreshHistory();
}

function startNewChat() {
  setSecurityView(false);
  currentChatId = null;
  history = [];
  messagesEl.innerHTML = emptyStateMarkup();
  refreshHistory();
}

async function persistChat() {
  if (!currentChatId) currentChatId = newId();
  const firstUser = history.find(m => m.role === 'user');
  await window.agent.saveChat({
    id: currentChatId,
    title: titleFrom(firstUser ? firstUser.content : 'New chat'),
    messages: history.filter(m => m.role === 'user' || m.role === 'assistant')
  });
  refreshHistory();
}

messagesEl.innerHTML = emptyStateMarkup();
refreshHistory();

async function clickSearchInPage() {
  if (!activeTab) return 'No website is open.';
  const view = activeTab.view;
  const currentUrl = view.getURL();
  if (/(^|\.)youtube\.com$/i.test(new URL(currentUrl).hostname)) {
    const queryScript = `(() => {
      function deepAll(root) {
        const out = [];
        const walk = n => {
          if (!n || !n.querySelectorAll) return;
          const elements = n.querySelectorAll('*');
          for (let i = 0; i < elements.length; i++) {
            out.push(elements[i]);
            if (elements[i].shadowRoot) walk(elements[i].shadowRoot);
          }
        };
        walk(root);
        return out;
      }
      const fields = deepAll(document).filter(n =>
        (n.tagName === 'INPUT' || n.tagName === 'TEXTAREA') && n.getClientRects().length > 0 &&
        ((n.getAttribute('aria-label') || '') + ' ' + (n.placeholder || '') + ' ' + (n.name || '') + ' ' + (n.id || '')).toLowerCase().includes('search')
      );
      const field = fields.find(n => n.value && n.value.trim()) || fields[0];
      return field && typeof field.value === 'string' ? field.value.trim() : '';
    })()`;
    const query = await view.executeJavaScript(queryScript);
    if (!query) return 'YouTube search field is empty; no search was submitted.';

    const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
    const loaded = new Promise(resolve => {
      let timer;
      const finish = result => {
        clearTimeout(timer);
        view.removeEventListener('did-stop-loading', onStop);
        view.removeEventListener('did-fail-load', onFail);
        resolve(result);
      };
      const onStop = () => finish(true);
      const onFail = event => { if (event.isMainFrame) finish(false); };
      view.addEventListener('did-stop-loading', onStop);
      view.addEventListener('did-fail-load', onFail);
      timer = setTimeout(() => finish(false), 15000);
      view.src = searchUrl;
    });
    const loadSucceeded = await loaded;
    const finalUrl = view.getURL();
    let finalPage;
    try { finalPage = new URL(finalUrl); } catch { return `Could not verify YouTube search results. Current page: ${finalUrl}`; }
    const finalQuery = finalPage.searchParams.get('search_query');
    if (!loadSucceeded || finalPage.pathname !== '/results' || finalQuery !== query) {
      return `YouTube search for "${query}" did not finish loading. Current page: ${finalUrl}`;
    }
    return `YouTube search results loaded for "${query}".`;
  }

  const script = `(async () => {
    function deepAll(root) {
      const out = [];
      const walk = n => {
        if (!n || !n.querySelectorAll) return;
        const elements = n.querySelectorAll('*');
        for (let i = 0; i < elements.length; i++) {
          out.push(elements[i]);
          if (elements[i].shadowRoot) walk(elements[i].shadowRoot);
        }
      };
      walk(root); return out;
    }
    const field = document.querySelector('input[name=search_query], input#search, input[type=search], textarea[name=q], input[name=q]') ||
      deepAll(document).find(n => (n.tagName === 'INPUT' || n.tagName === 'TEXTAREA') && n.getClientRects().length > 0 && ((n.getAttribute('aria-label') || '') + (n.placeholder || '')).toLowerCase().includes('search'));
    const query = field && field.value ? field.value.trim() : '';
    const scope = (field && (field.closest('form') || field.parentElement && field.parentElement.parentElement)) || document;
    const isSubmit = n => n.getClientRects().length > 0 && getComputedStyle(n).visibility !== 'hidden' && (n.tagName === 'BUTTON' || n.getAttribute('role') === 'button' || n.tagName === 'INPUT' && n.type === 'submit');
    let candidates = deepAll(scope).filter(isSubmit);
    let btn = candidates.find(n => ((n.getAttribute('aria-label') || '') + ' ' + (n.title || '') + ' ' + (n.innerText || '')).toLowerCase().includes('search'))
      || candidates.find(n => n.type === 'submit');
    if (!btn) {
      candidates = deepAll(document).filter(isSubmit);
      btn = candidates.find(n => ((n.getAttribute('aria-label') || '') + ' ' + (n.title || '') + ' ' + (n.innerText || '')).toLowerCase().includes('search'));
    }
    if (!btn) {
      if (field && field.form && field.form.requestSubmit) {
        field.form.requestSubmit();
        await new Promise(resolve => setTimeout(resolve, 800));
        return { query, url: location.href, submitted: true };
      }
      return { query, url: location.href, submitted: false, error: 'No search button or form found.' };
    }
    btn.click();
    await new Promise(resolve => setTimeout(resolve, 800));
    return { query, url: location.href, submitted: true };
  })()`;
  const outcome = await view.executeJavaScript(script);
  if (!outcome || !outcome.submitted) return outcome && outcome.error ? outcome.error : 'Search could not be submitted.';

  let pageUrl;
  try { pageUrl = new URL(outcome.url); } catch { return 'Search action did not return a valid page URL.'; }
  if (/(^|\.)youtube\.com$/i.test(pageUrl.hostname) && outcome.query) {
    const isResults = pageUrl.pathname === '/results' && pageUrl.searchParams.has('search_query');
    if (!isResults) {
      const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(outcome.query)}`;
      const stopped = new Promise(resolve => {
        const onStop = () => resolve(true);
        view.addEventListener('did-stop-loading', onStop, { once: true });
        setTimeout(() => {
          view.removeEventListener('did-stop-loading', onStop);
          resolve(false);
        }, 12000);
      });
      view.src = searchUrl;
      await stopped;
      return `Opened YouTube search results for "${outcome.query}".`;
    }
    if (view.isLoading()) {
      await new Promise(resolve => {
        const onStop = () => resolve();
        view.addEventListener('did-stop-loading', onStop, { once: true });
        setTimeout(() => {
          view.removeEventListener('did-stop-loading', onStop);
          resolve();
        }, 12000);
      });
    }
    return `Submitted YouTube search for "${outcome.query}".`;
  }
  return `Clicked the search button. Current page: ${outcome.url}`;
}

// ---- Let the agent read and interact with the live page ----
window.agent.onPageQuery(async ({ id, kind, text, target, click, key }) => {
  if (kind === 'hide_cursor') {
    hidePointer();
    window.agent.replyPage(id, 'Agent pointer hidden.');
    return;
  }
  if (!activeTab) {
    window.agent.replyPage(id, 'No website is open. Open one first with open_url.');
    return;
  }
  let result;
  try {
    if (kind === 'type_text') {
      result = await typeInPage(target, text);
    } else if (kind === 'press_key') {
      result = await pressKeyInPage(key);
    } else if (kind === 'move_cursor') {
      const found = await locateAndAct(target, click);
      if (found.error) {
        result = found.error;
      } else {
        const label = found.label.split(/\n/)[0].slice(0, 40);
        result = click ? 'Clicked ' + label + '.' : 'Pointing at ' + label + '.';
      }
    } else if (kind === 'click_search') {
      result = await clickSearchInPage();
    } else {
      const script = `(async () => {
    function deepAll(root) {
      const out = [];
      const walk = n => {
        if (!n || !n.querySelectorAll) return;
        const elements = n.querySelectorAll('*');
        for (let i = 0; i < elements.length; i++) {
          out.push(elements[i]);
          if (elements[i].shadowRoot) walk(elements[i].shadowRoot);
        }
      };
      walk(root);
      return out;
    }
    const kind = ${JSON.stringify(kind)};
    const __bs = String.fromCharCode(92);
    const __sp = new RegExp(__bs + 's+', 'g');
    const normText = s => (s || '').replace(/[\u2018\u2019\u02bc\u0060\u00b4]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(__sp, ' ').trim().toLowerCase();
    const want = normText(${JSON.stringify(text == null ? '' : String(text))});
    const ready = await (async () => {
      const deadline = Date.now() + 4000;
      while (document.readyState === 'loading' && Date.now() < deadline) await new Promise(r => setTimeout(r, 150));
      return true;
    })();
    const elements = deepAll(document);
    const bodyText = (document.body && document.body.innerText || '').replace(__sp, ' ').trim();
    const clickableItems = [];
    const seenItems = new Set();
    for (const n of elements) {
      if (!n.matches || !n.matches('a, button, [role=button], [role=link]') ||
          !n.getClientRects().length || getComputedStyle(n).visibility === 'hidden') continue;
      const label = (n.innerText || n.getAttribute('aria-label') || n.title || '').replace(__sp, ' ').trim();
      if (!label) continue;
      const href = n.href || '';
      const key = label + '\n' + href;
      if (seenItems.has(key)) continue;
      seenItems.add(key);
      clickableItems.push({ label: label.slice(0, 120), href });
      if (clickableItems.length === 30) break;
    }
    if (kind === 'find_on_page') {
      const body = normText(bodyText + ' ' + clickableItems.map(item => item.label).join(' '));
      const found = want && body.includes(want);
      return found ? 'Found "' + want + '" on the page.' : 'Did not find "' + want + '" on the page.';
    }
    const pageText = bodyText.slice(0, 1200);
    const fields = elements
      .filter(n => (n.tagName === 'INPUT' || n.tagName === 'TEXTAREA') && n.getClientRects().length > 0)
      .slice(0, 12)
      .map(n => {
        const label = (n.getAttribute('aria-label') || n.placeholder || n.name || n.id || n.type || 'field');
        return '- ' + label;
      });
    const links = clickableItems.map(item => '- ' + item.label + (item.href ? ' (' + item.href + ')' : ''));
    return 'Page text: ' + pageText + '\n\nInput fields:\n' + (fields.join('\n') || '(none)') +
      '\n\nClickable items:\n' + (links.join('\n') || '(none)');
  })()`;
      result = await activeTab.view.executeJavaScript(script);
    }
  } catch (err) {
    result = 'Could not interact with the page: ' + (err && err.message ? err.message : String(err));
  }
  window.agent.replyPage(id, String(result));
});

// ---- Click the page's search button (magnifier icon) ----
window.agent.onClickSearch(async () => {
  const result = await clickSearchInPage();
  window.agent.reportCursor(result);
});

// ---- Permission mode selector ----
(function () {
  const modeBtnEl = document.getElementById('modeBtn');
  const modeLabelEl = document.getElementById('modeLabel');
  const modeMenuEl = document.getElementById('modeMenu');
  const modeHelpToggleEl = document.getElementById('modeHelpToggle');
  const modeHelpEl = document.getElementById('modeHelp');
  const fullAccessDialog = document.getElementById('fullAccessDialog');
  const confirmFullAccessBtn = document.getElementById('confirmFullAccess');
  const cancelFullAccessBtn = document.getElementById('cancelFullAccess');
  const fullAccessErrorEl = document.getElementById('fullAccessError');
  const modeStatusEl = document.getElementById('modeStatus');
  const labels = { ask: 'Ask for approval', auto: 'Approve for me', full: 'Full access' };

  function show(mode) {
    if (!Object.prototype.hasOwnProperty.call(labels, mode)) throw new Error('Unknown permission mode: ' + mode);
    modeLabelEl.textContent = labels[mode];
    modeBtnEl.dataset.mode = mode;
    modeBtnEl.setAttribute('aria-label', 'Change permissions: ' + labels[mode]);
    modeBtnEl.title = 'Change permissions';
    modeMenuEl.querySelectorAll('button[data-mode]').forEach(option => {
      option.setAttribute('aria-checked', String(option.dataset.mode === mode));
    });
  }

  function reportFailure(action, error) {
    const detail = error && error.message ? error.message : String(error);
    const message = 'Could not ' + action + ': ' + detail;
    modeStatusEl.textContent = message;
    modeBtnEl.title = message;
    console.error(message, error);
    if (fullAccessDialog.open) {
      fullAccessErrorEl.textContent = message;
      fullAccessErrorEl.hidden = false;
    }
  }

  async function applyMode(mode, confirmedFullAccess) {
    try {
      const applied = await window.agent.setApprovalMode(mode, confirmedFullAccess);
      if (applied !== mode) throw new Error('The requested permission mode was not applied.');
      show(applied);
      modeStatusEl.textContent = '';
      fullAccessErrorEl.hidden = true;
      return true;
    } catch (error) {
      reportFailure('change permissions', error);
      return false;
    }
  }

  modeBtnEl.addEventListener('click', e => {
    e.stopPropagation();
    modeMenuEl.classList.toggle('hidden');
    modeBtnEl.setAttribute('aria-expanded', String(!modeMenuEl.classList.contains('hidden')));
  });

  document.addEventListener('click', () => {
    modeMenuEl.classList.add('hidden');
    modeBtnEl.setAttribute('aria-expanded', 'false');
  });
  modeMenuEl.addEventListener('click', e => e.stopPropagation());
  modeHelpToggleEl.addEventListener('click', () => {
    const expanded = modeHelpToggleEl.getAttribute('aria-expanded') === 'true';
    modeHelpToggleEl.setAttribute('aria-expanded', String(!expanded));
    modeHelpEl.hidden = expanded;
  });

  modeMenuEl.querySelectorAll('button[data-mode]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const mode = btn.dataset.mode;
      if (mode === 'full') {
        modeMenuEl.classList.add('hidden');
        modeBtnEl.setAttribute('aria-expanded', 'false');
        fullAccessErrorEl.hidden = true;
        fullAccessDialog.showModal();
        return;
      }
      if (await applyMode(mode, false)) {
        modeMenuEl.classList.add('hidden');
        modeBtnEl.setAttribute('aria-expanded', 'false');
      }
    });
  });

  confirmFullAccessBtn.addEventListener('click', async () => {
    confirmFullAccessBtn.disabled = true;
    const applied = await applyMode('full', true);
    confirmFullAccessBtn.disabled = false;
    if (applied) fullAccessDialog.close('confirm');
  });

  cancelFullAccessBtn.addEventListener('click', () => fullAccessDialog.close('cancel'));
  fullAccessDialog.addEventListener('click', event => {
    if (event.target === fullAccessDialog) fullAccessDialog.close('cancel');
  });
  fullAccessDialog.addEventListener('close', () => {
    fullAccessErrorEl.hidden = true;
    if (!modeBtnEl.disabled) modeBtnEl.focus();
  });

  modeBtnEl.disabled = true;
  window.agent.setApprovalMode('ask').then(applied => {
    if (applied !== 'ask') throw new Error('Approval mode did not initialize to Ask for approval.');
    show(applied);
    modeBtnEl.disabled = false;
  }).catch(error => {
    modeLabelEl.textContent = 'Permissions unavailable';
    modeBtnEl.setAttribute('aria-label', 'Permission status unavailable');
    reportFailure('initialize permission mode', error);
  });
})();

// ---- Model picker: choose which Ollama model answers (like ChatGPT's model selector) ----
(function () {
  const modelBtnEl = document.getElementById('modelBtn');
  const modelLabelEl = document.getElementById('modelLabel');
  const modelProviderEl = document.getElementById('modelProvider');
  const modelScopeEl = document.getElementById('modelScope');
  const modelMenuEl = document.getElementById('modelMenu');
  const llamaServerDialog = document.getElementById('llamaServerDialog');
  const llamaServerForm = document.getElementById('llamaServerForm');
  const llamaServerInput = document.getElementById('llamaServerInput');
  const llamaServerStatus = document.getElementById('llamaServerStatus');
  let current = modelLabelEl.textContent.trim();
  const llamaPrefix = 'llama::';
  const openAiPrefix = 'openai::';
  const openAiKeyDialog = document.getElementById('openAiKeyDialog');
  const openAiKeyForm = document.getElementById('openAiKeyForm');
  const openAiKeyInput = document.getElementById('openAiKeyInput');
  const openAiBaseUrlInput = document.getElementById('openAiBaseUrlInput');
  const openAiKeyStatus = document.getElementById('openAiKeyStatus');
  const reasoningEffortBtnEl = document.getElementById('reasoningEffortBtn');
  const reasoningEffortValueEl = document.getElementById('reasoningEffortValue');
  const reasoningEffortOptionsEl = document.getElementById('reasoningEffortOptions');
  const reasoningEffortNoteEl = document.getElementById('reasoningEffortNote');
  const reasoningEffortChoicesEl = document.getElementById('reasoningEffortChoices');
  const reasoningEffortValues = new Set(['default', 'low', 'medium', 'high']);
  let reasoningEffortMode = 'local';
  let selectedModelValue = '';

  try {
    const savedEffort = localStorage.getItem('local-agent-reasoning-effort');
    if (reasoningEffortValues.has(savedEffort)) selectedReasoningEffort = savedEffort;
  } catch (error) {
    console.warn('Could not read the saved reasoning preference:', error);
  }
  updateReasoningEffortControl('auto');

  function updateReasoningEffortControl(modelName) {
    const isOpenAiModel = typeof modelName === 'string' && modelName.startsWith(openAiPrefix);
    const model = isOpenAiModel
      ? modelName.slice(openAiPrefix.length)
      : '';
    reasoningEffortMode = !isOpenAiModel
      ? 'local'
      : /^(?:o[1-9](?:-|$)|gpt-[5-9](?:[.-]|$))/i.test(model)
        ? 'native'
        : 'unavailable';
    const canChangeEffort = reasoningEffortMode !== 'unavailable';
    const isApproximate = reasoningEffortMode === 'local';
    const displayValue = canChangeEffort
      ? selectedReasoningEffort[0].toUpperCase() + selectedReasoningEffort.slice(1)
      : 'Default';
    reasoningEffortValueEl.textContent = displayValue;
    reasoningEffortBtn.setAttribute('aria-label', 'Reasoning effort: ' + displayValue + (isApproximate ? ' (approximate for local model)' : ''));
    reasoningEffortBtn.title = isApproximate
      ? 'Approximate reasoning preset for local model: ' + (modelName || 'selected model')
      : reasoningEffortMode === 'native'
        ? 'Choose native reasoning effort for ' + model
        : 'Reasoning effort is unavailable for ' + (model || 'the selected OpenAI model') + '. Select a compatible OpenAI reasoning model.';
    reasoningEffortNoteEl.textContent = isApproximate
      ? 'Approximate for local models: adds guidance and a larger token budget, not native reasoning control.'
      : 'This OpenAI model does not support selectable reasoning effort.';
    reasoningEffortNoteEl.classList.toggle('hidden', reasoningEffortMode === 'native');
    reasoningEffortChoicesEl.classList.toggle('hidden', !canChangeEffort);
    reasoningEffortOptionsEl.classList.add('hidden');
    reasoningEffortBtnEl.setAttribute('aria-expanded', 'false');
    reasoningEffortChoicesEl.querySelectorAll('[data-reasoning-effort]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.reasoningEffort === selectedReasoningEffort));
    });
  }

  reasoningEffortBtnEl.addEventListener('click', event => {
    event.stopPropagation();
    const isOpening = reasoningEffortOptionsEl.classList.contains('hidden');
    reasoningEffortOptionsEl.classList.toggle('hidden', !isOpening);
    reasoningEffortBtnEl.setAttribute('aria-expanded', String(isOpening));
  });
  reasoningEffortChoicesEl.querySelectorAll('[data-reasoning-effort]').forEach(button => {
    button.addEventListener('click', event => {
      event.stopPropagation();
      const effort = button.dataset.reasoningEffort;
      if (reasoningEffortMode === 'unavailable' || !reasoningEffortValues.has(effort)) return;
      selectedReasoningEffort = effort;
      updateReasoningEffortControl(selectedModelValue);
      reasoningEffortOptionsEl.classList.add('hidden');
      reasoningEffortBtnEl.setAttribute('aria-expanded', 'false');
      try {
        localStorage.setItem('local-agent-reasoning-effort', effort);
      } catch (error) {
        console.warn('Could not save the reasoning preference:', error);
      }
    });
  });

  function show(name) {
    selectedModelValue = name;
    const isAuto = !name || name === 'auto';
    const isLlama = name && name.startsWith(llamaPrefix);
    const isOpenAi = name && name.startsWith(openAiPrefix);
    current = isAuto ? 'Auto'
      : isLlama ? name.slice(llamaPrefix.length)
        : isOpenAi ? name.slice(openAiPrefix.length)
          : (name || current);
    modelLabelEl.textContent = current;
    modelProviderEl.textContent = isAuto ? 'Auto' : isLlama ? 'llama.cpp' : isOpenAi ? 'OpenAI' : 'Ollama';
    modelScopeEl.textContent = isOpenAi ? 'Cloud' : 'Local';
    modelScopeEl.hidden = isAuto;
    modelBtnEl.title = current === 'Auto'
      ? 'Ollama is the main runtime; llama.cpp is tried if Ollama is offline'
      : current ? 'Choose AI model: ' + current : 'Choose AI model';
    updateReasoningEffortControl(name);
  }

  function addMenuHeading(text) {
    const heading = document.createElement('div');
    heading.className = 'model-menu-heading';
    heading.textContent = text;
    modelMenuEl.appendChild(heading);
  }

  function addModelButton(name, value, selected) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.model = value;
    if (selected) button.classList.add('active');
    const label = document.createElement('b');
    label.textContent = name;
    button.appendChild(label);
    if (selected) {
      const selectedLabel = document.createElement('span');
      selectedLabel.textContent = 'Selected';
      button.appendChild(selectedLabel);
    }
    button.addEventListener('click', async () => {
      const applied = await window.agent.setModel(value);
      show(applied);
      if (window.__setBrandModel) window.__setBrandModel(applied);
      modelMenuEl.classList.add('hidden');
      modelBtnEl.setAttribute('aria-expanded', 'false');
    });
    modelMenuEl.appendChild(button);
  }

  // Opens the ChatGPT/OpenAI key dialog and refreshes its current status.
  async function openOpenAiKeyDialog() {
    modelMenuEl.classList.add('hidden');
    modelBtnEl.setAttribute('aria-expanded', 'false');
    openAiKeyInput.value = '';
    try {
      const status = await window.agent.getOpenAiKeyStatus();
      openAiKeyStatus.textContent = status.hasKey
        ? `Key saved on this PC (${status.preview}). Paste a new key to replace it.`
        : 'No key saved yet. Paste your OpenAI key (starts with sk-) and press Save key.';
    } catch {
      openAiKeyStatus.textContent = 'No key saved yet. Paste your OpenAI key (starts with sk-) and press Save key.';
    }
    openAiKeyDialog.showModal();
    openAiKeyInput.focus();
  }

  // Renders the ChatGPT entry immediately so the API key is always reachable,
  // even while the (sometimes slow) local model list is still loading.
  function appendOpenAiControls(openAiKeyStatus, openAiModels, openAiError, selected) {
    addMenuHeading('ChatGPT · OpenAI');
    (openAiModels || []).forEach(name => {
      addModelButton(name, openAiPrefix + name, !!selected && selected === openAiPrefix + name);
    });
    if (!openAiKeyStatus || !openAiKeyStatus.hasKey) {
      const note = document.createElement('div');
      note.className = 'model-menu-hint';
      note.textContent = 'Add your OpenAI API key to use ChatGPT here.';
      modelMenuEl.appendChild(note);
    } else if (openAiError) {
      const note = document.createElement('div');
      note.className = 'model-menu-hint model-menu-error';
      note.textContent = openAiError;
      modelMenuEl.appendChild(note);
    }
    const openAiConfigure = document.createElement('button');
    openAiConfigure.type = 'button';
    openAiConfigure.className = 'model-menu-configure';
    openAiConfigure.textContent = openAiKeyStatus && openAiKeyStatus.hasKey
      ? `ChatGPT API key… (saved${openAiKeyStatus.source === 'env' ? ' via OPENAI_API_KEY' : ''}: ${openAiKeyStatus.preview})`
      : 'ChatGPT API key… (not set)';
    openAiConfigure.addEventListener('click', openOpenAiKeyDialog);
    modelMenuEl.appendChild(openAiConfigure);
  }

  async function buildMenu() {
    // Show the ChatGPT key control right away; local models fill in below once loaded.
    modelMenuEl.innerHTML = '';
    appendOpenAiControls(null, [], '', '');
    const loading = document.createElement('div');
    loading.className = 'model-menu-hint';
    loading.textContent = 'Loading local models…';
    modelMenuEl.appendChild(loading);

    const modelData = await window.agent.listModels();
    const { models, selected, error, llamaModels, llamaError, llamaServerUrl } = modelData;
    modelMenuEl.innerHTML = '';
    if (error) {
      const note = document.createElement('button');
      note.type = 'button';
      note.disabled = true;
      note.textContent = error;
      modelMenuEl.appendChild(note);
    }
    const routingHint = document.createElement('div');
    routingHint.className = 'model-menu-hint';
    routingHint.textContent = 'Auto uses ChatGPT when a key is saved, otherwise Ollama.';
    modelMenuEl.appendChild(routingHint);
    addModelButton('Auto', 'auto', selected === 'auto');
    addMenuHeading('Ollama · Main');
    models.forEach(name => {
      const isSelected = name === selected || name.split(':')[0] === selected || name === selected + ':latest';
      addModelButton(name, name, isSelected);
    });

    // ChatGPT is disabled in this build; the menu shows only local models.

    const configure = document.createElement('button');
    configure.type = 'button';
    configure.className = 'model-menu-configure';
    configure.textContent = 'Set llama.cpp server address…';
    configure.addEventListener('click', () => {
      llamaServerInput.value = llamaServerUrl || 'http://127.0.0.1:8080';
      llamaServerStatus.textContent = '';
      modelMenuEl.classList.add('hidden');
      modelBtnEl.setAttribute('aria-expanded', 'false');
      llamaServerDialog.showModal();
      llamaServerInput.focus();
      llamaServerInput.select();
    });
    modelMenuEl.appendChild(configure);
    show(selected);
  }

  llamaServerForm.addEventListener('submit', async event => {
    event.preventDefault();
    const saveButton = llamaServerForm.querySelector('[type="submit"]');
    saveButton.disabled = true;
    llamaServerStatus.textContent = 'Saving local server address…';
    try {
      await window.agent.setLlamaServerUrl(llamaServerInput.value);
      llamaServerDialog.close();
      await buildMenu();
      modelMenuEl.classList.remove('hidden');
      modelBtnEl.setAttribute('aria-expanded', 'true');
    } catch (error) {
      llamaServerStatus.textContent = `Could not save server address: ${error.message || String(error)}`;
    } finally {
      saveButton.disabled = false;
    }
  });
  document.getElementById('cancelLlamaServer').addEventListener('click', () => llamaServerDialog.close());

  // ---- OpenAI / ChatGPT API key: save locally, verify, or remove ----
  openAiKeyForm.addEventListener('submit', async event => {
    event.preventDefault();
    const saveButton = openAiKeyForm.querySelector('[type="submit"]');
    saveButton.disabled = true;
    openAiKeyStatus.textContent = 'Saving and checking the key…';
    try {
      await window.agent.setOpenAiBaseUrl(openAiBaseUrlInput.value || 'https://api.openai.com');
      if (openAiKeyInput.value.trim()) {
        await window.agent.setOpenAiKey(openAiKeyInput.value);
      }
      const result = await window.agent.verifyOpenAiKey();
      openAiKeyStatus.textContent = result && result.ok
        ? (result.message || 'Key saved and verified.')
        : `Saved, but not verified: ${result && result.message ? result.message : 'unknown error'}`;
      openAiKeyInput.value = '';
    } catch (error) {
      openAiKeyStatus.textContent = `Could not save the key: ${error.message || String(error)}`;
    } finally {
      saveButton.disabled = false;
    }
  });
  document.getElementById('clearOpenAiKey').addEventListener('click', async () => {
    try {
      const status = await window.agent.setOpenAiKey('');
      openAiKeyStatus.textContent = status && status.hasKey ? 'Removed the saved key.' : 'No key saved.';
    } catch (error) {
      openAiKeyStatus.textContent = `Could not remove the key: ${error.message || String(error)}`;
    }
  });
  document.getElementById('cancelOpenAiKey').addEventListener('click', () => openAiKeyDialog.close());

  modelBtnEl.addEventListener('click', async e => {
    e.stopPropagation();
    const willOpen = modelMenuEl.classList.contains('hidden');
    if (!willOpen) {
      modelMenuEl.classList.add('hidden');
      modelBtnEl.setAttribute('aria-expanded', 'false');
      return;
    }

    modelMenuEl.classList.remove('hidden');
    modelBtnEl.setAttribute('aria-expanded', 'true');
    try {
      await buildMenu();
    } catch (error) {
      modelMenuEl.innerHTML = '';
      const note = document.createElement('div');
      note.className = 'model-menu-hint model-menu-error';
      note.textContent = `Could not load models: ${error.message || String(error)}`;
      modelMenuEl.appendChild(note);
    }
  });

  document.addEventListener('click', () => {
    modelMenuEl.classList.add('hidden');
    modelBtnEl.setAttribute('aria-expanded', 'false');
  });
  modelMenuEl.addEventListener('click', e => e.stopPropagation());

  // Load the current selection once so the button shows the right model.
  window.agent.listModels().then(r => show(r.selected)).catch(error => {
    modelBtnEl.title = 'Could not load AI model: ' + (error && error.message ? error.message : String(error));
    console.error('Could not load selected AI model', error);
  });
})();

// ---- Chat history sidebar: slides out on hover of the home icon, hides when the mouse leaves ----
(function () {
  const sidebar = document.getElementById('chatSidebar');
  const railHome = document.getElementById('railHome');
  const titlebarSidebar = document.getElementById('titlebarSidebar');
  let hideTimer = null;
  let pinned = true;

  function show() {
    clearTimeout(hideTimer);
    sidebar.classList.add('open');
  }
  function hideSoon() {
    if (pinned) return;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      if (!pinned) sidebar.classList.remove('open');
    }, 250);
  }
  function togglePinned() {
    if (window.__hideBackgroundFocus) window.__hideBackgroundFocus();
    pinned = !pinned;
    titlebarSidebar.setAttribute('aria-pressed', String(pinned));
    if (pinned || railHome.matches(':hover') || sidebar.matches(':hover')) show();
    else sidebar.classList.remove('open');
  }

  railHome.addEventListener('mouseenter', show);
  railHome.addEventListener('mouseleave', hideSoon);
  railHome.addEventListener('click', () => {
    setSecurityView(false);
    togglePinned();
  });
  sidebar.addEventListener('mouseenter', show);
  sidebar.addEventListener('mouseleave', hideSoon);
  titlebarSidebar.addEventListener('click', togglePinned);
})();

// ---- Attach an image or document and send it with the next message ----
(function () {
  const attachBtn = document.getElementById('attachBtn');
  const imageInput = document.getElementById('imageInput');
  const attachmentMenu = document.getElementById('attachmentMenu');
  const attachFileAction = document.getElementById('attachFileAction');
  const imageUrlAction = document.getElementById('imageUrlAction');
  const promptsAction = document.getElementById('promptsAction');
  const mcpServersAction = document.getElementById('mcpServersAction');
  const imageUrlDialog = document.getElementById('imageUrlDialog');
  const imageUrlForm = document.getElementById('imageUrlForm');
  const imageUrlInput = document.getElementById('imageUrlInput');
  const imageUrlStatus = document.getElementById('imageUrlStatus');
  const promptsDialog = document.getElementById('promptsDialog');
  const promptsSearchForm = document.getElementById('promptsSearchForm');
  const promptsSearchInput = document.getElementById('promptsSearchInput');
  const promptsStatus = document.getElementById('promptsStatus');
  const promptsResults = document.getElementById('promptsResults');
  const mcpServersDialog = document.getElementById('mcpServersDialog');
  const mcpServerList = document.getElementById('mcpServerList');
  const mcpServerForm = document.getElementById('mcpServerForm');
  const mcpServersStatus = document.getElementById('mcpServersStatus');
  const promptsChatMcpForm = document.getElementById('promptsChatMcpForm');
  const promptsChatMcpKey = document.getElementById('promptsChatMcpKey');
  const promptsChatMcpStatus = document.getElementById('promptsChatMcpStatus');
  const clearPromptsChatMcpKey = document.getElementById('clearPromptsChatMcpKey');
  const chip = document.getElementById('imageChip');
  const dropZone = document.querySelector('.chat-pane');
  const composerWrap = document.querySelector('.composer-wrap');
  let pendingAttachment = null;
  let loading = false;
  let promptSearchVersion = 0;
  let mcpRefreshVersion = 0;
  let mcpBusy = false;
  let promptsChatBusy = false;

  function closeAttachmentMenu() {
    attachmentMenu.classList.add('hidden');
    attachBtn.setAttribute('aria-expanded', 'false');
    document.getElementById('reasoningEffortOptions').classList.add('hidden');
    document.getElementById('reasoningEffortBtn').setAttribute('aria-expanded', 'false');
  }

  attachBtn.addEventListener('click', event => {
    event.stopPropagation();
    const opening = attachmentMenu.classList.contains('hidden');
    if (opening) {
      attachmentMenu.classList.remove('hidden');
      attachBtn.setAttribute('aria-expanded', 'true');
    } else {
      closeAttachmentMenu();
    }
  });
  attachFileAction.addEventListener('click', () => {
    closeAttachmentMenu();
    imageInput.click();
  });
  imageUrlAction.addEventListener('click', () => {
    closeAttachmentMenu();
    imageUrlStatus.textContent = '';
    imageUrlInput.value = '';
    imageUrlDialog.showModal();
    imageUrlInput.focus();
  });
  promptsAction.addEventListener('click', () => {
    closeAttachmentMenu();
    promptsDialog.showModal();
    promptsSearchInput.focus();
  });
  mcpServersAction.addEventListener('click', () => {
    closeAttachmentMenu();
    mcpServersStatus.textContent = '';
    mcpServersDialog.showModal();
    refreshMcpServers();
  });
  document.addEventListener('click', event => {
    if (!attachmentMenu.contains(event.target) && !attachBtn.contains(event.target)) closeAttachmentMenu();
  });

  imageUrlForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (loading) return;
    const button = imageUrlForm.querySelector('[type="submit"]');
    button.disabled = true;
    loading = true;
    imageUrlStatus.textContent = 'Fetching and checking the image…';
    try {
      const attachment = await window.agent.fetchImageFromUrl(imageUrlInput.value);
      if (!attachment || typeof attachment.image !== 'string' || !attachment.image) {
        throw new Error('The image could not be read.');
      }
      pendingAttachment = {
        name: attachment.name,
        image: attachment.image,
        mimeType: attachment.mimeType,
        text: ''
      };
      showChip(pendingAttachment);
      imageUrlDialog.close();
    } catch (error) {
      imageUrlStatus.textContent = `Could not add image: ${error.message || String(error)}`;
    } finally {
      loading = false;
      button.disabled = false;
    }
  });
  document.getElementById('cancelImageUrl').addEventListener('click', () => imageUrlDialog.close());

  promptsSearchForm.addEventListener('submit', async event => {
    event.preventDefault();
    const query = promptsSearchInput.value.trim();
    const version = ++promptSearchVersion;
    promptsResults.replaceChildren();
    if (query.length < 2) {
      promptsStatus.textContent = 'Enter at least two characters to search.';
      return;
    }
    promptsStatus.textContent = 'Searching the offline library…';
    try {
      const prompts = await window.agent.searchPrompts(query);
      if (version !== promptSearchVersion) return;
      if (!prompts.length) {
        promptsStatus.textContent = 'No matching prompts found. Try a broader keyword.';
        return;
      }
      promptsStatus.textContent = `${prompts.length} matching prompt${prompts.length === 1 ? '' : 's'}. Select one to add it to your message.`;
      prompts.forEach(prompt => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'prompt-result';
        const title = document.createElement('strong');
        title.textContent = prompt.act;
        const type = document.createElement('span');
        type.className = 'prompt-result-type';
        type.textContent = prompt.type || 'TEXT';
        const preview = document.createElement('span');
        preview.className = 'prompt-result-preview';
        preview.textContent = prompt.prompt;
        button.append(title, type, preview);
        button.addEventListener('click', () => {
          const existing = input.value.trim();
          input.value = existing ? `${existing}\n\n${prompt.prompt}` : prompt.prompt;
          input.dispatchEvent(new Event('input', { bubbles: true }));
          promptsDialog.close();
          input.focus();
          input.setSelectionRange(input.value.length, input.value.length);
        });
        promptsResults.appendChild(button);
      });
    } catch (error) {
      if (version !== promptSearchVersion) return;
      promptsStatus.textContent = `Could not search the offline prompt library: ${error.message || String(error)}`;
    }
  });
  document.getElementById('closePrompts').addEventListener('click', () => promptsDialog.close());

  function makeMcpButton(label, handler) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', handler);
    return button;
  }

  async function refreshMcpServers() {
    const version = ++mcpRefreshVersion;
    try {
      const servers = await window.agent.listMcpServers();
      if (version !== mcpRefreshVersion) return;
      mcpServerList.replaceChildren();
      const promptsChatServer = servers.find(server => server.provider === 'prompts.chat');
      clearPromptsChatMcpKey.disabled = !promptsChatServer || !promptsChatServer.hasApiKey || promptsChatBusy;
      if (!servers.length) {
        const empty = document.createElement('p');
        empty.className = 'dialog-note';
        empty.textContent = 'No MCP servers configured yet.';
        mcpServerList.appendChild(empty);
        return;
      }
      for (const server of servers) {
        const card = document.createElement('div');
        card.className = 'mcp-server-card';
        const heading = document.createElement('div');
        heading.className = 'mcp-server-heading';
        const name = document.createElement('strong');
        name.textContent = server.name;
        const state = document.createElement('span');
        state.className = 'mcp-server-state';
        state.textContent = server.state === 'connected'
          ? `Connected - ${server.toolCount} tool${server.toolCount === 1 ? '' : 's'}`
          : server.state === 'connecting' ? 'Connecting...' : server.state === 'error' ? 'Connection failed' : 'Disconnected';
        heading.append(name, state);
        const command = document.createElement('div');
        command.className = 'mcp-server-command';
        command.textContent = server.transport === 'http'
          ? `${server.url} - remote HTTP${server.hasApiKey ? ' - API key stored securely' : ''}`
          : `${server.command} - ${server.argumentCount} argument${server.argumentCount === 1 ? '' : 's'}${server.cwd ? ` - ${server.cwd}` : ''}`;
        card.append(heading, command);
        if (server.error) {
          const error = document.createElement('div');
          error.className = 'mcp-server-error';
          error.textContent = server.error;
          card.appendChild(error);
        }
        const actions = document.createElement('div');
        actions.className = 'mcp-server-actions';
        const connectButton = makeMcpButton(server.state === 'connected' ? 'Disconnect' : 'Connect', async () => {
          connectButton.disabled = true;
          mcpServersStatus.textContent = server.state === 'connected' ? 'Disconnecting...' : `Starting ${server.name}...`;
          try {
            if (server.state === 'connected') await window.agent.disconnectMcpServer(server.id);
            else await window.agent.connectMcpServer(server.id);
            mcpServersStatus.textContent = server.state === 'connected' ? 'Server disconnected.' : 'Server connected.';
          } catch (error) {
            mcpServersStatus.textContent = `Could not ${server.state === 'connected' ? 'disconnect' : 'connect'} ${server.name}: ${error.message || String(error)}`;
          } finally {
            connectButton.disabled = false;
            refreshMcpServers();
          }
        });
        connectButton.disabled = server.state === 'connecting' || mcpBusy || promptsChatBusy;
        const removeButton = makeMcpButton('Remove', async () => {
          if (!window.confirm(`Remove the "${server.name}" MCP server configuration?`)) return;
          removeButton.disabled = true;
          try {
            await window.agent.removeMcpServer(server.id);
            mcpServersStatus.textContent = `Removed ${server.name}.`;
          } catch (error) {
            mcpServersStatus.textContent = `Could not remove ${server.name}: ${error.message || String(error)}`;
          } finally {
            removeButton.disabled = false;
            refreshMcpServers();
          }
        });
        removeButton.disabled = mcpBusy || promptsChatBusy || server.state === 'connecting';
        actions.append(connectButton, removeButton);
        card.appendChild(actions);
        mcpServerList.appendChild(card);
      }
    } catch (error) {
      if (version !== mcpRefreshVersion) return;
      mcpServerList.replaceChildren();
      mcpServersStatus.textContent = `Could not load MCP servers: ${error.message || String(error)}`;
    }
  }

  mcpServerForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (mcpBusy) return;
    const submit = mcpServerForm.querySelector('[type="submit"]');
    mcpBusy = true;
    submit.disabled = true;
    mcpServersStatus.textContent = 'Saving server configuration...';
    const args = document.getElementById('mcpServerArgs').value
      .split(/\r?\n/)
      .map(argument => argument.trim())
      .filter(Boolean);
    try {
      await window.agent.addMcpServer({
        name: document.getElementById('mcpServerName').value,
        command: document.getElementById('mcpServerCommand').value,
        args,
        cwd: document.getElementById('mcpServerCwd').value
      });
      mcpServerForm.reset();
      mcpServersStatus.textContent = 'Server configuration saved. Connect when you are ready.';
      await refreshMcpServers();
    } catch (error) {
      mcpServersStatus.textContent = `Could not add server: ${error.message || String(error)}`;
    } finally {
      mcpBusy = false;
      submit.disabled = false;
      refreshMcpServers();
    }
  });
  promptsChatMcpForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (promptsChatBusy) return;
    const submit = promptsChatMcpForm.querySelector('[type="submit"]');
    promptsChatBusy = true;
    submit.disabled = true;
    clearPromptsChatMcpKey.disabled = true;
    promptsChatMcpStatus.textContent = 'Saving the optional key securely and connecting...';
    try {
      const servers = await window.agent.configurePromptsChatMcp(promptsChatMcpKey.value);
      promptsChatMcpKey.value = '';
      const server = servers.find(item => item.provider === 'prompts.chat');
      if (!server) throw new Error('The prompts.chat server configuration was not returned.');
      await window.agent.connectMcpServer(server.id);
      promptsChatMcpStatus.textContent = 'Connected to prompts.chat. Its tools are available in chat.';
    } catch (error) {
      promptsChatMcpStatus.textContent = `Could not connect to prompts.chat: ${error.message || String(error)}`;
    } finally {
      promptsChatBusy = false;
      submit.disabled = false;
      refreshMcpServers();
    }
  });
  clearPromptsChatMcpKey.addEventListener('click', async () => {
    if (promptsChatBusy) return;
    let server;
    try {
      const servers = await window.agent.listMcpServers();
      server = servers.find(item => item.provider === 'prompts.chat');
    } catch (error) {
      promptsChatMcpStatus.textContent = `Could not load MCP servers: ${error.message || String(error)}`;
      return;
    }
    if (!server || !server.hasApiKey) {
      promptsChatMcpStatus.textContent = 'There is no saved prompts.chat API key to remove.';
      return;
    }
    if (!window.confirm('Remove the saved prompts.chat API key? The server will disconnect.')) return;
    promptsChatBusy = true;
    clearPromptsChatMcpKey.disabled = true;
    promptsChatMcpStatus.textContent = 'Removing the saved key...';
    try {
      await window.agent.clearPromptsChatMcpKey(server.id);
      promptsChatMcpStatus.textContent = 'Saved prompts.chat API key removed.';
    } catch (error) {
      promptsChatMcpStatus.textContent = `Could not remove the saved key: ${error.message || String(error)}`;
    } finally {
      promptsChatBusy = false;
      refreshMcpServers();
    }
  });
  document.getElementById('closeMcpServers').addEventListener('click', () => mcpServersDialog.close());
  window.agent.onMcpServersChanged(() => {
    if (mcpServersDialog.open) refreshMcpServers();
  });

  function clearChip() {
    pendingAttachment = null;
    chip.classList.add('hidden');
    chip.replaceChildren();
    imageInput.value = '';
  }

  function showChip(attachment, message) {
    chip.replaceChildren();
    chip.classList.remove('image-chip-error');
    if (message) {
      chip.classList.add('image-chip-error');
      const error = document.createElement('span');
      error.className = 'attachment-error';
      error.textContent = message;
      chip.appendChild(error);
    } else {
      const extension = attachment.name.split('.').pop().toLowerCase();
      const isImage = Boolean(attachment.image);
      const thumb = document.createElement('div');
      thumb.className = 'attachment-thumb';

      if (isImage) {
        const image = document.createElement('img');
        image.src = 'data:' + (attachment.mimeType || 'image/png') + ';base64,' + attachment.image;
        image.alt = '';
        thumb.appendChild(image);
      } else {
        if (attachment.previewPage) {
          const page = attachment.previewPage.cloneNode(true);
          page.classList.add('attachment-docx-thumb-page');
          const pageWidth = attachment.previewPage.getBoundingClientRect().width || 816;
          const pageHeight = attachment.previewPage.getBoundingClientRect().height || 1056;
          const scale = Math.min(96 / pageWidth, 104 / pageHeight);
          page.style.transform = 'scale(' + scale + ')';
          page.style.width = pageWidth + 'px';
          page.style.height = pageHeight + 'px';
          thumb.appendChild(page);
        } else {
          const page = document.createElement('div');
          page.className = 'attachment-page-preview';
          page.textContent = attachment.text.slice(0, 900);
          thumb.appendChild(page);
        }
      }

      const badge = document.createElement('span');
      badge.className = 'attachment-type';
      badge.textContent = isImage ? 'IMAGE' : extension.toUpperCase();
      thumb.appendChild(badge);

      const info = document.createElement('div');
      info.className = 'attachment-info';
      const name = document.createElement('span');
      name.className = 'attachment-name';
      name.textContent = attachment.name;
      name.title = attachment.name;
      const kind = document.createElement('span');
      kind.className = 'attachment-kind';
      kind.textContent = isImage ? 'Image attached' : (extension === 'pdf' ? 'PDF text extracted' : 'Word document');
      info.append(name, kind);
      chip.append(thumb, info);
    }

    const x = document.createElement('button');
    x.textContent = '×';
    x.className = 'attachment-remove';
    x.title = 'Remove attachment';
    x.setAttribute('aria-label', 'Remove attachment');
    x.addEventListener('click', clearChip);
    chip.appendChild(x);
    chip.classList.remove('hidden');
  }

  async function processFile(file) {
    if (!file || loading) return;
    const isDocument = /\.(docx|pdf)$/i.test(file.name);
    const isImage = !isDocument && (
      file.type.startsWith('image/') ||
      /\.(png|jpe?g|gif|bmp|webp)$/i.test(file.name)
    );
    const maxBytes = isImage ? 6 * 1024 * 1024 : 20 * 1024 * 1024;
    if ((!isImage && !isDocument) || file.size > maxBytes) {
      clearChip();
      showChip(null, 'Unsupported file or too large (maximum 6 MB for images, 20 MB for documents).');
      return;
    }

    loading = true;
    showChip(null, 'Reading ' + file.name + '…');
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Could not read the selected file.'));
        reader.readAsDataURL(file);
      });
      const encodedData = dataUrl.split(',')[1];
      if (isImage) {
        const mimeTypeByExtension = {
          png: 'image/png',
          jpg: 'image/jpeg',
          jpeg: 'image/jpeg',
          gif: 'image/gif',
          bmp: 'image/bmp',
          webp: 'image/webp'
        };
        const extension = file.name.split('.').pop().toLowerCase();
        pendingAttachment = {
          name: file.name,
          image: encodedData,
          mimeType: file.type.startsWith('image/') ? file.type : mimeTypeByExtension[extension],
          text: ''
        };
      } else {
        const extracted = await window.agent.readAttachment(file.name, encodedData);
        pendingAttachment = {
          name: extracted.name,
          image: null,
          text: extracted.text,
          docxData: /\.docx$/i.test(file.name) ? encodedData : null,
          pdfData: extracted.pdfData,
          editableHtml: extracted.editableHtml,
          editCopyError: extracted.editCopyError,
          previewError: extracted.previewError
        };
        await openAttachmentPreview(pendingAttachment);
      }
      showChip(pendingAttachment);
    } catch (error) {
      clearChip();
      showChip(null, 'Could not attach file: ' + (error.message || String(error)));
    } finally {
      loading = false;
    }
  }

  imageInput.addEventListener('change', () => {
    processFile(imageInput.files && imageInput.files[0]);
  });

  function hasFiles(event) {
    return Array.from(event.dataTransfer && event.dataTransfer.types || []).includes('Files');
  }

  dropZone.addEventListener('dragover', event => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    composerWrap.classList.add('attachment-drag-over');
  });
  dropZone.addEventListener('dragleave', event => {
    if (!dropZone.contains(event.relatedTarget)) composerWrap.classList.remove('attachment-drag-over');
  });
  dropZone.addEventListener('drop', event => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    composerWrap.classList.remove('attachment-drag-over');
    const files = Array.from(event.dataTransfer.files || []);
    if (files.length > 1) {
      clearChip();
      showChip(null, 'Attach one file at a time.');
      return;
    }
    processFile(files[0]);
  });

  window.__peekAttachment = () => pendingAttachment;
  window.__attachmentBusy = () => loading;
  window.__takeAttachment = () => {
    const attachment = pendingAttachment;
    pendingAttachment = null;
    chip.classList.add('hidden');
    chip.innerHTML = '';
    imageInput.value = '';
    return attachment;
  };
})();

// ---- Drag to resize the live web panel (snaps closed when dragged narrow) ----
(function () {
  const splitter = document.getElementById('splitter');
  const pane = document.getElementById('webPane');
  const appEl = document.querySelector('.app');
  const MIN_OPEN = 140;     // below this width the panel snaps closed
  const MAX_FRAC = 0.85;    // never wider than 85% of the window

  function setCollapsed(on) {
    pane.classList.toggle('collapsed', on);
    
  }

  let dragging = false;

  splitter.addEventListener('mousedown', e => {
    dragging = true;
    splitter.classList.add('dragging');
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';
    e.preventDefault();
  });

  window.addEventListener('mousemove', e => {
    if (!dragging) return;
    const total = appEl.getBoundingClientRect().width;
    const width = total - e.clientX;        // distance from the right edge to the mouse
    if (width < MIN_OPEN) {
      setCollapsed(true);
      return;
    }
    setCollapsed(false);
    const clamped = Math.min(width, total * MAX_FRAC);
    pane.style.setProperty('--web-width', clamped + 'px');
  });

  window.addEventListener('mouseup', () => {
    if (!dragging) return;
    dragging = false;
    splitter.classList.remove('dragging');
    document.body.style.userSelect = '';
    document.body.style.cursor = '';
  });
})();

// 60-second idle mode: reveal the backdrop and tuck the composer away.
(function () {
  const app = document.querySelector('.app');
  const ambientFrame = document.getElementById('ambientFrame');
  const railHome = document.getElementById('railHome');
  const slashMenu = document.getElementById('slashMenu');
  const seeBackgroundCommand = document.getElementById('seeBackgroundCommand');
  let idleTimer = null;
  let backgroundFocus = false;
  let wakeClickPending = false;

  function sendBackgroundMode(idle) {
    ambientFrame.contentWindow.postMessage({ type: 'local-agent-idle', idle }, '*');
  }

  ambientFrame.addEventListener('load', () => {
    sendBackgroundMode(document.body.classList.contains('idle') || backgroundFocus);
  });
  window.addEventListener('app-idle-change', event => sendBackgroundMode(event.detail.idle));

  function enterIdle() {
    if (app.classList.contains('idle')) return;
    app.classList.add('idle');
    document.body.classList.add('idle');
    window.dispatchEvent(new CustomEvent('app-idle-change', { detail: { idle: true } }));
  }

  function leaveIdle() {
    if (!app.classList.contains('idle')) return;
    app.classList.remove('idle');
    document.body.classList.remove('idle');
    window.dispatchEvent(new CustomEvent('app-idle-change', { detail: { idle: false } }));
  }

  function showBackgroundFocus() {
    backgroundFocus = true;
    clearTimeout(idleTimer);
    input.value = '';
    input.blur();
    slashMenu.classList.add('hidden');
    leaveIdle();
    app.classList.add('background-focus');
    document.body.classList.add('background-focus');
    ambientFrame.tabIndex = 0;
    ambientFrame.setAttribute('aria-hidden', 'false');
    window.dispatchEvent(new CustomEvent('app-idle-change', { detail: { idle: true } }));
  }

  function hideBackgroundFocus() {
    if (!backgroundFocus) return;
    backgroundFocus = false;
    app.classList.remove('background-focus');
    document.body.classList.remove('background-focus');
    ambientFrame.tabIndex = -1;
    ambientFrame.setAttribute('aria-hidden', 'true');
    window.dispatchEvent(new CustomEvent('app-idle-change', { detail: { idle: false } }));
    resetIdle();
  }

  window.addEventListener('mousedown', () => {
    wakeClickPending = app.classList.contains('idle') && !backgroundFocus;
    if (!wakeClickPending) return;
    leaveIdle();
    resetIdle();
  }, true);
  window.addEventListener('click', event => {
    if (!wakeClickPending) return;
    wakeClickPending = false;
    const target = document.elementFromPoint(event.clientX, event.clientY);
    const control = target && target.closest(
      'button, a, input, textarea, select, [role="button"], [role="menuitem"], [contenteditable="true"]'
    );
    if (!control) return;

    event.preventDefault();
    event.stopImmediatePropagation();
    control.click();
  }, true);

  window.__showBackgroundFocus = showBackgroundFocus;
  seeBackgroundCommand.addEventListener('click', showBackgroundFocus);
  input.addEventListener('input', () => {
    slashMenu.classList.toggle('hidden', !input.value.trimStart().startsWith('/'));
  });
  input.addEventListener('keydown', event => {
    if (event.key === 'Escape') slashMenu.classList.add('hidden');
  });
  railHome.addEventListener('mouseenter', hideBackgroundFocus);

  function resetIdle() {
    if (backgroundFocus) return;
    leaveIdle();
    clearTimeout(idleTimer);
    idleTimer = setTimeout(enterIdle, 60 * 1000);
  }

  ['mousemove', 'mousedown', 'keydown', 'touchstart', 'wheel'].forEach(type => {
    window.addEventListener(type, resetIdle, { passive: true });
  });
  resetIdle();
})();

// ---- Sidebar title: show the active AI model name with a short fade ----
(function () {
  const brandEl = document.getElementById('brandName');
  if (!brandEl) return;
  let lastName = '';
  function prettyModelName(value) {
    if (!value || value === 'auto') return 'Auto';
    let name = String(value);
    if (name.startsWith('openai::')) name = name.slice('openai::'.length);
    if (name.startsWith('llama::')) name = name.slice('llama::'.length);
    name = name.replace(/^hf\.co\//, '').replace(/^.*\//, '').replace(/:latest$/, '');
    return name;
  }
  function setBrandName(text) {
    if (text === lastName) return;
    lastName = text;
    brandEl.textContent = text;
    brandEl.classList.remove('brand-swap');
    void brandEl.offsetWidth;
    brandEl.classList.add('brand-swap');
  }
  window.__setBrandModel = value => setBrandName(prettyModelName(value));
  window.agent.listModels().then(r => setBrandName(prettyModelName(r.selected))).catch(() => {});
})();