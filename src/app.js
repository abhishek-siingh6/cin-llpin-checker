import { validateBulk } from './core/validator.js';

const PAGE_SIZE = 100;

const SAMPLE_LIST = [
  'L17110MH1973PLC019786',
  'U62013MH2023PTC411571',
  'U62011UW2026PTC123456',
  'L62013MH2023PTC411571',
  'AAA-1234',
  '  l17110mh1973plc019786  ',
  'aaa1234',
  'U12345OR2005PTC000123',
  'F06994',
  'X17110MH1973PLC019786',
  'L17110XX1973PLC019786',
  'U62013MH2099PTC411571',
  'L17110MH1973PLC01978',
].join('\n');

const ANATOMY_DETAILS = {
  listing: '<strong>Position 1 · Listing Flag:</strong> <code>L</code> = Listed on an Indian stock exchange (<code>U</code> = Unlisted)',
  nic: '<strong>Positions 2–6 · NIC Industry Code:</strong> <code>17110</code> = 5-digit National Industrial Classification code',
  state: '<strong>Positions 7–8 · State / ROC Code:</strong> <code>MH</code> = Maharashtra ROC (supports 2026 ROCs like <code>UW</code>, <code>DC</code>, <code>MR</code>)',
  year: '<strong>Positions 9–12 · Incorporation Year:</strong> <code>1973</code> = Calendar year of registration (1857–current)',
  type: '<strong>Positions 13–15 · Company Type:</strong> <code>PLC</code> = Public Limited Company (<code>PTC</code>, <code>OPC</code>, <code>NPL</code>, etc.)',
  reg: '<strong>Positions 16–21 · Registration No.:</strong> <code>019786</code> = 6-digit sequential ROC registration number',
};

const state = {
  results: [],
  summary: null,
  filter: 'all',
  search: '',
  page: 1,
  expandedLines: new Set(),
};

const els = {
  input: document.getElementById('bulk-input'),
  scanLine: document.getElementById('scan-line'),
  blankNote: document.getElementById('blank-note'),
  btnTheme: document.getElementById('btn-theme'),
  themeIcon: document.getElementById('theme-icon'),
  btnSample: document.getElementById('btn-sample'),
  btnClear: document.getElementById('btn-clear'),
  btnCopySummary: document.getElementById('btn-copy-summary'),
  btnExportCsv: document.getElementById('btn-export-csv'),
  btnExportJson: document.getElementById('btn-export-json'),
  statTotal: document.getElementById('stat-total'),
  statValid: document.getElementById('stat-valid'),
  statInvalid: document.getElementById('stat-invalid'),
  statCompanies: document.getElementById('stat-companies'),
  statLlps: document.getElementById('stat-llps'),
  statDuplicates: document.getElementById('stat-duplicates'),
  ratioValid: document.getElementById('ratio-valid'),
  ratioWarn: document.getElementById('ratio-warn'),
  ratioInvalid: document.getElementById('ratio-invalid'),
  tabs: document.querySelectorAll('.tab'),
  tabIndicator: document.getElementById('tab-indicator'),
  searchInput: document.getElementById('search-input'),
  emptyState: document.getElementById('empty-state'),
  anatomySegs: document.querySelectorAll('#anatomy-code .seg'),
  anatomyDetail: document.getElementById('anatomy-detail'),
  tableWrapper: document.getElementById('table-wrapper'),
  resultsBody: document.getElementById('results-body'),
  mobileCards: document.getElementById('mobile-cards'),
  paginationBar: document.getElementById('pagination-bar'),
  pageInfo: document.getElementById('page-info'),
  btnPrev: document.getElementById('btn-prev'),
  btnNext: document.getElementById('btn-next'),
  toast: document.getElementById('toast'),
};

