#!/usr/bin/env node
//
// symbol-canonical.mjs — R5c symbol-slice acceptance harness (spec R6W,
// .ai/specs/r6w-full-rollout-cohort-gate-removal.md, Testing Strategy
// tier 2). Re-scoped from spec F3's cohort-gated harness: F3's R6-gate
// surface is superseded by the R6 waiver of record (user decision
// 2026-10-08, PRD R6 amended — "full rollout, no watch").
//
// JS-executing check of the symbol-report app's canonical-link behaviour
// against the running dev stack (http://localhost:8079). Playwright drives
// the system Google Chrome (`channel: 'chrome'`, headless — no browser
// download). Conventions mirror F2's scripts/r5c/group-canonical.mjs.
//
// Cases (all-ids emission under the R6 waiver):
//   A  primary probe TP53, ID-form deep link #!/hgnc_id/HGNC:11998 → report
//      resolves → exactly one link[rel="canonical"], href byte-exact
//      "http://localhost:8079/data/gene-symbol-report/#!/hgnc_id/HGNC:11998"
//      (literal colon — the site's own internal-link byte-form; never
//      encodeURIComponent, per spec C7/byte-form constraints).
//   B  same probe gene, symbol form #!/symbol/TP53 → same observable →
//      canonical BYTE-IDENTICAL to A (R3's core assertion: ID form wins,
//      symbol form dedupes onto it — full href strings compared).
//   C  SPA transition A→B: from the ID-form URL, in-page hash navigation to
//      #!/symbol/TP53 (iReport→sReport) → canonical unchanged, still exactly
//      one, after the transition settles. Both report states render the same
//      `sReport` component with the same data, so the h1 text does NOT change
//      across this transition — the settle observable is a fresh (post-
//      transition) h1.gene-symbol node: the pre-transition node is marked in
//      the live DOM first, then we wait for an unmarked h1 carrying the same
//      symbol text. A fresh load cannot prove update-on-transition; only a
//      transition can.
//   D  emission probe A1BG, ID form #!/hgnc_id/HGNC:5 → report resolves
//      ("A1BG") → EXACTLY ONE canonical, byte-exact
//      "http://localhost:8079/data/gene-symbol-report/#!/hgnc_id/HGNC:5".
//      Under the R6 waiver every valid resolved hgnc_id emits the ID-form
//      href — this gene was spec F3's non-cohort suppression probe; the
//      waiver of record (2026-10-08) flipped it to emission.
//   E  emission probe ACKR1, symbol form #!/symbol/ACKR1 → report resolves
//      → EXACTLY ONE canonical, byte-exact
//      "http://localhost:8079/data/gene-symbol-report/#!/hgnc_id/HGNC:4035"
//      — the ID-form dedupe again (R3): the symbol entry form must dedupe
//      onto the ID form exactly as B proves for the primary probe.
//   F  SPA transition primary→emission probe: from state A, in-page hash
//      navigation to #!/hgnc_id/HGNC:5 → report re-resolves ("A1BG") → the
//      canonical UPDATES to the HGNC:5 href — exactly one, byte-exact. THE
//      update-on-transition proof: D only shows emission from a fresh load;
//      only a transition shows an existing canonical being replaced rather
//      than left stale on the previous report's href (a cleared tag fails
//      here too). Replaces spec F3's clear-proof case — the clear/null path
//      stays proven by H and I. The heading text changes (TP53 → A1BG), so
//      the new heading text is itself the transition-settle observable.
//   G  root index #!/ → srIndex sets document.title to the PLURAL
//      "Gene symbol reports | HUGO Gene Nomenclature Committee" (the shell's
//      static title is the singular "Gene symbol report | …" — plural is the
//      route-resolution observable) → exactly one canonical, fragment-free
//      href "http://localhost:8079/data/gene-symbol-report/".
//   H  204 notFound #!/hgnc_id/HGNC:99999999 (nonexistent numeric id;
//      amended 2026-10-01 from #!/symbol/ZZZNOPE — symbol-form no-row 500s at
//      the CGI per the spec's amended CGI-semantics bullet:
//      ReportBySymbol.pm types `report` strictly and dies on the zero-row
//      undef; only the ID form reaches the 204 branch) → the sReport resolve
//      SUCCEEDS on the 204 (AngularJS $http treats 2xx as success) and
//      SReportCtrl takes its notFound branch → wait the notFound UI
//      (.error-container, "able to find this symbol report") → ZERO
//      canonical tags. A soft-404 inside the report state must never be
//      canonicalized (PRD non-goal; genegroup F2 case-G analogue).
//   I  error state #!/hgnc_id/HGNC:abc → the app's getReport sends
//      symbol=HGNC:abc → CGI 400 → resolve rejects → $transitions.onError →
//      `error` state → wait <h1> "Symbol report error" → ZERO canonical tags.
//   J  pre-JS purity guard: raw GET /data/gene-symbol-report/ (HTML only, no
//      JS executed) contains zero rel="canonical" — guards the ADR-0001
//      JS-only contract against accidental static emission.
//
// Usage:
//   node scripts/r5c/symbol-canonical.mjs
//     (no arguments)
//   R5C_FIRST_LOAD_MS / R5C_SETTLED_MS  optional wait-budget overrides for
//     slow hosts (defaults 30000 / 15000). Canonical positive integers only
//     ([1-9][0-9]*) — anything else exits 2 before any browser or network
//     activity (F0.4 discipline, cf. STACK_PROOF_TIMEOUT in
//     scripts/stack-proof.sh).
//
// Exit codes: 0 = all ten cases pass; 1 = any case failed; 2 = harness/
// environment error (bad R5C_*_MS env value, stack unreachable, Chrome not
// launchable).
//
// Style follows scripts/r5c/group-canonical.mjs: per-case PASS/FAIL lines, a
// summary, non-zero exit on any failure, no secrets, no stack teardown — the
// stack is left exactly as found (read-only traffic; the browser we start is
// closed).

