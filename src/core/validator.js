/**
 * Pure, framework-free MCA CIN & LLPIN parsing and validation module.
 * Zero DOM dependencies.
 */

export const MIN_INCORPORATION_YEAR = 1857;

export const STATE_CODES = Object.freeze({
  AN: { name: 'Andaman & Nicobar Islands', legacy: false },
  AP: { name: 'Andhra Pradesh', legacy: false },
  AR: { name: 'Arunachal Pradesh', legacy: false },
  AS: { name: 'Assam', legacy: false },
  BR: { name: 'Bihar', legacy: false },
  CH: { name: 'Chandigarh', legacy: false },
  CT: { name: 'Chhattisgarh', legacy: false },
  DC: { name: 'Delhi-II (Delhi)', legacy: false },
  DD: { name: 'Daman & Diu', legacy: true, note: 'Historical UT code (merged into DN)' },
  DL: { name: 'Delhi', legacy: false },
  DN: { name: 'Dadra & Nagar Haveli', legacy: false },
  GA: { name: 'Goa', legacy: false },
  GJ: { name: 'Gujarat', legacy: false },
  HP: { name: 'Himachal Pradesh', legacy: false },
  HR: { name: 'Haryana', legacy: false },
  JH: { name: 'Jharkhand', legacy: false },
  JK: { name: 'Jammu & Kashmir', legacy: false },
  KA: { name: 'Karnataka', legacy: false },
  KL: { name: 'Kerala', legacy: false },
  LD: { name: 'Lakshadweep', legacy: false },
  LH: { name: 'Ladakh', legacy: false, note: 'Older records may show JK' },
  ME: { name: 'Nagpur (Maharashtra)', legacy: false },
  MH: { name: 'Maharashtra', legacy: false },
  ML: { name: 'Meghalaya', legacy: false },
  MN: { name: 'Manipur', legacy: false },
  MP: { name: 'Madhya Pradesh', legacy: false },
  MR: { name: 'Mumbai-II, Navi Mumbai (Maharashtra)', legacy: false },
  MZ: { name: 'Mizoram', legacy: false },
  NL: { name: 'Nagaland', legacy: false },
  OD: { name: 'Odisha', legacy: false },
  OR: { name: 'Odisha', legacy: true, note: 'Older alias (replaced by OD)' },
  PB: { name: 'Punjab', legacy: false },
  PN: { name: 'Pune (Maharashtra)', legacy: false },
  PY: { name: 'Puducherry', legacy: false },
  RJ: { name: 'Rajasthan', legacy: false },
  SK: { name: 'Sikkim', legacy: false, note: 'Older records may show WB' },
  TG: { name: 'Telangana', legacy: true, note: 'Older alias (standardized to TS)' },
  TN: { name: 'Tamil Nadu', legacy: false },
  TR: { name: 'Tripura', legacy: false },
  TS: { name: 'Telangana', legacy: false },
  TZ: { name: 'Coimbatore (Tamil Nadu)', legacy: false },
  UP: { name: 'Uttar Pradesh', legacy: false },
  UR: { name: 'Uttarakhand', legacy: true, note: 'Older alias (replaced by UT)' },
  UT: { name: 'Uttarakhand', legacy: false },
  UW: { name: 'Uttar Pradesh-II, Noida (Uttar Pradesh)', legacy: false },
  WB: { name: 'West Bengal', legacy: false },
  WR: { name: 'Kolkata-II (West Bengal)', legacy: false },
});

export const COMPANY_TYPES = Object.freeze({
  PTC: 'Private Limited Company',
  PLC: 'Public Limited Company',
  OPC: 'One Person Company',
  NPL: 'Not-for-Profit / Section 8 Company',
  FTC: 'Subsidiary of a Foreign Company',
  FLC: 'Financial Lease Company (Public Limited)',
  GOI: 'Government of India Enterprise',
  SGC: 'State Government Company',
  GAP: 'General Association Public',
  GAT: 'General Association Private',
  ULL: 'Public Limited Company (Unlimited Liability)',
  ULT: 'Private Limited Company (Unlimited Liability)',
});

const LISTING_FLAGS = Object.freeze({
  L: 'Listed',
  U: 'Unlisted',
});

const INVISIBLE_WS_RE = /[\u00A0\u200B-\u200D\uFEFF]/g;

/**
 * Validates a single trimmed, non-empty CIN or LLPIN string.
 * @param {string} rawLine
 * @param {{ currentYear?: number, lineNumber?: number }} [options]
 */
