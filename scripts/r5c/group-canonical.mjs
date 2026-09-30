#!/usr/bin/env node
//
// group-canonical.mjs — R5c group-slice acceptance harness (spec F2,
// .ai/specs/f2-central-emission-helper-group-canonicals.md, Testing Strategy
// tier 2).
//
// JS-executing check of the genegroup app's canonical-link behaviour against
// the running dev stack (http://localhost:8079). Playwright drives the system
// Google Chrome (`channel: 'chrome'`, headless — no browser download).
//
// Cases:
//   A  deep-link  /data/genegroup/#!/group/594 → report resolves → exactly
//      one link[rel="canonical"], href byte-exact
//      "http://localhost:8079/data/genegroup/#!/group/594".
//   B  root index /data/genegroup/#!/ → index resolves → exactly one
//      canonical, fragment-free href "http://localhost:8079/data/genegroup/".
//   C  deep-link a group id that fails at the CGI layer (#!/group/abc →
//      HTTP 400 → resolve rejects) → error state renders → ZERO canonical
//      tags. Binding since the helper landed (Task 3): error states emit
//      nothing by policy (canonical policy → null ⇒ clear), so a deep-linked
//      error must never carry a canonical. C alone cannot prove
//      clear-on-error — a deep-linked error never had a tag to clear; E is
//      that proof.
//   D  SPA transition: from state A, in-page hash navigation to a second REAL
//      group id (default: first id ≠ 594 from /cgi-bin/genegroup/index;
//      argv-overridable — the one mandated CLI override) → canonical href
//      updated to the new group's self-URL, still exactly one. A fresh load
//      cannot prove update-on-transition; only a transition can.
//   E  SPA transition report→error: from state A, in-page navigate to a
//      CGI-failing group id (#!/group/abc) → error view renders → ZERO
//      canonical tags. THE clear-on-error proof: state A leaves a canonical
//      behind and the SPA-entered error transition must clear it (C cannot
//      prove this — a deep-linked error never had a tag).
//   F  pre-JS purity guard: raw GET /data/genegroup/ (HTML only, no JS
//      executed) contains zero rel="canonical" — binding today: guards the
//      ADR-0001 JS-only contract against accidental static emission.
//   G  deep-link a nonexistent INTEGER group id (#!/group/999999999 →
//      /cgi-bin/genegroup/group?id=… answers HTTP 204 → $http treats it as
//      success → the `report` state resolves and ReportCtrl renders its own
//      notFound UI — a soft-404 INSIDE the report state) → wait on the
//      notFound UI → ZERO canonical tags. No title change exists on this
//      branch, so the wait anchors on the notFound UI's own DOM observable.
//      This case exists to catch exactly the opposite: the transition-time
//      self-canonical (report state ⇒ self-canonical per policy) still
//      sitting on a soft-404 — canonicalizing a 404 is actively harmful
//      (PRD non-goal), so the notFound branch must CLEAR it (spec F2 Task 4,
//      PRD contract bullet 2026-09-29).
//
// Usage:
//   node scripts/r5c/group-canonical.mjs [secondaryGroupId]
//     D's secondary group id defaults to the first real id (≠ 594) served by
//     /cgi-bin/genegroup/index. Override with a REAL group id, validated
//     against that index — a well-formed but nonexistent id exits 2 before
//     any case runs, naming the unmatched id. It must differ from 594 or the
//     transition would be a no-op.
//   R5C_FIRST_LOAD_MS / R5C_SETTLED_MS  optional wait-budget overrides for
//     slow hosts (defaults 30000 / 15000). Canonical positive integers only
//     ([1-9][0-9]*) — anything else exits 2 before any browser or network
//     activity (F0.4 discipline, cf. STACK_PROOF_TIMEOUT in
//     scripts/stack-proof.sh).
//
// Exit codes: 0 = all seven cases pass; 1 = any case failed; 2 = harness/
// environment error (bad argv, bad R5C_*_MS env value, unknown argv group
// id, stack unreachable, Chrome not launchable).
//
// Style follows scripts/stack-proof.sh: per-case PASS/FAIL lines, a summary,
// non-zero exit on any failure, no secrets, no stack teardown — the stack is
// left exactly as found (read-only traffic; the browser we start is closed).

