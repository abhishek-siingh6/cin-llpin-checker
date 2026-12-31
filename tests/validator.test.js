import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateIdentifier, validateBulk } from '../src/core/validator.js';

const FIXED_YEAR = 2026;

describe('validateIdentifier — CIN & LLPIN', () => {
  it('validates listed CIN L17110MH1973PLC019786', () => {
    const res = validateIdentifier('L17110MH1973PLC019786', { currentYear: FIXED_YEAR });
    assert.equal(res.status, 'Valid');
    assert.equal(res.entityType, 'Company');
    assert.equal(res.listed, 'Listed');
    assert.equal(res.stateCode, 'MH');
    assert.equal(res.stateName, 'Maharashtra');
    assert.equal(res.year, 1973);
    assert.equal(res.companyTypeCode, 'PLC');
    assert.equal(res.companyTypeName, 'Public Limited Company');
    assert.deepEqual(res.errors, []);
  });

  it('validates unlisted CIN U62013MH2023PTC411571', () => {
    const res = validateIdentifier('U62013MH2023PTC411571', { currentYear: FIXED_YEAR });
    assert.equal(res.status, 'Valid');
    assert.equal(res.entityType, 'Company');
    assert.equal(res.listed, 'Unlisted');
    assert.equal(res.stateCode, 'MH');
    assert.equal(res.year, 2023);
    assert.equal(res.companyTypeCode, 'PTC');
    assert.equal(res.companyTypeName, 'Private Limited Company');
    assert.deepEqual(res.errors, []);
  });

  it('validates standard LLPIN AAA-1234', () => {
    const res = validateIdentifier('AAA-1234', { currentYear: FIXED_YEAR });
    assert.equal(res.status, 'Valid');
    assert.equal(res.entityType, 'LLP');
    assert.equal(res.listed, 'N/A');
    assert.deepEqual(res.errors, []);
  });

  it('rejects wrong length CIN (20 chars and 22 chars)', () => {
    const shortCin = validateIdentifier('L17110MH1973PLC01978', { currentYear: FIXED_YEAR });
    assert.equal(shortCin.status, 'Invalid');
    assert.match(shortCin.errors[0], /20 characters \(expected 21\)/);

    const longCin = validateIdentifier('L17110MH1973PLC0197860', { currentYear: FIXED_YEAR });
    assert.equal(longCin.status, 'Invalid');
    assert.match(longCin.errors[0], /22 characters \(expected 21\)/);
  });

  it('rejects invalid listing flag', () => {
    const res = validateIdentifier('X17110MH1973PLC019786', { currentYear: FIXED_YEAR });
    assert.equal(res.status, 'Invalid');
    assert.ok(res.errors.some((e) => e.includes("Position 1: Invalid listing flag 'X'")));
  });

  it('rejects unknown state code', () => {
    const res = validateIdentifier('L17110ZZ1973PLC019786', { currentYear: FIXED_YEAR });
    assert.equal(res.status, 'Invalid');
    assert.ok(res.errors.some((e) => e.includes("Positions 7-8: Unknown MCA state/UT code 'ZZ'")));
  });

  it('flags legacy state code as valid with warning', () => {
    const res = validateIdentifier('U12345OR2005PTC000123', { currentYear: FIXED_YEAR });
    assert.equal(res.status, 'Valid');
    assert.equal(res.isLegacyState, true);
    assert.ok(res.warnings.some((w) => w.includes('Legacy code')));
  });

  it('rejects future year and pre-1857 year', () => {
    const future = validateIdentifier('U62013MH2099PTC411571', { currentYear: FIXED_YEAR });
    assert.equal(future.status, 'Invalid');
    assert.ok(future.errors.some((e) => e.includes('Future incorporation year 2099')));

    const ancient = validateIdentifier('U62013MH1800PTC411571', { currentYear: FIXED_YEAR });
    assert.equal(ancient.status, 'Invalid');
    assert.ok(ancient.errors.some((e) => e.includes('Impossible incorporation year 1800')));
  });

  it('normalizes lowercase and extra-space input while preserving raw', () => {
    const res = validateIdentifier('  l17110mh1973plc019786  ', { currentYear: FIXED_YEAR });
    assert.equal(res.status, 'Valid');
    assert.equal(res.raw, '  l17110mh1973plc019786  ');
    assert.equal(res.normalized, 'L17110MH1973PLC019786');
  });

  it('normalizes unhyphenated LLPIN with warning', () => {
    const res = validateIdentifier('aaa1234', { currentYear: FIXED_YEAR });
    assert.equal(res.status, 'Valid');
    assert.equal(res.entityType, 'LLP');
    assert.equal(res.normalized, 'AAA-1234');
    assert.ok(res.warnings.some((w) => w.includes('Missing hyphen in LLPIN')));
  });
});

describe('validateBulk', () => {
  it('handles empty input cleanly', () => {
    const res = validateBulk('');
    assert.equal(res.results.length, 0);
    assert.equal(res.summary.totalNonBlank, 0);
    assert.equal(res.summary.valid, 0);
  });

  it('skips blank lines, detects duplicates, and handles mixed CIN+LLPIN lists', () => {
    const input = [
      'L17110MH1973PLC019786',
      '',
      '   ',
      'AAA-1234',
      'l17110mh1973plc019786',
      'U62013MH2023PTC411571',
    ].join('\n');

    const { results, summary } = validateBulk(input, { currentYear: FIXED_YEAR });
    assert.equal(summary.totalNonBlank, 4);
    assert.equal(summary.blankLinesSkipped, 2);
    assert.equal(summary.valid, 4);
    assert.equal(summary.companies, 3);
    assert.equal(summary.llps, 1);
    assert.equal(summary.duplicates, 1);
    assert.equal(results[2].isDuplicate, true);
    assert.equal(results[2].lineNumber, 5);
  });
});
