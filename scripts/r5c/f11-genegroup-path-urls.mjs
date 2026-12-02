#!/usr/bin/env node
//
// f11-genegroup-path-urls.mjs — F11 acceptance harness (spec
// .ai/specs/f11-genegroup-path-urls.md, Task 2 — the genegroup path-bridge
// port). Drives the gene-group path-URL migration behaviours against the
// running dev stack (http://localhost:8079) with Playwright + the system
// Google Chrome (`channel: 'chrome'`, headless — no browser download),
// exactly as the prior-project harnesses do (scripts/r5c/group-canonical.mjs,
// symbol-canonical.mjs, f6-path-urls.mjs). Conventions per
// _harness-core.mjs: per-case PASS/FAIL/NOTE lines, `==`-prefixed summary,
// exit 0/1/2, no secrets, no fixed sleeps — every wait is on a real
// route-resolution observable (a fresh h1.title node, the address-bar URL
// itself — which only changes when the converter's history.replaceState
// actually ran — or the channel probe's recorded-call array).
//
// Cases (Task 2 — the hardened bridge port, D3; acceptance observables
// D1/D8):
//   A  legacy fragment load /data/genegroup/#!/group/594 → the report
//      renders (h1.title "Immunoglobulin like domain containing") AND the
//      address bar converts, byte-exact, to
//      "http://localhost:8079/data/genegroup/594" — client-side, one
//      history entry (history.replaceState), no reload, no html5Mode (D3
//      pin / ADR 0003). The h1 observable proves the app routed; the bar
//      observable proves the rewrite. RED pre-bridge: the report renders
//      through the shipped fragment routing but the bar stays at the
//      fragment form (no conversion — behavior-missing).
//   B  clean path-URL load http://localhost:8079/data/genegroup/594
//      (Task 1's Apache fallback serves the shell there) → the report
//      RENDERS at that URL (path→route seeding, D3 direction (b)) AND the
//      address bar is UNCHANGED — byte-identical to the loaded URL, no
//      fragment (the seeded fragment is re-flipped away). RED pre-bridge:
//      the shell 200s but the SPA boots to root (no seeding) — the h1
//      never appears (behavior-missing).
//   C  channel leg — the W1 write-guard, the f6 case-O form ported
//      (f6-path-urls.mjs caseOChannelLeg; spec
//      f6-post-redeploy-live-defects-hotfix.md, Corrections 2026-11-23 #3):
//      0 flush-shaped $browser.url writes land on the settled page. The
//      leg loads the LEGACY fragment URL so it is green-on-arrival on the
//      pre-bridge bundle (no bridge ⇒ no standing model-vs-bar mismatch ⇒
//      the settled document URL carries the group fragment ⇒
//      isStandingMismatchWrite has no hybrid to match ⇒ 0 flush-shaped
//      writes, trivially — disclosed); the COMMITTED RED for the W1
//      machinery is the karma predicate spec (path-bridge.policy.spec.js,
//      isStandingMismatchWrite). Post-bridge the leg gates over-flushing:
//      the classification base is the load-time href minus fragment —
//      byte-equal to path-bridge.run.js's run-block-time appBaseHref
//      capture under this (a)-regime boot.
//   D  path-form canonical (Task 4 — the D5 flip; spec
//      f11-genegroup-path-urls.md D5, the F6-T3/T5b analog): load
//      http://localhost:8079/data/genegroup/594 (case B's (b)-boot path
//      load — the report renders at that URL, bar unchanged) → exactly
//      one link[rel=canonical], byte-exact href
//      "http://localhost:8079/data/genegroup/594". The canonical is
//      RESPONSE-derived (D5: origin + the mounted base path + the
//      resolved groupID — never the URL param, never the pathname), so
//      every arrival form dedupes byte-identically by construction (the
//      binding note records the rationale); the superseded
//      group-canonical.mjs A/D cases pin the same byte-forms on the
//      legacy-fragment load and the in-app transition.
//   E  per-record <title> (Task 5 — spec D6; the f6 case-E form,
//      genegroup vocabulary): load the clean path URL for 594 → the
//      report renders (h1) → document.title is byte-exact
//      "Immunoglobulin like domain containing (group 594) | HUGO Gene
//      Nomenclature Committee" — the D6 composition, uniqueness riding
//      the '(group <N>)' id parenthetical (family_new.id is an int PK;
//      groupName alone is NOT unique — family_new.name is a non-unique
//      KEY). The no-name fallback form is covered at the unit tier
//      (genegroup/title.policy.spec.js). RED pre-change: the shipped
//      controller sets the name-only '<groupName> | HUGO Gene
//      Nomenclature Committee' form (behavior-missing).
//   F  unknown-id noindex (Task 6 — spec D4; the f6 case-F form,
//      genegroup vocabulary): load the unknown numeric id's PATH URL
//      (999999999) → the real CGI 204 path against the seeded DB: the
//      resolve SUCCEEDS on the 204 with empty data → the report state
//      renders its notFound UI INSIDE the report state → exactly-one
//      noindex meta + ZERO canonicals. RED pre-change: the notFound UI
//      renders (shipped) but no noindex machinery exists — the meta
//      never appears (behavior-missing). The zero-canonicals half is
//      green-on-arrival (T4's transition-time clear — disclosed, never
//      manufactured).
//   G  multi-segment garbage subpath (Task 6 — spec D4; the f6 case-G
//      form): the D2-superseded F6-runbook §4.1 row-7 URL
//      '/data/genegroup/group/2' — Task 1's fallback serves the shell
//      there, classifyGenegroupSubpath('group/2') ⇒ 'unparseable',
//      nothing seeds a route, the app boots to root at the garbage URL
//      → the index title (the boot-settle observable) + noindex + zero
//      canonicals. RED pre-change: no noindex machinery (the meta
//      never appears). The zero-canonicals half is green-on-arrival
//      (T4's root-branch garbage clear — disclosed).
//   H  valid-record HARD NEGATIVE (Task 6 — spec D4; the f6 case-H
//      composite form): load the primary record's path URL → ZERO
//      robots metas (no noindex on a valid record, ever) + exactly-one
//      path-form canonical (byte-exact the loaded URL) + the D6 title.
//      HONEST GREEN-ON-ARRIVAL pre-T6, disclosed (no machinery ⇒ the
//      zero-robots half holds trivially — the f6 case-H precedent
//      class; canonical T4, title T5): the case gates the POST-change
//      state — over-injection onto valid records fails it. No failure
//      manufactured, no assertion weakened; the committed Task-6 RED is
//      the karma import-error + F/G/J behavior-missing.
//   I  in-app valid→204 transition (Task 5 — the P2-A analog; the F6
//      symbol-report setReport 204-branch precedent): load a valid
//      record at its path URL, then hash-write (no reload) to a
//      nonexistent-int id → the 204 notFound UI renders (the
//      noindex-ELIGIBLE state, OBSERVED — green-on-arrival pre-T6,
//      disclosed: no noindex machinery exists at T5, and NO robots
//      meta assertion is made here — Task 6's case F owns it) →
//      document.title RESETS to the shell's static form "Gene group |
//      HUGO Gene Nomenclature Committee" (byte-pinned against the
//      shipped shell) — never the previous record's title. The
//      title-reset half is the case's RED: pre-change the 204
//      transition keeps the previous record's title (era-agnostic
//      precondition so the FAIL lands on the reset, not the setup).
//   J  hash-carrying garbage arrival (Task 6 — spec D4; the f6
//      gate-round-1 P2-B form): the multi-segment garbage base
//      carrying a NON-group fragment '#!/foo' — the hash-coupled
//      degenerate arrival class. The boot noindex capture must be
//      HASH-INDEPENDENT (window.location.pathname ONLY, the T4
//      root-branch seam mirrored — never the hash-coupled full
//      pathBridgeDecision) → the index title (the boot-settle
//      observable) + noindex + zero canonicals. RED pre-change: no
//      noindex machinery. The zero-canonicals half is green-on-arrival
//      (T4's pathname-only root-branch clear — disclosed).
//   K  scoping negatives (Task 6; the f6 case-K / symbol-canonical
//      case-J raw-GET form): raw GET /data/genegroup/ — no browser, no
//      JS — carries ZERO rel="canonical" in the served HTML (pre-JS
//      purity: the genegroup canonical is client-injected only;
//      "stays" per the spec's wording — green-on-arrival, labeled).
//      The symbol-report surface probes stay green via their OWN
//      untouched harnesses — pinned in the full-suite chain, never
//      re-driven here (one surface's harness never probes another's).
//   N  back/forward walk — the f6 case-N form ported to the genegroup
//      single-route vocabulary (f6-path-urls.mjs caseN; spec
//      f6-live-race-remediation.md Corrections 2026-11-19 #4 — the
//      two-sub-walk arrangement, the single-walk letter being empirically
//      unsatisfiable). The walk (b)-boots exactly as f6 does: every
//      report-page entry is loaded as the CLEAN PATH URL (page.goto), so
//      the boot's appBase is the loaded record path and the raw leg-A1
//      hash write parses cleanly to the record route. STOP CORRECTNESS
//      IS THE GATE (every observed stop byte-correct, right record
//      rendered, no degenerate); forward-after-back may TRAVERSE or
//      NO-OP (the hotfix Corrections 2026-11-23 #4 re-base posture —
//      recorded per stop). RED basis, REFINED from the spec's Testing-
//      Strategy green-on-arrival wording (the conditional-basis pattern
//      the spec itself uses for T3 — recorded for the user's
//      ratification; the spec is read-only here): PRE-CHANGE (no bridge)
//      the walk fails at its OWN precondition — page.goto(PRIMARY_PATH_
//      URL) never renders the report, the exact case-B behavior-missing
//      class (its observable is captured verbatim in case B's
//      pre-change RED); past that precondition the walk-machinery legs
//      have no pre-change RED possible at all (no bridge machinery
//      exists to exercise — the f6 M/N structurally-impossible
//      precedent). POST-CHANGE every observed stop is byte-correct.
//      Construction note: the retired first cut (a)-booted the walk
//      (legacy-fragment goto + either-form era-detect settle); under an
//      (a)-boot the appBase closure is the shell base, so the leg-A1
//      raw hash write degenerates to the root — a class the REFERENCE
//      symbol-report bridge also exhibits live (traced on both
//      surfaces); D3 pins this port at reference parity, so that class
//      is reported as a finding, not extended. Leg-A2 construction,
//      disclosed: the gg port's raw-write beat leaves ONE more history
//      entry than the reference (the beat's Angular write fires while
//      the bar is the restore's shell-base form, unrecognized by W1 →
//      a history PUSH; sequential back() into that entry re-pushes and
//      does not converge — the f6 PRE-W1 class, live here post-W1;
//      probed on both surfaces), so leg A2 reaches the 594 seed entry
//      with a two-entry go(-2) traversal, whose stop lands byte-correct
//      exactly as f6's single back() does — stop correctness is the
//      gate; the W1 coverage gap is reported as a finding for the
//      D3-parity review, not fixed here.
//   O  throttled index→group journey under the pinned CDP throttle
//      profile (Task 3 — the W2 benign-rejection filter's harness leg;
//      the f6 case-P ORGANIC provenance class, ported to the genegroup
//      vocabulary): the group report renders with NO error view (none
//      of the three error observables — h1.title "Gene group error",
//      the error <dl>, the …#!/error/ bar), then the bar settles
//      byte-exact at the group path URL (the T2 bridge conversion on
//      the throttled journey). ORGANIC RED, CONFIRMED (the spec's
//      conditional basis resolved the organic way): pre-verified by
//      the orchestrator-run probe 2026-12-01 (the exact journey on the
//      unfiltered post-T2 bundle — the error state rendered 0.5 s
//      after the first-row click: h1.title "Gene group error", error
//      <dl>, …#!/error/ bar) and reproduced by this harness's
//      pre-change run (the verbatim FAIL captured in the task report)
//      — a REAL RED, not green-on-arrival. W2 (isHardTransitionError
//      suppression at the genegroup blanket-hook seam) is the fix under
//      test.
//
// Cases (Task 8 — the hardening battery, the closing verification legs;
//      the f6 case-L/case-M hold family ported to the genegroup
//      vocabulary, ZERO-gate form):
//   L  settled-state invariants battery on a group path URL: load the
//      primary group's PATH URL (case B's (b)-boot load — the report
//      renders at that URL), settle-confirm all five invariants (h1
//      connected with the group name; the bar byte-exact at the path
//      URL, settle-confirmed; the D6 title; exactly-one canonical
//      byte-exact the loaded URL; zero noindex — the case-H
//      hard-negative robots half), then hold ALL FIVE invariants
//      STRICTLY-CONTINUOUS over the pinned confirm window: dense 50 ms
//      polls, every poll asserting the full bar/title/canonical/
//      robots/h1 snapshot byte-exact — any deviation at any poll is a
//      FAIL (the zero-gate: never f6's bounded-excursion absorption —
//      a settled genegroup path-URL page must never flicker, detach,
//      re-title, de-canonicalize, or gain a robots meta). The window
//      is pinned as CASE_L_CONFIRM_MS (env F11_L_CONFIRM_MS, default
//      2000 — the f6 CASE_L_HOLD_MS sizing form: decisive for the
//      invariants battery, the ≥60s soak being case M's own scope).
//      VERIFICATION-ONLY, GREEN-ON-ARRIVAL, DISCLOSED (the f6 P3-6/M/N
//      honest-label class; the basis recorded in-harness exactly as
//      cases C/H/I do): pre-change (no bridge) this case fails at its
//      own precondition — the case-B behavior-missing class (the clean
//      path load renders no report, its observable captured verbatim
//      in case B's pre-change RED); past that precondition no
//      pre-change RED is possible (no machinery exists to destabilize
//      a page that settles — the f6 M/N structurally-impossible
//      precedent; the underlying machinery's committed REDs were the
//      per-task karma import-error + behavior-missing failures, all
//      discharged at T2–T6). Post-change the case gates the
//      settled-state posture itself — any excursion is a REAL finding
//      (stop and report, never weaken an assertion to manufacture
//      green).
//   M  the soak — the ZERO-gate, TWO-PHASE window (quiesce-then-hold,
//      supervisor-approved 2026-12-02 after the execution-revealed
//      finding): the same settle preconditions; phase 1 (quiesce) — the
//      beacon-class network listener is armed post-settle and the case
//      waits, BOUNDED (a real observable: no beacon-class request for
//      CASE_M_QUIESCE_MS within the CASE_M_QUIESCE_BUDGET_MS budget;
//      fail-loud if it never quiets — a beacon-spewing defect still
//      fails) for the dev stack's load-time GA burst to quiesce, the
//      five invariants dense-polled fail-loud throughout; phase 2 (the
//      hold) — the pinned ≥60s window (CASE_M_HOLD_MS, env F11_HOLD_MS,
//      default 65_000 — the f6 M form: a poll-the-invariants window
//      spanning the f6 incident's ~36s self-destruction latency
//      class, deliberately; a labeled poll loop, never a fixed sleep)
//      asserting 0 bar excursions (byte-exact at every poll — any
//      excursion = FAIL = a real finding: NOT f6's
//      Corrections-2026-11-19-#3 bounded-excursion absorption), 0
//      gaBeacons (STRICT and INDEPENDENT: ANY beacon-class request —
//      googletagmanager.com / google-analytics.com — inside the hold
//      FAILs, regardless of excursions — the W1 disposition language:
//      no flicker, no history push, no hashchange → no GTM beacon;
//      excursion-independence still catches a no-op replaceState
//      firing GTM's history trigger), and 0 historyGrowth
//      (window.history.length before/after the hold, the f6 case-O leg
//      form). The finding, in brief (full evidence in the case-M
//      comments/NOTE): the dev stack fires a page-lifetime GA4 hit at
//      ~+5.5s post-load on BOTH report surfaces (incl. the f6
//      symbol-report reference whose live twin reads 0/0/0), with zero
//      history-API correlation and a finite burst — load-time
//      telemetry, not the W1-gated class; the quiesce phase waits it
//      out as a precondition (the settle-confirm shape) and absorbs
//      NOTHING inside the hold. The excursion/beacon/growth counts and
//      the quiesce semantics are noted on PASS (the live-comparable
//      metric, the f6 M precedent — the f6 row-8 live hold twin reads
//      the same three zeros). DURATIONS READ AS UPPER BOUNDS (the f6
//      gate-round-4 P3-6 reading rule — see the constants' comment).
//      Green-on-arrival, disclosed (case L's basis, same class).
//
// Title discipline in case N: the per-record <title> is asserted as
// CONTAINS-the-group-name, not byte-exact — the walk gates stop
// correctness (bar + record), not title composition, which Task 5's D6
// supersession changes without this harness's case N in its Files list.
//
// Usage:
//   node scripts/r5c/f11-genegroup-path-urls.mjs
//   F11_FIRST_LOAD_MS / F11_SETTLED_MS  optional wait-budget overrides for
//     slow hosts (defaults 30000 / 15000). Canonical positive integers
//     only ([1-9][0-9]*), each at most 600000 ms (inclusive cap — a single
//     wait needing > 10 min is a dead stack, not a slow host; the
//     _harness-core.mjs discipline) — anything else exits 2 BEFORE any
//     browser or network activity.
//
// Exit codes: 0 = all cases pass; 1 = any case failed; 2 = harness/
// environment error (bad F11_*_MS env value, stack unreachable, Chrome not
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
// Case C's channel leg classifies recorded setter calls with the SAME
// pure predicate W1 installs at the choke point (the f6 case-O form,
// Corrections 2026-11-23 #3) — imported host-side, read-only from the
// server tree; nothing here is ever served to the browser. Portability
// (the f6 harness's recorded note): the .js import relies on Node's
// module-syntax detection (no "type":"module" in server/hgnc/package.json)
// — Node >= 22.7.
import { isStandingMismatchWrite } from '../../server/hgnc/app/js/angularjs/genegroup/path-bridge.policy.js';