import { chromium } from 'playwright';

const BASE_URL = 'http://localhost:8079';
const APP_URL = `${BASE_URL}/data/genegroup/`;
const PRIMARY_GROUP_ID = '594';
const PRIMARY_GROUP_NAME = 'Immunoglobulin like domain containing';
const PRIMARY_TITLE = `${PRIMARY_GROUP_NAME} | HUGO Gene Nomenclature Committee`;
const INDEX_TITLE = 'Gene groups index | HUGO Gene Nomenclature Committee';
const ERROR_HEADING_TEXT = 'Gene group error';
// Id that verifiably lands the app in the `error` state. SPEC FLAW FOUND AT
// RED TIME (recorded per orchestrator decision, 2025 spec F2): the spec
// assumed a nonexistent INTEGER id (e.g. 999999999) reaches `error` — it does
// not: /cgi-bin/genegroup/group?id=<nonexistent-int> answers HTTP 204, which
// AngularJS $http treats as SUCCESS, so the `report` resolve succeeds and
// ReportCtrl renders its own notFound UI ("Our G-nome assistant hasn't been
// able to find this group report…") with no <h1> and no error state. The
// error state — the thing these cases exist to exercise — is reached only via
// a resolve that actually fails, i.e. a CGI error status: verified live,
// id "abc" → HTTP 400 → $transitions.onError → `error` state, both
// deep-linked and via SPA hash transition. (Spec's own Constraints line
// documents the path: "non-int ids fail at the CGI layer and take the error
// path".) A separate open question for Task 3: the 204-notFound branch is the
// `report` state, so the spec'd policy would self-canonicalize a soft-404 —
// PRD non-goal says canonicalizing a 404 is actively harmful.
const ERROR_TRIGGER_GROUP_ID = 'abc';
// Nonexistent INTEGER group id: the CGI answers HTTP 204, AngularJS $http
// treats that as SUCCESS, so the `report` state resolves and ReportCtrl
// renders its own notFound UI (see the ERROR_TRIGGER_GROUP_ID comment above
// for the full routing record). Distinct from the `error` state of cases C/E.
const NOT_FOUND_GROUP_ID = '999999999';
// Unique text of the notFound UI's message paragraph (report.html) — the
// route-resolution observable for case G (that branch never touches
// document.title). ".error-container" exists only in report.html within the
// genegroup app, so the locator is unambiguous.
const NOT_FOUND_MESSAGE_SNIPPET = 'able to find this group report';
// Generous budgets; every wait is on a real route-resolution observable
// (document.title change, error <h1> render, or a DOM predicate) — never a
// fixed sleep. FIRST_LOAD covers initial bundle fetch + AngularJS boot on a
// cold context; SETTLED covers post-boot transitions and assertions.
// Env-overridable (spec F2 Task 5, gate P3-b) with the F0.4 validation
// discipline: accept canonical decimal positive integers only; reject
// empty / non-digit / leading-zero / zero values with exit 2 and a
// "positive integer" message BEFORE any browser or network activity (this
// module-level parse runs before main() starts the index fetch or Chrome).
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

async function waitForErrorHeading(page, timeoutMs) {
  // The error view renders <h1 class="title">Gene group error</h1>; the raw
  // shell HTML contains no <h1> at all, so this locator is unambiguous.
  await page
    .locator('h1', { hasText: ERROR_HEADING_TEXT })
    .first()
    .waitFor({ state: 'visible', timeout: timeoutMs });
}

