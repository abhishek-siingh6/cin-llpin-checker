import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateIdentifier, validateBulk } from '../src/core/validator.js';

const CURRENT_YEAR = new Date().getFullYear();

describe('validateIdentifier — CIN & LLPIN', () => {
  it('validates listed CIN L17110MH1973PLC019786', () => {
    const res = validateIdentifier('L17110MH1973PLC019786');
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
    const res = validateIdentifier('U62013MH2023PTC411571');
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
    const res = validateIdentifier('AAA-1234');
    assert.equal(res.status, 'Valid');
    assert.equal(res.entityType, 'LLP');
    assert.equal(res.listed, 'N/A');
    assert.deepEqual(res.errors, []);
  });

  it('validates 2026 ROC code UW and separate ROC codes PN, TZ, LH', () => {
    const uw = validateIdentifier('U62011UW2026PTC123456', { currentYear: 2026 });
    assert.equal(uw.status, 'Valid');
    assert.equal(uw.stateCode, 'UW');

    for (const code of ['PN', 'TZ', 'LH']) {
      const res = validateIdentifier(`U62011${code}2023PTC123456`, { currentYear: 2026 });
      assert.equal(res.status, 'Valid');
      assert.equal(res.stateCode, code);
    }
  });

  it('rejects wrong length CIN (20 chars and 22 chars)', () => {
    const shortCin = validateIdentifier('L17110MH1973PLC01978');
    assert.equal(shortCin.status, 'Invalid');
    assert.match(shortCin.errors[0], /20 characters \(expected 21\)/);

    const longCin = validateIdentifier('L17110MH1973PLC0197860');
    assert.equal(longCin.status, 'Invalid');
    assert.match(longCin.errors[0], /22 characters \(expected 21\)/);
  });

  it('rejects invalid listing flag', () => {
    const res = validateIdentifier('X17110MH1973PLC019786');
    assert.equal(res.status, 'Invalid');
    assert.ok(res.errors.some((e) => e.includes("Position 1: Invalid listing flag 'X'")));
  });

  it('warns when listing flag L is paired with PTC or OPC', () => {
    const ptc = validateIdentifier('L62013MH2023PTC411571');
    assert.equal(ptc.status, 'Valid');
    assert.ok(ptc.warnings.some((w) => w.includes('cannot list on Indian stock exchanges')));

    const opc = validateIdentifier('L62013MH2023OPC411571');
    assert.equal(opc.status, 'Valid');
    assert.ok(opc.warnings.some((w) => w.includes('cannot list on Indian stock exchanges')));
  });

  it('rejects unknown state code XX', () => {
    const res = validateIdentifier('L17110XX1973PLC019786');
    assert.equal(res.status, 'Invalid');
    assert.ok(res.errors.some((e) => e.includes("Positions 7-8: Unknown MCA state/ROC code 'XX'")));
  });

  it('flags legacy state code OR as valid with informational note', () => {
    const res = validateIdentifier('U12345OR2005PTC000123');
    assert.equal(res.status, 'Valid');
    assert.equal(res.isLegacyState, true);
    assert.ok(res.warnings.some((w) => w.includes('Older alias')));
  });

  it('rejects pre-1857 year (1856) and next year dynamically', () => {
    const nextYear = CURRENT_YEAR + 1;
    const future = validateIdentifier(`U62013MH${nextYear}PTC411571`);
    assert.equal(future.status, 'Invalid');
    assert.ok(future.errors.some((e) => e.includes(`Future incorporation year ${nextYear}`)));

    const ancient = validateIdentifier('U62013MH1856PTC411571');
    assert.equal(ancient.status, 'Invalid');
    assert.ok(ancient.errors.some((e) => e.includes('Impossible incorporation year 1856')));
  });

  it('recognizes FCRN F06994', () => {
    const res = validateIdentifier('F06994');
    assert.equal(res.status, 'Invalid');
    assert.ok(res.errors.some((e) => e.includes('Likely an FCRN (foreign company registration number)')));
  });

  it('strips and flags invisible whitespace characters', () => {
    const res = validateIdentifier('\u200BL17110MH1973PLC019786\u00A0');
    assert.equal(res.status, 'Valid');
    assert.equal(res.normalized, 'L17110MH1973PLC019786');
    assert.ok(res.warnings.some((w) => w.includes('invisible whitespace')));
  });

  it('normalizes unhyphenated LLPIN with warning', () => {
    const res = validateIdentifier('aaa1234');
    assert.equal(res.status, 'Valid');
    assert.equal(res.entityType, 'LLP');
    assert.equal(res.normalized, 'AAA-1234');
    assert.ok(res.warnings.some((w) => w.includes('7 alphanumeric characters')));
  });
});

describe('validateBulk', () => {
  it('handles empty input cleanly', () => {
    const res = validateBulk('');
    assert.equal(res.results.length, 0);
    assert.equal(res.summary.totalNonBlank, 0);
  });

  it('handles CRLF, skips blank lines, and detects duplicates on normalized values', () => {
    const input = 'AAA-1234\r\n\r\naaa1234\r\nL17110MH1973PLC019786\r\n';
    const { results, summary } = validateBulk(input);
    assert.equal(summary.totalNonBlank, 3);
    assert.equal(summary.blankLinesSkipped, 2);
    assert.equal(summary.duplicates, 1);
    assert.equal(results[1].isDuplicate, true);
    assert.equal(results[1].normalized, 'AAA-1234');
  });

  it('validates 2,500 lines within 500ms', () => {
    const lines = Array.from({ length: 2500 }, (_, i) =>
      i % 2 === 0 ? 'L17110MH1973PLC019786' : 'AAA-1234'
    ).join('\n');
    const start = performance.now();
    const { summary } = validateBulk(lines);
    const elapsed = performance.now() - start;
    assert.equal(summary.totalNonBlank, 2500);
    assert.ok(elapsed < 500, `Expected < 500ms, got ${elapsed.toFixed(1)}ms`);
  });
});