// Theme initialization
function initTheme() {
  const saved = localStorage.getItem('filesure-theme');
  const prefersLight = window.matchMedia?.('(prefers-color-scheme: light)').matches;
  const theme = saved || (prefersLight ? 'light' : 'dark');
  applyTheme(theme);
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  els.themeIcon.textContent = theme === 'dark' ? '☀' : '☾';
  localStorage.setItem('filesure-theme', theme);
}

els.btnTheme.addEventListener('click', () => {
  const current = document.documentElement.getAttribute('data-theme');
  applyTheme(current === 'dark' ? 'light' : 'dark');
  requestAnimationFrame(updateTabIndicator);
});

// Cursor spotlight on cards
document.addEventListener('pointermove', (e) => {
  const card = e.target.closest?.('.spotlight-card');
  if (!card) return;
  const rect = card.getBoundingClientRect();
  card.style.setProperty('--mx', `${e.clientX - rect.left}px`);
  card.style.setProperty('--my', `${e.clientY - rect.top}px`);
});

// Sliding tab indicator
function updateTabIndicator() {
  const activeTab = document.querySelector('.tab.active');
  if (!activeTab || !els.tabIndicator) return;
  els.tabIndicator.style.width = `${activeTab.offsetWidth}px`;
  els.tabIndicator.style.transform = `translateX(${activeTab.offsetLeft}px)`;
}

function setFilter(filterName) {
  state.filter = filterName;
  state.page = 1;
  els.tabs.forEach((t) => {
    const isActive = t.dataset.filter === filterName;
    t.classList.toggle('active', isActive);
    t.setAttribute('aria-selected', String(isActive));
  });
  updateTabIndicator();
  renderAll();
}

// Animated KPI count-up
function animateCount(el, target) {
  const start = Number(el.textContent) || 0;
  if (start === target) return;
  const duration = 220;
  const startTime = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - startTime) / duration);
    el.textContent = Math.round(start + (target - start) * p);
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function triggerScanShimmer() {
  els.scanLine.classList.remove('scanning');
  void els.scanLine.offsetWidth;
  els.scanLine.classList.add('scanning');
}

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => els.toast.classList.remove('show'), 2200);
}

function runValidation() {
  const { results, summary } = validateBulk(els.input.value);
  state.results = results;
  state.summary = summary;
  state.page = 1;
  state.expandedLines.clear();
  if (summary.totalNonBlank > 20) triggerScanShimmer();
  renderAll();
}