import { chromium } from 'playwright';

const BASE_URL = 'http://localhost:8079';
const APP_URL = `${BASE_URL}/data/gene-symbol-report/`;
// Primary probe gene: TP53 (HGNC:11998) — byte-stable primary since spec F3
// (user decision 2026-10-01); under the R6 waiver it is simply the first of
// the all-ids emission probes (cases A/B/C).
const PROBE_GENE_ID = 'HGNC:11998';
const PROBE_GENE_SYMBOL = 'TP53';
// The single expected canonical href for cases A, B and C — byte-exact, with
// the literal-colon ID form the site's own internal links use. B and C assert
// this same string, which IS the byte-identical-to-A comparison (R3).
const PROBE_ID_FORM_HREF = `${APP_URL}#!/hgnc_id/${PROBE_GENE_ID}`;
// Emission probes (spec F3's non-cohort suppression probes, flipped to
// emission by the R6 waiver of record, 2026-10-08): HGNC:5 = A1BG (cases
// D/F), and the symbol-form probe ACKR1 (case E) whose resolved id drives
// E's expected ID-form href.
const EMISSION_PROBE_GENE_ID = 'HGNC:5';
const EMISSION_PROBE_GENE_SYMBOL = 'ACKR1';
const EMISSION_PROBE_SYMBOL_RESOLVED_ID = 'HGNC:4035';
// Expected ID-form canonical hrefs for the emission probes — the same byte
// form as the primary probe's (D/F for HGNC:5; E for the ACKR1-resolved id):
// under the waiver these are asserted exactly-one-and-byte-exact, never
// suppressed.
const EMISSION_PROBE_ID_FORM_HREF = `${APP_URL}#!/hgnc_id/${EMISSION_PROBE_GENE_ID}`;
const EMISSION_PROBE_SYMBOL_ID_FORM_HREF = `${APP_URL}#!/hgnc_id/${EMISSION_PROBE_SYMBOL_RESOLVED_ID}`;
// Root state sets the plural title; the shell's static <title> is singular
// ("Gene symbol report | …") — the plural is the route-resolution observable
// (the report states never touch document.title; SReportCtrl.headTitle is
// dead — spec Constraints "Route-resolution observables").
const ROOT_TITLE = 'Gene symbol reports | HUGO Gene Nomenclature Committee';
// Nonexistent NUMERIC id: the CGI answers HTTP 204 (ReportById types `report`
// as Maybe[...] — undef allowed), AngularJS $http treats 2xx as SUCCESS, so
// the sReport resolve succeeds and SReportCtrl renders its notFound UI
// (.error-container, ng-show="vm.notFound") — a soft-404 INSIDE the report
// state. NOTE: this is the ONLY reachable 204 path (spec CGI-semantics
// amendment 2026-10-01): a nonexistent SYMBOL (#!/symbol/ZZZNOPE) dies at the
// CGI under ReportBySymbol.pm's strict report type constraint → HTTP 500 →
// resolve rejects → `error` state (case I's observable), never notFound.
const NOT_FOUND_GENE_ID = 'HGNC:99999999';
// Unique text of the notFound UI's message paragraph (symbol-report.html) —
// the route-resolution observable for case H (that branch changes no title).
const NOT_FOUND_MESSAGE_SNIPPET = 'able to find this symbol report';
// Id that lands the app in the `error` state: getReport('HGNC:abc') sends
// symbol=HGNC:abc (the string fails the HGNC:\d+ id test) → CGI 400 → resolve
// rejects → $transitions.onError redirects to `error` → SRErrorCtrl renders
// <h1 class="title">Symbol report error</h1>. Distinct from case H's 204
// soft-404, which stays INSIDE the report state.
const ERROR_TRIGGER_GENE_ID = 'HGNC:abc';
const ERROR_HEADING_TEXT = 'Symbol report error';
// Generous budgets; every wait is on a real route-resolution observable
// (document.title change, h1.gene-symbol render, error <h1> render, the
// notFound UI, or a fresh post-transition DOM node) — never a fixed sleep.
// FIRST_LOAD covers initial bundle fetch + AngularJS boot on a cold context;
// SETTLED covers post-boot transitions and assertions. Env-overridable
// (spec F2 Task 5 gate P3-b convention) with the F0.4 validation discipline:
// accept canonical decimal positive integers only; reject empty / non-digit /
// leading-zero / zero values with exit 2 and a "positive integer" message
// BEFORE any browser or network activity (this module-level parse runs before
// main() starts the shell fetch or Chrome).
function positiveIntEnvMs(name, defaultMs) {
  const raw = process.env[name];
  if (raw === undefined) {
    return defaultMs;
  }
  if (!/^[1-9][0-9]*$/.test(raw)) {
    console.error(`ERROR: ${name} must be a positive integer (got: ${raw})`);
    process.exit(2);
  }
  return Number(raw);
}
const FIRST_LOAD_TIMEOUT_MS = positiveIntEnvMs('R5C_FIRST_LOAD_MS', 30_000);
const SETTLED_TIMEOUT_MS = positiveIntEnvMs('R5C_SETTLED_MS', 15_000);

