#!/usr/bin/env node
//
// f6-path-urls.mjs — F6 acceptance harness (spec
// .ai/specs/f6-gene-report-url-migration.md, Tasks 2–4). Drives the
// gene-report path-URL migration behaviours against the running dev stack
// (http://localhost:8079) with Playwright + the system Google Chrome
// (`channel: 'chrome'`, headless — no browser download), exactly as the
// prior-project harnesses do (scripts/r5c/group-canonical.mjs,
// symbol-canonical.mjs). Conventions per _harness-core.mjs: per-case
// PASS/FAIL/NOTE lines, `==`-prefixed summary, exit 0/1/2, no secrets, no
// fixed sleeps — every wait is on a real route-resolution observable (a
// fresh h1.gene-symbol node, or the address-bar URL itself, which only
// changes when the converter's history.replaceState actually ran).
//
// Cases (Task 2 — the converter, D3, and its acceptance observables D8):
//   A  legacy ID-form load /data/gene-symbol-report/#!/hgnc_id/HGNC:5 →
//      report renders ("A1BG") AND the address bar converts, byte-exact,
//      to "http://localhost:8079/data/gene-symbol-report/hgnc_id/HGNC:5".
//      The conversion is client-side and instant-on-load (A11/D8):
//      history.replaceState — one history entry, no navigation, no
//      html5Mode (D3 pin). The report observable (h1) proves the app
//      routed; the bar observable proves the rewrite.
//   B  clean path-URL load http://localhost:8079/data/gene-symbol-report/
//      hgnc_id/HGNC:5 (Task 1's Apache fallback serves the shell there) →
//      the report RENDERS at that URL (path→route seeding, D3 direction
//      (b)) and the address bar is UNCHANGED — byte-identical to the
//      loaded URL, no fragment. Pre-Task-2 the shell 200s but the SPA
//      boots to root (no seeding): the h1 never appears.
//   C  legacy symbol-form load #!/symbol/A1BG → report renders AND the bar
//      converts to the symbol PATH form
//      "http://localhost:8079/data/gene-symbol-report/symbol/A1BG" — the
//      alternate, never-sitemap-listed path form (D1): both routes mirror.
//
// Cases (Task 3 — the canonical flip, D5):
//   D  path-form canonical: clean ID-path load → exactly one
//      link[rel="canonical"], byte-exact the loaded URL itself
//      ("http://localhost:8079/data/gene-symbol-report/hgnc_id/HGNC:5");
//      then the symbol PATH form load → the canonical is BYTE-IDENTICAL
//      to the ID form (dedupe by construction: the href is built from the
//      RESOLVED id, never the entry URL — the alternate path form
//      canonicalizes onto the ID path form exactly as the legacy symbol
//      entry always did).
//
// Cases (Task 4 — per-record <title>, D6):
//   E  clean ID-path load for HGNC:5 → document.title is byte-exact
//      "A1BG (HGNC:5) | HUGO Gene Nomenclature Committee" (the D6
//      composition: <symbol> (HGNC:<n>) | HUGO Gene Nomenclature
//      Committee). The withdrawn/no-symbol fallback form ("HGNC:<n> |
//      …") is covered in the karma unit spec on synthetic records — the
//      seeded dev DB's withdrawn rows are not pinned here. Pre-Task-4
//      the report renders but the title stays the shell's static
//      "Gene symbol report | HUGO Gene Nomenclature Committee" (the
//      controller's headTitle computation is dead, never bound — prior
//      project of record): behaviour-missing.
//
// (Later tasks extend this harness: T5 the noindex cases. This file is the F6 harness of record — T3's pre-sanctioned
// byte-form supersession has been applied to scripts/r5c/symbol-canonical.mjs
// alongside this case.)
//
// Usage:
//   node scripts/r5c/f6-path-urls.mjs
//     (no arguments)
//   F6_FIRST_LOAD_MS / F6_SETTLED_MS  optional wait-budget overrides for
//     slow hosts (defaults 30000 / 15000; canonical positive integers only,
//     each at most 600000 ms — validated by _harness-core.positiveIntEnvMs
//     before any browser or network activity, exit 2 on a bad value).
//
// Exit codes: 0 = all cases pass; 1 = any case failed; 2 = harness/
// environment error (bad F6_*_MS env value, stack unreachable, Chrome not
// launchable).