async function waitForNotFoundUi(page, timeoutMs) {
  // The report view's soft-404 branch sets vm.notFound, which ng-shows the
  // error-container div (present-but-hidden in the raw shell; visible only
  // once the resolve succeeded AND ReportCtrl took the notFound branch — a
  // real route-resolution observable for a branch that changes no title).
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
// zero tags ("no canonical emitted" — the pre-Task-3 RED), more than one
// (invariant violation), one wrong href (stale / not updated on transition).
// fallbackObservable=true (case D with a name-unknown id): the canonical
// href itself is the wait target, so a timeout is a failure of THAT
// observable — reported in its own words, never mislabeled "no canonical
// emitted" (spec F2 Task 5, gate P3-e).
async function assertSingleCanonical(
  page,
  caseId,
  description,
  expectedHref,
  timeoutMs,
  fallbackObservable = false,
) {
  try {
    await waitForSingleCanonical(page, expectedHref, timeoutMs);
    pass(`${caseId}: ${description} — exactly one canonical, href byte-exact "${expectedHref}"`);
    return true;
  } catch {
    const hrefs = await canonicalHrefs(page);
    if (fallbackObservable) {
      const found =
        hrefs.length === 0
          ? 'zero canonical tags found'
          : `${hrefs.length} canonical tag(s) found (${hrefs.map((h) => `"${h}"`).join(', ')})`;
      fail(
        `${caseId}: ${description} — fallback route-resolution observable (the canonical href itself, "${expectedHref}") never appeared within ${timeoutMs}ms — ${found}`,
      );
    } else if (hrefs.length === 0) {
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

// Assert ZERO canonical tags, waiting (not checking once): after Task 3 an
// SPA-entered error must CLEAR a tag that existed a moment before, so the
// zero may only become true after the error transition's onSuccess hook ran.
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

// --- secondary group id for case D ------------------------------------------

async function fetchGroupIndex() {
  let response;
  try {
    response = await fetch(`${BASE_URL}/cgi-bin/genegroup/index`);
  } catch (err) {
    throw new Error(
      `cannot reach ${BASE_URL}/cgi-bin/genegroup/index (is the stack up?): ${err.message}`,
    );
  }
  if (!response.ok) {
    throw new Error(`GET /cgi-bin/genegroup/index → HTTP ${response.status}`);
  }
  const groups = await response.json();
  if (!Array.isArray(groups) || groups.length === 0) {
    throw new Error('/cgi-bin/genegroup/index did not return a non-empty JSON array');
  }
  return groups;
}

function pickSecondaryGroup(groups, overrideId) {
  if (overrideId !== undefined) {
    // Gate P3-d: validate the argv override against the fetched index — a
    // well-formed integer id that matches no served group exits 2 pre-run,
    // naming the unmatched id (distinct from case FAILs, which exit 1).
    const match = groups.find((group) => String(group.groupID) === overrideId);
    if (!match) {
      throw new Error(
        `secondary group id ${overrideId} matches no group served by /cgi-bin/genegroup/index — no such group id exists; pass a real id (default: first id ≠ ${PRIMARY_GROUP_ID})`,
      );
    }
    return { id: overrideId, name: match.groupName };
  }
  const first = groups.find((group) => String(group.groupID) !== PRIMARY_GROUP_ID);
  if (!first) {
    throw new Error(
      `/cgi-bin/genegroup/index contains no group other than ${PRIMARY_GROUP_ID} — pass a secondary group id as argv`,
    );
  }
  return { id: String(first.groupID), name: first.groupName };
}

// --- cases ------------------------------------------------------------------

// Each case takes a fresh page (isolation); D and E establish state A inside
// themselves because their whole point is the transition FROM it.

// Navigate to group 594 and wait for its route-resolution observable —
// the report title. Used by A directly and by D/E as the transition origin.
async function establishStateA(page) {
  await page.goto(`${APP_URL}#!/group/${PRIMARY_GROUP_ID}`, {
    timeout: FIRST_LOAD_TIMEOUT_MS,
  });
  await waitForTitle(page, PRIMARY_TITLE, FIRST_LOAD_TIMEOUT_MS);
}

async function caseA(page) {
  const url = `${APP_URL}#!/group/${PRIMARY_GROUP_ID}`;
  const expectedHref = `${APP_URL}#!/group/${PRIMARY_GROUP_ID}`;
  await establishStateA(page);
  await assertSingleCanonical(
    page,
    'A',
    `deep-link ${url} resolves the "${PRIMARY_GROUP_NAME}" report`,
    expectedHref,
    SETTLED_TIMEOUT_MS,
  );
}

async function caseB(page) {
  const url = `${APP_URL}#!/`;
  await page.goto(url, { timeout: FIRST_LOAD_TIMEOUT_MS });
  await waitForTitle(page, INDEX_TITLE, FIRST_LOAD_TIMEOUT_MS);
  await assertSingleCanonical(
    page,
    'B',
    `root index ${url} resolves the groups index`,
    APP_URL, // fragment-free shell self-canonical
    SETTLED_TIMEOUT_MS,
  );
}

async function caseC(page) {
  const url = `${APP_URL}#!/group/${ERROR_TRIGGER_GROUP_ID}`;
  await page.goto(url, { timeout: FIRST_LOAD_TIMEOUT_MS });
  await waitForErrorHeading(page, FIRST_LOAD_TIMEOUT_MS);
  const ok = await assertZeroCanonicals(
    page,
    'C',
    `deep-link ${url} (CGI-failing id → error state) renders the error view`,
    SETTLED_TIMEOUT_MS,
  );
  if (ok) {
    note(
      'C: binding — error states emit nothing by policy (policy → null ⇒ clear), so a deep-linked error must never carry a canonical; clear-on-error itself is proven by E (SPA-entered)',
    );
  }
}

async function caseD(page, secondary) {
  // Establish state A exactly (same as case A), then transition in-page.
  await establishStateA(page);
  // In-page SPA transition: hash assignment only — no page reload.
  await page.evaluate((id) => {
    window.location.hash = `#!/group/${id}`;
  }, secondary.id);
  if (secondary.name !== undefined) {
    // Real route-resolution observable: the new report's title.
    await waitForTitle(
      page,
      `${secondary.name} | HUGO Gene Nomenclature Committee`,
      SETTLED_TIMEOUT_MS,
    );
  } else {
    note(
      `D: group name for id ${secondary.id} not present in /cgi-bin/genegroup/index — using the canonical href itself as the route-resolution observable`,
    );
  }
  const expectedHref = `${APP_URL}#!/group/${secondary.id}`;
  await assertSingleCanonical(
    page,
    'D',
    `SPA transition #!/group/${PRIMARY_GROUP_ID} → #!/group/${secondary.id} updates the canonical`,
    expectedHref,
    SETTLED_TIMEOUT_MS,
    secondary.name === undefined, // fallback observable: the href IS the wait target
  );
}

async function caseE(page) {
  // From state A, transition in-page to a CGI-failing id: the canonical
  // that state A carried (after Task 3) must be CLEARED, not left stale.
  await establishStateA(page);
  await page.evaluate((id) => {
    window.location.hash = `#!/group/${id}`;
  }, ERROR_TRIGGER_GROUP_ID);
  await waitForErrorHeading(page, SETTLED_TIMEOUT_MS);
  const ok = await assertZeroCanonicals(
    page,
    'E',
    `SPA transition report→error (#!/group/${ERROR_TRIGGER_GROUP_ID}) clears the canonical`,
    SETTLED_TIMEOUT_MS,
  );
  if (ok) {
    note(
      'E: the clear-on-error proof — state A leaves a canonical behind and the SPA-entered error transition must clear it (C cannot prove this: a deep-linked error never had a tag)',
    );
  }
}

async function caseF() {
  // Pre-JS purity: fetch the served shell HTML and inspect the text only —
  // no browser, no JS execution. Any rel="canonical" here means someone
  // emitted statically, violating the ADR-0001 JS-only contract.
  const response = await fetch(APP_URL);
  if (!response.ok) {
    fail(`F: raw GET ${APP_URL} → HTTP ${response.status}`);
    return;
  }
  const html = await response.text();
  // Gate P3-f: tolerate unquoted rel=canonical and multi-valued rel
  // (rel="canonical alternate") while staying false-positive-safe — the rel
  // attribute of each <link> tag is extracted and its value token-split on
  // whitespace, so rel="canonicalized" / data-rel="canonical" / the word
  // canonical outside a link tag's rel attribute never match.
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
      `F: raw shell HTML (no JS executed) contains a canonical link tag — ADR-0001 JS-only contract violated: ${match}`,
    );
  } else {
    pass(
      `F: raw GET ${APP_URL} HTML contains zero rel="canonical" (pre-JS purity; ADR-0001 JS-only contract intact)`,
    );
  }
}

async function caseG(page) {
  // Deep-linked nonexistent-int id: CGI 204 → report state → ReportCtrl's
  // notFound UI (soft-404 inside the report state — NOT the `error` state of
  // C/E). The transition-time policy self-canonicalizes the report state, so
  // before the notFound branch clears, this FAILs with "expected zero, found
  // 1" — the self-canonicalized soft-404 this case exists to catch.
  const url = `${APP_URL}#!/group/${NOT_FOUND_GROUP_ID}`;
  await page.goto(url, { timeout: FIRST_LOAD_TIMEOUT_MS });
  await waitForNotFoundUi(page, FIRST_LOAD_TIMEOUT_MS);
  await assertZeroCanonicals(
    page,
    'G',
    `deep-link ${url} (nonexistent int → CGI 204 → report notFound UI) shows the soft-404 view`,
    SETTLED_TIMEOUT_MS,
  );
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
  console.log('== R5c group-canonical harness (spec F2): genegroup slice against :8079 ==');

  // Case D's secondary group id: argv override (validated) or first real id.
  const argvId = process.argv[2];
  if (argvId !== undefined) {
    if (!/^\d+$/.test(argvId)) {
      console.error(`ERROR: secondary group id must be an integer (got "${argvId}")`);
      process.exit(2);
    }
    if (argvId === PRIMARY_GROUP_ID) {
      console.error(
        `ERROR: secondary group id must differ from the primary (${PRIMARY_GROUP_ID}) — the transition would be a no-op`,
      );
      process.exit(2);
    }
  }
  let secondary;
  try {
    secondary = pickSecondaryGroup(await fetchGroupIndex(), argvId);
  } catch (err) {
    console.error(`ERROR: ${err.message}`);
    process.exit(2);
  }
  note(
    `D: secondary group id ${secondary.id}` +
      (secondary.name !== undefined ? ` ("${secondary.name}")` : ' (name unknown)') +
      ` — override: node scripts/r5c/group-canonical.mjs <id>`,
  );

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
    await runCase('A', 'deep-linked report canonical', (page) => caseA(page), newPage);
    await runCase('B', 'root-index canonical', (page) => caseB(page), newPage);
    await runCase('C', 'deep-linked error silence', (page) => caseC(page), newPage);
    await runCase('D', 'SPA-transition canonical update', (page) => caseD(page, secondary), newPage);
    await runCase('E', 'SPA-entered error clear', (page) => caseE(page), newPage);
    await runCase('F', 'pre-JS purity', () => caseF());
    await runCase('G', 'soft-404 report notFound silence', (page) => caseG(page), newPage);
  } finally {
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
  }

  const total = 7;
  const passed = total - failures.length;
  console.log(`== R5c group-canonical: ${passed}/${total} cases passed ==`);
  if (failures.length > 0) {
    console.log('== failed cases:');
    for (const message of failures) {
      console.log(`  - ${message}`);
    }
    process.exitCode = 1;
  } else {
    console.log('== R5c group-canonical: all cases green ==');
    process.exitCode = 0;
  }
}

main();
