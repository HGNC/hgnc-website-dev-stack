// _harness-core.mjs — shared scaffolding for the R5c acceptance harness pair
// (scripts/r5c/group-canonical.mjs, spec F2, and scripts/r5c/symbol-canonical.mjs,
// spec R6W). Extracted at spec HP Task 1 as a byte-identical refactor: stdout
// bytes + exit codes on green runs are the contract; comment provenance lines
// moved here with their code (source text is not the contract). Private to
// the r5c/ pair (leading underscore) — the two harnesses are its only
// consumers; not a public API.
//
// Owns the harness conventions both slices follow (style per
// scripts/stack-proof.sh): per-case PASS/FAIL/NOTE lines, `==`-prefixed
// banner/summary lines, exit codes set via `process.exitCode` (0 = all cases
// pass; 1 = any case failed; 2 = harness/environment error), no secrets, no
// fixed sleeps — every wait is on a real route-resolution observable.

// Env-knob validation for the wait budgets. Env-overridable (spec F2 Task 5,
// gate P3-b) with the F0.4 validation discipline: accept canonical decimal
// positive integers only; reject empty / non-digit / leading-zero / zero
// values with exit 2 and a "positive integer" message BEFORE any browser or
// network activity — callers parse at module scope, before main() starts any
// fetch or Chrome launch (cf. STACK_PROOF_TIMEOUT in scripts/stack-proof.sh).
// Magnitude cap (spec HP Task 3, same pre-activity discipline): a single
// wait needing more than maxMs — 600000 ms = 10 min, 20×/40× the knob
// defaults — indicates a dead stack, not a slow host, so an over-cap value
// is rejected the same way (exit 2, message, before anything runs). The cap
// is inclusive (value == maxMs accepted) and mirrors STACK_PROOF_TIMEOUT's
// ≤ 3600 s cap; call sites pass name + default only, so the shared default
// serves both harnesses' knobs with no call-site change.
export function positiveIntEnvMs(name, defaultMs, maxMs = 600_000) {
  const raw = process.env[name];
  if (raw === undefined) {
    return defaultMs;
  }
  if (!/^[1-9][0-9]*$/.test(raw)) {
    console.error(`ERROR: ${name} must be a positive integer (got: ${raw})`);
    process.exit(2);
  }
  const value = Number(raw);
  // Cap check AFTER the regex check, so a non-canonical over-cap value
  // (e.g. "0600001") still gets the "positive integer" message — form
  // defects are diagnosed before magnitude — and BEFORE the return.
  if (value > maxMs) {
    console.error(`ERROR: ${name} must not exceed ${maxMs} (got: ${value})`);
    process.exit(2);
  }
  return value;
}

// Reporter: `failures` accumulates one FAIL line per failing case and drives
// the summary count and the failed-cases list (summarize below).
export function createReporter() {
  const failures = [];
  return {
    failures,
    pass(message) {
      console.log(`PASS ${message}`);
    },
    fail(message) {
      failures.push(message);
      console.log(`FAIL ${message}`);
    },
    note(message) {
      console.log(`NOTE ${message}`);
    },
  };
}

// --- canonical-assertion family ----------------------------------------------

export async function canonicalHrefs(page) {
  // Counts across the whole document (not just <head>) so a canonical wrongly
  // injected into <body> is caught too. getAttribute keeps comparisons
  // byte-exact (no URL resolution, no serialization).
  return page.evaluate(() =>
    Array.from(document.querySelectorAll('link[rel="canonical"]')).map((link) =>
      link.getAttribute('href'),
    ),
  );
}