const failures = [];
function pass(message) {
  console.log(`PASS ${message}`);
}
function fail(message) {
  failures.push(message);
  console.log(`FAIL ${message}`);
}
function note(message) {
  console.log(`NOTE ${message}`);
}

// --- page-wait helpers (all real observables) -------------------------------

async function waitForTitle(page, title, timeoutMs) {
  await page.waitForFunction(
    (expected) => document.title === expected,
    title,
    { timeout: timeoutMs },
  );
}

// Report success observable: <h1 class="gene-symbol"> renders
// "Symbol report for <span ng-bind="vm.data.symbol">" — the h1's text
// contains the gene's approved symbol. The label span is fixed text, and
// none of the probe symbols (TP53/A1BG/ACKR1) occurs in it, so containment
// is unambiguous for these probes.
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

// Mark every current h1.gene-symbol DOM node, so a LATER wait can require a
// FRESH (post-transition) node: ui-router re-creates the view on a state
// change, so the re-rendered heading is a different node object without the
// marker. Used by case C, where the transition (iReport→sReport) renders the
// same component with the same data — identical heading text — so only node
// freshness distinguishes "before" from "settled after".
async function markGeneSymbolHeadings(page) {
  await page.evaluate(() => {
    for (const h1 of document.querySelectorAll('h1.gene-symbol')) {
      h1.__r5cTransitionMark = true;
    }
  });
}

async function waitForFreshGeneSymbolHeading(page, symbol, timeoutMs) {
  await page.waitForFunction(
    (expected) => {
      const headings = Array.from(document.querySelectorAll('h1.gene-symbol'));
      return (
        headings.length > 0 &&
        headings.every((h1) => !h1.__r5cTransitionMark) &&
        headings.some((h1) => h1.textContent.includes(expected))
      );
    },
    symbol,
    { timeout: timeoutMs },
  );
}

