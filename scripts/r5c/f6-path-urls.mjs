#!/usr/bin/env node
//
// f6-path-urls.mjs — F6 acceptance harness (spec
// .ai/specs/f6-gene-report-url-migration.md, Tasks 2–5). Drives the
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
// Cases (Task 5 — unknown-ID noindex + unparseable-subpath handling, D4):
//   F  unknown NUMERIC id at the path URL (hgnc_id/HGNC:99999999 — the
//      real CGI 204 path against the seeded DB; only the ID form reaches
//      the 204 branch, a nonexistent symbol 500s at the CGI) → the report
//      state's notFound UI renders (resolve SUCCEEDS on the 204 with
//      empty data) → exactly one <meta name="robots" content="noindex">
//      AND zero canonical tags (the shipped clear semantics preserved).
//   G  garbage subpath (…/not-a-route — Task 1's fallback serves the
//      shell; the T2 bridge classifies it 'unparseable' and seeds NO
//      route, so the app boots to its root/otherwise redirect at the
//      garbage URL; the plural root title is the boot-settle observable)
//      → exactly one robots noindex meta AND zero canonical tags (T5b,
//      D5 amendment of 2026-11-13: garbage-arrival clears — the canonical
//      policy's root branch consults T2's classification on the remainder
//      under the mounted base, and only class 'base' self-canonicalizes;
//      the ruled-out near-miss was the garbage URL self-canonical riding
//      alongside the noindex).
//   H  valid record (the HGNC:5 path URL) → the HARD NEGATIVE: NO noindex
//      meta (zero robots metas) + the exactly-one path-form canonical +
//      the D6 title — the full valid-record posture in one composite
//      case, guarding against over-injection. A pure-negative case like
//      this one cannot RED on the pre-T5 bundle (with no noindex
//      machinery anywhere, "no noindex" holds vacuously); it gates the
//      POST-change state — a leftover noindex on a valid record fails it.
//
// Cases (F6 gate round-1 remediation Task 2 — P2-A, the in-app title
// family, D6 unchanged-titles half; spec f6-gate-round1-p2-remediation.md):
//   I  in-app valid→notFound(204) title reset: from the HGNC:5 path URL
//      (precondition half: the per-record EXPECTED_TITLE is bound), an
//      in-page hash transition (no page reload) to
//      #!/hgnc_id/HGNC:99999999 → notFound UI → document.title must be
//      byte-exact the shell's static SINGULAR "Gene symbol report | HUGO
//      Gene Nomenclature Committee" (D6: the notFound view keeps the
//      shell static, byte-identical to the fresh-boot form) + exactly-one
//      noindex (green-on-arrival pin — pre-existing). Pre-remediation
//      RED: the controller's 204 branch early-returns above the T4 title
//      seam, so the PREVIOUS record's per-record title persists at the
//      notFound view — or, under the transition-churn race, the plural
//      root static (either stale form is the gate round-1 P2-A
//      observable). Then the
//      error twin of the family: in-page hash → #!/symbol/ZZNOGENEZZ →
//      CGI 500 → `error` state → title === the plural ROOT_TITLE and
//      exactly-one noindex — BOTH green-on-arrival pins (SRErrorCtrl's
//      constructor reset is pre-existing prior-project code, pinned to
//      guard the family, not fixed this round). Sequential halves, one
//      FAIL max (F/G two-half precedent).
//
// (This file is the F6 harness of record — T3's pre-sanctioned
// byte-form supersession has been applied to scripts/r5c/symbol-canonical.mjs
// alongside this case.)
//
// Cases (F6 gate round-1 remediation Task 3 — P2-B hash-coupled degenerate
// + TE-P3-3 D2 scoping negatives; spec f6-gate-round1-p2-remediation.md):
//   J  hash-carrying garbage arrival (…/not-a-route#!/foo): the T2 bridge
//      takes the pathname verbatim as its base whenever a hash is present,
//      so no route seeds and the app boots to root at the garbage URL —
//      the plural ROOT_TITLE is the boot-settle observable (case G's
//      hash-free twin), then exactly-one robots noindex meta (the RED
//      half: pre-remediation the index.js boot capture consumed the FULL
//      pathBridgeDecision, whose hash-coupled basePath derivation
//      self-derives the garbage pathname's base ⇒ remainder '' ⇒ class
//      'base' ⇒ NO noindex — the D4-forbidden indexable contentless 200
//      the gate round-1 probe caught) AND zero canonical tags
//      (GREEN-ON-ARRIVAL pin — T5b made the canonical root branch
//      hash-independent at the mounted-base seam this round's fix
//      mirrors; labeled per the F1/F3 no-artificial-RED precedent).
//   K  D2 scoping negatives made persistent (TE-P3-3): raw fetch, no
//      browser (case-J-of-symbol-canonical.mjs precedent — the server
//      response IS the observable): /data/genegroup/group/2 → 404 (no
//      fallback outside the report subtree, runbook §7 guardrail) and
//      /about/guidelines/ → 200 (an unrelated site path unaffected).
//      GREEN-ON-ARRIVAL pin, labeled: D2 landed at Task 1 (one-off curl
//      probes); the point is persistence in the automated gate, not a
//      RED.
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
  assertZeroCanonicals,
  waitForNotFoundUi,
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
// Task 5 (D4) probes: the nonexistent NUMERIC id (the only reachable 204
// path — the CGI's ReportById allows the zero-row undef; a nonexistent
// SYMBOL 500s under ReportBySymbol.pm's strict typing and lands the app in
// its `error` state instead), and a garbage subpath under the report
// subtree (the T2 bridge's 'unparseable' class: nothing seeds a route).
// NOT_FOUND_MESSAGE_SNIPPET is unique text of the notFound UI's message
// paragraph (symbol-report.html) — the route-resolution observable for a
// branch that changes no title.
const UNKNOWN_GENE_ID = 'HGNC:99999999';
const UNKNOWN_ID_PATH_URL = `${REPORT_URL}hgnc_id/${UNKNOWN_GENE_ID}`;
const GARBAGE_SUBPATH = 'not-a-route';
const GARBAGE_PATH_URL = `${REPORT_URL}${GARBAGE_SUBPATH}`;
const NOT_FOUND_MESSAGE_SNIPPET = 'able to find this symbol report';
// The root index sets the PLURAL document.title (the shell's static title
// is singular) — case G's boot-settle observable: it proves the app booted
// and routed before the noindex assertion, so a missing meta is pinned as
// noindex-machinery-missing, not app-not-booted (same observable family as
// symbol-canonical.mjs case G).
const ROOT_TITLE = 'Gene symbol reports | HUGO Gene Nomenclature Committee';
// F6 gate round-1 remediation (P2-A, Task 2) constants: the shell's
// static SINGULAR title — the byte-form the 204 branch must reset
// document.title to (D6: notFound keeps the shell static, byte-identical
// to the fresh-boot form; the same literal is the controller
// constructor's headTitle init and dev/data/gene-symbol-report/
// index.html:25). The error twin of the family: a nonexistent SYMBOL at
// the CGI (ReportBySymbol.pm's strict report typing dies → HTTP 500)
// rejects the resolve → `error` state → SRErrorCtrl, whose constructor
// resets the title to the PLURAL static (ROOT_TITLE — pre-existing).
// ERROR_VIEW_SNIPPET is the error view's stable static guidance text
// (error/error.html — static HTML, more stable than the ng-bound h1):
// the error leg's route-resolution observable.
const SHELL_STATIC_TITLE = 'Gene symbol report | HUGO Gene Nomenclature Committee';
const ERROR_LEG_LEGACY_HASH = '#!/symbol/ZZNOGENEZZ';
const ERROR_VIEW_SNIPPET = 'If this error persists please email';
// F6 gate round-1 remediation (P2-B, Task 3) constants: the garbage subpath
// carrying a NON-report fragment — the hash-coupled degenerate arrival the
// gate probe caught (zero robots tags at this URL on the pre-remediation
// bundle: the full pathBridgeDecision classifies it 'base', so the noindex
// boot capture must instead consume classifyReportSubpath on the
// mounted-base remainder of the pathname alone, hash-independent — the
// T5b canonical root-branch seam). And the D2 scoping negatives (TE-P3-3):
// the genegroup URL T1's fallback must keep 404 (subtree-only scope) and an
// unrelated site path that must keep serving 200.
const GARBAGE_FRAGMENT_URL = `${GARBAGE_PATH_URL}#!/foo`;
const GENEGROUP_URL = `${BASE_URL}/data/genegroup/group/2`;
const UNRELATED_SITE_PATH_URL = `${BASE_URL}/about/guidelines/`;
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