export function validateIdentifier(rawLine, options = {}) {
  const currentYear = options.currentYear ?? new Date().getFullYear();
  const lineNumber = options.lineNumber ?? 1;
  const raw = String(rawLine ?? '');
  const hasInvisibleWs = INVISIBLE_WS_RE.test(raw);
  const cleaned = raw.replace(INVISIBLE_WS_RE, '').trim();
  const normalized = cleaned.toUpperCase();

  const base = {
    lineNumber,
    raw,
    normalized,
    status: 'Invalid',
    entityType: 'Unknown',
    listed: 'N/A',
    stateCode: null,
    stateName: null,
    isLegacyState: false,
    year: null,
    companyTypeCode: null,
    companyTypeName: null,
    isDuplicate: false,
    warnings: hasInvisibleWs ? ['Removed invisible whitespace characters (e.g. NBSP or zero-width space)'] : [],
    errors: [],
  };

  if (!cleaned) {
    base.errors.push('Empty input');
    return base;
  }

  // Detect FCRN (Foreign Company Registration Number, e.g., F06994)
  if (/^F[0-9]{4,6}$/.test(normalized)) {
    base.errors.push('Likely an FCRN (foreign company registration number), not a CIN or LLPIN');
    return base;
  }

  // Detect LLPIN: 7 alphanumeric chars (3 letters + 4 digits) or 8 chars including hyphen (AAA-1234)
  const isHyphenatedLlpinShape = /^[A-Z0-9]{3}-[A-Z0-9]{4}$/.test(normalized) || normalized.includes('-');
  const isUnhyphenatedLlpinShape = /^[A-Z]{3}[0-9]{4}$/.test(normalized);

  if (isUnhyphenatedLlpinShape) {
    const formatted = `${normalized.slice(0, 3)}-${normalized.slice(3)}`;
    return {
      ...base,
      normalized: formatted,
      status: 'Valid',
      entityType: 'LLP',
      listed: 'N/A',
      warnings: [
        ...base.warnings,
        `Missing hyphen in LLPIN (7 alphanumeric characters); auto-normalized '${normalized}' to 8-character '${formatted}'`,
      ],
    };
  }

  if (isHyphenatedLlpinShape || normalized.length === 8) {
    return validateLlpin(base, normalized);
  }

  // Otherwise evaluate as CIN (21 chars)
  return validateCin(base, normalized, currentYear);
}

function validateLlpin(base, normalized) {
  const errors = [];
  const entityType = 'LLP';

  if (normalized.length !== 8) {
    errors.push(
      `Invalid LLPIN length: ${normalized.length} characters (expected 8 characters including hyphen, i.e. 7 alphanumeric characters in format AAA-1234)`
    );
  }

  const parts = normalized.split('-');
  if (parts.length !== 2 || normalized[3] !== '-') {
    errors.push(`Position 4: Expected hyphen '-' separator in LLPIN (format AAA-1234)`);
  }

  const prefix = normalized.slice(0, 3);
  if (!/^[A-Z]{3}$/.test(prefix)) {
    errors.push(`Positions 1-3: Expected 3 uppercase letters, got '${prefix}'`);
  }

  const suffix = normalized.slice(4);
  if (!/^[0-9]{4}$/.test(suffix)) {
    errors.push(`Positions 5-8: Expected 4 numeric digits, got '${suffix}'`);
  }

  return {
    ...base,
    entityType,
    listed: 'N/A',
    status: errors.length === 0 ? 'Valid' : 'Invalid',
    errors,
  };
}