async function waitForErrorHeading(page, timeoutMs) {
  // The error view renders <h1 class="title">Symbol report error</h1>; the
  // raw shell HTML contains no <h1> at all, so this locator is unambiguous.
  await page
    .locator('h1', { hasText: ERROR_HEADING_TEXT })
    .first()
    .waitFor({ state: 'visible', timeout: timeoutMs });
}

async function waitForNotFoundUi(page, timeoutMs) {
  // The report view's soft-404 branch sets vm.notFound, which ng-shows the
  // error-container div (present-but-hidden in the compiled view; visible
  // only once the resolve succeeded AND SReportCtrl took the notFound branch
  // — a real route-resolution observable for a branch that changes no title).
  await page
    .locator('.error-container p', { hasText: NOT_FOUND_MESSAGE_SNIPPET })
    .first()
    .waitFor({ state: 'visible', timeout: timeoutMs });
}

async function canonicalHrefs(page) {
  // Counts across the whole document (not just <head>) so a canonical wrongly
  // injected into <body> is caught too. getAttribute keeps comparisons
  // byte-exact (no URL resolution, no serialization).
  return page.evaluate(() =>
    Array.from(document.querySelectorAll('link[rel="canonical"]')).map((link) =>
      link.getAttribute('href'),
    ),
  );
}

async function waitForSingleCanonical(page, expectedHref, timeoutMs) {
  await page.waitForFunction(
    (expected) => {
      const links = document.querySelectorAll('link[rel="canonical"]');
      return links.length === 1 && links[0].getAttribute('href') === expected;
    },
    expectedHref,
    { timeout: timeoutMs },
  );
}

// Assert exactly-one canonical with a byte-exact href, once the case's
// route-resolution observable has already fired. The wait (not an immediate
// check) keeps this race-free: the canonical may land on the same transition
// tick as the observable or shortly after. Diagnoses the three failure modes:
// zero tags ("no canonical emitted" — the R6W RED profile for D/E, and for F
// against the gated bundle's clear-on-non-cohort), more than one (invariant
// violation), one wrong href (stale / not updated on transition / wrong
// byte-form).
async function assertSingleCanonical(
  page,
  caseId,
  description,
  expectedHref,
  timeoutMs,
) {
  try {
    await waitForSingleCanonical(page, expectedHref, timeoutMs);
    pass(`${caseId}: ${description} — exactly one canonical, href byte-exact "${expectedHref}"`);
    return true;
  } catch {
    const hrefs = await canonicalHrefs(page);
    if (hrefs.length === 0) {
      fail(
        `${caseId}: ${description} — no canonical emitted (zero link[rel="canonical"] found after route resolution); expected exactly one "${expectedHref}"`,
      );
    } else if (hrefs.length > 1) {
      fail(
        `${caseId}: ${description} — exactly-one invariant violated: ${hrefs.length} canonical tags (${hrefs.map((h) => `"${h}"`).join(', ')})`,
      );
    } else {
      fail(
        `${caseId}: ${description} — canonical href is stale/wrong: got "${hrefs[0]}", expected "${expectedHref}"`,
      );
    }
    return false;
  }
}

// Assert ZERO canonical tags, waiting (not checking once): silence must hold
// once the route has settled — the transition's onSuccess hook is what
// enforces null ⇒ clear, so the zero may only become true after that hook
// ran (an immediate check would race it).
async function assertZeroCanonicals(page, caseId, description, timeoutMs) {
  try {
    await page.waitForFunction(
      () => document.querySelectorAll('link[rel="canonical"]').length === 0,
      null,
      { timeout: timeoutMs },
    );
    pass(`${caseId}: ${description} — zero canonical tags`);
    return true;
  } catch {
    const hrefs = await canonicalHrefs(page);
    fail(
      `${caseId}: ${description} — expected zero canonical tags, found ${hrefs.length} (${hrefs.map((h) => `"${h}"`).join(', ')})`,
    );
    return false;
  }
}

// --- cases ------------------------------------------------------------------

// Each case takes a fresh page (isolation); C and F establish state A inside
// themselves because their whole point is the transition FROM it.

// Navigate to the primary probe gene's ID-form URL and wait for its
// route-resolution observable — the h1.gene-symbol heading. Used by A
// directly and by C/F as the transition origin.
async function establishStateA(page) {
  await page.goto(`${APP_URL}#!/hgnc_id/${PROBE_GENE_ID}`, {
    timeout: FIRST_LOAD_TIMEOUT_MS,
  });
  await waitForGeneSymbolHeading(page, PROBE_GENE_SYMBOL, FIRST_LOAD_TIMEOUT_MS);
}