import { chromium } from 'playwright';
import {
  positiveIntEnvMs,
  createReporter,
  runCase,
  summarize,
  assertSingleCanonical,
} from './_harness-core.mjs';

const BASE_URL = 'http://localhost:8079';
const REPORT_URL = `${BASE_URL}/data/gene-symbol-report/`;
// Probe gene (seeded DB, spec Constraints): HGNC:5 = A1BG. The same gene is
// used for the ID-form (A) and symbol-form (C) loads, so the two cases pin
// the same record through both route vocabularies (D1: both mirror).
const GENE_ID = 'HGNC:5';
const GENE_SYMBOL = 'A1BG';
// The byte-exact expected address bars (D1 shape: literal colon, never
// percent-encoded; the symbol path form is the alternate form).
const ID_PATH_URL = `${REPORT_URL}hgnc_id/${GENE_ID}`;
const SYMBOL_PATH_URL = `${REPORT_URL}symbol/${GENE_SYMBOL}`;
const ID_LEGACY_URL = `${REPORT_URL}#!/hgnc_id/${GENE_ID}`;
const SYMBOL_LEGACY_URL = `${REPORT_URL}#!/symbol/${GENE_SYMBOL}`;
// The byte-exact expected document.title for the probe gene (D6
// composition: <symbol> (HGNC:<n>) | HUGO Gene Nomenclature Committee).
const EXPECTED_TITLE = `${GENE_SYMBOL} (${GENE_ID}) | HUGO Gene Nomenclature Committee`;
// Generous budgets; every wait is on a real observable (h1.gene-symbol
// render for the report, window.location.href for the converter's
// replaceState) — never a fixed sleep. Parsed at module scope via the
// core's positiveIntEnvMs so a bad value exits 2 BEFORE any activity.
const FIRST_LOAD_TIMEOUT_MS = positiveIntEnvMs('F6_FIRST_LOAD_MS', 30_000);
const SETTLED_TIMEOUT_MS = positiveIntEnvMs('F6_SETTLED_MS', 15_000);

const report = createReporter();
const { pass, fail, note } = report;

// --- page-wait helpers (all real observables) -------------------------------

// Report success observable: <h1 class="gene-symbol"> renders the gene's
// approved symbol (same observable family as symbol-canonical.mjs's cases;
// the label span is fixed text and "A1BG" occurs nowhere else in it).
async function waitForGeneSymbolHeading(page, symbol, timeoutMs) {
  await page.waitForFunction(
    (expected) =>
      Array.from(document.querySelectorAll('h1.gene-symbol')).some((h1) =>
        h1.textContent.includes(expected),
      ),
    symbol,
    { timeout: timeoutMs },
  );
}

// Address-bar observable: window.location.href, byte-exact. Only the
// converter's history.replaceState (or the browser's own load) moves it to
// the path form — waiting on it is race-free because replaceState either
// ran (href matches) or never will (timeout = behavior-missing).
async function waitForAddressBar(page, expectedUrl, timeoutMs) {
  await page.waitForFunction(
    (expected) => window.location.href === expected,
    expectedUrl,
    { timeout: timeoutMs },
  );
}

// --- cases ------------------------------------------------------------------