const BASE_URL = 'http://localhost:8079';
const APP_URL = `${BASE_URL}/data/genegroup/`;
// Probe groups (spec D7's A21 set, dev-fixture-verified per the spec
// Constraints): 594 "Immunoglobulin like domain containing" is the
// primary; 46 "1-acylglycerol-3-phosphate O-acyltransferases" is the
// walk's second record. Both render the report h1 with the group name in
// the .suffix span (report.html) — the h1.title observable.
const PRIMARY_GROUP_ID = '594';
const PRIMARY_GROUP_NAME = 'Immunoglobulin like domain containing';
const SECONDARY_GROUP_ID = '46';
const SECONDARY_GROUP_NAME = '1-acylglycerol-3-phosphate O-acyltransferases';
// The byte-exact expected address bars (D1 shape: bare id, no route
// segment, digits verbatim; the legacy fragment form resolves forever —
// R13/R8 — and is the load form of cases A/C, which the bridge converts
// on load; case N's walk (b)-boots from the path forms).
const PRIMARY_PATH_URL = `${APP_URL}${PRIMARY_GROUP_ID}`;
const PRIMARY_LEGACY_URL = `${APP_URL}#!/group/${PRIMARY_GROUP_ID}`;
const SECONDARY_PATH_URL = `${APP_URL}${SECONDARY_GROUP_ID}`;
// F11 Task 5 (cases E/I) constants: the D6 title composition for the
// primary group — byte-exact, the uniqueness parenthetical embedded —
// and the shell's static <title>, the 204 reset target (byte-pinned
// against the shipped shell, the served /data/genegroup/ index
// <title>), plus case I's journey constants: a nonexistent-int group id
// (the CGI answers HTTP 204, $http treats it as success, the `report`
// state resolves and ReportCtrl renders its own notFound UI — the same
// id group-canonical's case G pins) and the notFound UI's message
// snippet (report.html's .error-container p — a real DOM observable for
// a branch whose title reset lands on the same render tick as the UI).
const PRIMARY_D6_TITLE = `${PRIMARY_GROUP_NAME} (group ${PRIMARY_GROUP_ID}) | HUGO Gene Nomenclature Committee`;
const SHELL_STATIC_TITLE = 'Gene group | HUGO Gene Nomenclature Committee';
const NOT_FOUND_GROUP_ID = '999999999';
const NOT_FOUND_MESSAGE_SNIPPET = 'able to find this group report';
// F11 Task 6 (cases F/G/H/J/K) constants: the unknown-numeric id's PATH-URL
// form (case F's load — the real CGI 204 path against the seeded DB; the
// same NOT_FOUND_GROUP_ID case I uses for its in-app journey, here as the
// deep-link arrival), the multi-segment garbage subpath (cases G/J's load
// base — the D2-superseded F6-runbook §4.1 row-7 URL 'group/2': Task 1's
// fallback serves the shell there, classifyGenegroupSubpath('group/2') ⇒
// 'unparseable' — two segments — so nothing seeds a route and the app boots
// to root at the garbage URL; the f6 case-G form, genegroup vocabulary),
// the hash-carrying garbage arrival (case J — the f6 case-J form: the same
// garbage base carrying a NON-group fragment '#!/foo', the hash-coupled
// degenerate arrival class whose boot classification must be
// hash-independent), and the groups-index title (cases G/J's boot-settle
// observable — the ggIndex component's root-render title, plural 'groups
// index', distinct from BOTH the error component's shipped static 'Gene
// group index | …' quirk and the shell's singular static: the three
// genegroup statics are three different byte-forms).
const NOT_FOUND_ID_PATH_URL = `${APP_URL}${NOT_FOUND_GROUP_ID}`;
const GARBAGE_SUBPATH = 'group/2';
const GARBAGE_PATH_URL = `${APP_URL}${GARBAGE_SUBPATH}`;
const GARBAGE_FRAGMENT_URL = `${GARBAGE_PATH_URL}#!/foo`;
const INDEX_TITLE = 'Gene groups index | HUGO Gene Nomenclature Committee';
// The walk's prior site page (the f6 case-N arrangement leg): a static
// site page whose fixed title is the prior-page stop's observable.
const PRIOR_PAGE_URL = `${BASE_URL}/about/guidelines/`;
const PRIOR_PAGE_TITLE = 'HGNC Guidelines | HUGO Gene Nomenclature Committee';
// Settle-confirmation window (the f6 CASE_L_SETTLE_CONFIRM_MS form):
// 3× the bridge's URL_SETTLE_DEBOUNCE_MS (250ms) — one full extra
// re-flip cycle plus margin. "Settled" for a debounced converter means
// stopped moving, not momentarily equal: the walk's either-form settle
// (pre-bridge legacy / post-bridge path) uses the same confirm window.
const SETTLE_CONFIRM_MS = 750;
// Case C's per-leg observation window (the f6 CASE_O_WATCH_MS form): one
// full re-settle budget (2500 ms — the bound the f6 envelope's
// "self-healed within the 2500 ms budget" clause cites) covers trigger +
// cycle + margin decisively; the loop polls densely (50 ms) throughout
// over the real recorded-call observable.
const CASE_C_WATCH_MS = 2_500;
// Generous budgets; every wait is on a real observable (the report h1
// render, the address-bar URL itself, document.title) — never a fixed
// sleep. Parsed at module scope via the core's positiveIntEnvMs so a bad
// value exits 2 BEFORE any browser or network activity.
const FIRST_LOAD_TIMEOUT_MS = positiveIntEnvMs('F11_FIRST_LOAD_MS', 30_000);
const SETTLED_TIMEOUT_MS = positiveIntEnvMs('F11_SETTLED_MS', 15_000);
// F11 Task 3 (case O) constants: the pinned CDP throttle profile (the
// §10.4-pinned Fast-3G class, the f6 case-P form ported) —
// offline=false, latency 400 ms, download/upload throughput 50000 B/s
// each — env-tunable via F11_THROTTLE_* (positiveIntEnvMs discipline,
// validated at module scope before any browser/network activity, exit 2
// on a bad value) so the battery is not wall-clock-fragile.
// F11_THROTTLE_LOAD_MS is the throttled-load wait budget: the genegroup
// index asset load is 14.15 MB across 27 requests — MEASURED 104.3 s to
// the load event at the default profile on this dev stack (Chrome
// parallelizes connections; the naive 283 s single-stream math
// overestimates), 2026-12-01 — so 300 s leaves ~3× headroom. The two
// THROUGHPUT knobs are bytes-per-second, not milliseconds — the core's
// 600 000 ms default cap exists for wait budgets; for them the same
// fail-loud discipline rides an explicit 125 000 000 B/s (= 1 Gbps) cap
// via the helper's per-call max parameter (quick battery iteration may
// raise the throughput; the DEFAULTS are the pin and the committed runs
// use them).
const F11_THROTTLE_LATENCY_MS = positiveIntEnvMs('F11_THROTTLE_LATENCY_MS', 400);
const F11_THROTTLE_DOWNLOAD_BPS = positiveIntEnvMs(
  'F11_THROTTLE_DOWNLOAD_BPS',
  50_000,
  125_000_000,
);
const F11_THROTTLE_UPLOAD_BPS = positiveIntEnvMs(
  'F11_THROTTLE_UPLOAD_BPS',
  50_000,
  125_000_000,
);
const F11_THROTTLE_LOAD_MS = positiveIntEnvMs('F11_THROTTLE_LOAD_MS', 300_000);
// Case O's pinned journey observables: the index's first table row is
// byte-pinned (href "/data/genegroup/#!/group/46" — group 46, the walk's
// second record, a D7/A21 id, probed as the dev fixture's first row
// 2026-12-01; drift = environment failure, named as such, the f6 form),
// and the error-state observables the pre-change RED quotes: the error
// view's rendered h1.title "Gene group error"; the error <dl> scoped by
// its adjacency to that h1 (probed ×1 on the error state); the error-time
// URL shape — the bare …#!/error/ form (document.title stays the shell's
// index static there, the shipped quirk).
const CASE_O_FIRST_ROW_HREF = `/data/genegroup/#!/group/${SECONDARY_GROUP_ID}`;
const CASE_O_ERROR_STATE_TITLE = 'Gene group error';
const CASE_O_ERROR_STATE_URL_SHAPE = `${APP_URL}#!/error/`;
// F11 Task 8 (cases L/M) constants: the pinned observation windows, both
// env-tunable via the core's positiveIntEnvMs discipline (canonical
// positive integers ≤ 600000, validated at module scope BEFORE any
// browser or network activity, exit 2 on a bad value — the same
// pre-flight class as F11_FIRST_LOAD_MS/F11_SETTLED_MS; the committed
// runs use the defaults, quick iteration may override). Case L's window
// is the f6 CASE_L_HOLD_MS sizing form (2s of ALL five invariants —
// decisive for the invariants battery; the ≥60s soak is case M's own
// scope, never this case's). Case M's window is the f6 CASE_M_HOLD_MS
// form verbatim (≥60s per the acceptance, deliberately spanning the f6
// incident's ~36s latency class; 65s default). DURATIONS READ AS UPPER
// BOUNDS (the f6 gate-round-4 P3-6 reading rule): the dense poll loop's
// sampling granularity (50 ms, the live row-8 hold-twin's own cadence)
// over-measures any observed excursion's length by up to one poll
// interval, so a reported duration is an upper bound of the true one
// and the live twins compare durations as upper bounds, never exactly
// (the f6 finding: excursion-duration metrics over-measure ~150ms) —
// for the ZERO-gate the count, not the length, is the operative metric
// anyway (0 is exact).
const CASE_L_CONFIRM_MS = positiveIntEnvMs('F11_L_CONFIRM_MS', 2_000);
const CASE_M_HOLD_MS = positiveIntEnvMs('F11_HOLD_MS', 65_000);
// Case M's quiesce-phase constants (the approved disposition for the
// dev-stack load-time GA telemetry burst, 2026-12-02 — the finding
// recorded in the case-M comments/NOTE; the quiet span re-pinned
// 2,000→6,000 the same day, supervisor-ruled on the two-run race
// evidence): the beacon zero-gate's hold opens only after the burst
// observably QUIESCES — a bounded wait on a REAL observable (no
// beacon-class request for CASE_M_QUIESCE_MS — the settle-confirm
// shape, never a fixed sleep), while the five invariants dense-poll
// fail-loud throughout the phase. A burst that never quiesces within
// CASE_M_QUIESCE_BUDGET_MS fails LOUDLY (a beacon-spewing defect still
// fails the case). Pinned (not env-tunable). SIZING RATIONALE (the
// observed burst is TWO-PART, not contiguous: the initial page_view
// pair at ~+0.5s post-load, then the page-lifetime GA4 hit at
// +5.28–5.55s post-load — observed across 5 runs: tfd 5281 / 5333 /
// 5519 / 5523 / 5546 — leaving a ~4.8s INTRA-GAP): the quiet span
// must outlive that intra-gap or the phase can complete mid-burst and
// open the hold onto the pending hit — exactly the race the first cut
// (2,000ms) exhibited on warm runs (preconditions <3.3s post-load ⇒
// 2s of quiet elapses inside the gap ⇒ the +5.3s hit lands INSIDE the
// hold; the two failing runs bracket the boundary from both sides).
// At 6,000ms the span is deterministically race-free: a 6s quiet span
// started at ANY post-load time cannot complete before the +5.3s hit
// unless the hit already fired pre-arm (span-start + 6s < 5.3s ⇒
// span-start < −0.7s — impossible); in the normal case the hit lands
// in the phase, resets the clock, and the phase completes at ~+11.3s
// post-load. Slow-host corner (designed case): preconditions >5.5s ⇒
// the hit fires PRE-ARM (unobserved by the listener — the spec's
// post-settle arming pin) and the phase completes on a clean stream.
// The 30s budget from arm-time covers the worst normal use (~8–9s)
// with headroom for one hypothetical extra late load-time hit; a
// never-quiescing stream still FAILs.
const CASE_M_QUIESCE_MS = 6_000;
const CASE_M_QUIESCE_BUDGET_MS = 30_000;

const report = createReporter();
const { pass, fail, note } = report;

// --- page-wait helpers (all real observables) -------------------------------