// --- noindex-assertion family (Task 5, local to this harness) ----------------
// Mirrors _harness-core.mjs's canonical family (assertSingleCanonical /
// assertZeroCanonicals) for the D4 robots meta. Defined HERE, not added to
// the core: the core is private to the r5c pair (its header of record) and
// Task 5's Files list pins changes to this file only. Same wait-not-check
// discipline (race-free: the meta either lands on the transition's hook or
// never will), same one-FAIL-per-case wording with the found-state shown.

async function robotsMetaContents(page) {
  // Counts across the whole document (not just <head>) so a robots meta
  // wrongly injected into <body> is caught too — same containment choice
  // as the core's canonicalHrefs.
  return page.evaluate(() =>
    Array.from(document.querySelectorAll('meta[name="robots"]')).map((meta) =>
      meta.getAttribute('content'),
    ),
  );
}

async function assertSingleNoindex(report, page, caseId, description, timeoutMs) {
  try {
    await page.waitForFunction(
      () => {
        const metas = document.querySelectorAll('meta[name="robots"]');
        return metas.length === 1 && metas[0].getAttribute('content') === 'noindex';
      },
      null,
      { timeout: timeoutMs },
    );
    report.pass(
      `${caseId}: ${description} — exactly one meta[name="robots"], content "noindex"`,
    );
    return true;
  } catch {
    const contents = await robotsMetaContents(page);
    report.fail(
      `${caseId}: ${description} — expected exactly one meta[name="robots"] with content "noindex", found ${contents.length} (${contents.map((c) => `"${c}"`).join(', ') || 'none'}) within ${timeoutMs}ms`,
    );
    return false;
  }
}