// Shared shape for A/B/C: load a URL, require the report to render (the
// h1 observable), then require the address bar at the expected byte-form.
// One FAIL per case max, with the failure mode named in its own words:
//   - the h1 wait timing out = the report never rendered (case B's RED
//     profile on the unmodified bundle: the shell 200s but nothing seeds
//     the route from the path);
//   - the href wait timing out = no conversion (cases A/C's RED profile:
//     the report renders through the legacy fragment — shipped behaviour —
//     but the bar stays at the fragment form).
async function runLoadCase(page, caseId, description, loadUrl, symbol, expectedBarUrl) {
  await page.goto(loadUrl, { timeout: FIRST_LOAD_TIMEOUT_MS });
  try {
    await waitForGeneSymbolHeading(page, symbol, FIRST_LOAD_TIMEOUT_MS);
  } catch {
    const title = await page.title().catch(() => '<title unavailable>');
    fail(
      `${caseId}: ${description} — report did not render: no h1.gene-symbol "${symbol}" within ${FIRST_LOAD_TIMEOUT_MS}ms (bar "${page.url()}", document.title "${title}")`,
    );
    return;
  }
  try {
    await waitForAddressBar(page, expectedBarUrl, SETTLED_TIMEOUT_MS);
  } catch {
    fail(
      `${caseId}: ${description} — address bar not at the expected path form: expected "${expectedBarUrl}", still at "${page.url()}"`,
    );
    return;
  }
  pass(
    `${caseId}: ${description} — report rendered ("${symbol}") and the address bar is byte-exact "${expectedBarUrl}"`,
  );
}

async function caseA(page) {
  await runLoadCase(
    page,
    'A',
    `legacy ID-form load ${ID_LEGACY_URL} converts to the path URL`,
    ID_LEGACY_URL,
    GENE_SYMBOL,
    ID_PATH_URL,
  );
  note(
    'A: binding (D8) — conversion is the per-run acceptance observable: the fragment form never reaches any server (no 301 exists or may be assumed), so the client-side replaceState IS the backlink-preservation mechanism; the h1 proves routing survived the rewrite',
  );
}

async function caseB(page) {
  await runLoadCase(
    page,
    'B',
    `clean path-URL load ${ID_PATH_URL} renders the report at that URL (bar unchanged)`,
    ID_PATH_URL,
    GENE_SYMBOL,
    ID_PATH_URL,
  );
  note(
    'B: binding (D3 direction (b)) — the path URL seeds the SPA route so the report renders at the clean URL; the bar assertion pins byte-identity with the loaded URL (the seeded fragment is re-flipped away, leaving no #! in the bar)',
  );
}

async function caseC(page) {
  await runLoadCase(
    page,
    'C',
    `legacy symbol-form load ${SYMBOL_LEGACY_URL} converts to the symbol path form`,
    SYMBOL_LEGACY_URL,
    GENE_SYMBOL,
    SYMBOL_PATH_URL,
  );
  note(
    'C: binding (D1) — the symbol path form is the exact mirror of the fragment route vocabulary: servable and converting, the alternate form a sitemap never lists',
  );
}