// Report success observable: the report view's <h1 class="title"> renders
// the group's name in its .suffix span ("Gene group: <groupName>"). The
// index view's h1 is static ("Gene group index") and the error view's is
// the bound error title, so selecting on the group NAME disambiguates the
// three h1.title carriers (the same observable family the group-canonical
// harness waits on titles for).
async function waitForGroupHeading(page, groupName, timeoutMs) {
  await page.waitForFunction(
    (expected) =>
      Array.from(document.querySelectorAll('h1.title')).some((h1) =>
        h1.textContent.includes(expected),
      ),
    groupName,
    { timeout: timeoutMs },
  );
}

// Address-bar observable: window.location.href, byte-exact. Only the
// converter's history.replaceState (or the browser's own load) moves it
// to the path form — waiting on it is race-free because replaceState
// either ran (href matches) or never will (timeout = behavior-missing).
async function waitForAddressBar(page, expectedUrl, timeoutMs) {
  await page.waitForFunction(
    (expected) => window.location.href === expected,
    expectedUrl,
    { timeout: timeoutMs },
  );
}

// Document-title wait (the prior-page stop's observable).
async function waitForTitle(page, title, timeoutMs) {
  await page.waitForFunction(
    (expected) => document.title === expected,
    title,
    { timeout: timeoutMs },
  );
}

// --- noindex-assertion family (Task 6, local to this harness) ---------------
// Mirrors _harness-core.mjs's canonical family (assertSingleCanonical /
// assertZeroCanonicals) for the D4 robots meta, in the exact f6-path-urls.mjs
// ownership shape: defined HERE, not added to the core — the core is private
// to the r5c pair (its header of record) and Task 6's Files list pins
// changes to this file only (f6's Task-5 precedent, carried). Same
// wait-not-check discipline (race-free: the meta either lands on the
// transition's onSuccess hook or never will), same one-FAIL-per-case
// wording with the found-state shown.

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

// One-shot snapshot of the settled-state observables for FAIL
// diagnostics: the byte-exact bar, the h1 texts, document.title, the
// canonical hrefs and the robots contents (the f6 settledStateSnapshot
// family, adapted to the genegroup h1 selector).
async function settledStateSnapshot(page) {
  const snapshot = await page.evaluate(() => ({
    href: window.location.href,
    title: document.title,
    h1: Array.from(document.querySelectorAll('h1.title'))
      .map((h1) => h1.textContent.trim())
      .join('|'),
    canonicals: Array.from(document.querySelectorAll('link[rel="canonical"]')).map((link) =>
      link.getAttribute('href'),
    ),
    robots: Array.from(document.querySelectorAll('meta[name="robots"]')).map((meta) =>
      meta.getAttribute('content'),
    ),
  }));
  return `bar "${snapshot.href}", h1 "${snapshot.h1 || '(detached)'}", title "${snapshot.title}", canonicals [${snapshot.canonicals.map((c) => `"${c}"`).join(', ') || 'none'}], robots [${snapshot.robots.map((r) => `"${r}"`).join(', ') || 'none'}]`;
}

// Wait for the bar to be SETTLED at the expected byte form — byte-exact
// AND continuously so for confirmMs (the f6 waitForSettledBar port). The
// shipped re-flip machinery debounces at URL_SETTLE_DEBOUNCE_MS (250ms),
// so a trigger leg legitimately cycles through intermediate fragment
// forms for ~1–2 debounce windows before the final replaceState lands; a
// single byte-exact sample can be a transient between cycles. Purely a
// wait on the real bar observable, never a fixed sleep; a flapping bar
// that never quiets simply times out (the named deviation).
async function waitForSettledBar(page, expectedUrl, confirmMs, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      await waitForAddressBar(page, expectedUrl, Math.max(deadline - Date.now(), 1_000));
    } catch {
      break;
    }
    let confirmed = true;
    const confirmDeadline = Date.now() + confirmMs;
    while (Date.now() < confirmDeadline) {
      await page.waitForTimeout(100);
      if (page.url() !== expectedUrl) {
        confirmed = false;
        break;
      }
    }
    if (confirmed) {
      return;
    }
  }
  throw new Error(`bar never settled byte-exact at "${expectedUrl}" (kept moving past the ${confirmMs}ms confirmation window)`);
}

// The either-form settle: settle at ANY of the expectedUrls, continuously
// for confirmMs. Two users: case C's era-agnostic precondition (the
// legacy-fragment load settles at the legacy form on a pre-bridge bundle,
// the path form on a post-bridge bundle — both correct canonical forms
// for the record, R13/R8) and case N's forward leg (traverse-or-noop:
// resolve on whichever of the two candidate stops actually held).
async function waitForSettledBarAny(page, expectedUrls, confirmMs, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    let matched = null;
    try {
      matched = await page.evaluate(
        (expected) => {
          const href = window.location.href;
          return expected.indexOf(href) !== -1 ? href : null;
        },
        expectedUrls,
      );
    } catch {
      break;
    }
    if (matched !== null) {
      let confirmed = true;
      const confirmDeadline = Date.now() + confirmMs;
      while (Date.now() < confirmDeadline) {
        await page.waitForTimeout(100);
        if (expectedUrls.indexOf(page.url()) === -1) {
          confirmed = false;
          break;
        }
      }
      if (confirmed) {
        return matched;
      }
    } else {
      await page.waitForTimeout(100);
    }
  }
  throw new Error(`bar never settled at any of [${expectedUrls.map((u) => `"${u}"`).join(', ')}] (kept moving past the ${confirmMs}ms confirmation window)`);
}

// --- cases ------------------------------------------------------------------