async function caseA(page) {
  const url = `${APP_URL}#!/hgnc_id/${PROBE_GENE_ID}`;
  await establishStateA(page);
  await assertSingleCanonical(
    page,
    'A',
    `primary-probe deep-link ${url} resolves the "${PROBE_GENE_SYMBOL}" report`,
    PROBE_ID_FORM_HREF,
    SETTLED_TIMEOUT_MS,
  );
}

async function caseB(page) {
  const url = `${APP_URL}#!/symbol/${PROBE_GENE_SYMBOL}`;
  await page.goto(url, { timeout: FIRST_LOAD_TIMEOUT_MS });
  await waitForGeneSymbolHeading(page, PROBE_GENE_SYMBOL, FIRST_LOAD_TIMEOUT_MS);
  // Byte-identical to A (R3): asserting A's exact href string IS the full-
  // href byte comparison — the symbol form must dedupe onto the ID form.
  await assertSingleCanonical(
    page,
    'B',
    `primary-probe symbol-form ${url} resolves the same report`,
    PROBE_ID_FORM_HREF,
    SETTLED_TIMEOUT_MS,
  );
}

async function caseC(page) {
  await establishStateA(page);
  await markGeneSymbolHeadings(page);
  // In-page SPA transition: hash assignment only — no page reload.
  await page.evaluate((symbol) => {
    window.location.hash = `#!/symbol/${symbol}`;
  }, PROBE_GENE_SYMBOL);
  // Settle observable: a FRESH h1.gene-symbol (the marked pre-transition node
  // gone) with the same symbol text — the sReport view re-rendered, i.e. the
  // iReport→sReport transition completed (heading text alone cannot tell: it
  // is identical on both sides of this transition).
  await waitForFreshGeneSymbolHeading(page, PROBE_GENE_SYMBOL, SETTLED_TIMEOUT_MS);
  await assertSingleCanonical(
    page,
    'C',
    `SPA transition #!/hgnc_id/${PROBE_GENE_ID} → #!/symbol/${PROBE_GENE_SYMBOL} leaves the canonical unchanged (byte-identical to A)`,
    PROBE_ID_FORM_HREF,
    SETTLED_TIMEOUT_MS,
  );
}

async function caseD(page) {
  const url = `${APP_URL}#!/hgnc_id/${EMISSION_PROBE_GENE_ID}`;
  await page.goto(url, { timeout: FIRST_LOAD_TIMEOUT_MS });
  await waitForGeneSymbolHeading(page, 'A1BG', FIRST_LOAD_TIMEOUT_MS);
  const ok = await assertSingleCanonical(
    page,
    'D',
    `emission-probe deep-link ${url} resolves the "A1BG" report`,
    EMISSION_PROBE_ID_FORM_HREF,
    SETTLED_TIMEOUT_MS,
  );
  if (ok) {
    note(
      'D: binding — all-ids emission under the R6 waiver (2026-10-08): this gene was spec F3\'s suppressed non-cohort probe; under full rollout its valid resolved id must emit the ID-form href exactly once, byte-exact (a zero or a wrong byte-form here means the gate crept back or emission broke)',
    );
  }
}

async function caseE(page) {
  const url = `${APP_URL}#!/symbol/${EMISSION_PROBE_GENE_SYMBOL}`;
  await page.goto(url, { timeout: FIRST_LOAD_TIMEOUT_MS });
  await waitForGeneSymbolHeading(page, EMISSION_PROBE_GENE_SYMBOL, FIRST_LOAD_TIMEOUT_MS);
  // Byte-identical ID-form dedupe (R3), as B proves for the primary probe:
  // asserting the resolved ID-form href string IS the full-href byte
  // comparison — the symbol entry form must dedupe onto the ID form.
  const ok = await assertSingleCanonical(
    page,
    'E',
    `emission-probe symbol-form ${url} resolves the "${EMISSION_PROBE_GENE_SYMBOL}" report`,
    EMISSION_PROBE_SYMBOL_ID_FORM_HREF,
    SETTLED_TIMEOUT_MS,
  );
  if (ok) {
    note(
      'E: binding — the symbol entry form dedupes onto the ID form for any gene (R3; all ids emit under the R6 waiver), exactly as B proves for the primary probe',
    );
  }
}