function validateCin(base, normalized, currentYear) {
  const errors = [];
  const warnings = [...base.warnings];
  const entityType = 'Company';

  if (/[^A-Z0-9]/.test(normalized)) {
    errors.push('Contains non-alphanumeric characters (CIN must contain only A-Z and 0-9)');
  }

  if (normalized.length !== 21) {
    errors.push(`Invalid CIN length: ${normalized.length} characters (expected 21)`);
    return {
      ...base,
      entityType,
      status: 'Invalid',
      warnings,
      errors,
    };
  }

  // 1. Listing flag (pos 1)
  const listingChar = normalized[0];
  const listed = LISTING_FLAGS[listingChar] ?? 'N/A';
  if (!LISTING_FLAGS[listingChar]) {
    errors.push(`Position 1: Invalid listing flag '${listingChar}' (expected 'L' for Listed or 'U' for Unlisted)`);
  }

  // 2. NIC / Industry code (pos 2-6)
  const nicCode = normalized.slice(1, 6);
  if (!/^[0-9]{5}$/.test(nicCode)) {
    errors.push(`Positions 2-6: Invalid NIC/industry code '${nicCode}' (expected 5 digits)`);
  }

  // 3. State / ROC code (pos 7-8)
  const stateCode = normalized.slice(6, 8);
  const stateInfo = STATE_CODES[stateCode] ?? null;
  if (!stateInfo) {
    errors.push(`Positions 7-8: Unknown MCA state/ROC code '${stateCode}'`);
  } else if (stateInfo.note) {
    warnings.push(`Positions 7-8: '${stateCode}' (${stateInfo.name}) — ${stateInfo.note}`);
  }

  // 4. Year of incorporation (pos 9-12)
  const yearStr = normalized.slice(8, 12);
  let year = null;
  if (!/^[0-9]{4}$/.test(yearStr)) {
    errors.push(`Positions 9-12: Invalid year '${yearStr}' (expected 4 digits)`);
  } else {
    year = Number(yearStr);
    if (year < MIN_INCORPORATION_YEAR) {
      errors.push(`Positions 9-12: Impossible incorporation year ${year} (must be >= ${MIN_INCORPORATION_YEAR})`);
    } else if (year > currentYear) {
      errors.push(`Positions 9-12: Future incorporation year ${year} (cannot exceed ${currentYear})`);
    }
  }

  // 5. Company type code (pos 13-15)
  const companyTypeCode = normalized.slice(12, 15);
  const companyTypeName = COMPANY_TYPES[companyTypeCode] ?? null;
  if (!companyTypeName) {
    errors.push(`Positions 13-15: Unknown company type code '${companyTypeCode}'`);
  } else if (listingChar === 'L' && (companyTypeCode === 'PTC' || companyTypeCode === 'OPC')) {
    warnings.push(
      `Listing flag 'L' paired with '${companyTypeCode}' (${companyTypeName}): private/OPC companies cannot list on Indian stock exchanges`
    );
  }

  // 6. Registration number (pos 16-21)
  const regNum = normalized.slice(15, 21);
  if (!/^[0-9]{6}$/.test(regNum)) {
    errors.push(`Positions 16-21: Invalid registration number '${regNum}' (expected 6 digits)`);
  }

  return {
    ...base,
    entityType,
    listed,
    stateCode,
    stateName: stateInfo ? stateInfo.name : null,
    isLegacyState: Boolean(stateInfo?.legacy),
    year,
    companyTypeCode,
    companyTypeName,
    status: errors.length === 0 ? 'Valid' : 'Invalid',
    warnings,
    errors,
  };
}

/**
 * Validates a multi-line string of CINs and LLPINs.
 * Skips blank lines cleanly and tracks duplicates on normalized values.
 * @param {string} input
 * @param {{ currentYear?: number }} [options]
 */
export function validateBulk(input, options = {}) {
  const text = String(input ?? '');
  if (!text.trim()) {
    return {
      results: [],
      summary: {
        totalNonBlank: 0,
        blankLinesSkipped: text === '' ? 0 : text.split(/\r?\n/).length,
        valid: 0,
        invalid: 0,
        companies: 0,
        llps: 0,
        duplicates: 0,
      },
    };
  }

  const lines = text.split(/\r?\n/);
  const seen = new Map();
  const results = [];
  let blankLinesSkipped = 0;
  let valid = 0;
  let invalid = 0;
  let companies = 0;
  let llps = 0;
  let duplicates = 0;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw.replace(INVISIBLE_WS_RE, '').trim()) {
      blankLinesSkipped++;
      continue;
    }

    const res = validateIdentifier(raw, { ...options, lineNumber: i + 1 });

    if (seen.has(res.normalized)) {
      res.isDuplicate = true;
      res.warnings.push(`Duplicate of line ${seen.get(res.normalized)}`);
      duplicates++;
    } else {
      seen.set(res.normalized, i + 1);
    }

    if (res.status === 'Valid') valid++;
    else invalid++;

    if (res.entityType === 'Company') companies++;
    else if (res.entityType === 'LLP') llps++;

    results.push(res);
  }

  return {
    results,
    summary: {
      totalNonBlank: results.length,
      blankLinesSkipped,
      valid,
      invalid,
      companies,
      llps,
      duplicates,
    },
  };
}