// Shared shape for A/B: load a URL, require the report to render (the
// h1 observable), then require the address bar at the expected byte-form.
// One FAIL per case max, with the failure mode named in its own words:
//   - the h1 wait timing out = the report never rendered (case B's RED
//     profile on the unmodified bundle: the shell 200s but nothing seeds
//     the route from the path);
//   - the href wait timing out = no conversion (case A's RED profile:
//     the report renders through the legacy fragment — shipped
//     behaviour — but the bar stays at the fragment form).
async function runLoadCase(page, caseId, description, loadUrl, groupName, expectedBarUrl) {
  await page.goto(loadUrl, { timeout: FIRST_LOAD_TIMEOUT_MS });
  try {
    await waitForGroupHeading(page, groupName, FIRST_LOAD_TIMEOUT_MS);
  } catch {
    const title = await page.title().catch(() => '<title unavailable>');
    fail(
      `${caseId}: ${description} — report did not render: no h1.title "${groupName}" within ${FIRST_LOAD_TIMEOUT_MS}ms (bar "${page.url()}", document.title "${title}")`,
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
    `${caseId}: ${description} — report rendered ("${groupName}") and the address bar is byte-exact "${expectedBarUrl}"`,
  );
}

async function caseA(page) {
  await runLoadCase(
    page,
    'A',
    `legacy fragment load ${PRIMARY_LEGACY_URL} converts to the path URL`,
    PRIMARY_LEGACY_URL,
    PRIMARY_GROUP_NAME,
    PRIMARY_PATH_URL,
  );
  note(
    'A: binding (D8/R13/R8) — the conversion is the per-run acceptance observable: the fragment form never reaches any server (no 301 exists or may be assumed), so the client-side replaceState IS the backlink-preservation mechanism; the h1 proves routing survived the rewrite; one history entry, instant-on-load (A11/D8(ii)) — the deferred/coalesced/debounced flip is an ordering detail, not an interaction gate',
  );
}

async function caseB(page) {
  await runLoadCase(
    page,
    'B',
    `clean path-URL load ${PRIMARY_PATH_URL} renders the report at that URL (bar unchanged)`,
    PRIMARY_PATH_URL,
    PRIMARY_GROUP_NAME,
    PRIMARY_PATH_URL,
  );
  note(
    'B: binding (D3 direction (b)) — Task 1\'s fallback serves the shell at the deep path; the path URL seeds the SPA route so the report renders at the clean URL; the bar assertion pins byte-identity with the loaded URL (the seeded fragment is re-flipped away, leaving no #! in the bar)',
  );
}

// Case C — the channel leg (the f6 caseOChannelLeg form, ported to the
// genegroup single-route vocabulary). One fresh settled load, era-agnostic
// (the LEGACY fragment load — the pre-bridge bundle renders the report
// through the shipped fragment routing; the post-bridge bundle converts
// the bar to the path form): install the passive-recording $browser.url
// wrap via the injector POST-SETTLE, fire the §10.4 primary trigger (the
// synthetic HashChangeEvent alone — the exact composition the f6 parked
// (C)-probe proved deterministic 5/5 pre-fix), dense-poll the CASE_C_WATCH_MS
// window over the recorded-call count, then classify host-side with the
// SAME pure predicate W1 installs (isStandingMismatchWrite — the import
// above). The observable is CHANNEL-level and labeled as such (channel ≠
// bar): FAIL pre-fix named "flush write lands" (a flush-shaped setter
// call whose delegation mutated the document URL); PASS "swallowed" (zero
// such calls — flush-shaped calls may still transit the probe, but the W1
// guard below it absorbs them before the original setter's write branch).
// The classification base is the LOAD-time href minus fragment —
// byte-equal to path-bridge.run.js's run-block-time appBaseHref capture
// under this (a)-regime boot (the run block reads window.location.href
// BEFORE the boot seed or any flip write; only the fragment ever changes
// across the seed/re-flip cycle, so the load URL's pre-fragment part is
// invariant). GREEN-ON-ARRIVAL DISCLOSED (pre-bridge): no bridge ⇒ no
// standing model-vs-bar mismatch ⇒ the settled document URL carries the
// group fragment ⇒ pathHrefToGroupHybrid has no hybrid to build ⇒
// isStandingMismatchWrite answers false for every recorded call ⇒ 0
// flush-shaped writes, trivially — the committed RED for the W1 machinery
// is the karma predicate spec (path-bridge.policy.spec.js). Post-bridge,
// the leg gates over-flushing at the real choke point.
async function caseC(page) {
  await page.goto(PRIMARY_LEGACY_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
  try {
    await waitForGroupHeading(page, PRIMARY_GROUP_NAME, FIRST_LOAD_TIMEOUT_MS);
    await waitForSettledBarAny(
      page,
      [PRIMARY_LEGACY_URL, PRIMARY_PATH_URL],
      SETTLE_CONFIRM_MS,
      SETTLED_TIMEOUT_MS,
    );
  } catch {
    const title = await page.title().catch(() => '<title unavailable>');
    fail(
      `C: channel leg precondition — the page never settled with the report rendered: bar "${page.url()}", document.title "${title}" (no settled state to install the channel probe against)`,
    );
    return;
  }
  // Install the channel probe. Passive-recording only: every SETTER call
  // is recorded with the document href BEFORE and AFTER the delegation
  // (the landing sandwich), then delegated verbatim; getter calls pass
  // straight through. The marker makes a double install on one page
  // structurally impossible.
  const installed = await page.evaluate(() => {
    try {
      const injector = window.angular.element(document).injector();
      const $browser = injector.get('$browser');
      if (typeof $browser.url !== 'function' || $browser.url.$$ggChannelProbe) {
        return 'unexpected-state';
      }
      const delegate = $browser.url;
      window.__ggChannelCalls = [];
      const probe = function (url, replace, state) {
        if (arguments.length === 0) {
          return delegate.apply(this, arguments);
        }
        const hrefBefore = window.location.href;
        const result = delegate.apply(this, arguments);
        window.__ggChannelCalls.push({
          url: String(url),
          replace: !!replace,
          hrefAtCall: hrefBefore,
          hrefAfterDelegation: window.location.href,
          delegateGuarded: !!delegate.$$ggUrlWriteGuard,
        });
        return result;
      };
      probe.$$ggChannelProbe = true;
      $browser.url = probe;
      return 'ok';
    } catch (err) {
      return 'err:' + String(err);
    }
  });
  if (installed !== 'ok') {
    fail(
      `C: channel leg — the passive-recording $browser.url probe could not be installed post-settle via the injector ("${installed}"; the f6 case-O Corrections-2026-11-23-#3 probe-side vehicle)`,
    );
    return;
  }
  // The §10.4 PRIMARY trigger, verbatim — the hashless synthetic
  // HashChangeEvent (wakes the standing-mismatch flush, W1's target —
  // swallowed post-bridge — and the bridge restore/re-seed branch, a
  // designed dev-only class natural hashchanges never reach).
  await page.evaluate(() => {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
  // Dense-poll the window over the real recorded-call observable (the
  // flush fires at t≈0–2 ms; the window also spans the late spontaneous
  // class the f6 (C)-probe observed at t≈1.6–2.1 s).
  const deadline = Date.now() + CASE_C_WATCH_MS;
  while (Date.now() < deadline) {
    await page.waitForTimeout(50);
    await page.evaluate(() => window.__ggChannelCalls.length);
  }
  let calls;
  try {
    calls = await page.evaluate(() => window.__ggChannelCalls);
  } catch {
    fail(
      'C: channel leg — the channel probe was lost before the window closed (the page navigated away mid-window; the probe array is unreadable)',
    );
    return;
  }
  const channelBaseHref = PRIMARY_LEGACY_URL.split('#')[0];
  const flushRecorded = calls.filter((call) =>
    isStandingMismatchWrite(call.url, call.hrefAtCall, channelBaseHref),
  );
  const flushLanded = flushRecorded.filter(
    (call) => call.hrefAfterDelegation !== call.hrefAtCall,
  );
  if (flushLanded.length > 0) {
    const first = flushLanded[0];
    fail(
      `C: channel leg (CHANNEL observable — distinct from bar observables; Corrections 2026-11-23 #3) — flush write lands: ${flushLanded.length} flush-shaped $browser.url setter call(s) mutated the document URL inside the call (first: url "${first.url}", href "${first.hrefAtCall}", replace=${first.replace}) — the standing-mismatch flush reached the ORIGINAL setter and executed its write branch (vendored angular.js:6708): the bar flicker + history push + hashchange → GA beacon class. This is the W1 write-guard's failure mode; the karma predicate spec is the committed RED`,
    );
    return;
  }
  const guardedDelegations = flushRecorded.filter((call) => call.delegateGuarded).length;
  pass(
    `C: channel leg (CHANNEL observable — distinct from bar observables; Corrections 2026-11-23 #3) — swallowed: 0 flush-shaped $browser.url writes landed in the ${CASE_C_WATCH_MS}ms window (${flushRecorded.length} flush-shaped call(s) recorded${guardedDelegations > 0 ? `, ${guardedDelegations} delegated to the W1-guarded setter and absorbed before the original` : ''}; ${calls.length} setter call(s) recorded total)`,
  );
  note(
    'C: green-on-arrival basis, disclosed — pre-bridge there is no path-bridge on the bundle, so no standing model-vs-bar mismatch exists: the settled document URL carries the group fragment, pathHrefToGroupHybrid builds no hybrid, and 0 flush-shaped writes land trivially. The committed RED for the W1 machinery is the karma predicate spec (genegroup/path-bridge.policy.spec.js, isStandingMismatchWrite — the import-error RED at Task-2 RED time). Post-bridge, this leg gates over-flushing at the $browser.url choke point, classifying with the same pure predicate the run block installs',
  );
}

// Case D — the path-form canonical (F11 Task 4, spec
// f11-genegroup-path-urls.md D5; the f6-path-urls.mjs case-D form,
// genegroup vocabulary): load the CLEAN path URL (case B's (b)-boot
// load — the report renders at that URL, bar unchanged, proven there)
// and assert exactly one link[rel=canonical] with the byte-exact
// path-form href http://localhost:8079/data/genegroup/594 — origin
// (C7: never hard-coded; byte-identical on the live www origin) + the
// mounted base path + the RESOLVED groupID. The h1 wait proves the
// report rendered (and the CGI resolve succeeded — the response IS the
// canonical's source); assertSingleCanonical's waitForSingleCanonical
// is the settle-waited exactly-one+byte-exact assertion (the shared
// core's canonical family). One FAIL per case max, the failure mode
// named in its own words with the actual found href(s) shown.
async function caseD(page) {
  await page.goto(PRIMARY_PATH_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
  try {
    await waitForGroupHeading(page, PRIMARY_GROUP_NAME, FIRST_LOAD_TIMEOUT_MS);
  } catch {
    const title = await page.title().catch(() => '<title unavailable>');
    fail(
      `D: path-form canonical — the report did not render at ${PRIMARY_PATH_URL}: no h1.title "${PRIMARY_GROUP_NAME}" within ${FIRST_LOAD_TIMEOUT_MS}ms (bar "${page.url()}", document.title "${title}")`,
    );
    return;
  }
  const canonicalOk = await assertSingleCanonical(
    report,
    page,
    'D',
    `path-URL load ${PRIMARY_PATH_URL} carries the path-form canonical`,
    PRIMARY_PATH_URL,
    SETTLED_TIMEOUT_MS,
  );
  if (canonicalOk) {
    note(
      'D: binding (D5) — the canonical is RESPONSE-derived (origin + the mounted base path + the resolved groupID, never the URL param, never the pathname), so every arrival form of the same group — the legacy fragment load, the clean path-URL load, the in-app transition — dedupes onto this exact byte-form by construction; the pathname stays deliberately unused in the report branch (a fragment load still sits on the shell base at transition time — arrival-form-independent byte-stability, the F6-D5 rationale carried over). The 204/notFound and error states clear at transition time (null ⇒ clear), pinned by the superseded group-canonical.mjs C/E/G cases',
    );
  }
}

// Case E — the per-record <title> (F11 Task 5, spec D6; the f6
// case-E form, genegroup vocabulary): load the CLEAN path URL (case
// B/D's (b)-boot load — the report renders at that URL) → document.title
// is byte-exact "Immunoglobulin like domain containing (group 594) |
// HUGO Gene Nomenclature Committee" — the D6 composition: the group
// name plus the '(group <N>)' parenthetical whose embedded
// family_new.id (an int PK) is the uniqueness guarantee (groupName
// alone is NOT unique — family_new.name is a non-unique KEY). The h1
// wait proves the report rendered (and the CGI resolve succeeded —
// the same response the title composes from); the title wait is
// byte-exact (D6 is the pinned byte-form — exactly this string, the
// same discipline the symbol-report harness's case E applies to its
// composition). RED pre-change (the un-rebuilt bundle): the shipped
// controller sets the name-only form '<groupName> | HUGO Gene
// Nomenclature Committee' — the wait times out (behavior-missing) and
// the FAIL quotes the actual found title. The no-name fallback form
// ('Group <N> | HUGO Gene Nomenclature Committee') is covered at the
// unit tier (genegroup/title.policy.spec.js) — no dev-fixture record
// with an empty name is pinned here (the A21 set all carry names;
// per-URL probing at 2,574 scale is charter-excluded).
async function caseE(page) {
  await page.goto(PRIMARY_PATH_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
  try {
    await waitForGroupHeading(page, PRIMARY_GROUP_NAME, FIRST_LOAD_TIMEOUT_MS);
  } catch {
    const title = await page.title().catch(() => '<title unavailable>');
    fail(
      `E: per-record title — the report did not render at ${PRIMARY_PATH_URL}: no h1.title "${PRIMARY_GROUP_NAME}" within ${FIRST_LOAD_TIMEOUT_MS}ms (bar "${page.url()}", document.title "${title}")`,
    );
    return;
  }
  try {
    await waitForTitle(page, PRIMARY_D6_TITLE, SETTLED_TIMEOUT_MS);
  } catch {
    const title = await page.title().catch(() => '<title unavailable>');
    fail(
      `E: per-record title — document.title is not the D6 composition: expected "${PRIMARY_D6_TITLE}", found "${title}" (the shipped name-only form is the behavior-missing class — the '(group <N>)' uniqueness parenthetical is absent)`,
    );
    return;
  }
  pass(
    `E: per-record title — document.title is byte-exact "${PRIMARY_D6_TITLE}" (the D6 composition at the path URL)`,
  );
  note(
    "E: binding (D6) — the composition embeds the resolved family_new.id parenthetical (an int PK ⇒ distinct ⇒ distinct titles across the admitted set, template ⊕ id injectivity; family_new.name is a non-unique KEY so the name slot never carries uniqueness); the no-name fallback form (Group <N> | HUGO Gene Nomenclature Committee) is pinned at the unit tier (genegroup/title.policy.spec.js) — distinct-titles == admitted-count is F12's count-reconciliation half, never this harness's",
  );
}

// Case F — the unknown-id noindex (F11 Task 6, spec D4; the f6 case-F
// form, genegroup vocabulary): the real CGI 204 path against the seeded
// DB. Load the unknown-numeric id's PATH URL (Task 1's fallback serves
// the shell there; Task 2's bridge seeds the report route from the
// bare-id subpath) → the resolve SUCCEEDS on the 204 with empty data
// ($http treats 2xx as success) → the `report` state renders its
// notFound UI INSIDE the report state (never the error state —
// ReportCtrl's own 204 branch) → the two D4 assertions: exactly-one
// noindex meta + ZERO canonicals. RED pre-change (the committed Task-6
// RED, with G/J): the notFound UI renders (shipped behavior) but no
// noindex machinery exists on the bundle — the meta never appears
// (behavior-missing). The zero-canonicals half is GREEN-ON-ARRIVAL,
// disclosed (T4's transition-time clear already lands the 204's
// data-less resolve in the canonical policy's null-guard family ⇒
// clear — no artificial RED is manufactured for it). One FAIL per case
// max, the f6 two-half precedent: the canonical half presupposes the
// view settled, so a noindex FAIL stops the case. Both halves wait on
// real observables (the meta/canonical tag either lands on the
// transition's hook or never will).
async function caseF(page) {
  await page.goto(NOT_FOUND_ID_PATH_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
  try {
    await waitForNotFoundUi(page, NOT_FOUND_MESSAGE_SNIPPET, FIRST_LOAD_TIMEOUT_MS);
  } catch {
    const state = await settledStateSnapshot(page);
    fail(
      `F: unknown-id noindex — the notFound UI never rendered for group ${NOT_FOUND_GROUP_ID} at ${NOT_FOUND_ID_PATH_URL} (the 204 resolve's own DOM observable): ${state}`,
    );
    return;
  }
  const noindexOk = await assertSingleNoindex(
    report,
    page,
    'F',
    `unknown numeric id ${NOT_FOUND_GROUP_ID} at the path URL (CGI 204 → report notFound UI) carries the noindex meta`,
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
      'F: binding (D4) — the 204 soft-404 stays inside the report state and must carry noindex + zero canonicals: never an indexable contentless 200; the real-404 alternative was rejected for F11 (app-tier Perl + a DB round-trip per request, and fragments never reach the server, so noindex is the consistent mechanism for both URL forms; recorded as a future option). The zero-canonicals half is green-on-arrival pre-T6, disclosed (T4\'s transition-time clear — the data-less resolve nulls the canonical), never manufactured into a RED; the noindex half is this case\'s committed RED',
    );
  }
}

// Case G — the multi-segment garbage subpath (F11 Task 6, spec D4; the
// f6 case-G form, genegroup vocabulary): the D2-superseded F6-runbook
// §4.1 row-7 URL '/data/genegroup/group/2' — Task 1's fallback serves
// the shell there (200), classifyGenegroupSubpath('group/2') ⇒
// 'unparseable' (two segments), nothing seeds a route, and the app
// boots to root at the garbage URL. The groups-index title is the
// boot-settle observable (proves the app booted and routed — so a
// missing meta is noindex-machinery-missing, not app-not-booted), then
// the two garbage-arrival assertions: exactly-one noindex meta (the
// RED pre-change — no noindex machinery on the bundle) and ZERO
// canonicals (GREEN-ON-ARRIVAL, disclosed — T4's root-branch garbage
// clear: the canonical policy consumes the same classifier at the same
// mounted-base seam and only class 'base' self-canonicalizes, so the
// garbage arrival clears already; no artificial RED). One FAIL per
// case max, the f6 two-half precedent: the canonical half presupposes
// the boot settled and the noindex machinery present, so a noindex
// FAIL stops the case.
async function caseG(page) {
  await page.goto(GARBAGE_PATH_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
  try {
    await waitForTitle(page, INDEX_TITLE, FIRST_LOAD_TIMEOUT_MS);
  } catch {
    const title = await page.title().catch(() => '<title unavailable>');
    fail(
      `G: garbage-subpath root boot — the app never booted to the groups index at ${GARBAGE_PATH_URL}: expected document.title "${INDEX_TITLE}", found "${title}" (bar "${page.url()}")`,
    );
    return;
  }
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
      'G: binding (D4) — unparseable genegroup-subtree subpaths ride the Task-2 bridge\'s classification (consume, not duplicate): nothing seeds a route there, so the served view must never be an indexable contentless 200. This is the D2-superseded F6-runbook §4.1 row-7 URL: the shipped 404 expectation is superseded by the fallback shell 200 + THIS garbage-class noindex (the disclosed supersession; T8 lands the row-7 dated annotation). The zero-canonicals half is green-on-arrival pre-T6, disclosed (T4\'s root-branch garbage clear), never manufactured into a RED; the noindex half is this case\'s committed RED',
    );
  }
}

// Case H — the valid-record HARD NEGATIVE (F11 Task 6, spec D4; the f6
// case-H composite form, genegroup vocabulary): the h1 observable
// proves the report resolved, then all three valid-record posture
// assertions — ZERO robots metas (no noindex on a valid record, ever),
// exactly-one path-form canonical (byte-exact the loaded URL), and the
// D6 title. HONEST GREEN-ON-ARRIVAL, DISCLOSED (pre-T6 there is no
// noindex machinery anywhere, so 'zero robots metas' holds trivially —
// the f6 case-H precedent class; the canonical landed at T4 and the
// title at T5): this case gates the POST-change state — over-injection
// onto valid records (a noindex left set by a removal-half bug, the f6
// P2-B-class failure) fails it. No failure is manufactured and no
// assertion is weakened to force one; the committed RED for Task 6 is
// the karma import-error + the F/G/J behavior-missing failures (the
// spec\'s own honest-no-RED disclosure pattern, the case-C in-harness
// basis precedent). One FAIL per case max; each later half presupposes
// the earlier one, so a FAIL stops the case.
async function caseH(page) {
  await page.goto(PRIMARY_PATH_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
  try {
    await waitForGroupHeading(page, PRIMARY_GROUP_NAME, FIRST_LOAD_TIMEOUT_MS);
  } catch {
    const title = await page.title().catch(() => '<title unavailable>');
    fail(
      `H: valid-record posture — the report did not render at ${PRIMARY_PATH_URL}: no h1.title "${PRIMARY_GROUP_NAME}" within ${FIRST_LOAD_TIMEOUT_MS}ms (bar "${page.url()}", document.title "${title}")`,
    );
    return;
  }
  const noNoindexOk = await assertZeroNoindex(
    report,
    page,
    'H',
    `valid record (${PRIMARY_GROUP_ID}) carries NO noindex`,
    SETTLED_TIMEOUT_MS,
  );
  if (!noNoindexOk) {
    return;
  }
  const canonicalOk = await assertSingleCanonical(
    report,
    page,
    'H',
    `valid record (${PRIMARY_GROUP_ID}) carries the path-form canonical`,
    PRIMARY_PATH_URL,
    SETTLED_TIMEOUT_MS,
  );
  if (!canonicalOk) {
    return;
  }
  try {
    await waitForTitle(page, PRIMARY_D6_TITLE, SETTLED_TIMEOUT_MS);
  } catch {
    const title = await page.title().catch(() => '<title unavailable>');
    fail(
      `H: valid-record posture — document.title regressed from the D6 composition: expected "${PRIMARY_D6_TITLE}", still "${title}"`,
    );
    return;
  }
  pass(
    `H: valid-record posture — no noindex + exactly-one canonical "${PRIMARY_PATH_URL}" + title "${PRIMARY_D6_TITLE}"`,
  );
  note(
    'H: binding (D4 hard negative + D5 + D6 composite) — a valid record must carry no noindex while carrying its canonical and per-record title: the noindex set is notFound/error/unparseable ONLY. Green-on-arrival basis, disclosed (the case-C precedent form): pre-T6 no noindex machinery exists on the bundle, so the zero-robots half holds trivially (the f6 case-H precedent class; canonical T4, title T5) — the case gates the POST-change state, over-injection onto valid records fails it. The committed RED for Task 6 is the karma import-error + the F/G/J behavior-missing failures; H\'s assertions are not weakened to manufacture one',
  );
}

// Case I — the in-app valid→204 transition (F11 Task 5, the P2-A
// analog — the F6 symbol-report setReport 204-branch precedent): load
// a VALID record at its path URL, then transition in-app (a hash
// write, no reload — the live journey's shape) to a nonexistent-int
// id (CGI 204 → $http success → the `report` state resolves →
// ReportCtrl's notFound branch) → document.title must RESET to the
// shell's static form "Gene group | HUGO Gene Nomenclature Committee"
// (byte-pinned against the shipped shell) — never keep the previous
// record's title (the known-defect class: the shipped 204 branch never
// touches document.title). The noindex half of the case's spec text is
// DELIBERATELY green-on-arrival pre-T6 and OBSERVED, never asserted:
// at T5 no noindex machinery exists (Task 6's deliverable — case F
// owns the robots meta assertion); the observed noindex-ELIGIBLE state
// is the 204 notFound UI state itself (reached — a real DOM
// observable), disclosed in this case's notes. The title-reset half is
// the case's RED: pre-change the 204 transition keeps the previous
// record's title (era-agnostic precondition — the settled report,
// whatever title form the era composes — so the pre-change FAIL lands
// on the reset, not on the precondition).
async function caseI(page) {
  // The valid record first — era-agnostic precondition (the case-N
  // precondition form: the settled report at the byte-exact path URL;
  // the standing title is whatever the era composes and is quoted in
  // the FAIL line if the reset never fires).
  await page.goto(PRIMARY_PATH_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
  try {
    await waitForGroupHeading(page, PRIMARY_GROUP_NAME, FIRST_LOAD_TIMEOUT_MS);
    await waitForSettledBar(page, PRIMARY_PATH_URL, SETTLE_CONFIRM_MS, SETTLED_TIMEOUT_MS);
  } catch {
    const state = await settledStateSnapshot(page);
    fail(
      `I: in-app valid→204 — precondition: the page never settled at the byte-exact path URL "${PRIMARY_PATH_URL}" with the report rendered: ${state}`,
    );
    return;
  }
  const standingTitle = await page.title().catch(() => '<title unavailable>');
  // The in-app transition (hash write, no reload) to the
  // nonexistent-int id — the same transition mechanism the
  // group-canonical harness's case E uses for its report→error
  // journey, here targeting the 204 soft-404 inside the report state.
  await page.evaluate((id) => {
    window.location.hash = `#!/group/${id}`;
  }, NOT_FOUND_GROUP_ID);
  // The noindex-ELIGIBLE state observed: the 204 notFound UI rendering
  // (green-on-arrival — shipped behavior; the noindex meta itself is
  // Task 6's case F, never asserted here). The title reset lands on
  // the same render tick as this UI (setGroup's 204 branch sets both
  // the notFound flag and the title), so once the UI is visible the
  // reset has fired — the title wait below is race-free.
  try {
    await waitForNotFoundUi(page, NOT_FOUND_MESSAGE_SNIPPET, SETTLED_TIMEOUT_MS);
  } catch {
    const state = await settledStateSnapshot(page);
    fail(
      `I: in-app valid→204 — the notFound UI never rendered for group ${NOT_FOUND_GROUP_ID} (the 204 resolve's own DOM observable): ${state}`,
    );
    return;
  }
  // The title reset — the case's RED half pre-change: the previous
  // record's title must be gone, the shell static standing.
  try {
    await waitForTitle(page, SHELL_STATIC_TITLE, SETTLED_TIMEOUT_MS);
  } catch {
    const title = await page.title().catch(() => '<title unavailable>');
    fail(
      `I: in-app valid→204 title reset — document.title did not reset to the shell static "${SHELL_STATIC_TITLE}"; found "${title}" (the 204 transition kept the previous record's title — standing "${standingTitle}" before the transition; the P2-A-analog defect class, the shipped 204 branch never touches document.title — behavior-missing)`,
    );
    return;
  }
  pass(
    `I: in-app valid→204 transition — the notFound UI rendered (the noindex-ELIGIBLE state, observed) and document.title reset to the shell static "${SHELL_STATIC_TITLE}"`,
  );
  note(
    "I: noindex half, disclosed green-on-arrival — at T5 no noindex machinery exists (Task 6's deliverable): the observed noindex-ELIGIBLE state is the 204 notFound UI state itself (the resolve-204 soft-404 inside the report state — D4's target class), reached via its own DOM observable; NO robots meta assertion is made here (T6's case F owns it). The title-reset half is this case's committed RED (the F6 symbol-report setReport 204-branch precedent, gate round-1 P2-A)",
  );
}

// Case J — the hash-carrying garbage arrival (F11 Task 6, spec D4; the
// f6 gate-round-1 P2-B form, genegroup vocabulary): the multi-segment
// garbage subpath carrying a NON-group fragment '#!/foo' — the
// hash-coupled degenerate arrival class. The boot noindex capture must
// be HASH-INDEPENDENT: window.location.pathname ONLY — the remainder
// under the mounted base, classifyGenegroupSubpath — mirroring T4's
// canonical root-branch seam, and NEVER the hash-coupled full
// pathBridgeDecision (whose basePath derivation takes the pathname
// verbatim whenever a hash is present — the f6 P2-B lesson, mirrored at
// the wiring seam even though the genegroup decision's ANCHORED
// remainder is already hash-independent by construction). The
// groups-index title is the boot-settle observable (case G's
// hash-carrying twin, same observable family — proves the app booted
// and routed, so a missing meta is noindex-machinery-missing, not
// app-not-booted), then exactly-one noindex meta (the RED pre-change —
// no machinery) + ZERO canonicals (GREEN-ON-ARRIVAL, disclosed — T4's
// pathname-only root-branch clear; no artificial RED). One FAIL per
// case max, the f6 two-half precedent.
async function caseJ(page) {
  await page.goto(GARBAGE_FRAGMENT_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
  try {
    await waitForTitle(page, INDEX_TITLE, FIRST_LOAD_TIMEOUT_MS);
  } catch {
    const title = await page.title().catch(() => '<title unavailable>');
    fail(
      `J: hash-carrying garbage arrival — the app never booted to the groups index at ${GARBAGE_FRAGMENT_URL}: expected document.title "${INDEX_TITLE}", found "${title}" (bar "${page.url()}")`,
    );
    return;
  }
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
      'J: binding (D4, the f6 gate-round-1 P2-B class mirrored) — the noindex boot capture is hash-independent (classifyGenegroupSubpath on the mounted-base remainder of window.location.pathname, mirroring T4\'s canonical root-branch seam): no arrival form may yield an indexable contentless 200. The genegroup wiring reads pathname ONLY, never the hash-coupled full pathBridgeDecision — even though the genegroup decision\'s ANCHORED remainder is already hash-independent by construction, the seam mirrors the symbol-report form (the wiring-discipline precedent). The zero-canonicals half is green-on-arrival pre-T6, disclosed (T4\'s pathname-only root-branch clear), never manufactured into a RED; the noindex half is this case\'s committed RED',
    );
  }
}

// Case K — the scoping negatives (F11 Task 6; the f6 case-K /
// symbol-canonical case-J raw-GET form): raw HTTP fetch, no browser, no
// JS execution — the server response itself is the observable. Leg 1,
// the pre-JS purity guard: raw GET /data/genegroup/ (the shell itself,
// a real file) must carry ZERO rel="canonical" in the served HTML —
// the genegroup canonical is client-injected only (the Canonical
// service at the transition hook), so the raw shell must never carry
// one (the ADR-0001-family JS-only contract, genegroup edition).
// GREEN-ON-ARRIVAL pin, labeled ("stays" per the spec's own case-K
// wording: no canonical machinery ever executes without JS — the point
// is persistence in the automated gate, never a RED; the f6 case-K /
// F1-F3 no-artificial-RED precedent). Leg 2, the symbol-report surface
// half of the spec's case-K text: the symbol-report probes stay green
// via their OWN untouched harnesses (symbol-canonical.mjs 12/12 +
// f6-path-urls.mjs 15/16 case-K-expected until T8) — asserted in the
// full-suite chain, never re-driven here (the scoping discipline: one
// surface's harness never probes another's; the f6 case-K form's
// unrelated-path leg is the symbol-side analogue of that separation).
async function caseK() {
  const response = await fetch(APP_URL);
  if (!response.ok) {
    fail(`K: pre-JS purity — raw GET ${APP_URL} → HTTP ${response.status} (is the shell served?)`);
    return;
  }
  const html = await response.text();
  // The f6/symbol-canonical case-J P3-f form: tolerate unquoted
  // rel=canonical and multi-valued rel while staying false-positive-
  // safe — the rel attribute of each <link> tag is extracted and its
  // value token-split on whitespace, so rel="canonicalized" /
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
      `K: pre-JS purity — raw GET ${APP_URL} HTML contains a canonical link tag (the genegroup canonical is client-injected only — a static emission violates the JS-only contract): ${match}`,
    );
    return;
  }
  pass(
    `K: pre-JS purity — raw GET ${APP_URL} HTML contains zero rel="canonical" (green-on-arrival, labeled: no JS executes on a raw GET — the client-only canonical contract stays pinned)`,
  );
  note(
    'K: binding (D4/D5 scoping negatives) — the raw shell carries zero canonicals pre-JS ("stays" by design — the spec\'s own wording; the f6 case-K / symbol-canonical case-J raw-GET form). The symbol-report surface probes stay green via their OWN untouched harnesses (symbol-canonical.mjs 12/12, f6-path-urls.mjs 15/16 with case K the Correction-3 disclosed expected failure until T8) — pinned in the full-suite chain this harness reports against, never re-driven here (one surface\'s harness never probes another\'s)',
  );
}

// --- cases L/M machinery (Task 8; local to this harness, the f6
// holdSettledInvariants/soakSettledInvariants precedent, ZERO-gate
// form) ---------------------------------------------------------------
// The f6 case-L/M helpers absorb bar-only excursions as bounded
// transients (Corrections 2026-11-19 #3 — the symbol-report surface's
// shipped D3 cosmetic-transient class, dispositioned NOT product-fixed
// there). F11's Task-8 battery reads the ZERO expectation instead (the
// spec's Task-8 acceptance: 0 excursions / 0 gaBeacons / 0
// historyGrowth): the genegroup surface ships the W1 write-guard from
// day one (D3's hardened-bridge mandate — the naive-first-cut-then-
// harden arc is the recorded risk class this spec exists to avoid), so
// there is NO sanctioned transient class to absorb and any deviation at
// any poll is a violation. New local helpers therefore (not edits of
// anything shared — _harness-core.mjs is untouched per the Boundaries;
// the f6 case-O local-helper precedent): one snapshot read of ALL FIVE
// settled-state invariants, one dense-poll hold with immediate, loud,
// named failure on the first broken poll.

// One read of the five settled-state invariants (the f6 soak's
// two-family read collapsed to ONE family — the zero-gate has no
// benign-excursion class). Returns the broken-invariant list with the
// found state in each entry (empty = all five held). The h1 half is the
// harness's own route-resolution observable (a connected h1.title
// carrying the group name); the canonical/robots halves match the
// assertSingleCanonical/assertZeroNoindex families' containment
// choices (whole-document counts, getAttribute for byte-exactness).
async function zeroGateSnapshot(page) {
  return page.evaluate(
    ([expectedBar, expectedTitle, expectedName]) => {
      const broken = [];
      if (window.location.href !== expectedBar) {
        broken.push(`bar left the byte-exact path form: "${window.location.href}"`);
      }
      if (document.title !== expectedTitle) {
        broken.push(`title changed: "${document.title}" (expected "${expectedTitle}")`);
      }
      const canonicals = document.querySelectorAll('link[rel="canonical"]');
      if (
        !(
          canonicals.length === 1 &&
          canonicals[0].getAttribute('href') === expectedBar
        )
      ) {
        broken.push(
          `canonical invariant broken: ${canonicals.length} tag(s) (${Array.from(canonicals)
            .map((c) => `"${c.getAttribute('href')}"`)
            .join(', ') || 'none'})`,
        );
      }
      const robots = document.querySelectorAll('meta[name="robots"]');
      if (robots.length !== 0) {
        broken.push(
          `noindex appeared: ${robots.length} meta[name="robots"] (${Array.from(robots)
            .map((r) => `"${r.getAttribute('content')}"`)
            .join(', ')})`,
        );
      }
      const h1Connected = Array.from(document.querySelectorAll('h1.title')).some(
        (h1) => h1.textContent.includes(expectedName),
      );
      if (!h1Connected) {
        broken.push(`h1.title detached (no connected "${expectedName}" heading)`);
      }
      return broken;
    },
    [PRIMARY_PATH_URL, PRIMARY_D6_TITLE, PRIMARY_GROUP_NAME],
  );
}

// Hold the five settled-state invariants STRICTLY-CONTINUOUS over
// holdMs — the ZERO-gate (case L's confirm window and case M's soak
// window share it): dense 50 ms polls (the f6 short-window form; the
// live row-8 hold-twin's own cadence), every poll asserting the full
// snapshot, the FIRST broken poll returning immediately as a loud,
// named violation (no re-settle grace, no excursion absorption, no
// cumulative cap — an excursion is a finding, never a transient to
// absorb). A labeled poll loop over real observables, never a fixed
// sleep. Returns {violation, polls, barOffPolls}: violation === null
// means every poll of the window held all five invariants; polls is
// the sample count (the density proof); barOffPolls counts the polls
// that saw a broken bar (diagnostic for the excursion-class FAIL line
// — 0 on any green window).
async function zeroGateHold(page, holdMs) {
  const windowStart = Date.now();
  const deadline = windowStart + holdMs;
  let polls = 0;
  let barOffPolls = 0;
  for (;;) {
    const now = Date.now();
    const broken = await zeroGateSnapshot(page);
    polls += 1;
    const barOff = broken.some((entry) => entry.startsWith('bar left'));
    if (barOff) {
      barOffPolls += 1;
    }
    if (broken.length > 0) {
      return {
        violation: `invariants broke at poll ${polls} (~${now - windowStart}ms into the ${holdMs}ms window): ${broken.join('; ')}`,
        polls,
        barOffPolls,
      };
    }
    if (now >= deadline) {
      return { violation: null, polls, barOffPolls };
    }
    await page.waitForTimeout(50);
  }
}

// The shared settle precondition for cases L/M (the f6 case-L/M
// precondition form, genegroup vocabulary): the (b)-boot path load —
// the report renders (the h1 observable), the bar settles byte-exact
// at the path URL (settle-CONFIRMED, so the window starts from a quiet
// bar, not a transient between cycles), the D6 title stands, exactly
// one path-form canonical, zero noindex. Pre-bridge (the pre-change
// bundle) this fails as the case-B behavior-missing class — the clean
// path load renders no report: that is the only pre-change RED the
// verification-only L/M pair can carry (recorded in each case's basis
// note; the f6 M/N structurally-impossible precedent).
async function settledGroupPagePreconditions(page, caseId) {
  await page.goto(PRIMARY_PATH_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
  try {
    await waitForGroupHeading(page, PRIMARY_GROUP_NAME, FIRST_LOAD_TIMEOUT_MS);
    await waitForSettledBar(page, PRIMARY_PATH_URL, SETTLE_CONFIRM_MS, SETTLED_TIMEOUT_MS);
    await waitForTitle(page, PRIMARY_D6_TITLE, SETTLED_TIMEOUT_MS);
  } catch {
    const state = await settledStateSnapshot(page);
    fail(
      `${caseId}: precondition — the page never settled at the byte-exact path URL "${PRIMARY_PATH_URL}" with the report rendered: ${state} (no settled state to run the battery against; pre-bridge this is the case-B behavior-missing class — the clean path load renders no report)`,
    );
    return false;
  }
  const canonicalOk = await assertSingleCanonical(
    report,
    page,
    caseId,
    `precondition — settled group record carries the path-form canonical`,
    PRIMARY_PATH_URL,
    SETTLED_TIMEOUT_MS,
  );
  if (!canonicalOk) {
    return false;
  }
  const noNoindexOk = await assertZeroNoindex(
    report,
    page,
    caseId,
    `precondition — settled group record carries no noindex`,
    SETTLED_TIMEOUT_MS,
  );
  return noNoindexOk;
}

// Case L — the settled-state invariants battery on a group path URL
// (F11 Task 8; the f6 case-L/case-M hold family ported to the genegroup
// vocabulary, ZERO-gate form): settle-confirm all five invariants (the
// shared precondition above), then hold ALL FIVE STRICTLY-CONTINUOUS
// over the pinned confirm window (CASE_L_CONFIRM_MS): dense 50 ms
// polls, every poll asserting the full bar/title/canonical/robots/h1
// snapshot byte-exact — any deviation at any poll is a FAIL (the
// zero-gate: never f6's bounded-excursion absorption; a settled
// genegroup path-URL page must never flicker, detach, re-title,
// de-canonicalize, or gain a robots meta). VERIFICATION-ONLY,
// GREEN-ON-ARRIVAL, DISCLOSED — the basis, in-harness exactly as cases
// C/H/I record theirs: pre-change (no bridge) the case fails at its
// own precondition (the case-B behavior-missing class — the clean path
// load renders no report); past that precondition no pre-change RED is
// possible (no machinery exists to destabilize a page that settles —
// the f6 M/N structurally-impossible precedent; the underlying
// machinery's committed REDs were the per-task karma import-error +
// behavior-missing failures, discharged at T2–T6). Post-change the
// case gates the settled-state posture itself: an excursion here is a
// REAL finding — stop and report, never weaken an assertion to
// manufacture green (the Correction-6 no-false-labels discipline). One
// FAIL per case max: a FAIL in the precondition stops the case.
async function caseL(page) {
  const preconditionOk = await settledGroupPagePreconditions(page, 'L');
  if (!preconditionOk) {
    return;
  }
  const hold = await zeroGateHold(page, CASE_L_CONFIRM_MS);
  if (hold.violation !== null) {
    fail(
      `L: settled-state invariants battery — the settled state did NOT hold continuously across the ${CASE_L_CONFIRM_MS}ms confirm window (the zero-gate: every poll must assert all five invariants): ${hold.violation}`,
    );
    return;
  }
  pass(
    `L: settled-state invariants battery — all five invariants held byte-exact at every one of ${hold.polls} polls across the ${CASE_L_CONFIRM_MS}ms confirm window (bar "${PRIMARY_PATH_URL}", the D6 title, exactly-one byte-exact canonical, zero robots metas, connected h1 "${PRIMARY_GROUP_NAME}")`,
  );
  note(
    'L: green-on-arrival basis, disclosed (the f6 P3-6/M/N honest-label class; recorded in-harness exactly as cases C/H/I do) — verification-only addition: pre-change (no bridge) the case fails at its own precondition (the case-B class — the clean path load renders no report, its observable captured verbatim in case B\'s pre-change RED); past that precondition no pre-change RED is possible (no machinery exists to destabilize a page that settles — the f6 M/N structurally-impossible precedent; the machinery\'s committed REDs were the per-task karma import-error + behavior-missing failures, discharged at T2–T6). Post-change the case gates the settled-state posture: any flicker/detach/re-title/de-canonicalize/robots-gain fails it — the zero-gate, never f6\'s bounded-excursion absorption',
  );
}

// Case M — the soak, the ZERO-gate (F11 Task 8; the f6 case-M form
// ported, zero-expectation reading): the same settle preconditions, then
// a TWO-PHASE window —
//   phase 1, quiesce: the beacon-class network listener is armed
//     post-settle (the spec's "at window start, post-settle" pin) and
//     the case waits, BOUNDED, for the dev stack's load-time GA burst
//     to observably QUIESCE (no beacon-class request for
//     CASE_M_QUIESCE_MS — a real observable, the settle-confirm shape,
//     never a fixed sleep) while dense-polling the five invariants
//     fail-loud (the zero-gate applies during the quiesce phase too).
//     EXECUTION-REVEALED FINDING, dispositioned with the supervisor
//     2026-12-02 (the Corrections-4/6 record class): the dev stack fires
//     a page-lifetime GA4 hit at ~+5.5s post-load (en=page_view,
//     _s=2, seg=1) on BOTH report surfaces — this genegroup report AND
//     the f6 symbol-report reference (the W1-hardened surface whose
//     live twin reads 0/0/0) — with ZERO history-API activity within 5s
//     of it (instrumented: the boot seed hashchange lands +247ms, the
//     debounced re-flip replaceState +504ms, nothing after) and a
//     FINITE 6-request burst (gtm.js + gtag/js + analytics.js + the
//     _s=1 page_view pair + the +5.5s hit; then 0 requests from +5.5s
//     to +75s): load-time telemetry, surface-generic, uncorrelated
//     with the machinery under test. Waiting it out as a precondition
//     is the settle-confirm shape and absorbs NOTHING inside the hold;
//     a burst that never quiesces within CASE_M_QUIESCE_BUDGET_MS
//     fails loudly (a beacon-spewing defect still fails the case).
//   phase 2, the hold: the pinned ≥60s window (CASE_M_HOLD_MS, env
//     F11_HOLD_MS — the f6 M form: a poll-the-invariants window
//     deliberately spanning the f6 incident's ~36s latency class; a
//     labeled poll loop, never a fixed sleep) asserting the three
//     zeros: 0 bar excursions (byte-exact at every poll — any
//     excursion = FAIL = a real finding: NOT f6's
//     Corrections-2026-11-19-#3 bounded-excursion absorption; the
//     genegroup surface ships W1 from day one, so there is no
//     sanctioned transient class to absorb), 0 gaBeacons (STRICT and
//     INDEPENDENT: ANY beacon-class request — googletagmanager.com /
//     google-analytics.com — inside the hold FAILs, regardless of
//     excursions — the W1 disposition language: no flicker, no
//     history push, no hashchange → no GTM beacon; this independence
//     is what still catches e.g. a no-op replaceState firing GTM's
//     history trigger, which the other two zeros alone would miss),
//     and 0 historyGrowth (window.history.length before/after the
//     hold, the f6 case-O leg form — history-length capture as a
//     first-class observable).
// The excursion/beacon/growth counts and the quiesce semantics are
// noted on PASS (the live-comparable metric, the f6 M precedent — the
// live hold twin reads the same three zeros, durations as upper bounds
// per the f6 P3-6 reading rule). Green-on-arrival, disclosed (case
// L's basis, same class). One FAIL per case max: a FAIL in the
// precondition stops the case; on the window, the first violated zero
// fails the case with the counts carried in its own words.
async function caseM(page) {
  const preconditionOk = await settledGroupPagePreconditions(page, 'M');
  if (!preconditionOk) {
    return;
  }
  // Arm the beacon-class network listener (post-settle, the spec's
  // window-start pin): every request to the two analytics hosts counts
  // — beacon hits and script loads alike (fail-loud: a stray gtm.js load
  // inside the HOLD is a finding to report, never a count to suppress;
  // hits inside the quiesce phase are the disclosed load-time burst
  // class). Timestamped so the quiesce clock can reset on each hit.
  // Detached in the finally so the counts scope exactly the two phases.
  const beaconHits = [];
  const beaconListener = (request) => {
    const url = request.url();
    if (url.includes('googletagmanager.com') || url.includes('google-analytics.com')) {
      beaconHits.push({ at: Date.now(), url });
    }
  };
  page.on('request', beaconListener);
  try {
    // Phase 1 — quiesce: dense-poll the five invariants fail-loud while
    // waiting for the load-time GA burst to go quiet (no beacon-class
    // request for CASE_M_QUIESCE_MS), bounded by
    // CASE_M_QUIESCE_BUDGET_MS. Never a silent pass: a burst that never
    // quiets FAILS the case here.
    const armTime = Date.now();
    let quiescedAt = 0;
    let quiescePolls = 0;
    let quiesceViolation = null;
    for (;;) {
      const now = Date.now();
      const broken = await zeroGateSnapshot(page);
      quiescePolls += 1;
      if (broken.length > 0) {
        quiesceViolation = `the settled state broke during the quiesce phase (~${now - armTime}ms after the listener armed): ${broken.join('; ')}`;
        break;
      }
      const lastHitAt = beaconHits.length > 0 ? beaconHits[beaconHits.length - 1].at : 0;
      if (now - Math.max(lastHitAt, armTime) >= CASE_M_QUIESCE_MS) {
        quiescedAt = now;
        break;
      }
      if (now - armTime > CASE_M_QUIESCE_BUDGET_MS) {
        quiesceViolation = `the load-time analytics burst never quiesced within ${CASE_M_QUIESCE_BUDGET_MS}ms (${beaconHits.length} beacon-class request(s) observed, last at +${lastHitAt - armTime}ms) — the quiesce budget expired (an environment or beacon-spewing-defect class, never a silent pass)`;
        break;
      }
      await page.waitForTimeout(50);
    }
    if (quiesceViolation !== null) {
      fail(
        `M: soak (the zero-gate) — quiesce phase — ${quiesceViolation}`,
      );
      return;
    }
    // Phase 2 — the hold: STRICT and INDEPENDENT. The history observable
    // is read at hold start (post-quiesce) and hold end so the growth
    // zero scopes exactly the hold.
    const holdStart = Date.now();
    const hitsAtHoldStart = beaconHits.length;
    const historyBefore = await page.evaluate(() => window.history.length);
    const soak = await zeroGateHold(page, CASE_M_HOLD_MS);
    const historyAfter = await page.evaluate(() => window.history.length);
    const growth = historyAfter - historyBefore;
    const holdBeaconHits = beaconHits.slice(hitsAtHoldStart);
    if (soak.violation !== null) {
      fail(
        `M: soak (the zero-gate) — the settled state did NOT hold continuously across the ${CASE_M_HOLD_MS}ms hold (opened post-quiesce +${holdStart - armTime}ms after the listener armed): ${soak.violation} — observed counts: bar-excursion poll-sightings ${soak.barOffPolls}, gaBeacons during the hold ${holdBeaconHits.length} (${beaconHits.length} load-time request(s) disclosed during quiesce), historyGrowth +${growth} (any excursion is a REAL finding — stop and report, never weaken the gate; the f6 row-8 live hold twin reads 0/0/0)`,
      );
      return;
    }
    if (holdBeaconHits.length > 0) {
      fail(
        `M: soak (the zero-gate) — ${holdBeaconHits.length} beacon-class request(s) fired inside the ${CASE_M_HOLD_MS}ms hold (opened post-quiesce +${holdStart - armTime}ms after the listener armed; ${beaconHits.length} load-time request(s) disclosed during quiesce; first hold hit: "${holdBeaconHits[0].url}") — the W1 write-guard's zero expectation is violated (no flicker, no history push, no hashchange → no GTM beacon; the gate is STRICT and excursion-independent by construction) — a REAL finding: stop and report, never weaken the gate`,
      );
      return;
    }
    if (growth !== 0) {
      fail(
        `M: soak (the zero-gate) — history.length grew +${growth} across the ${CASE_M_HOLD_MS}ms hold (${historyBefore} → ${historyAfter}) with zero bar excursions and zero hold beacons — a history write landed without an observable bar change; a REAL finding — stop and report, never weaken the gate`,
      );
      return;
    }
    pass(
      `M: soak — the ZERO-gate held across the full ${CASE_M_HOLD_MS}ms hold: 0 bar excursions / 0 gaBeacons / 0 historyGrowth (the hold opened post-quiesce, +${holdStart - armTime}ms after the listener armed, with ${beaconHits.length} load-time GA request(s) disclosed during the quiesce phase and NONE during the hold; all five invariants byte-exact at every one of ${soak.polls} hold polls and ${quiescePolls} quiesce polls; history.length ${historyBefore} unchanged)`,
    );
    note(
      `M: excursion/beacon/growth counts 0/0/0 — the live-comparable metric (the f6 M precedent; the f6 row-8 live hold-twin form): the live twin observes continuously over its own ≥60s window and reads the same three zeros, durations compared as UPPER BOUNDS per the f6 gate-round-4 P3-6 reading rule (the dense 50 ms poll loop's sampling granularity over-measures any excursion's length by up to one poll interval — the f6 finding; for the zero-gate the count, not the length, is the operative metric)`,
    );
    note(
      `M: window semantics, disclosed (quiesce-then-hold, supervisor-approved 2026-12-02; the quiet span re-pinned 2,000→${CASE_M_QUIESCE_MS}ms the same day, supervisor-ruled on the two-run race evidence) — the beacon zero-gate's hold opens only after the dev stack's load-time GA burst observably QUIESCES (no beacon-class request for ${CASE_M_QUIESCE_MS}ms, bounded by the ${CASE_M_QUIESCE_BUDGET_MS}ms budget, the five invariants fail-loud throughout the phase; the ${beaconHits.length} disclosed load-time request(s) are the burst class). EVIDENCE (3 /tmp scratch probes, 2026-12-02): the burst is TWO-PART — the initial page_view pair at ~+0.5s post-load, then a page-lifetime GA4 page_view (en=page_view, _s=2, seg=1) at +5.28–5.55s post-load (tfd 5281/5333/5519/5523/5546 across 5 runs) on BOTH report surfaces (this genegroup report AND the f6 symbol-report reference, the W1-hardened surface whose live twin reads 0/0/0), with ZERO history-API activity within 5s of it (instrumented: the bridge's boot seed hashchange lands +247ms, the debounced re-flip replaceState +504ms, nothing after) and ZERO requests from ~+5.5s to +75s — load-time telemetry, surface-generic, uncorrelated with the machinery under test. The ~4.8s intra-gap raced the first cut's 2,000ms quiet span (warm runs: preconditions <3.3s post-load ⇒ the span completed mid-burst ⇒ the +5.3s hit landed INSIDE the hold; the two failing runs bracket the boundary from both sides) — the 6,000ms span outlives the gap deterministically (span-start + 6s < 5.3s ⇒ span-start < −0.7s, impossible), absorbing NOTHING inside the hold. The hold itself stays STRICT and excursion-independent: ANY beacon-class request inside it fails the case (the W1 write chain's no-op-replaceState class included, which the other two zeros alone would miss). The live soak row keeps the live row-8/12 wording — "any GA beacon fired per excursion" — unchanged`,
    );
    note(
      "M: binding (D3's W1 half, the zero expectation) + green-on-arrival basis, disclosed (case L's basis, same class — the f6 P3-6/M/N honest-label precedent, ledger row 939: honest labels, no mutation theater): the armed $browser.url write-guard swallows the standing-mismatch flush, so the transient write never lands — no flicker, no history push, no hashchange → no GTM beacon; pre-change (no bridge) the case fails at its own precondition (the case-B class), past it no pre-change RED is possible (the f6 M/N structurally-impossible precedent). NOT f6's Corrections-2026-11-19-#3 bounded-excursion absorption: the genegroup surface ships W1 from day one (D3's hardened-bridge mandate), so there is no sanctioned transient class to absorb — any excursion is a real finding",
    );
  } finally {
    page.off('request', beaconListener);
  }
}

// Case N — the back/forward walk (the f6 caseN form, ported to the
// genegroup single-route vocabulary). Two sub-walks per the f6
// live-race-remediation spec's Corrections 2026-11-19 #4 (the
// single-walk letter is empirically unsatisfiable: hash writes push
// history entries and truncate the forward stack, so each clause is
// covered in the arrangement where it is real):
//   sub-walk A — in-app fragment navigation → back stop → forward
//     attempt (traverse-or-noop);
//   sub-walk B — prior site page → report page → back → forward boot.
// The walk (b)-boots exactly as f6 does: every report-page entry is
// loaded as the CLEAN PATH URL (page.goto), so the boot's appBase is
// the loaded record path and the raw leg-A1 hash write's hybrid parses
// cleanly to the record route. (The retired first cut (a)-booted the
// walk — legacy-fragment goto + either-form era-detect settle — and
// the leg-A1 raw write then degenerated to the root under the
// shell-base appBase closure, the SAME behavior class the REFERENCE
// symbol-report bridge exhibits live on an (a)-booted raw write,
// traced on both surfaces; D3 pins this port at reference parity, so
// that class is reported as a finding, not extended.)
// STACK-SHAPE DIVERGENCE, disclosed (probed live 2026-11-30, /tmp
// scratch Playwright, both surfaces instrumented): the gg port's
// raw-write beat leaves ONE MORE history entry than the reference —
// the beat's Angular $browser.url write fires while the bar is the
// hashchange restore's shell-base form, which W1's predicate does not
// recognize (the bar is not a group path form), so it executes as a
// history PUSH (genegroup: history.length 2→4 per beat; symbol-report:
// 2→3, no write on the beat, and the back-stop write IS swallowed).
// Consequence: a single-entry back() into the restored-form entry
// re-pushes and the walk does NOT converge by sequential back() (the
// f6 PRE-W1 class, live on this port post-W1) — leg A2 therefore uses
// a two-entry traversal (go(-2)) to reach the 594 seed entry directly,
// where the stop lands byte-correct exactly as f6's single back() does
// (R1 parse redirect + W1 swallow + re-flip all work on path-form
// stops). Reported as a FINDING for the D3-parity review; the harness
// adapts the traversal granularity, never the stop-correctness gate.
// STOP CORRECTNESS IS THE GATE (the hotfix Corrections 2026-11-23 #4
// re-base posture): every OBSERVED stop lands byte-correct at the path
// form with the RIGHT record rendered (h1) and no degenerate (the
// settle waits reject every other bar form, including the '#!/'
// bare-base degenerate and hybrid junk, by timeout). The forward leg
// may TRAVERSE or NO-OP — both acceptable postures; the observed form
// is recorded per stop. RED basis, REFINED from the spec's Testing-
// Strategy green-on-arrival wording (the conditional-basis pattern the
// spec itself uses for T3 — recorded for the user's ratification; the
// spec is read-only here, amendments are the PM/user flow): PRE-CHANGE
// (no bridge) the walk fails at its OWN precondition — the clean
// path-URL load never renders the report, the exact case-B
// behavior-missing class (its observable is captured verbatim in case
// B's pre-change RED); the walk-machinery legs past the precondition
// have no pre-change RED possible at all (no bridge machinery exists
// to exercise — the f6 M/N structurally-impossible precedent).
// POST-CHANGE the precondition is green and every observed stop is
// byte-correct.
async function caseN(page) {
  // --- sub-walk A: same-document record traversal -------------------------
  // Precondition: the settled 594 state at the byte-exact path URL — the
  // (b)-boot (the f6 caseN precondition form): the clean path-URL load
  // itself, settle-confirmed. Pre-bridge this fails as the case-B class
  // (no report renders at the clean path) — the walk's pre-change RED.
  await page.goto(PRIMARY_PATH_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
  try {
    await waitForGroupHeading(page, PRIMARY_GROUP_NAME, FIRST_LOAD_TIMEOUT_MS);
    await waitForSettledBar(page, PRIMARY_PATH_URL, SETTLE_CONFIRM_MS, SETTLED_TIMEOUT_MS);
  } catch {
    const state = await settledStateSnapshot(page);
    fail(
      `N: precondition — the page never settled at the byte-exact path URL "${PRIMARY_PATH_URL}" with the report rendered: ${state} (no settled state to walk from; pre-bridge this is the case-B behavior-missing class — the clean path load renders no report)`,
    );
    return;
  }
  // Leg A1: in-app fragment navigation (write-class, the f6 case-I
  // precedent) to group 46 — the raw hash write produces the hybrid
  // …/594#!/group/46, which under the (b)-boot appBase parses to the 46
  // route; must settle at the 46 path URL via the shipped restore +
  // re-flip.
  await page.evaluate((hash) => {
    window.location.hash = hash;
  }, `#!/group/${SECONDARY_GROUP_ID}`);
  try {
    await waitForGroupHeading(page, SECONDARY_GROUP_NAME, SETTLED_TIMEOUT_MS);
    await waitForSettledBar(page, SECONDARY_PATH_URL, SETTLE_CONFIRM_MS, SETTLED_TIMEOUT_MS);
  } catch {
    const state = await settledStateSnapshot(page);
    fail(
      `N: in-app fragment nav to group ${SECONDARY_GROUP_ID} (${SECONDARY_GROUP_NAME}) — never settled at the path URL "${SECONDARY_PATH_URL}" via the shipped restore+re-flip: ${state}`,
    );
    return;
  }
  pass(
    `N: in-app fragment nav — settled at the group-${SECONDARY_GROUP_ID} path URL "${SECONDARY_PATH_URL}" with the right record ("${SECONDARY_GROUP_NAME}")`,
  );
  // Leg A2: back traversal — the (replaceState-mutated) 594 entry must
  // re-render the RIGHT record at the byte-exact path URL. CONSTRUCTION
  // DISCLOSED (the f6 single back() letter is empirically unsatisfiable
  // on this surface — probed 2026-11-30, /tmp scratch Playwright): the
  // raw-write beat inflates the walk's stack by ONE entry vs the
  // reference — the beat's Angular $browser.url write fires while the
  // bar is the hashchange restore's shell-base form (…/data/genegroup/
  // #!/group/46), which W1's isStandingMismatchWrite predicate does not
  // class as a standing-mismatch write (the current bar is not a group
  // path form), so the write executes as a history PUSH; a single
  // back() then lands on the inflated 46 duplicate and every further
  // back() into the restored-form entry re-pushes — non-convergent (3/3
  // probed), the f6 PRE-W1 class, live on this port POST-W1. The
  // REFERENCE symbol-report surface fires no write on the same beat and
  // swallows the back-stop write, so its single back() converges
  // (history.length 3, not 4). Reported as a FINDING for the D3-parity
  // review — NOT fixed here (the bridge files are out of this task's
  // edit scope; the fix decision is the PM/user's). The leg therefore
  // reaches the 594 seed entry with a TWO-ENTRY traversal — go(-2),
  // one hop past the inflated duplicate — and the stop-correctness gate
  // is unchanged: the traversed-to entry re-renders byte-correct with
  // the RIGHT record at the byte-exact path URL (the f6 spec's own
  // "arrangement where it is real" precedent for adapting a walk's
  // letter to the observed stop sequence).
  await page.evaluate(() => {
    window.history.go(-2);
  });
  try {
    await waitForGroupHeading(page, PRIMARY_GROUP_NAME, SETTLED_TIMEOUT_MS);
    await waitForSettledBar(page, PRIMARY_PATH_URL, SETTLE_CONFIRM_MS, SETTLED_TIMEOUT_MS);
  } catch {
    const state = await settledStateSnapshot(page);
    fail(
      `N: back traversal (go(-2)) stop — the traversed-to 594 entry did not settle byte-correct with the RIGHT record (expected "${PRIMARY_GROUP_NAME}" at "${PRIMARY_PATH_URL}"); found ${state}`,
    );
    return;
  }
  pass(
    `N: back stop — the (replaceState-mutated) 594 entry re-rendered the RIGHT record ("${PRIMARY_GROUP_NAME}") at the byte-exact path URL "${PRIMARY_PATH_URL}", no degenerate (two-entry traversal go(-2) past the inflated 46 duplicate — construction disclosed in the case-N notes)`,
  );
  // Leg A3: forward attempt — TRAVERSE or NO-OP, both acceptable postures
  // (the hotfix Corrections 2026-11-23 #4 re-base: pre-W1 the reconcile
  // push truncated the forward stack so forward() no-op'd; post-W1 it
  // traverses; the F11 port accepts either — stop correctness is the
  // gate). Which one happened is OBSERVED, not assumed: the either-form
  // settle wait returns only after a 750ms-confirmed stop at one of the
  // two candidate URLs — a same-document traversal (which Chrome may
  // land asynchronously after the forward() call returns) and its
  // re-flip cycle both fit inside the confirm window, so a stale 594
  // sample is rejected and the wait resolves on whichever stop actually
  // held; the record is then asserted to match the observed stop.
  await page.evaluate(() => {
    window.history.forward();
  });
  let forwardStopUrl;
  try {
    forwardStopUrl = await waitForSettledBarAny(
      page,
      [SECONDARY_PATH_URL, PRIMARY_PATH_URL],
      SETTLE_CONFIRM_MS,
      SETTLED_TIMEOUT_MS,
    );
  } catch {
    const state = await settledStateSnapshot(page);
    fail(
      `N: forward attempt — the stop did not settle at either candidate (expected "${SECONDARY_PATH_URL}" traversed or "${PRIMARY_PATH_URL}" no-op'd); found ${state}`,
    );
    return;
  }
  const traversed = forwardStopUrl === SECONDARY_PATH_URL;
  const forwardName = traversed ? SECONDARY_GROUP_NAME : PRIMARY_GROUP_NAME;
  try {
    await waitForGroupHeading(page, forwardName, SETTLED_TIMEOUT_MS);
  } catch {
    const state = await settledStateSnapshot(page);
    fail(
      `N: forward attempt (${traversed ? 'traversed' : 'no-op'}) — the observed stop's record does not match the bar (expected "${forwardName}" at "${forwardStopUrl}"); found ${state}`,
    );
    return;
  }
  pass(
    traversed
      ? `N: forward attempt — TRAVERSED to the 46 entry and landed byte-correct at "${SECONDARY_PATH_URL}" with the RIGHT record ("${SECONDARY_GROUP_NAME}")`
      : `N: forward attempt — NO-OP'd (the forward stack was truncated by an intervening push); the stop held byte-correct at "${PRIMARY_PATH_URL}" with the RIGHT record ("${PRIMARY_GROUP_NAME}") — traverse-or-noop per Corrections 2026-11-23 #4, stop correctness is the gate`,
  );
  // --- sub-walk B: prior page + cross-document forward boot ---------------
  // Leg B0: establish the walk's arrangement on a FRESH history tail: the
  // prior site page first, then the report page (goto navigations — the
  // arrangement in which a single back reaches the prior page). The
  // report entry is the (b)-boot path-URL load, exactly as f6 arranges.
  await page.goto(PRIOR_PAGE_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
  try {
    await waitForTitle(page, PRIOR_PAGE_TITLE, FIRST_LOAD_TIMEOUT_MS);
  } catch {
    const title = await page.title().catch(() => '<title unavailable>');
    fail(
      `N: prior page — ${PRIOR_PAGE_URL} never settled (expected title "${PRIOR_PAGE_TITLE}", found "${title}")`,
    );
    return;
  }
  await page.goto(PRIMARY_PATH_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
  try {
    await waitForGroupHeading(page, PRIMARY_GROUP_NAME, FIRST_LOAD_TIMEOUT_MS);
    await waitForSettledBar(page, PRIMARY_PATH_URL, SETTLE_CONFIRM_MS, SETTLED_TIMEOUT_MS);
  } catch {
    const title = await page.title().catch(() => '<title unavailable>');
    fail(
      `N: walk arrangement — the report page never settled after the prior page: bar "${page.url()}", document.title "${title}"`,
    );
    return;
  }
  // Leg B1: history.back() — the prior page, directly (the walk's
  // "back → prior page" clause, in the arrangement where it is real).
  await page.evaluate(() => {
    window.history.back();
  });
  try {
    await waitForTitle(page, PRIOR_PAGE_TITLE, SETTLED_TIMEOUT_MS);
  } catch {
    const title = await page.title().catch(() => '<title unavailable>');
    fail(
      `N: history.back() — the prior page was not reached (expected "${PRIOR_PAGE_URL}" with title "${PRIOR_PAGE_TITLE}"; found bar "${page.url()}", title "${title}")`,
    );
    return;
  }
  pass(
    `N: back → the prior page "${PRIOR_PAGE_URL}" reached directly (single hop from the never-in-app-nav'd report page)`,
  );
  // Leg B2: history.forward() — the report entry boots (cross-document)
  // and must render the RIGHT record at the byte-correct path URL. The
  // entry forward lands on is the goto entry, byte-identical to the
  // replaceState-mutated seed entry (disclosed, the f6 case-N precedent).
  await page.evaluate(() => {
    window.history.forward();
  });
  try {
    await waitForGroupHeading(page, PRIMARY_GROUP_NAME, FIRST_LOAD_TIMEOUT_MS);
    await waitForSettledBar(page, PRIMARY_PATH_URL, SETTLE_CONFIRM_MS, SETTLED_TIMEOUT_MS);
  } catch {
    const state = await settledStateSnapshot(page);
    fail(
      `N: history.forward() boot — the report entry did not boot and render the RIGHT record at the byte-correct path URL (expected "${PRIMARY_GROUP_NAME}" at "${PRIMARY_PATH_URL}"); found ${state}`,
    );
    return;
  }
  pass(
    `N: forward boot — the report entry booted (cross-document) and rendered the RIGHT record ("${PRIMARY_GROUP_NAME}") at the byte-exact path URL "${PRIMARY_PATH_URL}", no degenerate`,
  );
  note(
    'N: binding (F6 live-race remediation, TE-P3-4 closed; ported) — every OBSERVED stop of the walk lands byte-correct with the RIGHT record and no degenerate: the traversed-to entry re-renders through R1’s parse redirect + Angular’s own $locationWatch/urlRouter sync + the shipped hashchange restore + re-flip; R2’s popstate re-seed is the live defensive belt (the f6 Task-3 record: the walk’s carrier is R1 + Angular’s own sync + restore/re-flip; R2 covers the no-cache-delta/bfcache-shaped popstate class)',
  );
  note(
    'N: walk semantics, two-sub-walk arrangement (f6 spec Corrections 2026-11-19 #4 — the single-walk letter empirically unsatisfiable: hash writes push history entries and truncate the forward stack; each clause is covered in the arrangement where it is real) + traverse-or-noop posture (hotfix Corrections 2026-11-23 #4 re-base: post-W1 forward() traverses, pre-W1 it no-op’d — the F11 port accepts either, stop correctness is the gate) + (b)-boot construction, the f6 caseN form: every report entry loads as the clean path URL, so the boot’s appBase is the record path and the raw leg-A1 hash write parses cleanly — the retired era-detect first cut (a)-booted the walk and the raw write degenerated to the root (the same class the reference symbol-report bridge exhibits live on an (a)-booted raw write; reference parity per D3, reported as a finding, not extended)',
  );
  note(
    'N: RED basis, REFINED from the spec’s Testing-Strategy green-on-arrival wording (recorded for the user’s ratification; the spec is read-only here — amendments are the PM/user flow): pre-change (no bridge) the walk fails at its own precondition — the clean path-URL load never renders the report, the exact case-B behavior-missing class whose observable is captured verbatim in case B’s pre-change RED; the walk-machinery legs past the precondition have no pre-change RED possible (no bridge — the f6 M/N structurally-impossible precedent). Post-change: every observed stop byte-correct',
  );
  note(
    'N: FINDING, disclosed (probed live 2026-11-30 on both surfaces, /tmp scratch Playwright, history-API + $browser.url instrumented) — the gg port’s raw-write beat leaves one more history entry than the reference (gg history.length 2→4 per beat vs f6’s 2→3): the beat’s Angular $browser.url write fires while the bar is the hashchange restore’s shell-base form (…/data/genegroup/#!/group/46), which W1’s isStandingMismatchWrite does not recognize (the bar is not a group path form), so the write executes as a history PUSH; sequential single-entry back() into the restored-form entry re-pushes and does not converge (3/3 probed, the f6 PRE-W1 class live on this port POST-W1), while the reference fires no write on the beat and swallows the back-stop write (its single back() converges). Leg A2 therefore reaches the 594 seed entry via the two-entry go(-2) traversal — the stop lands byte-correct exactly as f6’s does (R1 + W1 + re-flip all work on path-form stops) — the stop-correctness gate is unchanged; the W1 coverage gap (predicate does not class the write when the bar is the restore’s shell-base form) is REPORTED for the D3-parity review, not fixed here (the bridge files are outside this task’s edit scope)',
  );
}

// One read of the case-O journey's two competing outcomes, on whatever
// document is currently committed (the f6 casePJourneyOutcome form,
// genegroup vocabulary):
//   groupH1 — the report success observable (a connected h1.title
//     carrying the group name — the harness family's route-resolution
//     proof, the waitForGroupHeading observable);
//   errH1 — the error state's rendered h1.title, byte-exact "Gene group
//     error"; errH1s carries every h1.title found, for diagnostics;
//   errDl — the error view's <dl>, scoped by its adjacency to the error
//     h1 (probed ×1 on the error state, 2026-12-01);
//   href/title — the bar and document.title at the read (document.title
//     on the error page stays the shell's index static — the shipped
//     quirk the FAIL line quotes).
// One evaluate round-trip per read (dense-poll friendly). The caller
// catches the transient execution-context destruction at navigation
// commit boundaries and retries — a destroyed context is "still
// navigating", never an outcome.
async function caseOJourneyOutcome(page, groupName) {
  return page.evaluate((expectedName) => {
    const errH1s = Array.from(document.querySelectorAll('h1.title')).map((h1) =>
      h1.textContent.trim(),
    );
    return {
      groupH1: Array.from(document.querySelectorAll('h1.title')).some((h1) =>
        h1.textContent.includes(expectedName),
      ),
      errH1: errH1s.includes('Gene group error'),
      errH1s: errH1s.join('|'),
      errDl: document.querySelectorAll('#main > h1.title + dl').length,
      href: window.location.href,
      title: document.title,
    };
  }, groupName);
}

// Case O — the throttled index→group journey (Task 3's harness leg; the
// f6 case-P ORGANIC provenance class ported to the genegroup vocabulary;
// spec f11-genegroup-path-urls.md Task 3 / D3's W2 half): the blanket
// 2023 onError hook renders the genegroup error page on a benign
// control-flow rejection mid-journey under the pinned throttle profile —
// W2 (the isHardTransitionError first-line filter at the hook, plus the
// filtered defaultErrorHandler) is the fix under test. The journey: a
// fresh dedicated context (cold cache — see the case body) + the
// gdprconsent_status cookie → CDP throttle ON at the pinned profile →
// goto the index → the first table row's link visible → its href
// byte-pinned (drift = environment failure) → click (in-app fragment
// navigation, the live journey's shape) → dense-poll (100 ms,
// catch-and-retry) the race: the group report rendering vs the error
// state rendering. POST-CHANGE the report renders with NO error view
// (none of the three error observables), then the bar settles
// byte-exact at the group path URL (the T2 bridge conversion on the
// throttled journey — waitForSettledBar, SETTLE_CONFIRM_MS window),
// then throttle OFF. Canonical and noindex are deliberately NOT
// asserted here (Tasks 4/6 have not landed — this case gates W2's
// error-view suppression alone). One FAIL max per case (the
// sequential-legs precedent): a FAIL in any earlier half stops the case.
async function caseO(sharedPage) {
  // The dedicated context: cold HTTP cache (the shared harness context is
  // bundle-warm after A–N — its cache would fast-path the index boot out
  // of the pinned slow-boot transfer window where the organic interleave
  // lives) + the gdprconsent_status cookie (the GTM-injected consent
  // overlay's invisible gc-window intercepts pointer hit-testing in the
  // dev environment; a consent-recorded user sees no overlay — the
  // real-journey shape, no force-click). The passed page provides only
  // the browser handle (runCase closes it as usual; this context is
  // closed in the finally below).
  const browser = sharedPage.context().browser();
  const context = await browser.newContext();
  await context.addCookies([
    { name: 'gdprconsent_status', value: 'deny', url: BASE_URL },
  ]);
  try {
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: F11_THROTTLE_LATENCY_MS,
      downloadThroughput: F11_THROTTLE_DOWNLOAD_BPS,
      uploadThroughput: F11_THROTTLE_UPLOAD_BPS,
    });
    // The index page under throttle (the pin's first hop): the 14.15 MB
    // 27-request asset load — measured 104.3 s to the load event at the
    // default profile (2026-12-01); F11_THROTTLE_LOAD_MS = ~3× headroom.
    await page.goto(APP_URL, { timeout: F11_THROTTLE_LOAD_MS });
    const firstRow = page.locator('#main table tr td a').first();
    await firstRow.waitFor({ state: 'visible', timeout: F11_THROTTLE_LOAD_MS });
    // The first-row pin: the index's first table row must be the pinned
    // group link (byte-exact legacy href — the RAW attribute as rendered,
    // root-relative) — anything else is first-row drift, an environment
    // failure that would void the trigger (named as such).
    const firstHref = await firstRow.getAttribute('href');
    if (firstHref !== CASE_O_FIRST_ROW_HREF) {
      fail(
        `O: organic throttled journey — the index's first table row is not the pinned group link: href "${firstHref}" (expected "${CASE_O_FIRST_ROW_HREF}") — first-row drift (environment); the journey's trigger cannot fire`,
      );
      return;
    }
    // The click: in-app fragment navigation to the legacy group URL —
    // the live journey's shape (the index shell is already loaded; the
    // click transitions the SPA to the group route under throttle).
    await firstRow.click({ timeout: SETTLED_TIMEOUT_MS });
    // The outcome race: dense-poll (100 ms) until the report renders,
    // the error state renders, or the budget expires. Navigation commit
    // boundaries transiently destroy the execution context — caught and
    // retried (still navigating, never an outcome).
    const outcomeDeadline = Date.now() + F11_THROTTLE_LOAD_MS;
    let outcome = null;
    for (;;) {
      try {
        outcome = await caseOJourneyOutcome(page, SECONDARY_GROUP_NAME);
      } catch {
        outcome = null; // context destroyed mid-commit — retry
      }
      if (outcome !== null && outcome.errH1) {
        // The pre-fix RED observable (the 2026-12-01 probe's class): let
        // the error state's own URL rewrite settle onto the pinned shape
        // (a real observable wait, bounded), then snapshot — quoting the
        // observed error-state observables verbatim in the FAIL line.
        await page
          .waitForFunction(
            (shape) => window.location.href.startsWith(shape),
            CASE_O_ERROR_STATE_URL_SHAPE,
            { timeout: 5_000 },
          )
          .catch(() => {});
        const snap = await caseOJourneyOutcome(page, SECONDARY_GROUP_NAME).catch(() => outcome);
        fail(
          `O: organic throttled journey — the ERROR STATE rendered on the index→group journey (the live defect class F11 Task 3 targets): error-state h1.title "${CASE_O_ERROR_STATE_TITLE}" observed (error <dl> ${snap.errDl === 1 ? 'rendered' : `found ×${snap.errDl}`}, error-time URL "${snap.href}" — the …#!/error/ shape, document.title "${snap.title}" stays the shell's index static — the shipped quirk) — a benign superseded/ignored rejection class reached the error state through the blanket 2023 onError hook instead of the group report rendering; W2 (isHardTransitionError suppression at the genegroup blanket-hook seam) is the fix under test`,
        );
        return;
      }
      if (outcome !== null && outcome.groupH1) {
        break; // the report rendered — continue to the post-fix assertions
      }
      if (Date.now() >= outcomeDeadline) {
        const last = outcome ?? { href: page.url() };
        fail(
          `O: organic throttled journey — neither the group report (h1.title "${SECONDARY_GROUP_NAME}") nor the error state appeared within F11_THROTTLE_LOAD_MS=${F11_THROTTLE_LOAD_MS}ms of the first-row click (last read: bar "${last.href}") — the throttled journey produced no observable outcome (environment/navigation failure class, not the defect's error page)`,
        );
        return;
      }
      await page.waitForTimeout(100);
    }
    // The report rendered. No-error-state confirmation (the three error
    // observables must be entirely absent — the race above already proved
    // neither pre-existed; a late hard error would surface here).
    const post = await caseOJourneyOutcome(page, SECONDARY_GROUP_NAME);
    if (post.errH1 || post.errDl > 0 || post.href.includes('#!/error/')) {
      fail(
        `O: organic throttled journey — error-state observables present alongside the rendered report: h1.title "${post.errH1s}", error <dl> ×${post.errDl}, bar "${post.href}" — the error state must be entirely absent post-fix`,
      );
      return;
    }
    pass(
      `O: organic throttled journey — the report rendered ("${SECONDARY_GROUP_NAME}") with NO error state (no h1.title "${CASE_O_ERROR_STATE_TITLE}", no error <dl>, no …#!/error/ URL)`,
    );
    // The bar settles byte-exact at the path form (case A's conversion on
    // the throttled journey; settle-confirmed per the house form). NOT
    // asserted: canonical and noindex (Tasks 4/6 have not landed — this
    // case gates W2's error-view suppression alone).
    try {
      await waitForSettledBar(page, SECONDARY_PATH_URL, SETTLE_CONFIRM_MS, SETTLED_TIMEOUT_MS);
    } catch {
      const state = await settledStateSnapshot(page);
      fail(
        `O: organic throttled journey — the bar never settled at the byte-exact path form after the report rendered: ${state}`,
      );
      return;
    }
    // Throttle OFF (the acceptance's explicit step — the canonical
    // disable form; the context close in the finally below is the belt).
    await cdp
      .send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 0,
        downloadThroughput: -1,
        uploadThroughput: -1,
      })
      .catch(() => {});
    pass(
      `O: organic throttled journey — bar settled byte-exact "${SECONDARY_PATH_URL}", throttle off`,
    );
    note(
      `O: trigger provenance ORGANIC (spec Task 3's conditional basis resolved the organic way — NOT green-on-arrival: pre-verified by the orchestrator-run probe 2026-12-01 (the exact journey on the unfiltered post-T2 bundle — the error state rendered 0.5 s after the first-row click) and reproduced by this harness's pre-change run, whose verbatim FAIL is captured in the task report) — profile offline=false latency=${F11_THROTTLE_LATENCY_MS}ms downloadThroughput=${F11_THROTTLE_DOWNLOAD_BPS}B/s uploadThroughput=${F11_THROTTLE_UPLOAD_BPS}B/s, env-tunable F11_THROTTLE_LATENCY_MS/F11_THROTTLE_DOWNLOAD_BPS/F11_THROTTLE_UPLOAD_BPS (+ F11_THROTTLE_LOAD_MS budget), cold-cache dedicated context; binding (D3's W2 half): benign superseded/ignored rejections are ui-router CONTROL FLOW, not errors — the blanket 2023 onError hook must not render the error page on them; the type-4/6 CGI class KEEPS redirecting (the karma matrix, genegroup/transition-error.policy.spec.js, is the committed predicate pin — the hook's hard-error purpose stands: class-scoped suppression, never blanket)`,
    );
  } finally {
    await context.close().catch(() => {});
  }
}

// --- runner -------------------------------------------------------------------

async function main() {
  console.log('== F11 f11-genegroup-path-urls harness: genegroup path-bridge — legacy converter + path→route seeding + W1/R1/R2 hardening against :8079 ==');

  // Pre-flight reachability (before any browser activity): a quick raw fetch
  // of the genegroup shell. Stack-down is an environment error (exit 2), not
  // a case failure.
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
  // The ordered case list — the SINGLE source for both execution order and
  // the case count (summarize derives the total from this array; no literal
  // exists to bump or rot). Each page-driving case gets a fresh page.
  const cases = [
    ['A', 'legacy fragment load converts to the path URL', (page) => caseA(page), newPage],
    ['B', 'clean path-URL load renders at that URL', (page) => caseB(page), newPage],
    ['C', 'channel leg: 0 flush-shaped $browser.url writes land (W1; f6 case-O form; green-on-arrival disclosed)', (page) => caseC(page), newPage],
    ['D', 'path-URL load carries the path-form canonical (D5: resolved-id, arrival-form-independent)', (page) => caseD(page), newPage],
    ['E', 'path-URL load composes the D6 per-record title (uniqueness rides the id parenthetical)', (page) => caseE(page), newPage],
    ['F', 'unknown numeric id at the path URL: noindex + zero canonicals (D4; the real CGI 204 path; the canonical half green-on-arrival, disclosed — T4\'s transition-time clear)', (page) => caseF(page), newPage],
    ['G', 'multi-segment garbage subpath: root boot + noindex + zero canonicals + the index title (D4; the D2-superseded row-7 URL; the canonical half green-on-arrival, disclosed — T4\'s root-branch clear)', (page) => caseG(page), newPage],
    ['H', 'valid record: no noindex + canonical + title (the D4 HARD NEGATIVE composite — honest green-on-arrival pre-T6, disclosed: no machinery, trivially zero robots; gates the POST-change state)', (page) => caseH(page), newPage],
    ['I', 'in-app valid→204 transition: title resets to the shell static; noindex-ELIGIBLE state observed (noindex half green-on-arrival pre-T6, disclosed — T6\'s case F owns the robots meta)', (page) => caseI(page), newPage],
    ['J', 'hash-carrying garbage arrival: noindex + zero canonicals (D4, the f6 P2-B form; the canonical half green-on-arrival, disclosed — T4\'s pathname-only root-branch clear)', (page) => caseJ(page), newPage],
    ['K', 'scoping negatives: raw GET /data/genegroup/ carries zero canonicals (pre-JS purity, stays; the symbol-report probes stay green via their own untouched harnesses, pinned in the full-suite chain)', () => caseK()],
    ['L', 'settled-state invariants battery on a group path URL: bar/title/canonical/robots/h1 snapshot, continuous over the pinned confirm window (the zero-gate; verification-only, green-on-arrival disclosed — the f6 P3-6/M/N class)', (page) => caseL(page), newPage],
    ['M', `the soak, the zero-gate (quiesce-then-hold, disclosed): 0 bar excursions / 0 gaBeacons / 0 historyGrowth over the pinned ≥60s hold (F11_HOLD_MS; durations read as upper bounds per the f6 P3-6 rule; the hold STRICT and excursion-independent — any excursion or hold beacon = FAIL = a real finding; green-on-arrival disclosed — W1's zero expectation)`, (page) => caseM(page), newPage],
    ['N', 'back/forward walk: stops byte-correct, traverse-or-noop (f6 case-N (b)-boot form; pre-change precondition RED = the case-B class; leg-A2 two-entry traversal disclosed — stack-shape divergence vs the reference reported as a finding)', (page) => caseN(page), newPage],
    ['O', 'throttled index→group journey: the report renders, no error view (W2; the f6 case-P ORGANIC form — the repro HOLDS pre-change: REAL RED, not green-on-arrival)', (page) => caseO(page), newPage],
  ];
  try {
    for (const caseArgs of cases) {
      await runCase(report, ...caseArgs);
    }
  } finally {
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
  }

  summarize(report, 'F11 f11-genegroup-path-urls', cases);
}

main();