export async function waitForSingleCanonical(page, expectedHref, timeoutMs) {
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
// zero tags ("no canonical emitted" — the pre-Task-3 RED of spec F2, and the
// R6W RED profile for the symbol harness's D/E, and for F against the gated
// bundle's clear-on-non-cohort), more than one (invariant violation), one
// wrong href (stale / not updated on transition / wrong byte-form).
// fallbackObservable=true (group case D with a name-unknown id): the
// canonical href itself is the wait target, so a timeout is a failure of
// THAT observable — reported in its own words, never mislabeled "no
// canonical emitted" (spec F2 Task 5, gate P3-e). Default false gives the
// three-mode diagnosis (every caller except group D).
export async function assertSingleCanonical(
  reporter,
  page,
  caseId,
  description,
  expectedHref,
  timeoutMs,
  fallbackObservable = false,
) {
  try {
    await waitForSingleCanonical(page, expectedHref, timeoutMs);
    reporter.pass(
      `${caseId}: ${description} — exactly one canonical, href byte-exact "${expectedHref}"`,
    );
    return true;
  } catch {
    const hrefs = await canonicalHrefs(page);
    if (fallbackObservable) {
      const found =
        hrefs.length === 0
          ? 'zero canonical tags found'
          : `${hrefs.length} canonical tag(s) found (${hrefs.map((h) => `"${h}"`).join(', ')})`;
      reporter.fail(
        `${caseId}: ${description} — fallback route-resolution observable (the canonical href itself, "${expectedHref}") never appeared within ${timeoutMs}ms — ${found}`,
      );
    } else if (hrefs.length === 0) {
      reporter.fail(
        `${caseId}: ${description} — no canonical emitted (zero link[rel="canonical"] found after route resolution); expected exactly one "${expectedHref}"`,
      );
    } else if (hrefs.length > 1) {
      reporter.fail(
        `${caseId}: ${description} — exactly-one invariant violated: ${hrefs.length} canonical tags (${hrefs.map((h) => `"${h}"`).join(', ')})`,
      );
    } else {
      reporter.fail(
        `${caseId}: ${description} — canonical href is stale/wrong: got "${hrefs[0]}", expected "${expectedHref}"`,
      );
    }
    return false;
  }
}

// Assert ZERO canonical tags, waiting (not checking once): after Task 3 an
// SPA-entered error must CLEAR a tag that existed a moment before (spec F2),
// and silence must hold once the route has settled — the transition's
// onSuccess hook is what enforces null ⇒ clear, so the zero may only become
// true after that hook ran (an immediate check would race it).
export async function assertZeroCanonicals(reporter, page, caseId, description, timeoutMs) {
  try {
    await page.waitForFunction(
      () => document.querySelectorAll('link[rel="canonical"]').length === 0,
      null,
      { timeout: timeoutMs },
    );
    reporter.pass(`${caseId}: ${description} — zero canonical tags`);
    return true;
  } catch {
    const hrefs = await canonicalHrefs(page);
    reporter.fail(
      `${caseId}: ${description} — expected zero canonical tags, found ${hrefs.length} (${hrefs.map((h) => `"${h}"`).join(', ')})`,
    );
    return false;
  }
}

// --- constant-text route-resolution waits -------------------------------------
// Both apps share the same two DOM observables modulo app-specific text: the
// error view's <h1> and the report view's notFound message paragraph. The
// heading/snippet text stays per-harness (app constants); the wait mechanics
// live here.

export async function waitForErrorHeading(page, headingText, timeoutMs) {
  // The error view renders <h1 class="title">…</h1>; the raw shell HTML
  // contains no <h1> at all, so this locator is unambiguous.
  await page
    .locator('h1', { hasText: headingText })
    .first()
    .waitFor({ state: 'visible', timeout: timeoutMs });
}

export async function waitForNotFoundUi(page, messageSnippet, timeoutMs) {
  // The report view's soft-404 branch sets vm.notFound, which ng-shows the
  // error-container div (present-but-hidden in the raw shell/compiled view;
  // visible only once the resolve succeeded AND the report controller took
  // the notFound branch — a real route-resolution observable for a branch
  // that changes no title).
  await page
    .locator('.error-container p', { hasText: messageSnippet })
    .first()
    .waitFor({ state: 'visible', timeout: timeoutMs });
}

// --- runner -------------------------------------------------------------------

// One FAIL per failing case max (inner assertions report and return; only
// navigation/observable errors throw, caught here and reported as such —
// distinct from a canonical-behaviour failure). Page-needing cases get a
// fresh page from `pageFactory`, closed here whatever the outcome.
export async function runCase(reporter, caseId, description, fn, pageFactory) {
  let page;
  try {
    if (pageFactory) {
      page = await pageFactory();
    }
    await fn(page);
  } catch (err) {
    reporter.fail(
      `${caseId}: ${description} — harness/navigation error (observable never appeared?): ${String(err.message).split('\n')[0]}`,
    );
  } finally {
    if (page) {
      await page.close().catch(() => {});
    }
  }
}

// --- summary -------------------------------------------------------------------

// The case count is DERIVED from the case list, never a hand-maintained
// literal — the drift class this spec exists to kill: the old `7` / `10`
// totals literals rotted silently as cases were added. Pure (array in,
// number out; no harness state touched), so an inline probe can pin it
// (`deriveTotal([{},{},{},{},{}]) === 5`). Both harnesses pass the SAME
// ordered case array they execute to summarize — one list, one count.
export function deriveTotal(cases) {
  return cases.length;
}

// Prints the harness summary — the case count, derived from the case list
// via deriveTotal above — then either the failed-cases list or the all-green
// line — and sets the exit code: 0 = all cases pass, 1 = any case failed.
// `harnessLabel` is the harness's summary-line identity ("R5c
// group-canonical" / "R5c symbol-canonical"); `cases` is the very list
// main() executed, so `passed/total` can never disagree with what ran.
export function summarize(reporter, harnessLabel, cases) {
  const caseCount = deriveTotal(cases);
  const passed = caseCount - reporter.failures.length;
  console.log(`== ${harnessLabel}: ${passed}/${caseCount} cases passed ==`);
  if (reporter.failures.length > 0) {
    console.log('== failed cases:');
    for (const message of reporter.failures) {
      console.log(`  - ${message}`);
    }
    process.exitCode = 1;
  } else {
    console.log(`== ${harnessLabel}: all cases green ==`);
    process.exitCode = 0;
  }
}