function getFilteredResults() {
  const q = state.search.trim().toLowerCase();
  return state.results.filter((r) => {
    if (state.filter === 'valid' && r.status !== 'Valid') return false;
    if (state.filter === 'invalid' && r.status !== 'Invalid') return false;
    if (state.filter === 'company' && r.entityType !== 'Company') return false;
    if (state.filter === 'llp' && r.entityType !== 'LLP') return false;

    if (!q) return true;
    const haystack = [
      r.raw,
      r.normalized,
      r.status,
      r.entityType,
      r.stateCode,
      r.stateName,
      r.companyTypeCode,
      r.companyTypeName,
      ...r.errors,
      ...r.warnings,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

function buildSegmentBreakdown(r) {
  const errText = r.errors.join(' ');
  if (r.entityType === 'LLP' && r.normalized.length === 8) {
    const segs = [
      { val: r.normalized.slice(0, 3), lbl: 'Prefix (1–3)', err: errText.includes('Positions 1-3') },
      { val: r.normalized[3], lbl: 'Hyphen (4)', err: errText.includes('Position 4') },
      { val: r.normalized.slice(4, 8), lbl: 'Digits (5–8)', err: errText.includes('Positions 5-8') },
    ];
    return `<div class="seg-breakdown">${segs
      .map(
        (s) =>
          `<div class="seg-box ${s.err ? 'seg-error' : ''}"><span class="seg-box-val">${escapeHtml(
            s.val
          )}</span><span class="seg-box-lbl">${s.lbl}</span></div>`
      )
      .join('')}</div>`;
  }

  if (r.entityType === 'Company' && r.normalized.length === 21) {
    const segs = [
      { val: r.normalized[0], lbl: 'Listing (1)', err: errText.includes('Position 1') },
      { val: r.normalized.slice(1, 6), lbl: 'NIC (2–6)', err: errText.includes('Positions 2-6') },
      { val: r.normalized.slice(6, 8), lbl: 'State/ROC (7–8)', err: errText.includes('Positions 7-8') },
      { val: r.normalized.slice(8, 12), lbl: 'Year (9–12)', err: errText.includes('Positions 9-12') },
      { val: r.normalized.slice(12, 15), lbl: 'Type (13–15)', err: errText.includes('Positions 13-15') },
      { val: r.normalized.slice(15, 21), lbl: 'Reg No. (16–21)', err: errText.includes('Positions 16-21') },
    ];
    return `<div class="seg-breakdown">${segs
      .map(
        (s) =>
          `<div class="seg-box ${s.err ? 'seg-error' : ''}"><span class="seg-box-val">${escapeHtml(
            s.val
          )}</span><span class="seg-box-lbl">${s.lbl}</span></div>`
      )
      .join('')}</div>`;
  }

  return '';
}

function buildDetailsHtml(r) {
  const parts = [];
  if (r.errors.length > 0) {
    parts.push(`<ul class="error-list">${r.errors.map((e) => `<li>${escapeHtml(e)}</li>`).join('')}</ul>`);
  }
  if (r.warnings.length > 0) {
    parts.push(`<ul class="warn-list">${r.warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join('')}</ul>`);
  }
  if (parts.length === 0) parts.push('<span class="muted">All MCA format rules passed</span>');
  return parts.join('');
}

function renderAll() {
  const s = state.summary;
  animateCount(els.statTotal, s.totalNonBlank);
  animateCount(els.statValid, s.valid);
  animateCount(els.statInvalid, s.invalid);
  animateCount(els.statCompanies, s.companies);
  animateCount(els.statLlps, s.llps);
  animateCount(els.statDuplicates, s.duplicates);

  const total = s.totalNonBlank || 1;
  const warnOnly = state.results.filter((r) => r.status === 'Valid' && r.warnings.length > 0).length;
  const pureValid = Math.max(0, s.valid - warnOnly);
  els.ratioValid.style.width = s.totalNonBlank ? `${(pureValid / total) * 100}%` : '0%';
  els.ratioWarn.style.width = s.totalNonBlank ? `${(warnOnly / total) * 100}%` : '0%';
  els.ratioInvalid.style.width = s.totalNonBlank ? `${(s.invalid / total) * 100}%` : '0%';

  els.blankNote.textContent =
    s.blankLinesSkipped > 0 ? `${s.blankLinesSkipped} blank line(s) skipped.` : '';

  const hasData = s.totalNonBlank > 0;
  els.btnCopySummary.disabled = !hasData;
  els.btnExportCsv.disabled = !hasData;
  els.btnExportJson.disabled = !hasData;
  els.emptyState.classList.toggle('hidden', hasData);
  els.tableWrapper.classList.toggle('hidden', !hasData);
  els.mobileCards.classList.toggle('hidden', !hasData);

  if (!hasData) {
    els.paginationBar.classList.add('hidden');
    els.resultsBody.innerHTML = '';
    els.mobileCards.innerHTML = '';
    return;
  }

  const filtered = getFilteredResults();
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  if (state.page > totalPages) state.page = totalPages;

  const start = (state.page - 1) * PAGE_SIZE;
  const pageItems = filtered.slice(start, start + PAGE_SIZE);

  const tableFrag = document.createDocumentFragment();
  const mobileFrag = document.createDocumentFragment();

  for (const r of pageItems) {
    const isExpanded = state.expandedLines.has(r.lineNumber);
    const statusBadge = `<span class="badge ${r.status === 'Valid' ? 'badge-valid' : 'badge-invalid'}">${r.status}</span>`;
    const dupBadge = r.isDuplicate ? `<span class="badge badge-warn">Duplicate</span>` : '';
    const warnBadge = r.status === 'Valid' && r.warnings.length > 0 && !r.isDuplicate
      ? `<span class="badge badge-warn">Note</span>`
      : '';

    const tr = document.createElement('tr');
    tr.className = 'result-row';
    tr.dataset.line = r.lineNumber;
    tr.tabIndex = 0;
    tr.setAttribute('aria-expanded', String(isExpanded));
    tr.innerHTML = `
      <td class="mono">${r.lineNumber}</td>
      <td class="mono">${escapeHtml(r.normalized)}</td>
      <td>${statusBadge}${dupBadge}${warnBadge}</td>
      <td>${escapeHtml(r.entityType)}</td>
      <td>${escapeHtml(r.listed)}</td>
      <td>${r.stateCode ? `${escapeHtml(r.stateCode)} — ${escapeHtml(r.stateName || '')}` : '—'}</td>
      <td class="mono">${r.year ?? '—'}</td>
      <td>${r.companyTypeCode ? `${escapeHtml(r.companyTypeCode)} (${escapeHtml(r.companyTypeName || '')})` : '—'}</td>
      <td>${buildDetailsHtml(r)}</td>
    `;
    tableFrag.appendChild(tr);

    if (isExpanded) {
      const drawer = document.createElement('tr');
      drawer.className = 'drawer-row';
      drawer.innerHTML = `<td colspan="9"><div class="drawer-content">${buildSegmentBreakdown(r)}${buildDetailsHtml(r)}</div></td>`;
      tableFrag.appendChild(drawer);
    }

    const card = document.createElement('div');
    card.className = 'mobile-card';
    card.innerHTML = `
      <div class="mobile-card-head" data-line="${r.lineNumber}" tabindex="0" role="button" aria-expanded="${isExpanded}">
        <span class="mono">${escapeHtml(r.normalized)}</span>
        <span>${statusBadge}${dupBadge}</span>
      </div>
      <div class="mobile-card-meta">
        <span>Line ${r.lineNumber}</span>
        <span>${escapeHtml(r.entityType)}</span>
        ${r.stateCode ? `<span>${escapeHtml(r.stateCode)}</span>` : ''}
        ${r.year ? `<span>${r.year}</span>` : ''}
      </div>
      ${isExpanded ? `<div class="drawer-content">${buildSegmentBreakdown(r)}${buildDetailsHtml(r)}</div>` : ''}
    `;
    mobileFrag.appendChild(card);
  }

  els.resultsBody.replaceChildren(tableFrag);
  els.mobileCards.replaceChildren(mobileFrag);

  els.paginationBar.classList.toggle('hidden', filtered.length <= PAGE_SIZE);
  els.pageInfo.textContent = `Showing ${filtered.length === 0 ? 0 : start + 1}–${Math.min(
    start + PAGE_SIZE,
    filtered.length
  )} of ${filtered.length} matching entries (Page ${state.page} of ${totalPages})`;
  els.btnPrev.disabled = state.page <= 1;
  els.btnNext.disabled = state.page >= totalPages;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function sanitizeCsvCell(cell) {
  const str = String(cell);
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function exportCsv() {
  const headers = [
    'Line', 'Raw', 'Normalized', 'Status', 'EntityType', 'Listed',
    'StateCode', 'StateName', 'Year', 'CompanyTypeCode', 'CompanyTypeName',
    'IsDuplicate', 'Warnings', 'Errors',
  ];
  const rows = state.results.map((r) =>
    [
      r.lineNumber, r.raw, r.normalized, r.status, r.entityType, r.listed,
      r.stateCode ?? '', r.stateName ?? '', r.year ?? '', r.companyTypeCode ?? '',
      r.companyTypeName ?? '', r.isDuplicate, r.warnings.join('; '), r.errors.join('; '),
    ]
      .map(sanitizeCsvCell)
      .join(',')
  );
  downloadFile('cin-llpin-validation.csv', [headers.join(','), ...rows].join('\n'), 'text/csv;charset=utf-8;');
  showToast('Exported CSV');
}

function exportJson() {
  downloadFile(
    'cin-llpin-validation.json',
    JSON.stringify({ summary: state.summary, results: state.results }, null, 2),
    'application/json'
  );
  showToast('Exported JSON');
}

async function copySummary() {
  const s = state.summary;
  const text = `CIN & LLPIN Check Summary: Total ${s.totalNonBlank} | Valid ${s.valid} | Invalid ${s.invalid} | Companies ${s.companies} | LLPs ${s.llps} | Duplicates ${s.duplicates}`;
  await navigator.clipboard.writeText(text);
  showToast('Summary copied to clipboard');
}

// Event listeners
let debounceTimer;
els.input.addEventListener('input', () => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(runValidation, 120);
});

els.btnSample.addEventListener('click', () => {
  els.input.value = SAMPLE_LIST;
  runValidation();
});

document.querySelectorAll('[data-sample]').forEach((btn) => {
  btn.addEventListener('click', () => {
    els.input.value = btn.dataset.sample;
    runValidation();
  });
});

els.btnClear.addEventListener('click', () => {
  els.input.value = '';
  runValidation();
});

els.tabs.forEach((tab) => {
  tab.addEventListener('click', () => setFilter(tab.dataset.filter));
});

document.querySelectorAll('[data-kpi-filter]').forEach((card) => {
  card.addEventListener('click', () => setFilter(card.dataset.kpiFilter));
});

els.searchInput.addEventListener('input', (e) => {
  state.search = e.target.value;
  state.page = 1;
  renderAll();
});

els.resultsBody.addEventListener('click', (e) => {
  const row = e.target.closest('.result-row');
  if (!row) return;
  const line = Number(row.dataset.line);
  if (state.expandedLines.has(line)) state.expandedLines.delete(line);
  else state.expandedLines.add(line);
  renderAll();
});

els.resultsBody.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const row = e.target.closest('.result-row');
  if (!row) return;
  e.preventDefault();
  const line = Number(row.dataset.line);
  if (state.expandedLines.has(line)) state.expandedLines.delete(line);
  else state.expandedLines.add(line);
  renderAll();
});

els.mobileCards.addEventListener('click', (e) => {
  const head = e.target.closest('.mobile-card-head');
  if (!head) return;
  const line = Number(head.dataset.line);
  if (state.expandedLines.has(line)) state.expandedLines.delete(line);
  else state.expandedLines.add(line);
  renderAll();
});

els.mobileCards.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const head = e.target.closest('.mobile-card-head');
  if (!head) return;
  e.preventDefault();
  const line = Number(head.dataset.line);
  if (state.expandedLines.has(line)) state.expandedLines.delete(line);
  else state.expandedLines.add(line);
  renderAll();
});

els.anatomySegs.forEach((seg) => {
  const activate = () => {
    els.anatomySegs.forEach((s) => s.classList.remove('active'));
    seg.classList.add('active');
    els.anatomyDetail.innerHTML = ANATOMY_DETAILS[seg.dataset.seg];
  };
  seg.addEventListener('mouseenter', activate);
  seg.addEventListener('click', activate);
});

els.btnPrev.addEventListener('click', () => {
  if (state.page > 1) {
    state.page--;
    renderAll();
  }
});

els.btnNext.addEventListener('click', () => {
  state.page++;
  renderAll();
});

els.btnExportCsv.addEventListener('click', exportCsv);
els.btnExportJson.addEventListener('click', exportJson);
els.btnCopySummary.addEventListener('click', copySummary);

window.addEventListener('resize', updateTabIndicator);
document.fonts?.ready?.then(updateTabIndicator);

initTheme();
runValidation();
requestAnimationFrame(updateTabIndicator);
