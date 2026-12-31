# Bulk CIN & LLPIN Checker

**Live App:** https://abhishek-siingh6.github.io/cin-llpin-checker/

A fast, zero-dependency, client-side bulk validator for Indian **Corporate Identification Numbers (CIN)** and **Limited Liability Partnership Identification Numbers (LLPIN)**, built for Chartered Accountants, lawyers, and compliance teams.

> **Format check only:** All validation runs locally in your browser against official MCA structural and ROC/company-type rules. Zero data leaves your browser, and this tool does **not** query live MCA master data.

---

## Validation Rules Covered

- **21-Character CIN (`1 + 5 + 2 + 4 + 3 + 6`):**
  - Position 1: Listing flag (`L` = Listed, `U` = Unlisted)
  - Positions 2–6: 5-digit NIC industry code
  - Positions 7–8: State / ROC code, including the 5 ROC codes effective **16 Feb 2026** (MCA S.O. 4850(E): `DC`, `UW`, `MR`, `ME`, `WR`), separate ROC/UT codes (`PN`, `TZ`, `LH`, `CT`, `DN`, `DD`, `LD`, `SK`), and legacy aliases (`TG`, `OR`, `UR`) flagged with informational notes
  - Positions 9–12: Incorporation year (`1857` through the dynamic current calendar year)
  - Positions 13–15: Company type (`PTC`, `PLC`, `OPC`, `NPL`, `FTC`, `FLC`, `GOI`, `SGC`, `GAP`, `GAT`, `ULL`, `ULT`)
  - Positions 16–21: 6-digit ROC registration number
- **LLPIN (`3-1-4`):**
  - Standard 8-character `AAA-1234` format (7 alphanumeric characters + hyphen)
  - Unhyphenated 7-character inputs (`AAA1234`) are auto-normalized to `AAA-1234` with a formatting warning
- **Edge Cases & Hygiene:**
  - **FCRN heuristic:** Recognizes Foreign Company Registration Numbers (e.g., `F06994`) with a dedicated hint
  - **Cross-field warning:** Flags `L` (Listed) paired with `PTC` or `OPC` as a non-fatal warning
  - **Duplicates & Whitespace:** Detects duplicates on normalized values, strips/flags invisible whitespace (`\u00A0`, `\u200B-\u200D\uFEFF`), and handles CRLF/LF and blank lines cleanly

---

## Architecture & Testing

- `src/core/validator.js` — Pure, zero-DOM ES module exporting `validateIdentifier` and `validateBulk`
- `index.html`, `src/styles.css`, `src/app.js` — Responsive UI with Dark/Light theme toggle, interactive CIN anatomy decoder, expandable segment drawers, mobile cards, pagination (100 rows/page), and CSV/JSON export (with CSV formula-injection protection)
- `tests/validator.test.js` — Unit test suite using Node's built-in `node:test` runner

Run tests locally:
```bash
npm test
```

---

## Engineering & Design Trade-offs
- **Dark + Light Theme Toggle:** Defaults to a high-contrast dark theme while offering a persisted Light mode for daylight spreadsheet workflows.
- **100-Row Pagination & Animation Cap:** Keeps 2,500+ line bulk pastes responsive by paginating results and skipping per-row entrance animations when visible rows exceed 30.
- **Warning vs. Hard Error for `L` + `PTC`/`OPC`:** Emits a non-fatal warning so compliance reviewers can inspect the record without blocking bulk exports.

## Known Limitations
- Cannot verify whether an entity is active, struck off, amalgamated, or registered in live MCA21 records.