// Task 3 (D5) — the canonical cases, both halves under one case id (the
// K/L two-line precedent from symbol-canonical.mjs): the ID-path half
// pins emission at the path form, the symbol-path half pins the dedupe
// onto it. One FAIL per case max: the dedupe half presupposes the ID half
// (it asserts byte-identity with the href the first half pinned), so a
// FAIL in an earlier half stops the case.
async function caseD(page) {
  await page.goto(ID_PATH_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
  await waitForGeneSymbolHeading(page, GENE_SYMBOL, FIRST_LOAD_TIMEOUT_MS);
  const idFormOk = await assertSingleCanonical(
    report,
    page,
    'D',
    `ID-path load ${ID_PATH_URL} carries the path-form canonical`,
    ID_PATH_URL,
    SETTLED_TIMEOUT_MS,
  );
  if (!idFormOk) {
    return;
  }
  await page.goto(SYMBOL_PATH_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
  await waitForGeneSymbolHeading(page, GENE_SYMBOL, FIRST_LOAD_TIMEOUT_MS);
  const dedupeOk = await assertSingleCanonical(
    report,
    page,
    'D',
    `symbol-path load ${SYMBOL_PATH_URL} dedupes onto the byte-identical ID-path canonical`,
    ID_PATH_URL,
    SETTLED_TIMEOUT_MS,
  );
  if (dedupeOk) {
    note(
      'D: binding (D5) — the report canonical is built from the RESOLVED id plus the app\'s mounted report path, never from the entry URL, so the symbol path form (the alternate a sitemap never lists, D1) must dedupe onto the byte-identical ID path form',
    );
  }
}

// Task 4 (D6) — the per-record title case: the h1 observable proves the
// report rendered (and that the CGI resolve succeeded), then document.title
// is the observable under test. The controller's title binding is the only
// thing that moves document.title off the shell's static form, so the wait
// is race-free: either the binding ran (title matches) or it never will
// (timeout = behaviour-missing). One FAIL per case max, the failure mode
// named in its own words with the actual title shown.
async function caseE(page) {
  await page.goto(ID_PATH_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
  await waitForGeneSymbolHeading(page, GENE_SYMBOL, FIRST_LOAD_TIMEOUT_MS);
  try {
    await page.waitForFunction(
      (expected) => document.title === expected,
      EXPECTED_TITLE,
      { timeout: SETTLED_TIMEOUT_MS },
    );
  } catch {
    const actualTitle = await page.title().catch(() => '<title unavailable>');
    fail(
      `E: per-record <title> — document.title never reached the D6 composition: expected "${EXPECTED_TITLE}", still "${actualTitle}" (the shell's static form — the title binding is absent)`,
    );
    return;
  }
  pass(
    `E: per-record <title> — document.title is byte-exact "${EXPECTED_TITLE}"`,
  );
  note(
    'E: binding (D6) — the composition embeds the resolved HGNC id (uniqueness rides it, m6), and the withdrawn/no-symbol fallback form is covered in the karma unit spec; error/notFound/root keep their static titles (D6 pin)',
  );
}

async function main() {
  console.log('== F6 f6-path-urls harness: legacy converter + path→route seeding + path-form canonical + per-record title against :8079 ==');

  // Pre-flight reachability (before any browser activity): a quick raw fetch
  // of the report shell. Stack-down is an environment error (exit 2), not a
  // case failure.
  try {
    const response = await fetch(REPORT_URL);
    if (!response.ok) {
      console.error(`ERROR: GET ${REPORT_URL} → HTTP ${response.status} (is the stack up?)`);
      process.exit(2);
    }
    await response.body?.cancel();
  } catch (err) {
    console.error(
      `ERROR: cannot reach ${REPORT_URL} (is the stack up?): ${err.message}`,
    );
    process.exit(2);
  }

  let browser;
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
  } catch (err) {
    console.error(
      `ERROR: cannot launch system Google Chrome via Playwright (channel 'chrome'): ${String(err.message).split('\n')[0]}`,
    );
    process.exit(2);
  }
  const context = await browser.newContext();
  const newPage = () => context.newPage();
  // The ordered case list — the SINGLE source for both execution order and
  // the case count (summarize derives the total from this array; no literal
  // exists to bump or rot). Each page-driving case gets a fresh page.
  const cases = [
    ['A', 'legacy ID-form load converts to the path URL', (page) => caseA(page), newPage],
    ['B', 'clean path-URL load renders at that URL', (page) => caseB(page), newPage],
    ['C', 'legacy symbol-form load converts to the symbol path form', (page) => caseC(page), newPage],
    ['D', 'path-form canonical + symbol-path dedupe', (page) => caseD(page), newPage],
    ['E', 'per-record <title> at the D6 composition', (page) => caseE(page), newPage],
  ];
  try {
    for (const caseArgs of cases) {
      await runCase(report, ...caseArgs);
    }
  } finally {
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
  }

  summarize(report, 'F6 f6-path-urls', cases);
}

main();