async function caseF(page) {
  // From state A (primary probe, carrying the TP53 canonical), transition
  // in-page to the emission probe: the canonical must UPDATE to the newly
  // resolved gene's ID-form href — not stay stale on the previous report's
  // href, and not be cleared (a cleared tag fails here too; the clear/null
  // path is proven by H and I). The heading text changes (TP53 → A1BG), so
  // the new heading text is itself the transition-settle observable, exactly
  // as in the pre-R6W harness.
  await establishStateA(page);
  await page.evaluate((id) => {
    window.location.hash = `#!/hgnc_id/${id}`;
  }, EMISSION_PROBE_GENE_ID);
  await waitForGeneSymbolHeading(page, 'A1BG', SETTLED_TIMEOUT_MS);
  const ok = await assertSingleCanonical(
    page,
    'F',
    `SPA transition ${PROBE_GENE_ID} → ${EMISSION_PROBE_GENE_ID} (#!/hgnc_id/${EMISSION_PROBE_GENE_ID}) updates the canonical`,
    EMISSION_PROBE_ID_FORM_HREF,
    SETTLED_TIMEOUT_MS,
  );
  if (ok) {
    note(
      'F: the update-on-transition proof — the existing canonical must be replaced with the newly resolved gene\'s ID-form href (exactly one, byte-exact); D only shows emission from a fresh load, so only this transition case catches a stale or cleared tag (spec R6W replaced F3\'s clear-proof here; clear semantics stay proven by H/I)',
    );
  }
}

async function caseG(page) {
  const url = `${APP_URL}#!/`;
  await page.goto(url, { timeout: FIRST_LOAD_TIMEOUT_MS });
  await waitForTitle(page, ROOT_TITLE, FIRST_LOAD_TIMEOUT_MS);
  await assertSingleCanonical(
    page,
    'G',
    `root index ${url} resolves the symbol-reports index`,
    APP_URL, // fragment-free shell self-canonical (R3/R4 shared contract)
    SETTLED_TIMEOUT_MS,
  );
}

async function caseH(page) {
  // Deep-linked nonexistent numeric id: CGI 204 → resolve SUCCEEDS → report
  // state → SReportCtrl's notFound UI (soft-404 INSIDE the report state — NOT
  // the `error` state of case I). The 204's resolve data is empty, so the
  // policy finds no hgnc_id and returns null ⇒ clear, so this must hold zero
  // canonicals; canonicalizing a soft-404 is actively harmful (PRD
  // non-goal).
  const url = `${APP_URL}#!/hgnc_id/${NOT_FOUND_GENE_ID}`;
  await page.goto(url, { timeout: FIRST_LOAD_TIMEOUT_MS });
  await waitForNotFoundUi(page, FIRST_LOAD_TIMEOUT_MS);
  const ok = await assertZeroCanonicals(
    page,
    'H',
    `deep-link ${url} (nonexistent numeric id → CGI 204 → report notFound UI) shows the soft-404 view`,
    SETTLED_TIMEOUT_MS,
  );
  if (ok) {
    note(
      'H: binding — the 204 soft-404 stays inside the report state and must never be canonicalized; it binds against the live 204 path: the empty resolve data carries no hgnc_id, so the policy returns null ⇒ clear at transition time',
    );
  }
}

async function caseI(page) {
  // getReport('HGNC:abc') sends symbol=HGNC:abc → CGI 400 → resolve rejects →
  // $transitions.onError → `error` state (also sets the plural document.title;
  // the h1 is the view's own unambiguous observable).
  const url = `${APP_URL}#!/hgnc_id/${ERROR_TRIGGER_GENE_ID}`;
  await page.goto(url, { timeout: FIRST_LOAD_TIMEOUT_MS });
  await waitForErrorHeading(page, FIRST_LOAD_TIMEOUT_MS);
  const ok = await assertZeroCanonicals(
    page,
    'I',
    `deep-link ${url} (CGI 400 → resolve rejects) renders the error view`,
    SETTLED_TIMEOUT_MS,
  );
  if (ok) {
    note(
      'I: binding — error states emit nothing by policy (policy → null ⇒ clear), so an error view must never carry a canonical; it binds against the live error path: CGI 400 → resolve rejects → $transitions.onError redirects to the error state, which must show zero canonical tags',
    );
  }
}