async function assertZeroNoindex(report, page, caseId, description, timeoutMs) {
  try {
    await page.waitForFunction(
      () => document.querySelectorAll('meta[name="robots"]').length === 0,
      null,
      { timeout: timeoutMs },
    );
    report.pass(`${caseId}: ${description} — zero meta[name="robots"] (no noindex)`);
    return true;
  } catch {
    const contents = await robotsMetaContents(page);
    report.fail(
      `${caseId}: ${description} — expected ZERO meta[name="robots"] (no noindex on a valid record, D4 hard negative), found ${contents.length} (${contents.map((c) => `"${c}"`).join(', ')})`,
    );
    return false;
  }
}

// Document-title wait (case G's boot-settle observable) — same shape as
// symbol-canonical.mjs's local waitForTitle.
async function waitForTitle(page, title, timeoutMs) {
  await page.waitForFunction(
    (expected) => document.title === expected,
    title,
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

// Task 5 (D4) — the unknown-id noindex case: the real CGI 204 path against
// the seeded DB. The notFound UI (resolve SUCCEEDS on the 204 with empty
// data; SReportCtrl takes its notFound branch INSIDE the report state —
// not the `error` state) is the route-resolution observable, then the two
// D4 assertions: exactly-one noindex meta + ZERO canonicals (the shipped
// clear semantics preserved — the empty resolve data carries no hgnc_id,
// so the canonical policy returns null ⇒ clear at transition time). One
// FAIL per case max: the canonical half presupposes the view settled, so
// a noindex FAIL stops the case.
async function caseF(page) {
  await page.goto(UNKNOWN_ID_PATH_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
  await waitForNotFoundUi(page, NOT_FOUND_MESSAGE_SNIPPET, FIRST_LOAD_TIMEOUT_MS);
  const noindexOk = await assertSingleNoindex(
    report,
    page,
    'F',
    `unknown numeric id ${UNKNOWN_GENE_ID} at the path URL (CGI 204 → report notFound UI) carries the noindex meta`,
    SETTLED_TIMEOUT_MS,
  );
  if (!noindexOk) {
    return;
  }
  const zeroCanonicalsOk = await assertZeroCanonicals(
    report,
    page,
    'F',
    `unknown-id notFound view carries zero canonical tags (clear semantics preserved)`,
    SETTLED_TIMEOUT_MS,
  );
  if (zeroCanonicalsOk) {
    note(
      'F: binding (D4) — the 204 soft-404 stays inside the report state and must carry noindex + zero canonicals: never an indexable contentless 200; the real-404 alternative was rejected (fragments never reach the server, so noindex is the consistent mechanism for both URL forms)',
    );
  }
}

// Task 5 (D4) + T5b (D5 amendment of 2026-11-13) — the garbage-subpath
// case: Task 1's fallback serves the shell at the unparseable subpath,
// the T2 bridge seeds no route, and the app boots to its root/otherwise
// redirect at the garbage URL. The plural root title is the boot-settle
// observable (proves the app booted and routed — so a missing meta is
// noindex-machinery-missing, not app-not-booted), then the two
// garbage-arrival assertions: exactly-one noindex meta (T5) and ZERO
// canonical tags (T5b: garbage-arrival clears — the canonical policy's
// root branch consumes T2's classifyReportSubpath on the remainder under
// the mounted base and only class 'base' self-canonicalizes, so the
// garbage arrival must CLEAR; the near-miss the amendment ruled out was
// exactly one canonical self-pointing at the garbage URL). One FAIL per
// case max, case F's two-half precedent: the canonical half presupposes
// the boot settled and the noindex machinery present, so a noindex FAIL
// stops the case. Both halves wait on real observables (the meta/canonical
// tag either lands on the transition's hook or never will).
async function caseG(page) {
  await page.goto(GARBAGE_PATH_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
  await waitForTitle(page, ROOT_TITLE, FIRST_LOAD_TIMEOUT_MS);
  const noindexOk = await assertSingleNoindex(
    report,
    page,
    'G',
    `garbage subpath ${GARBAGE_PATH_URL} (unparseable → no route seeded) carries the noindex meta`,
    SETTLED_TIMEOUT_MS,
  );
  if (!noindexOk) {
    return;
  }
  const zeroCanonicalsOk = await assertZeroCanonicals(
    report,
    page,
    'G',
    `garbage-subpath root view carries zero canonical tags (garbage-arrival clears)`,
    SETTLED_TIMEOUT_MS,
  );
  if (zeroCanonicalsOk) {
    note(
      'G: binding (D4) — unparseable report-subtree subpaths ride the Task-2 bridge\'s classification (consume, not duplicate): nothing seeds a route there, so the served view must never be an indexable contentless 200',
    );
    note(
      'G: binding (D5 amendment 2026-11-13, T5b) — garbage-arrival clears; the root self-canonical applies only at the mounted base: a garbage URL is not a record (R9) and must never carry one',
    );
  }
}

// Task 5 (D4) — the valid-record HARD NEGATIVE, one composite case: the
// h1 observable proves the report resolved, then all three valid-record
// posture assertions — ZERO robots metas (no noindex on a valid record,
// ever), exactly-one path-form canonical (byte-exact the loaded URL), and
// the D6 title. One FAIL per case max; each later half presupposes the
// earlier one, so a FAIL stops the case. (Pre-T5 this case is vacuously
// green — with no noindex machinery anywhere, "zero robots metas" holds —
// it gates the POST-change state: over-injection onto valid records fails
// it. See the case-G/H header note.)
async function caseH(page) {
  await page.goto(ID_PATH_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
  await waitForGeneSymbolHeading(page, GENE_SYMBOL, FIRST_LOAD_TIMEOUT_MS);
  const noNoindexOk = await assertZeroNoindex(
    report,
    page,
    'H',
    `valid record (${GENE_ID}) carries NO noindex`,
    SETTLED_TIMEOUT_MS,
  );
  if (!noNoindexOk) {
    return;
  }
  const canonicalOk = await assertSingleCanonical(
    report,
    page,
    'H',
    `valid record (${GENE_ID}) carries the path-form canonical`,
    ID_PATH_URL,
    SETTLED_TIMEOUT_MS,
  );
  if (!canonicalOk) {
    return;
  }
  try {
    await waitForTitle(page, EXPECTED_TITLE, SETTLED_TIMEOUT_MS);
  } catch {
    const actualTitle = await page.title().catch(() => '<title unavailable>');
    fail(
      `H: valid record posture — document.title regressed from the D6 composition: expected "${EXPECTED_TITLE}", still "${actualTitle}"`,
    );
    return;
  }
  pass(
    `H: valid record posture — no noindex + exactly-one canonical "${ID_PATH_URL}" + title "${EXPECTED_TITLE}"`,
  );
  note(
    'H: binding (D4 hard negative + D5 + D6 composite) — a valid record must carry no noindex while carrying its canonical and per-record title: the noindex set is notFound/error/unparseable ONLY',
  );
}

// F6 gate round-1 remediation Task 2 (P2-A — the D6 unchanged-titles
// half, in-app): the title-family case. Precondition half: the valid
// record's per-record title must be bound BEFORE the transition (a FAIL
// there is its own precondition failure — the RED half's "stays the
// previous record's title" reading presupposes a previous-record title
// existed). RED half: in-page hash navigation (hash assignment only, no
// page reload — the K/L in-page precedent of symbol-canonical.mjs) to
// the real CGI 204 route; the notFound UI is the route-resolution
// observable, then document.title is the observable under test — byte-
// exact the shell's static SINGULAR form (D6). Pre-remediation the
// controller's 204 branch early-returns above the T4 title seam, so the
// previous record's per-record title persists at the notFound view (or, under the transition-churn race, the plural root static):
// behaviour-missing. One FAIL per case max (F/G two-half precedent): a
// FAIL in any earlier half stops the case. The noindex pin and the
// whole error leg are GREEN-ON-ARRIVAL (pre-existing, labeled below) —
// no artificial RED is manufactured for them.
async function caseI(page) {
  await page.goto(ID_PATH_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
  await waitForGeneSymbolHeading(page, GENE_SYMBOL, FIRST_LOAD_TIMEOUT_MS);
  try {
    await waitForTitle(page, EXPECTED_TITLE, SETTLED_TIMEOUT_MS);
  } catch {
    const actualTitle = await page.title().catch(() => '<title unavailable>');
    fail(
      `I: precondition — document.title never reached the per-record form before the transition: expected "${EXPECTED_TITLE}", still "${actualTitle}"`,
    );
    return;
  }
  await page.evaluate((hash) => {
    window.location.hash = hash;
  }, `#!/hgnc_id/${UNKNOWN_GENE_ID}`);
  await waitForNotFoundUi(page, NOT_FOUND_MESSAGE_SNIPPET, SETTLED_TIMEOUT_MS);
  try {
    await waitForTitle(page, SHELL_STATIC_TITLE, SETTLED_TIMEOUT_MS);
  } catch {
    const actualTitle = await page.title().catch(() => '<title unavailable>');
    fail(
      `I: in-app valid→notFound title reset — document.title stayed a stale form (the previous record's per-record title or the plural root static — transition-churn race) at the notFound view: expected "${SHELL_STATIC_TITLE}", still "${actualTitle}" (the 204 branch never controls document.title — the reset is missing)`,
    );
    return;
  }
  pass(
    `I: in-app valid→notFound title reset — document.title is byte-exact "${SHELL_STATIC_TITLE}"`,
  );
  // GREEN-ON-ARRIVAL pin (pre-existing T5 noindex machinery — labeled
  // per the spec's F1/F3 no-artificial-RED precedent).
  const noindexOk = await assertSingleNoindex(
    report,
    page,
    'I',
    `in-app notFound (204) view carries the noindex meta`,
    SETTLED_TIMEOUT_MS,
  );
  if (!noindexOk) {
    return;
  }
  // Error leg — GREEN-ON-ARRIVAL pin (pre-existing SRErrorCtrl
  // constructor reset; a FAIL here is a REGRESSION, not this round's
  // RED). Route-resolution observable: the error view's stable static
  // guidance paragraph (same locator mechanism as waitForNotFoundUi —
  // the snippet is spec-pinned, so the wait targets it directly).
  await page.evaluate((hash) => {
    window.location.hash = hash;
  }, ERROR_LEG_LEGACY_HASH);
  await page
    .locator('p', { hasText: ERROR_VIEW_SNIPPET })
    .first()
    .waitFor({ state: 'visible', timeout: SETTLED_TIMEOUT_MS });
  try {
    await waitForTitle(page, ROOT_TITLE, SETTLED_TIMEOUT_MS);
  } catch {
    const actualTitle = await page.title().catch(() => '<title unavailable>');
    fail(
      `I: in-app error-leg title pin (green-on-arrival) — document.title regressed from the error state's plural static: expected "${ROOT_TITLE}", still "${actualTitle}"`,
    );
    return;
  }
  pass(
    `I: in-app error-leg title pin (green-on-arrival) — document.title is byte-exact "${ROOT_TITLE}"`,
  );
  const errorNoindexOk = await assertSingleNoindex(
    report,
    page,
    'I',
    `in-app error view carries the noindex meta (green-on-arrival pin)`,
    SETTLED_TIMEOUT_MS,
  );
  if (errorNoindexOk) {
    note(
      'I: binding (D6 title family, F6 gate round-1 P2-A) — no SPA view may inherit a previous record\'s per-record title: notFound resets to the shell SINGULAR static, error to the PLURAL static; the error half and both noindex pins are green-on-arrival (pre-existing SRErrorCtrl reset and T5 noindex machinery — pinned to guard the family)',
    );
  }
}

// F6 gate round-1 remediation Task 3 (P2-B — the D4 noindex half,
// hash-coupled degenerate): the hash-carrying garbage arrival. The T2
// bridge's basePath derivation takes the pathname verbatim whenever a
// hash is present, so not-a-route#!/foo self-derives its base,
// seeds no route, and the app boots to root at the garbage URL — the
// plural root title is the boot-settle observable (proves the app booted
// and routed, so a missing meta is noindex-machinery-missing, not
// app-not-booted — case G's hash-free twin, same observable family).
// Then the two garbage-arrival assertions: exactly-one noindex meta (the
// RED half — pre-remediation the index.js boot capture consumed the FULL
// pathBridgeDecision, whose hash-coupled derivation classifies this
// arrival 'base' ⇒ zero robots tags: the D4-forbidden indexable
// contentless 200) and ZERO canonical tags (GREEN-ON-ARRIVAL pin, labeled
// — T5b made the canonical root branch hash-independent at the same
// mounted-base seam this round's fix mirrors; no artificial RED is
// manufactured for it). One FAIL per case max, case G's two-half
// precedent: the canonical half presupposes the boot settled and the
// noindex machinery present, so a noindex FAIL stops the case. Both
// halves wait on real observables (the meta/canonical tag either lands
// on the transition's hook or never will).
async function caseJ(page) {
  await page.goto(GARBAGE_FRAGMENT_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
  await waitForTitle(page, ROOT_TITLE, FIRST_LOAD_TIMEOUT_MS);
  const noindexOk = await assertSingleNoindex(
    report,
    page,
    'J',
    `hash-carrying garbage arrival ${GARBAGE_FRAGMENT_URL} (hash-coupled degenerate) carries the noindex meta`,
    SETTLED_TIMEOUT_MS,
  );
  if (!noindexOk) {
    return;
  }
  const zeroCanonicalsOk = await assertZeroCanonicals(
    report,
    page,
    'J',
    `hash-carrying garbage arrival carries zero canonical tags (garbage-arrival clears)`,
    SETTLED_TIMEOUT_MS,
  );
  if (zeroCanonicalsOk) {
    note(
      'J: binding (D4, F6 gate round-1 P2-B) — the noindex boot capture is hash-independent (classifyReportSubpath on the mounted-base remainder of window.location.pathname, mirroring T5b\'s canonical root branch): no arrival form may yield an indexable contentless 200; the zero-canonicals half is a green-on-arrival pin (T5b)',
    );
  }
}

// F6 gate round-1 remediation Task 3 (TE-P3-3 — the D2 scoping negatives
// made persistent): raw HTTP fetches, no browser, no JS execution (the
// case-J-of-symbol-canonical.mjs precedent — the server response itself
// is the observable). T1's Apache fallback is scoped to the report subtree
// ONLY: /data/genegroup/group/2 must stay 404 (no fallback outside the
// subtree — runbook §7 guardrail) and an unrelated site path
// (/about/guidelines/) must stay 200, pinning both sides of the D2 scope
// so neither a fallback leak nor an accidental regress of an unrelated
// surface can land unnoticed. GREEN-ON-ARRIVAL pin, labeled (D2 landed at
// Task 1 and was one-off curl-probed there; the point is persistence in
// the automated gate, not a RED — F1/F3 no-artificial-RED precedent).
// One FAIL per case max, F/G two-half precedent: a FAIL in the 404 half
// stops the case.
async function caseK() {
  const groupResponse = await fetch(GENEGROUP_URL);
  if (groupResponse.status !== 404) {
    fail(
      `K: D2 negative scope — GET ${GENEGROUP_URL} must stay 404 (no fallback outside the report subtree), got HTTP ${groupResponse.status}`,
    );
    return;
  }
  await groupResponse.body?.cancel();
  pass(
    `K: D2 negative scope — /data/genegroup/group/2 stays 404 (no genegroup fallback)`,
  );
  const siteResponse = await fetch(UNRELATED_SITE_PATH_URL);
  if (siteResponse.status !== 200) {
    fail(
      `K: D2 scope positive twin — GET ${UNRELATED_SITE_PATH_URL} must stay 200 (unrelated site path unaffected by the report fallback), got HTTP ${siteResponse.status}`,
    );
    return;
  }
  await siteResponse.body?.cancel();
  pass(`K: D2 scope positive twin — /about/guidelines/ stays 200`);
  note(
    'K: binding (D2, TE-P3-3) — the T1 fallback serves the shell under /data/gene-symbol-report/ only: the genegroup 404 and the unrelated-path 200 persist in the automated gate (Task 1\'s one-off curl probes made repeatable)',
  );
}

async function main() {
  console.log('== F6 f6-path-urls harness: legacy converter + path→route seeding + path-form canonical + per-record title + unknown-ID noindex against :8079 ==');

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
    ['F', 'unknown-id noindex + zero canonicals (204)', (page) => caseF(page), newPage],
    ['G', 'garbage-subpath noindex + zero canonicals (unparseable)', (page) => caseG(page), newPage],
    ['H', 'valid record: no noindex + canonical + title', (page) => caseH(page), newPage],
    ['I', 'in-app valid→notFound/error title family', (page) => caseI(page), newPage],
    ['J', 'hash-carrying garbage arrival: noindex + zero canonicals', (page) => caseJ(page), newPage],
    ['K', 'D2 scoping negatives (raw fetch: genegroup 404, site path 200)', () => caseK()],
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
