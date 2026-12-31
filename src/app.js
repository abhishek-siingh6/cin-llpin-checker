import { validateBulk } from './core/validator.js';

const PAGE_SIZE = 100;

const SAMPLE_LIST = [
  'L17110MH1973PLC019786',
  'U62013MH2023PTC411571',
  'AAA-1234',
  '  l17110mh1973plc019786  ',
  'aaa1234',
  'U12345OR2005PTC000123',
  'X17110MH1973PLC019786',
  'L17110ZZ1973PLC019786',
  'U62013MH2099PTC411571',
  'L17110MH1973PLC01978',
].join('\n');

const state = {
  results: [],
  summary: null,
  filter: 'all',
  search: '',
  page: 1,
};

const els = {
  input: document.getElementById('bulk-input'),
  blankNote: document.getElementById('blank-note'),
  btnSample: document.getElementById('btn-sample'),
  btnEmptySample: document.getElementById('btn-empty-sample'),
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
  tabs: document.querySelectorAll('.tab'),
  searchInput: document.getElementById('search-input'),
  emptyState: document.getElementById('empty-state'),
  tableWrapper: document.getElementById('table-wrapper'),
  resultsBody: document.getElementById('results-body'),
  paginationBar: document.getElementById('pagination-bar'),
  pageInfo: document.getElementById('page-info'),
  btnPrev: document.getElementById('btn-prev'),
  btnNext: document.getElementById('btn-next'),
};

function runValidation() {
  const { results, summary } = validateBulk(els.input.value);
  state.results = results;
  state.summary = summary;
  state.page = 1;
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

function renderAll() {
  const s = state.summary;
  els.statTotal.textContent = s.totalNonBlank;
  els.statValid.textContent = s.valid;
  els.statInvalid.textContent = s.invalid;
  els.statCompanies.textContent = s.companies;
  els.statLlps.textContent = s.llps;
  els.statDuplicates.textContent = s.duplicates;

  els.blankNote.textContent =
    s.blankLinesSkipped > 0 ? `${s.blankLinesSkipped} blank line(s) skipped.` : '';

  const hasData = s.totalNonBlank > 0;
  els.btnCopySummary.disabled = !hasData;
  els.btnExportCsv.disabled = !hasData;
  els.btnExportJson.disabled = !hasData;
  els.emptyState.classList.toggle('hidden', hasData);
  els.tableWrapper.classList.toggle('hidden', !hasData);

  if (!hasData) {
    els.paginationBar.classList.add('hidden');
    els.resultsBody.innerHTML = '';
    return;
  }

  const filtered = getFilteredResults();
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  if (state.page > totalPages) state.page = totalPages;

  const start = (state.page - 1) * PAGE_SIZE;
  const pageItems = filtered.slice(start, start + PAGE_SIZE);

  const frag = document.createDocumentFragment();
  for (const r of pageItems) {
    const tr = document.createElement('tr');

    const statusBadge = `<span class="badge ${r.status === 'Valid' ? 'badge-valid' : 'badge-invalid'}">${r.status}</span>`;
    const dupBadge = r.isDuplicate ? `<span class="badge badge-warn">Duplicate</span>` : '';

    const detailsParts = [];
    if (r.errors.length > 0) {
      detailsParts.push(
        `<ul class="error-list">${r.errors.map((e) => `<li>${escapeHtml(e)}</li>`).join('')}</ul>`
      );
    }
    if (r.warnings.length > 0) {
      detailsParts.push(
        `<ul class="warn-list">${r.warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join('')}</ul>`
      );
    }
    if (detailsParts.length === 0) {
      detailsParts.push('<span class="muted">OK</span>');
    }

    tr.innerHTML = `
      <td class="mono">${r.lineNumber}</td>
      <td class="mono">${escapeHtml(r.normalized)}</td>
      <td>${statusBadge}${dupBadge}</td>
      <td>${escapeHtml(r.entityType)}</td>
      <td>${escapeHtml(r.listed)}</td>
      <td>${r.stateCode ? `${escapeHtml(r.stateCode)} — ${escapeHtml(r.stateName || '')}` : '—'}</td>
      <td class="mono">${r.year ?? '—'}</td>
      <td>${r.companyTypeCode ? `${escapeHtml(r.companyTypeCode)} (${escapeHtml(r.companyTypeName || '')})` : '—'}</td>
      <td>${detailsParts.join('')}</td>
    `;
    frag.appendChild(tr);
  }

  els.resultsBody.replaceChildren(frag);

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

function exportCsv() {
  const headers = [
    'Line',
    'Raw',
    'Normalized',
    'Status',
    'EntityType',
    'Listed',
    'StateCode',
    'StateName',
    'Year',
    'CompanyTypeCode',
    'CompanyTypeName',
    'IsDuplicate',
    'Warnings',
    'Errors',
  ];
  const rows = state.results.map((r) =>
    [
      r.lineNumber,
      r.raw,
      r.normalized,
      r.status,
      r.entityType,
      r.listed,
      r.stateCode ?? '',
      r.stateName ?? '',
      r.year ?? '',
      r.companyTypeCode ?? '',
      r.companyTypeName ?? '',
      r.isDuplicate,
      r.warnings.join('; '),
      r.errors.join('; '),
    ]
      .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
      .join(',')
  );
  downloadFile('cin-llpin-validation.csv', [headers.join(','), ...rows].join('\n'), 'text/csv;charset=utf-8;');
}

function exportJson() {
  downloadFile(
    'cin-llpin-validation.json',
    JSON.stringify({ summary: state.summary, results: state.results }, null, 2),
    'application/json'
  );
}

async function copySummary() {
  const s = state.summary;
  const text = `CIN & LLPIN Check Summary: Total ${s.totalNonBlank} | Valid ${s.valid} | Invalid ${s.invalid} | Companies ${s.companies} | LLPs ${s.llps} | Duplicates ${s.duplicates}`;
  await navigator.clipboard.writeText(text);
  const orig = els.btnCopySummary.textContent;
  els.btnCopySummary.textContent = 'Copied!';
  setTimeout(() => {
    els.btnCopySummary.textContent = orig;
  }, 1500);
}

// Event listeners
let debounceTimer;
els.input.addEventListener('input', () => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(runValidation, 120);
});

const loadSample = () => {
  els.input.value = SAMPLE_LIST;
  runValidation();
};

els.btnSample.addEventListener('click', loadSample);
els.btnEmptySample.addEventListener('click', loadSample);
els.btnClear.addEventListener('click', () => {
  els.input.value = '';
  runValidation();
});

els.tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    els.tabs.forEach((t) => {
      t.classList.remove('active');
      t.setAttribute('aria-selected', 'false');
    });
    tab.classList.add('active');
    tab.setAttribute('aria-selected', 'true');
    state.filter = tab.dataset.filter;
    state.page = 1;
    renderAll();
  });
});

els.searchInput.addEventListener('input', (e) => {
  state.search = e.target.value;
  state.page = 1;
  renderAll();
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

// Initial render
runValidation();