async function caseJ() {
  // Pre-JS purity: fetch the served shell HTML and inspect the text only —
  // no browser, no JS execution. Any rel="canonical" here means someone
  // emitted statically, violating the ADR-0001 JS-only contract.
  const response = await fetch(APP_URL);
  if (!response.ok) {
    fail(`J: raw GET ${APP_URL} → HTTP ${response.status}`);
    return;
  }
  const html = await response.text();
  // Gate P3-f (F2 convention): tolerate unquoted rel=canonical and
  // multi-valued rel (rel="canonical alternate") while staying
  // false-positive-safe — the rel attribute of each <link> tag is extracted
  // and its value token-split on whitespace, so rel="canonicalized" /
  // data-rel="canonical" / the word canonical outside a link tag's rel
  // attribute never match.
  const linkTags = html.match(/<link\b[^>]*>/gi) ?? [];
  const relAttr = /\srel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+))/i;
  const match = linkTags.find((tag) => {
    const m = tag.match(relAttr);
    if (!m) {
      return false;
    }
    const relTokens = (m[1] ?? m[2] ?? m[3] ?? '')
      .trim()
      .toLowerCase()
      .split(/\s+/);
    return relTokens.includes('canonical');
  });
  if (match) {
    fail(
      `J: raw shell HTML (no JS executed) contains a canonical link tag — ADR-0001 JS-only contract violated: ${match}`,
    );
  } else {
    pass(
      `J: raw GET ${APP_URL} HTML contains zero rel="canonical" (pre-JS purity; ADR-0001 JS-only contract intact)`,
    );
  }
}

// --- runner -----------------------------------------------------------------

// One FAIL per failing case max (inner assertions report and return; only
// navigation/observable errors throw, caught here and reported as such —
// distinct from a canonical-behaviour failure). Page-needing cases get a
// fresh page from `pageFactory`, closed here whatever the outcome.
async function runCase(caseId, description, fn, pageFactory) {
  let page;
  try {
    if (pageFactory) {
      page = await pageFactory();
    }
    await fn(page);
  } catch (err) {
    fail(
      `${caseId}: ${description} — harness/navigation error (observable never appeared?): ${String(err.message).split('\n')[0]}`,
    );
  } finally {
    if (page) {
      await page.close().catch(() => {});
    }
  }
}

async function main() {
  console.log('== R5c symbol-canonical harness (spec R6W): symbol-report slice against :8079 ==');

  // Pre-flight reachability (before any browser activity): a quick raw fetch
  // of the app shell. Mirrors the group harness's pre-Chrome index fetch —
  // stack-down is an environment error (exit 2), not a case failure.
  try {
    const response = await fetch(APP_URL);
    if (!response.ok) {
      console.error(`ERROR: GET ${APP_URL} → HTTP ${response.status} (is the stack up?)`);
      process.exit(2);
    }
    await response.body?.cancel();
  } catch (err) {
    console.error(
      `ERROR: cannot reach ${APP_URL} (is the stack up?): ${err.message}`,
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
  try {
    await runCase('A', 'primary-probe ID-form canonical', (page) => caseA(page), newPage);
    await runCase('B', 'primary-probe symbol-form canonical', (page) => caseB(page), newPage);
    await runCase('C', 'SPA-transition canonical invariance', (page) => caseC(page), newPage);
    await runCase('D', 'emission-probe ID-form canonical', (page) => caseD(page), newPage);
    await runCase('E', 'emission-probe symbol-form canonical', (page) => caseE(page), newPage);
    await runCase('F', 'SPA-transition canonical update', (page) => caseF(page), newPage);
    await runCase('G', 'root-index canonical', (page) => caseG(page), newPage);
    await runCase('H', 'soft-404 report notFound silence', (page) => caseH(page), newPage);
    await runCase('I', 'error-state silence', (page) => caseI(page), newPage);
    await runCase('J', 'pre-JS purity', () => caseJ());
  } finally {
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
  }

  const total = 10;
  const passed = total - failures.length;
  console.log(`== R5c symbol-canonical: ${passed}/${total} cases passed ==`);
  if (failures.length > 0) {
    console.log('== failed cases:');
    for (const message of failures) {
      console.log(`  - ${message}`);
    }
    process.exitCode = 1;
  } else {
    console.log('== R5c symbol-canonical: all cases green ==');
    process.exitCode = 0;
  }
}

main();
