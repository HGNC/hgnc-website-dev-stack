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
// Cases (F6 live-race remediation Task 2 — the post-settle re-entry
// battery; spec f6-live-race-remediation.md, site-maps repo; ledger 938):
//   L  the Task-1 battery of record VERBATIM (runbook §8.1/§8.4) as four
//      sequential trigger legs on ONE settled HGNC:5 path-URL page —
//      synthetic HashChangeEvent, synthetic PopStateEvent,
//      location.hash = '', location.hash = '#!/' — each followed by a
//      re-settle wait plus a stability window over the five settled-state
//      invariants (byte-exact bar, connected h1, D6 title, single
//      canonical, zero noindex). Pre-hardening RED (deterministic, the
//      pinned deviation at ≤18ms): legs a/b/d land the incident family
//      (bar → "#!/" bare-base, h1 detached, title reset); leg c the benign
//      twin. Post-hardening (R1 parse-seam guard + R2 traversal re-seed in
//      path-bridge.run.js) every leg must hold byte-identically.
//
// Cases (F6 live-race remediation Task 3 — the incident-shaped probes; spec
// f6-live-race-remediation.md, site-maps repo; ledger 938; case M's letter
// as AMENDED by that spec's Corrections 2026-11-19 #3 — requirement-level,
// pm-dictated: the original "zero URL change" wording is superseded):
//   M  the soak: load HGNC:5 at the path URL, settle, then a labeled
//      stability window of positiveIntEnvMs('F6_HOLD_MS', 65_000) polling
//      all five settled-state observables — deliberately spanning the
//      incident's ~36s self-destruction latency. Two families, per
//      Corrections #3: h1/title/canonical/noindex are STRICT-CONTINUOUS
//      (any deviation fails immediately — the incident family); the bar is
//      EXCURSION-BOUNDED — case L's family extended over the window: dense
//      polling, byte-exact at every poll, excursions absorbed iff
//      self-healing within the 2500ms budget, and the EXCURSION COUNT
//      recorded + printed (the live-comparable metric Task 5's ≥120s live
//      hold twin is compared against). Excursion beyond budget,
//      non-healing, or window-end non-byte-exact = FAIL. The bar-only
//      transient class is NOT product-fixed (Corrections #3 disposition).
//      [2026-11-24, gate round-1 P2-1 extension: superseded as of the hotfix —
//      W1 (Task 2) swallows the standing-mismatch write; case O is the
//      current proof.]
//      GREEN-ON-ARRIVAL post-Task-2 (labeled; spec Testing Strategy; ledger
//      row 939 — honest labels, no mutation theater).
//   N  the back/forward walk — TE-P3-4 closed (the first automated
//      exercise of R2). Two sub-walks, the acceptance's clauses pinned to
//      the EMPIRICALLY observed stop sequence (probed 2026-11-19, /tmp
//      scratch, against the Task-2-hardened bundle; wording-vs-reality
//      disclosed in the case comment and NOTE): (A) same-document record
//      traversal — settle HGNC:5, in-page location.hash =
//      '#!/hgnc_id/HGNC:11998' settles at the TP53 path URL via the
//      shipped restore+re-flip, then history.back() must re-render the
//      RIGHT record (A1BG) at the byte-exact HGNC:5 path URL with
//      title/canonical correct and no degenerate, and a forward() attempt
//      must leave that stop holding byte-correct (observed as a no-op: the
//      back stop's reconcile push truncated the forward stack — disclosed);
//      (B) prior-page + forward boot — load /about/guidelines/, goto the
//      HGNC:5 path URL, settle, history.back() must reach the prior page
//      (single hop — the boot-seed hash write pushes no entry on this
//      stack), history.forward() must cross-document-boot the report entry
//      and render the RIGHT record at the byte-correct path URL with
//      title/canonical correct and no degenerate. GREEN-ON-ARRIVAL
//      post-Task-2 (labeled; N's RED was structurally impossible pre-Task-2
//      — R2's machinery did not exist; ledger row 939).
//
// Cases (F6 post-redeploy live-defects hotfix Task 2 — case O, the
// deterministic RED; spec f6-post-redeploy-live-defects-hotfix.md,
// site-maps repo; runbook §10.3/§10.4 — the Task-1 trigger pin consumed
// verbatim; Track 1 / the W1 $browser.url write guard):
//   O  the standing-mismatch trigger battery on ONE settled HGNC:5
//      path-URL page (the case-L precondition set): leg a — the PRIMARY
//      trigger, `window.dispatchEvent(new HashChangeEvent('hashchange'))`
//      ALONE (reproduces 3/3 pre-fix, runbook §10.3); leg b — the
//      RECORDED SECONDARY, the +$apply composition (event +
//      $rootScope.$apply(); the mutator adds its own flush cycle
//      pre-fix). Observables per leg: excursions from the byte-exact
//      path form (dense-poll counted), `history.length` growth
//      (first-class observable), and the five invariants
//      strict-continuous. Pre-fix RED = the pinned excursion pair
//      (record-hybrid → restore-form) + +1 growth per cycle, heal
//      ~250–350 ms — with the secondary leg's two cycles (the mutator's
//      own) taking the battery outside the envelope. Post-fix
//      acceptance is the Corrections-2026-11-23-#2 ENVELOPE (spec
//      Corrections; pm-ratified — this note governs): per leg,
//      invariants strict-continuous throughout and EITHER zero
//      excursions + zero growth OR exactly one designed restore cycle
//      (a single self-healed excursion within the 2500 ms budget,
//      history growth exactly 1) — the hashless synthetic event wakes
//      TWO consumers: the standing-mismatch flush (W1's target —
//      swallowed) and the bridge restore/re-seed branch's raw
//      location.hash write (a DESIGNED, dev-only class: natural
//      hashchanges carry fragments, live 0/0/0 unaffected). The
//      channel-level zero is additionally pinned by the karma/unit tier
//      (predicate + swallow proof); the operative zero-gates are case
//      M and the live row-8 twin, NOT this case. The observed envelope
//      arm is recorded honestly per leg in the output.
//      M and the live row-8 twin, NOT this case. The observed envelope
//      arm is recorded honestly per leg in the output.
//      CHANNEL LEG (Corrections 2026-11-23 #3 — pm-ratified, this note
//      governs; the committed behavioral RED this case was re-based
//      onto): the flush's $browser.url write is BAR-INVISIBLE (it
//      re-writes the same hash the designed re-seed already wrote
//      in-dispatch), so no behavior-only assertion both reds pre-fix
//      and greens post-fix — the bar legs above are disclosed
//      GREEN-ON-ARRIVAL both sides (M/N precedent) and assert only the
//      envelope. The channel leg is a probe-side, passive-recording
//      $browser.url wrap installed POST-SETTLE via the injector
//      (pre-boot wrapping is impossible and not attempted — the bundle
//      publishes and bootstraps window.angular in one synchronous
//      task; §10.3's own W1 prototype was likewise armed post-settle).
//      It never swallows and never touches served bytes: it records
//      every SETTER call and delegates. LANDING detection (the
//      mechanically honest form of "the flush write lands"): the wrap
//      reads window.location.href immediately before and after the
//      delegation — the original setter's write branch mutates the
//      document URL SYNCHRONOUSLY inside the call (vendored
//      angular.js:6697/:6704/:6706/:6708), while a W1 swallow (the
//      guard installs BELOW this probe, at run-block time) leaves the
//      document URL untouched within the call, and the designed
//      re-seed's RAW location.hash write fires in the LATER
//      capture-phase listener of the same dispatch — after this call's
//      before/after sandwich has closed, so it cannot mask the read.
//      Pre-fix (no guard): every flush-shaped call lands its write —
//      deterministic 5/5 per the parked (C)-probe evidence (each call
//      mapped 1:1 to an excursion + history growth) → the leg FAILs,
//      named "flush write lands". Post-W1: the flush-shaped call may
//      still be RECORDED (an above-guard wrap sees the call transit)
//      but its write does NOT land → the leg PASSes, "swallowed". The
//      leg uses the §10.4 PRIMARY trigger (the event alone — the exact
//      composition the (C)-probe proved 5/5) and its output is labeled
//      CHANNEL, distinctly from the bar observables (channel ≠ bar,
//      Corrections 2026-11-23 #3 (c)).
//
// Cases (F6 post-redeploy live-defects hotfix Task 4 — case P, the
// throttled-network twin, the boundary RED; spec
// f6-post-redeploy-live-defects-hotfix.md, site-maps repo; runbook §10.2/
// §10.4 — the Task-1 pin consumed verbatim; Track 2 / W2 benign-rejection
// suppression):
//   P  the ORGANIC throttled search→report journey (provenance: ORGANIC,
//      3/3 per the §10.4 pin — the spec's synthetic-interleave fallback
//      disposition did NOT fire): CDP Network.emulateNetworkConditions ON
//      with the pinned Fast-3G-class profile (offline=false, latency=400,
//      downloadThroughput=50000, uploadThroughput=50000 — recorded and
//      env-tunable via F6_THROTTLE_* with these defaults) on a DEDICATED
//      fresh browser context (cold HTTP cache — the shared harness context
//      is bundle-warm after A–O, and the pinned slow-boot interleave lives
//      in the cold-boot transfer window; a consent gdprconsent_status
//      cookie is pre-set so the GTM-injected gdprconsent overlay — an
//      invisible gc-window that intercepts pointer hit-testing in the dev
//      environment — does not block the click; the consent-recorded user
//      is the real-journey shape) → load /tools/search/#!/?query=A1BG →
//      click the first div.search-result a (the gene link; href pinned
//      byte-exact /data/gene-symbol-report/#!/hgnc_id/HGNC:5; full-page
//      nav, direction (a) legacy-fragment boot) → dense-poll race between
//      the report success observable (connected h1.gene-symbol "A1BG")
//      and the error-state observables → on the report: NO error state
//      (Corrections 2026-11-23 #1: the rendered h1.title "Symbol report
//      error" + the error <dl> + the …#!/error/ URL shape — document.title
//      on the error page stays the shell's plural static, the h1 carries
//      the error text), bar settles byte-exact at the path form, single
//      canonical, no noindex; throttle OFF. Pre-fix RED (pinned): the
//      error state renders — h1.title "Symbol report error" + the error
//      <dl> + error-time URL shape …/data/gene-symbol-report/#!/error/ —
//      a benign superseded/ignored rejection class reaching the error
//      state through the blanket 2023 onError hook (§10.2's pathway of
//      record). Assertion-window guidance [Observed] consumed: the error
//      DOM is stable ~54–61 s before the cascade's renderer death — the
//      reads here complete within ~1 s of detection (the crash is the
//      defect's own spin, not a probe artifact; a post-FAIL page death is
//      the defect, never chased). Plus the ERROR-STATE BOOT-CLASS TWIN
//      leg (labeled GREEN-ON-ARRIVAL — the karma matrix was the committed
//      RED in Task 3): a malformed-ID fresh boot (#!/hgnc_id/HGNC%3A —
//      the spec's own example form; the app routes it through the symbol
//      branch to a CGI 400, the hard type-6/4 class — the ZZNOGENEZZ
//      CGI-500 vehicle of case I is the same class, probed equivalent)
//      must STILL render the error state post-W2 (unthrottled: the CGI
//      hard-error class is network-independent; the throttle dimension
//      is the organic leg's alone). RED vehicle of record (the sanctioned
//      Never-list form, restored + verified clean after — see the case
//      header comment at caseP): git worktree of server/ @ hgnc-dev +
//      one-off container `docker run --rm --entrypoint sh -e
//      CANONICAL_BASE_URL=http://localhost:8079 -v <worktree>:/var/www
//      <webserver-dev image> -c 'cd /var/www/hgnc && gulp build-dev'` →
//      dev/-build-output swap only (server/hgnc/dev is gitignored build
//      output; the working tree is never swapped).
//
// Usage:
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
// The case-O channel leg classifies recorded setter calls with the SAME
// pure predicate W1 installs at the choke point (Corrections 2026-11-23
// #3) — imported host-side, read-only from the server tree; nothing here
// is ever served to the browser.
// RED VEHICLE OF RECORD for case O's channel leg (gate round-1 P2-2
// completion, 2026-11-24): the committed RED ("flush write lands",
// Corrections 2026-11-23 #3) is not runnable from root commit 4b8377f alone
// — the top-level import below resolves against the server submodule tree,
// and 4b8377f records server @ 38d5dad (hgnc-dev), where
// isStandingMismatchWrite does not exist (module-load crash, not a per-case
// fail). Reproduction: root @ 4b8377f + server tree advanced to 70d1b71 (the
// W1 feat — export present) + the hgnc-dev-era SERVED bundle via the
// sanctioned worktree/dev/-output swap (case P's vehicle form) → node
// scripts/r5c/f6-path-urls.mjs → case O FAILs "flush write lands".
// Portability: the .js import relies on Node's module-syntax detection (no
// "type":"module" in server/hgnc/package.json) — Node >= 22.7.
import { isStandingMismatchWrite } from '../../server/hgnc/app/js/angularjs/symbol-report/path-bridge.policy.js';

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
// F6 live-race remediation (Task 2) constants: case L's per-leg stability
// hold. The Task-1 battery of record (runbook §8.1, 2026-11-19) observed
// every reproducing deviation at ≤18ms post-trigger (synchronous with the
// event — the ~36s live latency was the TRIGGER's, not the mechanism's),
// and the hardened re-flip re-settles the bar within one debounce cycle
// (URL_SETTLE_DEBOUNCE_MS = 250ms) plus a settle margin. A 2s hold of ALL
// five invariants after each leg's re-settle is therefore decisive for
// this battery; the ≥60s soak is case M's own scope (Task 3), not this
// case's. Labeled stability window (case-M soak precedent): a poll loop
// over real observables, not a fixed sleep.
// [Record-only amendment, 2026-11-19 — T2 attempt-2 differentiation; the
// paragraph above stays verbatim. Its "decisive" sizing proved incomplete
// in one respect: the hold window is decisive for the LEG-TRIGGERED
// deviations, but a settled page ALSO sporadically self-excurses (an
// app-side $http completion's $apply digest writing the standing hybrid
// through $browser.url — see CASE_L_RESETTLE_BUDGET_MS below), and the
// hold's original first-sighting semantics conflated that shipped
// ~260ms self-healing transient with the incident. The hold now carries
// the bounded re-settle grace; stall/oscillation still fail loudly.]
const CASE_L_HOLD_MS = 2_000;
// Case L's settle-confirmation window (waitForSettledBar): 3× the bridge's
// URL_SETTLE_DEBOUNCE_MS (250ms) — one full extra re-flip cycle plus
// margin. See waitForSettledBar's rationale note.
const CASE_L_SETTLE_CONFIRM_MS = 750;
// Case L's bounded re-settle budget for BAR-ONLY excursions inside the
// per-leg stability window (T2 attempt-2 differentiation, 2026-11-19 —
// the disclosed ~1/6 case-L flake; ledger row 941 ruling). Instrumented
// reproduction (scratch harnesses, not committed): a settled page
// SPORADICALLY performs one benign reconcile excursion with no battery
// trigger at all — an app-side $http/XHR completion's $apply digest
// flushes Angular's standing model-vs-bar mismatch ($locationWatch's
// evalAsync writes the model's hybrid absUrl through $browser.url's
// sameBase hash branch; stack-pinned: setBrowserUrlWithFallback ←
// $locationWatch ← $digest ← $apply ← $http completeRequest), the write's
// real hashchange hits the bridge's restore branch, and the bar sits at
// the hybrid form "…/#!/hgnc_id/HGNC:5" for one re-flip cycle before the
// existing re-flip returns it byte-exact — observed 254–263ms, 5/5
// instrumented excursions, on pages aged +24.6s…+30.2s. R1 keeps the
// model route-shaped through it, so h1/title/canonical/noindex HOLD
// (bar-only excursion — sampled at every poll). Differentiation at ≥10×
// bounds (60s/120s/150s instrumented holds incl. leg d): the bar
// returned byte-exact EVERY time; no stall, ever — verdict
// window-too-short (theory (a) of the ruling), the excursion being the
// shipped D3 cosmetic-transient + re-flip class (in-app fragment
// navigation precedent), NOT the incident. Sizing: 10× the bridge's
// URL_SETTLE_DEBOUNCE_MS and ~10× the observed excursion length. A bar
// that leaves the byte form and does NOT re-settle within this budget is
// a stall (the ledger-938 incident family) and FAILS LOUDLY below;
// cumulative excursion time beyond the budget (a flapping/oscillating
// bar) fails the same way. Never a silent pass.
const CASE_L_RESETTLE_BUDGET_MS = 2_500;
// F6 live-race remediation (Task 3) constant: case M's soak window — the
// deliberate >60s load-and-hold spanning the incident's ~36s latency
// (spec acceptance: ≥60s; 65s default). Env-tunable via F6_HOLD_MS with the
// core's positiveIntEnvMs discipline (canonical positive integers ≤600000,
// exit 2 on a bad value BEFORE any browser/network activity — the same
// pre-flight class as F6_FIRST_LOAD_MS/F6_SETTLED_MS above). The Verify run
// uses the default window; quick iteration may override.
const CASE_M_HOLD_MS = positiveIntEnvMs('F6_HOLD_MS', 65_000);
// Generous budgets; every wait is on a real observable (h1.gene-symbol
// render for the report, window.location.href for the converter's
// replaceState) — never a fixed sleep. Parsed at module scope via the
// core's positiveIntEnvMs so a bad value exits 2 BEFORE any activity.
const FIRST_LOAD_TIMEOUT_MS = positiveIntEnvMs('F6_FIRST_LOAD_MS', 30_000);
const SETTLED_TIMEOUT_MS = positiveIntEnvMs('F6_SETTLED_MS', 15_000);
// F6 live-race remediation (Task 3, case N) constants: the walk's second
// record — HGNC:11998 = TP53 (seeded DB) — with its byte-exact expected
// path URL and D6-composed title, derived exactly as EXPECTED_TITLE is for
// HGNC:5 (composition constant: <symbol> (HGNC:<n>) | HUGO Gene
// Nomenclature Committee). The walk's prior site page is
// UNRELATED_SITE_PATH_URL (case K already pins its raw 200); its title is
// the prior-page stop's observable.
const TP53_GENE_ID = 'HGNC:11998';
const TP53_GENE_SYMBOL = 'TP53';
const TP53_PATH_URL = `${REPORT_URL}hgnc_id/${TP53_GENE_ID}`;
const TP53_TITLE = `${TP53_GENE_SYMBOL} (${TP53_GENE_ID}) | HUGO Gene Nomenclature Committee`;
const PRIOR_PAGE_TITLE = 'HGNC Guidelines | HUGO Gene Nomenclature Committee';
// F6 post-redeploy live-defects hotfix (Task 2, case O) constant: the
// per-leg observation window. Every consumer of the trigger fires with
// the event itself (the bridge's capture-phase hashchange listeners run
// synchronously in-dispatch; the flush lands in the immediately
// following digest), and the only delayed machinery is the re-flip's
// URL_SETTLE_DEBOUNCE_MS (250ms) — the HEAL tail, pinned ~250–350 ms
// (runbook §10.3). One full re-settle budget (2500 ms — the same bound
// the envelope's "self-healed within the 2500 ms budget" clause cites)
// therefore covers trigger + cycle + margin decisively; the loop below
// polls densely (50 ms) throughout and extends only to resolve an
// in-flight excursion within its budget (never a silent pass).
const CASE_O_WATCH_MS = 2_500;
// F6 post-redeploy live-defects hotfix (Task 4, case P) constants: the
// §10.4-pinned CDP throttle profile (Fast-3G class per the pin) —
// offline=false, latency 400 ms, download/upload throughput 50000 B/s
// each — env-tunable via F6_THROTTLE_* (positiveIntEnvMs discipline,
// validated at module scope before any browser/network activity, exit 2
// on a bad value) so the determinism battery is not wall-clock-fragile.
// F6_THROTTLE_LOAD_MS is the throttled-load wait budget: at the default
// profile the dev bundles are 8.5 MB (search) and 9.7 MB (report) ≈ 176 s
// and 195 s of pure transfer — 300 s leaves boot + XHR + margin headroom
// under the 600 s cap. The two THROUGHPUT knobs are bytes-per-second, not
// milliseconds — the core's 600 000 default cap exists for wait budgets
// ("more than 10 min = a dead stack"); for them the same fail-loud
// discipline rides an explicit 125 000 000 B/s (= 1 Gbps) cap via the
// helper's per-call max parameter (quick battery iteration may raise the
// throughput; the DEFAULTS are the pin and the committed runs use them).
const CASE_P_THROTTLE_LATENCY_MS = positiveIntEnvMs('F6_THROTTLE_LATENCY_MS', 400);
const CASE_P_THROTTLE_DOWNLOAD_BPS = positiveIntEnvMs(
  'F6_THROTTLE_DOWNLOAD_BPS',
  50_000,
  125_000_000,
);
const CASE_P_THROTTLE_UPLOAD_BPS = positiveIntEnvMs(
  'F6_THROTTLE_UPLOAD_BPS',
  50_000,
  125_000_000,
);
const CASE_P_THROTTLE_LOAD_MS = positiveIntEnvMs('F6_THROTTLE_LOAD_MS', 300_000);
// The §10.4 trigger URL pair (the pinned first result's href is byte-
// pinned in the case body), the twin leg's malformed-ID fresh-boot URL
// (the spec's own example form), and the Corrections-#1 error-state
// observables: the rendered h1 title (the error view's h1.title carries
// "Symbol report error" — document.title stays the shell's plural static
// there) and the error-time URL shape (the `error` state's /error/:error
// route with its null param serializes to the bare `#!/error/` form —
// pinned shape-prefix, exact href recorded in output).
const CASE_P_SEARCH_URL = `${BASE_URL}/tools/search/#!/?query=${GENE_SYMBOL}`;
const CASE_P_TWIN_MALFORMED_ID_URL = `${REPORT_URL}#!/hgnc_id/HGNC%3A`;
const ERROR_STATE_TITLE = 'Symbol report error';
const ERROR_STATE_URL_SHAPE = `${REPORT_URL}#!/error/`;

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

// --- case-L helpers (F6 live-race remediation, Task 2; local to this
// harness for the same ownership reason as the noindex family above) ------

// One-shot snapshot of the five settled-state invariants (case L's
// observable family), for FAIL diagnostics: the byte-exact bar, the h1's
// presence/text, document.title, the canonical hrefs and the robots
// contents — the exact observables the Task-1 battery of record polled
// (runbook §8.1).
async function settledStateSnapshot(page) {
  const snapshot = await page.evaluate(() => ({
    href: window.location.href,
    title: document.title,
    h1: Array.from(document.querySelectorAll('h1.gene-symbol'))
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
// AND continuously so for confirmMs (case L's per-leg re-settle gate).
// Rationale (observed 2026-11-19, post-hardening leg d): the shipped
// re-flip machinery debounces at URL_SETTLE_DEBOUNCE_MS (250ms), so a
// trigger leg legitimately cycles through intermediate fragment/hybrid
// forms for ~1–2 debounce windows before the final replaceState lands; a
// single byte-exact sample can be a transient between cycles. "Settled"
// for a debounced converter means stopped moving, not momentarily equal
// — confirmMs is sized at 3× the debounce (one full extra cycle plus
// margin). Purely a wait on the real bar observable, never a fixed
// sleep; a flapping bar that never quiets simply times out (the named
// deviation).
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

// Poll the five settled-state invariants for holdMs (case L's per-leg
// stability window — a labeled poll loop over real observables, not a
// fixed sleep; case-M soak precedent). Returns null while every invariant
// holds, or a one-line violation diagnostic naming the broken invariant
// with the found state.
//
// Bounded re-settle grace for BAR-ONLY excursions (T2 attempt-2, dated
// 2026-11-19; see CASE_L_RESETTLE_BUDGET_MS for the differentiation
// evidence). The five invariants are sampled as TWO families, with
// different failure semantics:
//   - h1/title/canonical/noindex breaking is the incident family — it
//     FAILS IMMEDIATELY, no grace (the model lost its route: R1 is the
//     only thing standing between the write and the degenerate, and a
//     broken one of these four is exactly the ledger-938 observable).
//   - the bar leaving the byte-exact path form while the other four hold
//     is the shipped D3 transient (fragment-form flash + re-flip): the
//     grace polls densely until the bar is byte-exact AND stable across
//     consecutive polls (state-based confirmation, not a first-sample
//     pass), bounded by the re-settle budget. Over the budget = a stall
//     (the bar never re-settles) or, cumulatively, an oscillation — both
//     FAIL LOUDLY with the deviation named. An excursion still in flight
//     when holdMs elapses extends the poll ONLY to resolve it within its
//     budget (the case cannot pass on an unresolved excursion — never a
//     silent pass). A bar that never leaves the byte form behaves exactly
//     as before: quiet 250ms polls, null at the deadline.
async function holdSettledInvariants(page, holdMs, resettleBudgetMs) {
  const deadline = Date.now() + holdMs;
  const CLEAN_STREAK_POLLS = 3; // consecutive byte-exact samples that close an excursion
  let excursionStart = 0; // absolute ms timestamp; 0 = no excursion in flight
  let excursionDeadline = 0; // absolute ms; the in-flight excursion's budget expiry
  let excursionTotalMs = 0; // cumulative non-byte time this hold (oscillation cap)
  let cleanStreak = 0;
  for (;;) {
    const now = Date.now();
    const state = await page.evaluate(
      ([expectedBar, expectedTitle, expectedSymbol]) => {
        const h1Connected = Array.from(document.querySelectorAll('h1.gene-symbol')).some((h1) =>
          h1.textContent.includes(expectedSymbol),
        );
        const canonicals = document.querySelectorAll('link[rel="canonical"]');
        const canonicalOk = canonicals.length === 1 && canonicals[0].getAttribute('href') === expectedBar;
        const robots = document.querySelectorAll('meta[name="robots"]');
        let other = null;
        if (!h1Connected) {
          other = `h1.gene-symbol detached (no connected "${expectedSymbol}" heading)`;
        } else if (document.title !== expectedTitle) {
          other = `title changed: "${document.title}" (expected "${expectedTitle}")`;
        } else if (!canonicalOk) {
          other = `canonical invariant broken: ${canonicals.length} tag(s) (${Array.from(canonicals).map((c) => `"${c.getAttribute('href')}"`).join(', ') || 'none'})`;
        } else if (robots.length !== 0) {
          other = `noindex appeared: ${robots.length} meta[name="robots"] (${Array.from(robots).map((r) => `"${r.getAttribute('content')}"`).join(', ')})`;
        }
        return {
          bar: window.location.href !== expectedBar
            ? `bar left the byte-exact path form: "${window.location.href}"`
            : null,
          other,
        };
      },
      [ID_PATH_URL, EXPECTED_TITLE, GENE_SYMBOL],
    );
    if (state.other !== null) {
      // Incident family: the report itself degraded — no transient can
      // legitimize this. Immediate, loud, named.
      return state.other;
    }
    if (state.bar === null) {
      cleanStreak += 1;
      if (excursionStart !== 0 && cleanStreak >= CLEAN_STREAK_POLLS) {
        excursionTotalMs += now - excursionStart;
        excursionStart = 0;
        excursionDeadline = 0;
        if (excursionTotalMs > resettleBudgetMs) {
          return `cumulative bar-excursion time ${excursionTotalMs}ms exceeded the ${resettleBudgetMs}ms re-settle budget (the bar oscillates rather than settles — not the byte-identical hold the battery pins)`;
        }
      }
      if (excursionStart === 0 && now >= deadline) {
        // Hold complete: the bar is byte-exact, no excursion in flight —
        // every invariant held under this window's semantics.
        return null;
      }
      await page.waitForTimeout(excursionStart !== 0 ? 50 : 250);
      continue;
    }
    // Bar excursion in flight (bar-only: the other four hold).
    cleanStreak = 0;
    if (excursionStart === 0) {
      excursionStart = now;
      excursionDeadline = now + resettleBudgetMs;
    }
    if (now >= excursionDeadline) {
      return `bar left the byte-exact path form and did NOT re-settle within ${resettleBudgetMs}ms (stall — ledger 938 incident family): ${state.bar}`;
    }
    if (excursionTotalMs + (now - excursionStart) > resettleBudgetMs) {
      return `cumulative bar-excursion time exceeded the ${resettleBudgetMs}ms re-settle budget (the bar oscillates rather than settles — not the byte-identical hold the battery pins): ${state.bar}`;
    }
    await page.waitForTimeout(50);
  }
}

// Case M's soak window — holdSettledInvariants' exact two-family semantics
// extended over the ≥60s hold, with the EXCURSION COUNT recorded (spec
// f6-live-race-remediation.md Corrections 2026-11-19 #3 — requirement-level:
// the count is the live-comparable metric Task 5's ≥120s live hold twin is
// compared against, so it must be surfaced, not just enforced). A NEW local
// helper modeled on the case-L one rather than a modification of it: A–L
// are byte-untouched by hard pin (no sanctioned supersession this round),
// and holdSettledInvariants is case-L machinery — duplication here is the
// sanctioned safer choice. Semantics inherited verbatim: h1/title/canonical/
// noindex break = immediate FAIL (the incident family); bar-only excursions
// get the 2500ms self-heal budget with 3-poll clean-streak confirmation and
// the cumulative oscillation cap; an excursion in flight when holdMs
// elapses extends the poll only to resolve it within budget (never a silent
// pass). NEW: each healed excursion is counted (and its length tracked —
// max + cumulative — so the NOTE line can characterize the window). Returns
// {violation, excursionCount, excursionTotalMs, excursionMaxMs}; violation
// === null means the window held under these semantics.
async function soakSettledInvariants(page, holdMs, resettleBudgetMs) {
  const deadline = Date.now() + holdMs;
  const CLEAN_STREAK_POLLS = 3; // consecutive byte-exact samples that close an excursion
  let excursionStart = 0; // absolute ms timestamp; 0 = no excursion in flight
  let excursionDeadline = 0; // absolute ms; the in-flight excursion's budget expiry
  let excursionTotalMs = 0; // cumulative non-byte time this soak (oscillation cap)
  let excursionCount = 0; // HEALED excursions — the Corrections-#3 metric
  let excursionMaxMs = 0; // longest single healed excursion
  let cleanStreak = 0;
  const result = (violation = null) => ({
    violation,
    excursionCount,
    excursionTotalMs,
    excursionMaxMs,
  });
  for (;;) {
    const now = Date.now();
    const state = await page.evaluate(
      ([expectedBar, expectedTitle, expectedSymbol]) => {
        const h1Connected = Array.from(document.querySelectorAll('h1.gene-symbol')).some((h1) =>
          h1.textContent.includes(expectedSymbol),
        );
        const canonicals = document.querySelectorAll('link[rel="canonical"]');
        const canonicalOk = canonicals.length === 1 && canonicals[0].getAttribute('href') === expectedBar;
        const robots = document.querySelectorAll('meta[name="robots"]');
        let other = null;
        if (!h1Connected) {
          other = `h1.gene-symbol detached (no connected "${expectedSymbol}" heading)`;
        } else if (document.title !== expectedTitle) {
          other = `title changed: "${document.title}" (expected "${expectedTitle}")`;
        } else if (!canonicalOk) {
          other = `canonical invariant broken: ${canonicals.length} tag(s) (${Array.from(canonicals).map((c) => `"${c.getAttribute('href')}"`).join(', ') || 'none'})`;
        } else if (robots.length !== 0) {
          other = `noindex appeared: ${robots.length} meta[name="robots"] (${Array.from(robots).map((r) => `"${r.getAttribute('content')}"`).join(', ')})`;
        }
        return {
          bar: window.location.href !== expectedBar
            ? `bar left the byte-exact path form: "${window.location.href}"`
            : null,
          other,
        };
      },
      [ID_PATH_URL, EXPECTED_TITLE, GENE_SYMBOL],
    );
    if (state.other !== null) {
      // Incident family: strict-continuous — no transient legitimizes this.
      return result(state.other);
    }
    if (state.bar === null) {
      cleanStreak += 1;
      if (excursionStart !== 0 && cleanStreak >= CLEAN_STREAK_POLLS) {
        const healedMs = now - excursionStart;
        excursionTotalMs += healedMs;
        if (healedMs > excursionMaxMs) {
          excursionMaxMs = healedMs;
        }
        excursionCount += 1;
        excursionStart = 0;
        excursionDeadline = 0;
        if (excursionTotalMs > resettleBudgetMs) {
          return result(`cumulative bar-excursion time ${excursionTotalMs}ms exceeded the ${resettleBudgetMs}ms re-settle budget (the bar oscillates rather than settles — not excursion-bounded stability across the soak window)`);
        }
      }
      if (excursionStart === 0 && now >= deadline) {
        // Soak complete: the bar is byte-exact, no excursion in flight —
        // window-end IS byte-exact; every invariant held under the
        // Corrections-#3 semantics.
        return result();
      }
      await page.waitForTimeout(excursionStart !== 0 ? 50 : 250);
      continue;
    }
    // Bar excursion in flight (bar-only: the other four hold).
    cleanStreak = 0;
    if (excursionStart === 0) {
      excursionStart = now;
      excursionDeadline = now + resettleBudgetMs;
    }
    if (now >= excursionDeadline) {
      return result(`bar left the byte-exact path form and did NOT re-settle within ${resettleBudgetMs}ms (stall — ledger 938 incident family): ${state.bar}`);
    }
    if (excursionTotalMs + (now - excursionStart) > resettleBudgetMs) {
      return result(`cumulative bar-excursion time exceeded the ${resettleBudgetMs}ms re-settle budget (the bar oscillates rather than settles — not excursion-bounded stability across the soak window): ${state.bar}`);
    }
    await page.waitForTimeout(50);
  }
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
// is the observable).
// [SUPERSEDED 2026-12-02, F11 Task 8 — the fourth sanctioned
// existing-test supersession: spec f11-genegroup-path-urls.md
// Correction (3)'s T8 disposition, user-ratified 2026-11-30, landed
// 2026-12-02 (the F6-T3 byte-form-supersession precedent; recorded in
// the F11 spec's Testing Strategy supersession list). The shipped
// wording — "T1's Apache fallback is scoped to the report subtree
// ONLY: /data/genegroup/group/2 must stay 404 (no fallback outside
// the subtree — runbook §7 guardrail)" — is superseded by F11's
// Task-1 Apache genegroup subtree fallback (F11-D2): that URL now
// serves the SPA shell 200 at the raw tier, with client-side
// garbage-class noindex in the browser (the f11 harness case G pins
// the rendered state; the F6 runbook §4.1 row-7 dated annotation and
// the F11 runbook's superseding probe row carry the live twin).
// Assertion structure preserved (raw fetch, status check,
// one-FAIL-per-case-max, the positive twin stays 200); the scope
// intent now reads "no fallback outside the two report subtrees"
// (the F11-D2 wording: /data/gene-symbol-report/* and
// /data/genegroup/*). The unrelated-site-path leg and its intent are
// untouched, pinning the no-leak side of the union scope so neither a
// fallback outside the two report subtrees nor an accidental regress
// of an unrelated surface can land unnoticed. GREEN-ON-ARRIVAL pin,
// labeled (D2 landed at Task 1 and was one-off curl-probed there;
// F11-D2 landed at F11 Task 1 — the point is persistence in the
// automated gate, not a RED — F1/F3 no-artificial-RED precedent).]
// One FAIL per case max, F/G two-half precedent: a FAIL in the
// superseded (genegroup) half stops the case.
async function caseK() {
  const groupResponse = await fetch(GENEGROUP_URL);
  if (groupResponse.status !== 200) {
    fail(
      `K: superseded scope leg — GET ${GENEGROUP_URL} must stay 200 (F11's genegroup subtree fallback serves the shell; no fallback outside the two report subtrees), got HTTP ${groupResponse.status}`,
    );
    return;
  }
  await groupResponse.body?.cancel();
  pass(
    `K: superseded scope leg — /data/genegroup/group/2 serves the shell 200 (F11's genegroup fallback — the shipped 404 expectation superseded per F11 spec Correction (3), landed 2026-12-02)`,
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
    'K: binding (D2, TE-P3-3 — the genegroup leg superseded 2026-12-02 per F11 spec Correction (3), user-ratified 2026-11-30, landed at F11 Task 8 as the fourth sanctioned supersession) — the two report subtrees now each carry their fallback (F6\'s /data/gene-symbol-report/*, F11\'s /data/genegroup/* — no fallback outside the two report subtrees): this URL, F6\'s shipped scope negative, now serves the SPA shell 200 at the raw tier with client-side garbage-class noindex in the browser (the f11 harness case G pins the rendered state; the F6 runbook §4.1 row-7 dated annotation and the F11 runbook\'s superseding probe row carry the live twin), and the unrelated-path 200 persists in the automated gate (Task 1\'s one-off curl probes made repeatable; the genegroup leg was the Correction-3 disclosed expected-failure standing from F11 Task 1 until this flip restored the clean exit-0 battery)',
  );
}

// F6 live-race remediation (Task 2 — the deterministic RED; spec

// F6 live-race remediation (Task 2 — the deterministic RED; spec
// f6-live-race-remediation.md, site-maps repo; ledger row 938): the
// post-settle re-entry battery of record, consuming the Task-1 battery
// VERBATIM (runbook §8.1/§8.4 — the pin) as sequential trigger legs on
// ONE settled HGNC:5 path-URL page:
//   (a) synthetic HashChangeEvent dispatch, (b) synthetic PopStateEvent
//   dispatch, (c) location.hash = '', (d) location.hash = '#!/' — each
//   followed by a stability window asserting the five settled-state
//   invariants: byte-exact address bar, connected h1.gene-symbol,
//   unchanged D6 title, exactly-one byte-exact canonical, zero noindex.
// RED profile (pre-hardening bundle — probe-pinned 2026-11-19, ≤18ms
// post-trigger): the raw-replaceState flip leaves $browser's URL cache
// (lastBrowserUrl, angular.js:6630) holding the pre-flip fragment form —
// a standing cache/URL delta ANY post-settle hashchange/popstate observes
// (fireStateOrUrlChange, angular.js:6765) — so the observer-class legs
// (a, b) push the path-form URL into $location.$$parse, whose non-html5
// branch maps the hashless remainder to '' (angular.js:14702–14723 — the
// $$url='' poison), and the write-class leg (d) parses the bare '#!/'
// fragment to the root route; all three land the incident family: bar →
// the '#!/' bare-base degenerate, h1 detaches, title resets to the
// plural root, canonical cleared. Leg (c) is the pinned benign twin (no
// fragment to clear ⇒ no event fires; byte-exact hold pre- and
// post-hardening alike). Post-hardening (R1 parse-seam guard + R2
// traversal re-seed, path-bridge.run.js), every leg a–d must hold the
// settled state byte-identically (runbook §8.4). One FAIL per case max,
// F/G/I two-half precedent: a FAIL in any earlier leg stops the case.
async function caseL(page) {
  // Precondition: the settled state under test — h1 connected, bar at the
  // byte-exact path form, D6 title, single canonical, zero noindex (a FAIL
  // here is its own precondition failure, case-I precedent: the battery's
  // "settled page" premise presupposes it).
  await page.goto(ID_PATH_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
  try {
    await waitForGeneSymbolHeading(page, GENE_SYMBOL, FIRST_LOAD_TIMEOUT_MS);
    await waitForAddressBar(page, ID_PATH_URL, SETTLED_TIMEOUT_MS);
    await waitForTitle(page, EXPECTED_TITLE, SETTLED_TIMEOUT_MS);
  } catch {
    const title = await page.title().catch(() => '<title unavailable>');
    fail(
      `L: precondition — the page never settled at the byte-exact path URL: bar "${page.url()}", document.title "${title}" (no settled state to run the battery against)`,
    );
    return;
  }
  const canonicalOk = await assertSingleCanonical(
    report,
    page,
    'L',
    `precondition — settled record carries the path-form canonical`,
    ID_PATH_URL,
    SETTLED_TIMEOUT_MS,
  );
  if (!canonicalOk) {
    return;
  }
  const noNoindexOk = await assertZeroNoindex(
    report,
    page,
    'L',
    `precondition — settled record carries no noindex`,
    SETTLED_TIMEOUT_MS,
  );
  if (!noNoindexOk) {
    return;
  }
  // The battery of record, verbatim (runbook §8.1): one trigger per leg.
  const legs = [
    ['a', 'synthetic HashChangeEvent dispatch', () => {
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }],
    ['b', 'synthetic PopStateEvent dispatch', () => {
      window.dispatchEvent(new PopStateEvent('popstate'));
    }],
    ['c', "location.hash = ''", () => {
      window.location.hash = '';
    }],
    ['d', "location.hash = '#!/'", () => {
      window.location.hash = '#!/';
    }],
  ];
  for (const [legId, legDescription, trigger] of legs) {
    await page.evaluate(trigger);
    // Re-settle wait — real observable, with settle-confirmation: the
    // bar either returns to the byte-exact path form AND STAYS there
    // through the debounce-margin confirmation window (the hardening's
    // benign reconcile + re-flip cycle, landed), or never quiets
    // (timeout = the pinned deviation — a bar still moving is a bar not
    // at the byte form).
    try {
      await waitForSettledBar(page, ID_PATH_URL, CASE_L_SETTLE_CONFIRM_MS, SETTLED_TIMEOUT_MS);
    } catch {
      const state = await settledStateSnapshot(page);
      fail(
        `L: leg ${legId} (${legDescription}) — post-settle re-entry deviation (ledger 938 family, runbook §8.1): the address bar never returned to the byte-exact path form — ${state} (Task-1 pinned reproducing legs: a/b/d — bar → the "#!/" bare-base degenerate, h1 detaches, title resets to the plural root; leg c the benign twin)`,
      );
      return;
    }
    // Stability window (labeled; CASE_L_HOLD_MS rationale above): poll
    // all five invariants for the hold duration after re-settle, with
    // the bounded re-settle grace for bar-only excursions (dated
    // 2026-11-19 — holdSettledInvariants' rationale note): the shipped
    // D3 transient re-settles within the budget; a stall or oscillation
    // fails loudly.
    const violation = await holdSettledInvariants(
      page,
      CASE_L_HOLD_MS,
      CASE_L_RESETTLE_BUDGET_MS,
    );
    if (violation !== null) {
      fail(
        `L: leg ${legId} (${legDescription}) — settled state did not hold across the ${CASE_L_HOLD_MS}ms stability window: ${violation}`,
      );
      return;
    }
    pass(
      `L: leg ${legId} (${legDescription}) — settled state held: bar byte-exact "${ID_PATH_URL}", h1 connected, title/canonical unchanged, no noindex`,
    );
  }
  note(
    'L: binding (F6 live-race remediation, R1/R2) — a settled path-URL report page must survive the pinned post-settle trigger battery byte-identically: the guard-gap race (T2 residual + TE-P3-4) is closed by construction, for any late event, however triggered (the live ~36s trigger was trigger-agnostic entry into this class)',
  );
}

// F6 live-race remediation (Task 3 — case M, the soak; spec
// f6-live-race-remediation.md, site-maps repo; ledger 938; letter as
// AMENDED by that spec's Corrections 2026-11-19 #3 — requirement-level,
// pm-dictated after Task 2 attempt-2's investigation, user-ratified same
// day: the original "zero URL change" wording predates the disclosed
// bar-only transient class and is unsatisfiable-or-flaky under it; this
// case implements the amendment, not the original letter). Load HGNC:5 at
// the path URL, settle, then hold a labeled stability window of
// CASE_M_HOLD_MS (= positiveIntEnvMs('F6_HOLD_MS', 65_000) — ≥60s per the
// acceptance, deliberately spanning the incident's ~36s self-destruction
// latency; a poll-the-invariants window, never a fixed sleep) polling all
// five settled-state observables densely. Two families: h1/title/canonical/
// noindex STRICT-CONTINUOUS — any deviation fails immediately; the bar
// EXCURSION-BOUNDED — byte-exact at every poll, excursions absorbed iff
// self-healing within CASE_L_RESETTLE_BUDGET_MS, with the excursion count
// recorded and printed on PASS (the live-comparable metric for Task 5's
// ≥120s live hold twin, which also watches GA beacons — disposition rule:
// live-confirmed flicker or beacon-per-excursion → follow-up micro-spec
// before F8 admission). The transient is NOT product-fixed (Corrections #3
// disposition — outside the ratified pins). GREEN-ON-ARRIVAL post-Task-2,
// labeled (spec Testing Strategy; ledger row 939: honest labels, no
// mutation theater). One FAIL per case max, case-L precedent: a FAIL in
// the precondition stops the case.
async function caseM(page) {
  // Precondition: the settled state under test — the full case-L family,
  // with the bar settle-CONFIRMED (waitForSettledBar) so the soak starts
  // from a quiet bar, not a transient between cycles.
  await page.goto(ID_PATH_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
  try {
    await waitForGeneSymbolHeading(page, GENE_SYMBOL, FIRST_LOAD_TIMEOUT_MS);
    await waitForSettledBar(page, ID_PATH_URL, CASE_L_SETTLE_CONFIRM_MS, SETTLED_TIMEOUT_MS);
    await waitForTitle(page, EXPECTED_TITLE, SETTLED_TIMEOUT_MS);
  } catch {
    const title = await page.title().catch(() => '<title unavailable>');
    fail(
      `M: precondition — the page never settled at the byte-exact path URL: bar "${page.url()}", document.title "${title}" (no settled state to soak)`,
    );
    return;
  }
  const canonicalOk = await assertSingleCanonical(
    report,
    page,
    'M',
    `precondition — settled record carries the path-form canonical`,
    ID_PATH_URL,
    SETTLED_TIMEOUT_MS,
  );
  if (!canonicalOk) {
    return;
  }
  const noNoindexOk = await assertZeroNoindex(
    report,
    page,
    'M',
    `precondition — settled record carries no noindex`,
    SETTLED_TIMEOUT_MS,
  );
  if (!noNoindexOk) {
    return;
  }
  // The soak window (labeled; Corrections 2026-11-19 #3 semantics — see
  // soakSettledInvariants' rationale note above).
  const soak = await soakSettledInvariants(
    page,
    CASE_M_HOLD_MS,
    CASE_L_RESETTLE_BUDGET_MS,
  );
  if (soak.violation !== null) {
    fail(
      `M: soak — the settled state did not hold across the ${CASE_M_HOLD_MS}ms window (invariants strict-continuous, bar excursion-bounded per Corrections 2026-11-19 #3): ${soak.violation}`,
    );
    return;
  }
  pass(
    `M: soak — held the settled state across the full ${CASE_M_HOLD_MS}ms window: h1/title/canonical/noindex strict-continuous, bar byte-exact at every poll with ${soak.excursionCount} self-healed excursion(s) (max ${soak.excursionMaxMs}ms, cumulative ${soak.excursionTotalMs}ms, inside the ${CASE_L_RESETTLE_BUDGET_MS}ms budget)`,
  );
  note(
    `M: excursion count ${soak.excursionCount} (${soak.excursionTotalMs}ms cumulative, max ${soak.excursionMaxMs}ms) — the live-comparable metric: Task 5's ≥120s live hold twin observes continuously and is compared against this count (Corrections 2026-11-19 #3; disposition: live-confirmed bar flicker or any GA beacon per excursion → follow-up micro-spec before F8 admission)`,
  );
  note(
    'M: binding (F6 live-race remediation, incident-shaped probe) — GREEN-ON-ARRIVAL post-Task-2 (spec Testing Strategy; ledger row 939 — honest labels, no mutation theater): the window deliberately spans the incident’s ~36s latency; the bar-only reconcile transient (Corrections #3) is absorbed as bounded excursions and is NOT product-fixed this round',
  );
}

// F6 live-race remediation (Task 3 — case N, the back/forward walk; closes
// TE-P3-4; spec f6-live-race-remediation.md, site-maps repo; ledger 938).
// The acceptance's clauses pinned to the EMPIRICALLY observed stop sequence
// (probed 2026-11-19, /tmp scratch Playwright, against the Task-2-hardened
// bundle — wording-vs-reality disclosures recorded here and in the NOTE):
//   • the acceptance's single-sequence letter ("back → prior page; forward →
//     the entry boots") is NOT the observed stop sequence: a single back
//     from the TP53 stop lands on the HGNC:5 entry (same document), and the
//     forward stack from there is TRUNCATED — every back stop and every
//     periodic reconcile transient writes the standing model-vs-bar hybrid
//     through $locationWatch's location.hash branch (vendored angular.js
//     ~:6705 — a PUSH), destroying the entries above; forward() is observed
//     as a no-op. Walking back to the true prior page through the resulting
//     entry pile does not converge (each stop can re-push). The two
//     sub-walks below therefore cover each acceptance clause in the
//     arrangement where it is real: (A) the same-document record traversal
//     (the TE-P3-4 domain — the traversed-to entry re-renders the RIGHT
//     record byte-correct), including a pinned forward-attempt-must-hold
//     assertion; (B) the prior-page hop + the cross-document forward boot
//     (from a never-in-app-nav'd page the boot-seed hash write pushes no
//     entry on this stack, so a single back reaches the prior page and a
//     single forward re-boots the report entry fresh).
//   [Record-only annotation, 2026-11-23 — pm Corrections #4 (F6
//   post-redeploy live-defects hotfix, Task 2; user-ratified): the
//   forward-attempt no-op pin above is superseded for leg A3 only.
//   The forward-stack truncation it records was caused by the
//   reconcile transient's standing-mismatch flush PUSH (vendored
//   angular.js ~:6705) — the exact write class W1
//   (path-bridge.run.js) swallows at the $browser.url choke point.
//   Post-W1 the forward stack survives and forward() traverses; the
//   walk converges to the acceptance's ORIGINAL letter ("forward →
//   the entry boots and renders the right record"). Sub-walk B
//   unchanged.]
//   • carrying mechanism (recorded so TE-P3-4's closure cites the truth):
//     the walk's stops are carried by R1's parse redirect + Angular's own
//     $locationWatch/urlRouter sync + the shipped hashchange restore +
//     re-flip. R2's popstate re-seed is a defensive belt — its guard was
//     dead-on-arrival in Task 2's feat (one-argument call → the pure
//     policy's defensive null), found by this case's exercise of R2 and
//     fixed under Task 3's contingent clause (user-ratified 2026-11-19,
//     disclosed in the run block's dated annotation); even fixed,
//     instrumented walks show the listener correctly passes through at
//     every commissioned stop (Angular's earlier same-dispatch beat has
//     already rewritten the bar to the hybrid form before R2 observes it).
// GREEN-ON-ARRIVAL post-Task-2 (labeled; N's RED was structurally
// impossible pre-Task-2 — R2's machinery did not exist; ledger row 939).
// One FAIL per case max, F/G/I sequential-legs precedent: a FAIL in any
// earlier leg stops the case. All waits on real observables (h1 text, bar
// href, document.title) — never timed sleeps.
async function caseN(page) {
  // --- sub-walk A: same-document record traversal -------------------------
  // Precondition: the settled HGNC:5 state (case-L family, bar
  // settle-confirmed).
  await page.goto(ID_PATH_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
  try {
    await waitForGeneSymbolHeading(page, GENE_SYMBOL, FIRST_LOAD_TIMEOUT_MS);
    await waitForSettledBar(page, ID_PATH_URL, CASE_L_SETTLE_CONFIRM_MS, SETTLED_TIMEOUT_MS);
    await waitForTitle(page, EXPECTED_TITLE, SETTLED_TIMEOUT_MS);
  } catch {
    const title = await page.title().catch(() => '<title unavailable>');
    fail(
      `N: precondition — the page never settled at the byte-exact path URL: bar "${page.url()}", document.title "${title}" (no settled state to walk from)`,
    );
    return;
  }
  const aCanonicalOk = await assertSingleCanonical(
    report,
    page,
    'N',
    `precondition — settled record carries the path-form canonical`,
    ID_PATH_URL,
    SETTLED_TIMEOUT_MS,
  );
  if (!aCanonicalOk) {
    return;
  }
  const aNoNoindexOk = await assertZeroNoindex(
    report,
    page,
    'N',
    `precondition — settled record carries no noindex`,
    SETTLED_TIMEOUT_MS,
  );
  if (!aNoNoindexOk) {
    return;
  }
  // Leg A1: in-app fragment navigation (write-class, case-I precedent) to
  // TP53 — must settle at the TP53 path URL via the shipped restore+
  // re-flip, full invariant family at the TP53 record.
  await page.evaluate((hash) => {
    window.location.hash = hash;
  }, `#!/hgnc_id/${TP53_GENE_ID}`);
  try {
    await waitForGeneSymbolHeading(page, TP53_GENE_SYMBOL, SETTLED_TIMEOUT_MS);
    await waitForSettledBar(page, TP53_PATH_URL, CASE_L_SETTLE_CONFIRM_MS, SETTLED_TIMEOUT_MS);
    await waitForTitle(page, TP53_TITLE, SETTLED_TIMEOUT_MS);
  } catch {
    const state = await settledStateSnapshot(page);
    fail(
      `N: in-app fragment nav to ${TP53_GENE_ID} (${TP53_GENE_SYMBOL}) — never settled at the TP53 path URL via the shipped restore+re-flip: expected bar "${TP53_PATH_URL}" and title "${TP53_TITLE}"; found ${state}`,
    );
    return;
  }
  const tp53CanonicalOk = await assertSingleCanonical(
    report,
    page,
    'N',
    `TP53 stop carries the path-form canonical`,
    TP53_PATH_URL,
    SETTLED_TIMEOUT_MS,
  );
  if (!tp53CanonicalOk) {
    return;
  }
  const tp53NoNoindexOk = await assertZeroNoindex(
    report,
    page,
    'N',
    `TP53 stop carries no noindex`,
    SETTLED_TIMEOUT_MS,
  );
  if (!tp53NoNoindexOk) {
    return;
  }
  pass(
    `N: in-app fragment nav — settled at the TP53 path URL "${TP53_PATH_URL}" via the shipped restore+re-flip (record "${TP53_GENE_SYMBOL}", title/canonical correct, no noindex)`,
  );
  // Leg A2: history.back() — the traversed-to (replaceState-mutated) HGNC:5
  // entry must re-render the RIGHT record at the byte-exact path URL.
  await page.evaluate(() => {
    window.history.back();
  });
  try {
    await waitForGeneSymbolHeading(page, GENE_SYMBOL, SETTLED_TIMEOUT_MS);
    await waitForSettledBar(page, ID_PATH_URL, CASE_L_SETTLE_CONFIRM_MS, SETTLED_TIMEOUT_MS);
    await waitForTitle(page, EXPECTED_TITLE, SETTLED_TIMEOUT_MS);
  } catch {
    const state = await settledStateSnapshot(page);
    fail(
      `N: history.back() stop — the traversed-to HGNC:5 entry did not settle byte-correct with the RIGHT record (expected "${GENE_SYMBOL}" at "${ID_PATH_URL}" with title "${EXPECTED_TITLE}"); found ${state}`,
    );
    return;
  }
  const backCanonicalOk = await assertSingleCanonical(
    report,
    page,
    'N',
    `back stop carries the path-form canonical`,
    ID_PATH_URL,
    SETTLED_TIMEOUT_MS,
  );
  if (!backCanonicalOk) {
    return;
  }
  const backNoNoindexOk = await assertZeroNoindex(
    report,
    page,
    'N',
    `back stop carries no noindex`,
    SETTLED_TIMEOUT_MS,
  );
  if (!backNoNoindexOk) {
    return;
  }
  pass(
    `N: back stop — the (replaceState-mutated) HGNC:5 entry re-rendered the RIGHT record ("${GENE_SYMBOL}") at the byte-exact path URL "${ID_PATH_URL}", title/canonical correct, no degenerate`,
  );
  // Leg A3: forward attempt — a REAL traversal post-W1 (re-based per pm
  // Corrections 2026-11-23 #4; the original no-op pin superseded in the
  // dated record below). Pre-W1 the back stop's reconcile transient
  // PUSHED a history entry (the standing-mismatch flush, vendored
  // angular.js ~:6705) truncating the forward stack, so forward()
  // no-op'd — pinned then as a hold assertion with the artifact
  // disclosed. W1 (path-bridge.run.js) swallows exactly that flush at
  // the $browser.url choke point: no push, the forward stack survives,
  // forward() traverses to the TP53 entry. The assertion is the
  // acceptance's ORIGINAL letter: the traversed-to stop lands
  // byte-correct with the right record.
  await page.evaluate(() => {
    window.history.forward();
  });
  try {
    await waitForSettledBar(page, TP53_PATH_URL, CASE_L_SETTLE_CONFIRM_MS, SETTLED_TIMEOUT_MS);
    await waitForGeneSymbolHeading(page, TP53_GENE_SYMBOL, SETTLED_TIMEOUT_MS);
    await waitForTitle(page, TP53_TITLE, SETTLED_TIMEOUT_MS);
  } catch {
    const state = await settledStateSnapshot(page);
    fail(
      `N: forward attempt — the traversed-to stop did not land byte-correct (expected the W1-re-based shape: "${TP53_GENE_SYMBOL}" at "${TP53_PATH_URL}"); found ${state}`,
    );
    return;
  }
  const forwardCanonicalOk = await assertSingleCanonical(
    report,
    page,
    'N',
    'forward stop carries the path-form canonical',
    TP53_PATH_URL,
    SETTLED_TIMEOUT_MS,
  );
  if (!forwardCanonicalOk) {
    return;
  }
  const forwardNoNoindexOk = await assertZeroNoindex(
    report,
    page,
    'N',
    'forward stop carries no noindex',
    SETTLED_TIMEOUT_MS,
  );
  if (!forwardNoNoindexOk) {
    return;
  }
  pass(
    `N: forward attempt — traversed to the TP53 entry and landed byte-correct at "${TP53_PATH_URL}" with the RIGHT record (re-based per pm Corrections 2026-11-23 #4: pre-W1 the reconcile push truncated the forward stack and forward() no-op'd — the artifact W1 removes by design)`,
  );
  // --- sub-walk B: prior page + cross-document forward boot ---------------
  // Leg B0: establish the walk's arrangement on a FRESH history: the prior
  // site page first, then the report page (goto navigations — the
  // arrangement in which a single back reaches the prior page, because the
  // boot-seed hash write pushes no entry on this stack).
  await page.goto(UNRELATED_SITE_PATH_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
  try {
    await waitForTitle(page, PRIOR_PAGE_TITLE, FIRST_LOAD_TIMEOUT_MS);
  } catch {
    const title = await page.title().catch(() => '<title unavailable>');
    fail(
      `N: prior page — ${UNRELATED_SITE_PATH_URL} never settled (expected title "${PRIOR_PAGE_TITLE}", found "${title}")`,
    );
    return;
  }
  await page.goto(ID_PATH_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
  try {
    await waitForGeneSymbolHeading(page, GENE_SYMBOL, FIRST_LOAD_TIMEOUT_MS);
    await waitForSettledBar(page, ID_PATH_URL, CASE_L_SETTLE_CONFIRM_MS, SETTLED_TIMEOUT_MS);
    await waitForTitle(page, EXPECTED_TITLE, SETTLED_TIMEOUT_MS);
  } catch {
    const title = await page.title().catch(() => '<title unavailable>');
    fail(
      `N: walk arrangement — the report page never settled after the prior page: bar "${page.url()}", document.title "${title}"`,
    );
    return;
  }
  // Leg B1: history.back() — the prior page, directly (the acceptance's
  // "back → prior page" clause, in the arrangement where it is real).
  await page.evaluate(() => {
    window.history.back();
  });
  try {
    await waitForTitle(page, PRIOR_PAGE_TITLE, SETTLED_TIMEOUT_MS);
  } catch {
    const title = await page.title().catch(() => '<title unavailable>');
    fail(
      `N: history.back() — the prior page was not reached (expected "${UNRELATED_SITE_PATH_URL}" with title "${PRIOR_PAGE_TITLE}"; found bar "${page.url()}", title "${title}")`,
    );
    return;
  }
  pass(
    `N: back → the prior page "${UNRELATED_SITE_PATH_URL}" reached directly (single hop from the never-in-app-nav'd report page)`,
  );
  // Leg B2: history.forward() — the report entry boots (cross-document) and
  // must render the RIGHT record at the byte-correct path URL with the full
  // valid-record posture. The entry forward lands on is the goto entry,
  // byte-identical to the replaceState-mutated seed entry (disclosed).
  await page.evaluate(() => {
    window.history.forward();
  });
  try {
    await waitForGeneSymbolHeading(page, GENE_SYMBOL, FIRST_LOAD_TIMEOUT_MS);
    await waitForSettledBar(page, ID_PATH_URL, CASE_L_SETTLE_CONFIRM_MS, SETTLED_TIMEOUT_MS);
    await waitForTitle(page, EXPECTED_TITLE, SETTLED_TIMEOUT_MS);
  } catch {
    const state = await settledStateSnapshot(page);
    fail(
      `N: history.forward() boot — the report entry did not boot and render the RIGHT record at the byte-correct path URL (expected "${GENE_SYMBOL}" at "${ID_PATH_URL}" with title "${EXPECTED_TITLE}"); found ${state}`,
    );
    return;
  }
  const bCanonicalOk = await assertSingleCanonical(
    report,
    page,
    'N',
    `forward-boot stop carries the path-form canonical`,
    ID_PATH_URL,
    SETTLED_TIMEOUT_MS,
  );
  if (!bCanonicalOk) {
    return;
  }
  const bNoNoindexOk = await assertZeroNoindex(
    report,
    page,
    'N',
    `forward-boot stop carries no noindex`,
    SETTLED_TIMEOUT_MS,
  );
  if (!bNoNoindexOk) {
    return;
  }
  pass(
    `N: forward boot — the report entry booted (cross-document) and rendered the RIGHT record ("${GENE_SYMBOL}") at the byte-exact path URL "${ID_PATH_URL}", title/canonical correct, no degenerate`,
  );
  note(
    'N: binding (F6 live-race remediation, TE-P3-4 closed) — every OBSERVED stop of the walk lands byte-correct with the RIGHT record and no degenerate: the traversed-to entry re-renders through R1’s parse redirect + Angular’s own $locationWatch/urlRouter sync + the shipped hashchange restore + re-flip; R2’s popstate re-seed is the live defensive belt (its dead one-argument guard was found by this case and fixed under Task 3’s contingent clause, disclosed in path-bridge.run.js)',
  );
  note(
    'N: walk semantics pinned empirically (2026-11-19, /tmp scratch probes) — GREEN-ON-ARRIVAL post-Task-2 (ledger row 939; N’s RED was structurally impossible pre-Task-2 — R2’s machinery did not exist): the acceptance’s single-sequence letter is not the observed stop sequence (single back from TP53 lands on the HGNC:5 entry). [amended 2026-11-24, hotfix gate round-1 P2-1: this note previously asserted that the forward stack is truncated by the back stop’s reconcile push (location.hash writes PUSH, vendored angular.js ~:6705) making forward() a no-op there, and that back-button entry inflation (~1 per reconcile cycle) is record-only “NOT product-fixed” — both superseded by W1’s swallow of the standing-mismatch write (hotfix Task 2, Corrections 2026-11-23 #4): post-W1 forward() TRAVERSES and the re-based leg A3 asserts that stop lands byte-correct with the right record; originals verbatim in commit 4b8377f’s message]; each clause is covered in the arrangement where it is real (sub-walks A and B)',
  );
}

// --- case-O helpers (F6 post-redeploy live-defects hotfix, Task 2; local
// to this harness for the same ownership reason as the case-L/M machinery
// above — A–N are byte-untouched by hard pin, so a NEW local helper is the
// sanctioned vehicle, soakSettledInvariants' precedent) --------------------

// One trigger leg's observation window (case O's observable family):
// fires the trigger, then dense-polls the five settled-state invariants
// and the address bar for watchMs, and reads `history.length` before and
// after (history-length capture as a first-class observable, per the
// harness conventions). Semantics inherited from the case-M soak
// (soakSettledInvariants above): h1/title/canonical/noindex breaking is
// the incident family — immediate FAIL-shaped violation, no grace; the
// bar leaving the byte-exact path form while the other four hold is an
// EXCURSION — tracked densely (50 ms polls throughout this short
// window: the pinned heal is ~250–350 ms, so a poll always lands inside
// a live cycle) and closed only by a 3-poll clean streak, bounded by
// the re-settle budget (over budget individually = stall, cumulatively
// = oscillation — both loud). An excursion in flight when watchMs
// elapses extends the poll ONLY to resolve it within its budget (never
// a silent pass). Returns {violation, excursionCount, excursionTotalMs,
// excursionMaxMs, growth}; violation === null means the window itself
// held — the ENVELOPE check (count/growth) is the caller's, so the
// caller can name the exact deviation in its own FAIL wording.
async function watchStandingMismatchTrigger(page, trigger, watchMs, resettleBudgetMs) {
  const historyBefore = await page.evaluate(() => window.history.length);
  await page.evaluate(trigger);
  const deadline = Date.now() + watchMs;
  const CLEAN_STREAK_POLLS = 3; // consecutive byte-exact samples that close an excursion
  let excursionStart = 0; // absolute ms timestamp; 0 = no excursion in flight
  let excursionDeadline = 0; // absolute ms; the in-flight excursion's budget expiry
  let excursionTotalMs = 0; // cumulative non-byte time this window (oscillation cap)
  let excursionCount = 0; // HEALED excursions — the envelope's count observable
  let excursionMaxMs = 0; // longest single healed excursion
  let cleanStreak = 0;
  for (;;) {
    const now = Date.now();
    const state = await page.evaluate(
      ([expectedBar, expectedTitle, expectedSymbol]) => {
        const h1Connected = Array.from(document.querySelectorAll('h1.gene-symbol')).some((h1) =>
          h1.textContent.includes(expectedSymbol),
        );
        const canonicals = document.querySelectorAll('link[rel="canonical"]');
        const canonicalOk = canonicals.length === 1 && canonicals[0].getAttribute('href') === expectedBar;
        const robots = document.querySelectorAll('meta[name="robots"]');
        let other = null;
        if (!h1Connected) {
          other = `h1.gene-symbol detached (no connected "${expectedSymbol}" heading)`;
        } else if (document.title !== expectedTitle) {
          other = `title changed: "${document.title}" (expected "${expectedTitle}")`;
        } else if (!canonicalOk) {
          other = `canonical invariant broken: ${canonicals.length} tag(s) (${Array.from(canonicals).map((c) => `"${c.getAttribute('href')}"`).join(', ') || 'none'})`;
        } else if (robots.length !== 0) {
          other = `noindex appeared: ${robots.length} meta[name="robots"] (${Array.from(robots).map((r) => `"${r.getAttribute('content')}"`).join(', ') || 'none'})`;
        }
        return {
          bar: window.location.href !== expectedBar
            ? `bar left the byte-exact path form: "${window.location.href}"`
            : null,
          other,
        };
      },
      [ID_PATH_URL, EXPECTED_TITLE, GENE_SYMBOL],
    );
    if (state.other !== null) {
      // Incident family: strict-continuous — no transient legitimizes this.
      return { violation: state.other, excursionCount, excursionTotalMs, excursionMaxMs, growth: 0 };
    }
    if (state.bar === null) {
      cleanStreak += 1;
      if (excursionStart !== 0 && cleanStreak >= CLEAN_STREAK_POLLS) {
        const healedMs = now - excursionStart;
        excursionTotalMs += healedMs;
        if (healedMs > excursionMaxMs) {
          excursionMaxMs = healedMs;
        }
        excursionCount += 1;
        excursionStart = 0;
        excursionDeadline = 0;
        if (excursionTotalMs > resettleBudgetMs) {
          return {
            violation: `cumulative bar-excursion time ${excursionTotalMs}ms exceeded the ${resettleBudgetMs}ms re-settle budget (the bar oscillates rather than settles)`,
            excursionCount,
            excursionTotalMs,
            excursionMaxMs,
            growth: 0,
          };
        }
      }
      if (excursionStart === 0 && now >= deadline) {
        // Window complete: the bar is byte-exact, no excursion in flight —
        // read the history observable now, with every write of the cycle
        // already landed (the heal's replaceState pushes nothing).
        const historyAfter = await page.evaluate(() => window.history.length);
        return {
          violation: null,
          excursionCount,
          excursionTotalMs,
          excursionMaxMs,
          growth: historyAfter - historyBefore,
        };
      }
      await page.waitForTimeout(50);
      continue;
    }
    // Bar excursion in flight (bar-only: the other four hold).
    cleanStreak = 0;
    if (excursionStart === 0) {
      excursionStart = now;
      excursionDeadline = now + resettleBudgetMs;
    }
    if (now >= excursionDeadline) {
      return {
        violation: `bar left the byte-exact path form and did NOT re-settle within ${resettleBudgetMs}ms (stall — ledger 938 incident family): ${state.bar}`,
        excursionCount,
        excursionTotalMs,
        excursionMaxMs,
        growth: 0,
      };
    }
    if (excursionTotalMs + (now - excursionStart) > resettleBudgetMs) {
      return {
        violation: `cumulative bar-excursion time exceeded the ${resettleBudgetMs}ms re-settle budget (the bar oscillates rather than settles): ${state.bar}`,
        excursionCount,
        excursionTotalMs,
        excursionMaxMs,
        growth: 0,
      };
    }
    await page.waitForTimeout(50);
  }
}

// The case-O CHANNEL leg (Corrections 2026-11-23 #3 — see the case O
// header above for the full mechanism record). One fresh settled load
// (the pin's fresh-load-per-leg methodology, same precondition family as
// the bar legs): install the passive-recording $browser.url wrap via the
// injector POST-SETTLE, fire the §10.4 primary trigger (event alone),
// dense-poll the CASE_O_WATCH_MS window over the recorded-call count,
// then classify host-side with the SAME pure predicate W1 installs
// (isStandingMismatchWrite — the import above). The observable is
// CHANNEL-level and labeled as such (channel ≠ bar): FAIL pre-fix named
// "flush write lands" (a flush-shaped setter call whose delegation
// mutated the document URL); PASS post-fix "swallowed" (zero such
// calls — flush-shaped calls may still transit the probe, but the W1
// guard below it absorbs them before the original setter's write
// branch). The delegateGuarded diagnostic records honestly whether the
// delegation target carried the W1 marker.
async function caseOChannelLeg(page) {
  await page.goto(ID_PATH_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
  try {
    await waitForGeneSymbolHeading(page, GENE_SYMBOL, FIRST_LOAD_TIMEOUT_MS);
    await waitForSettledBar(page, ID_PATH_URL, CASE_L_SETTLE_CONFIRM_MS, SETTLED_TIMEOUT_MS);
    await waitForTitle(page, EXPECTED_TITLE, SETTLED_TIMEOUT_MS);
  } catch {
    const title = await page.title().catch(() => '<title unavailable>');
    fail(
      `O: channel leg precondition — the page never settled at the byte-exact path URL: bar "${page.url()}", document.title "${title}" (no settled state to install the channel probe against)`,
    );
    return;
  }
  const canonicalOk = await assertSingleCanonical(
    report,
    page,
    'O',
    'channel leg precondition — settled record carries the path-form canonical',
    ID_PATH_URL,
    SETTLED_TIMEOUT_MS,
  );
  if (!canonicalOk) {
    return;
  }
  const noNoindexOk = await assertZeroNoindex(
    report,
    page,
    'O',
    'channel leg precondition — settled record carries no noindex',
    SETTLED_TIMEOUT_MS,
  );
  if (!noNoindexOk) {
    return;
  }
  // Install the channel probe. Passive-recording only: every SETTER call
  // is recorded with the document href BEFORE and AFTER the delegation
  // (the landing sandwich — see the case O header), then delegated
  // verbatim; getter calls pass straight through. The marker makes a
  // double install on one page structurally impossible.
  const installed = await page.evaluate(() => {
    try {
      const injector = window.angular.element(document).injector();
      const $browser = injector.get('$browser');
      if (typeof $browser.url !== 'function' || $browser.url.$$srChannelProbe) {
        return 'unexpected-state';
      }
      const delegate = $browser.url;
      window.__srChannelCalls = [];
      const probe = function (url, replace, state) {
        if (arguments.length === 0) {
          return delegate.apply(this, arguments);
        }
        const hrefBefore = window.location.href;
        const result = delegate.apply(this, arguments);
        window.__srChannelCalls.push({
          url: String(url),
          replace: !!replace,
          hrefAtCall: hrefBefore,
          hrefAfterDelegation: window.location.href,
          delegateGuarded: !!delegate.$$srUrlWriteGuard,
        });
        return result;
      };
      probe.$$srChannelProbe = true;
      $browser.url = probe;
      return 'ok';
    } catch (err) {
      return 'err:' + String(err);
    }
  });
  if (installed !== 'ok') {
    fail(
      `O: channel leg — the passive-recording $browser.url probe could not be installed post-settle via the injector ("${installed}"; Corrections 2026-11-23 #3's probe-side vehicle)`,
    );
    return;
  }
  // The classification base: the settled page's href minus fragment —
  // byte-equal to path-bridge.run.js's run-block-time appBaseHref capture
  // under this (b)-regime boot (only the fragment ever changes across the
  // seed/re-flip cycle, so href.split('#')[0] is invariant).
  const channelBaseHref = ID_PATH_URL;
  // The §10.4 PRIMARY trigger, verbatim — the exact composition the
  // parked (C)-probe proved deterministic 5/5 pre-fix.
  await page.evaluate(() => {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
  // Dense-poll the window over the real recorded-call observable (the
  // flush fires at t≈0–2 ms; the window also spans the late spontaneous
  // class the (C)-probe observed at t≈1.6–2.1 s).
  const deadline = Date.now() + CASE_O_WATCH_MS;
  while (Date.now() < deadline) {
    await page.waitForTimeout(50);
    await page.evaluate(() => window.__srChannelCalls.length);
  }
  let calls;
  try {
    calls = await page.evaluate(() => window.__srChannelCalls);
  } catch {
    fail(
      'O: channel leg — the channel probe was lost before the window closed (the page navigated away mid-window; the probe array is unreadable)',
    );
    return;
  }
  const flushRecorded = calls.filter((call) =>
    isStandingMismatchWrite(call.url, call.hrefAtCall, channelBaseHref),
  );
  const flushLanded = flushRecorded.filter(
    (call) => call.hrefAfterDelegation !== call.hrefAtCall,
  );
  if (flushLanded.length > 0) {
    const first = flushLanded[0];
    fail(
      `O: channel leg (CHANNEL observable — distinct from the bar legs; Corrections 2026-11-23 #3) — flush write lands: ${flushLanded.length} flush-shaped $browser.url setter call(s) mutated the document URL inside the call (first: url "${first.url}", href "${first.hrefAtCall}", replace=${first.replace}) — the standing-mismatch flush reached the ORIGINAL setter and executed its write branch (vendored angular.js:6708): the bar flicker + history push + hashchange → GA beacon class. This is case O's committed RED; the W1 write guard is the fix under test`,
    );
    return;
  }
  const guardedDelegations = flushRecorded.filter((call) => call.delegateGuarded).length;
  pass(
    `O: channel leg (CHANNEL observable — distinct from the bar legs; Corrections 2026-11-23 #3) — swallowed: 0 flush-shaped $browser.url writes landed in the ${CASE_O_WATCH_MS}ms window (${flushRecorded.length} flush-shaped call(s) recorded${guardedDelegations > 0 ? `, ${guardedDelegations} delegated to the W1-guarded setter and absorbed before the original` : ''}; ${calls.length} setter call(s) recorded total)`,
  );
}

// F6 post-redeploy live-defects hotfix (Task 2 — case O, the deterministic
// RED; spec f6-post-redeploy-live-defects-hotfix.md, site-maps repo;
// F6 post-redeploy live-defects hotfix (Task 2 — case O, the deterministic
// RED; spec f6-post-redeploy-live-defects-hotfix.md, site-maps repo;
// runbook §10.3/§10.4 — the Task-1 pin consumed verbatim; Track 1 / W1).
// The standing-mismatch trigger battery on a settled HGNC:5 path-URL
// page, FRESH LOAD PER LEG (the pin's own methodology — "fresh load per
// leg, ≥3 reproductions", §10.3; runbook §8.1's "each leg on a fresh
// page load (unambiguous attribution)" precedent): leg a — the PRIMARY
// (the synthetic HashChangeEvent ALONE; reproduces 3/3 pre-fix); leg b
// — the RECORDED SECONDARY (the +$apply composition: event +
// $rootScope.$apply(); pre-fix the mutator adds its own flush cycle).
// Pre-fix RED (unmodified bundle): the pinned excursion pair
// (record-hybrid '…HGNC:5#!/hgnc_id/HGNC:5' → restore-form
// '…/gene-symbol-report/#!/hgnc_id/HGNC:5') + +1 history growth per
// cycle, heal ~250–350 ms — with the secondary's two cycles (the
// mutator's own) taking the battery outside the envelope. [Sequential
// legs on ONE page were tried first and do NOT reproduce the secondary
// pin: a prior leg's cycle leaves the $browser cache converged at the
// record-hybrid, so the mutator's write early-returns
// (angular.js:6686) — the fresh-load-per-leg methodology is
// load-sensitive, exactly as pinned.] Post-fix acceptance is the
// Corrections-2026-11-23-#2 ENVELOPE (pm-ratified; governs): per leg,
// invariants strict-continuous and EITHER zero excursions + zero growth
// OR exactly one designed restore cycle (single self-healed excursion
// within the 2500 ms budget, growth exactly 1) — the hashless synthetic
// event wakes TWO consumers (the standing-mismatch flush, W1's target —
// swallowed; and the bridge restore/re-seed branch's raw location.hash
// write, a DESIGNED dev-only class natural hashchanges never reach),
// and the channel-level zero is pinned at the karma/unit tier instead.
// The observed arm is recorded per leg, honestly (which arm fired is
// timing-dependent — the re-seed races the assimilation beat, runbook
// §10.3). One FAIL max per case, F/G/I/L sequential-legs precedent: a
// FAIL in any earlier half stops the case.
async function caseO(page) {
  // The trigger battery, verbatim per the §10.4 pin: the event alone is
  // the primary; the +$apply composition is the recorded secondary (the
  // mutator reaches the app through its own bootstrapped injector — the
  // app boots on document with window.angular exposed by the vendored
  // bundle). FRESH LOAD PER LEG (the pin's methodology — see the case
  // header): each leg boots its own document, settles it, verifies the
  // case-L precondition family, then fires its trigger.
  const legs = [
    ['a', 'synthetic HashChangeEvent dispatch (event alone — the §10.4 primary)', () => {
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }],
    ['b', '+$apply composition (event + $rootScope.$apply — the §10.3 recorded secondary)', () => {
      window.dispatchEvent(new HashChangeEvent('hashchange'));
      window.angular.element(document).injector().get('$rootScope').$apply();
    }],
  ];
  const arms = [];
  for (const [legId, legDescription, trigger] of legs) {
    // Precondition: the settled state under test — the case-L family, bar
    // settle-CONFIRMED (waitForSettledBar) so the window starts from a
    // quiet bar, not a transient between cycles (case-M precedent).
    await page.goto(ID_PATH_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
    try {
      await waitForGeneSymbolHeading(page, GENE_SYMBOL, FIRST_LOAD_TIMEOUT_MS);
      await waitForSettledBar(page, ID_PATH_URL, CASE_L_SETTLE_CONFIRM_MS, SETTLED_TIMEOUT_MS);
      await waitForTitle(page, EXPECTED_TITLE, SETTLED_TIMEOUT_MS);
    } catch {
      const title = await page.title().catch(() => '<title unavailable>');
      fail(
        `O: leg ${legId} precondition — the page never settled at the byte-exact path URL: bar "${page.url()}", document.title "${title}" (no settled state to run this leg against)`,
      );
      return;
    }
    const canonicalOk = await assertSingleCanonical(
      report,
      page,
      'O',
      `leg ${legId} precondition — settled record carries the path-form canonical`,
      ID_PATH_URL,
      SETTLED_TIMEOUT_MS,
    );
    if (!canonicalOk) {
      return;
    }
    const noNoindexOk = await assertZeroNoindex(
      report,
      page,
      'O',
      `leg ${legId} precondition — settled record carries no noindex`,
      SETTLED_TIMEOUT_MS,
    );
    if (!noNoindexOk) {
      return;
    }
    const result = await watchStandingMismatchTrigger(
      page,
      trigger,
      CASE_O_WATCH_MS,
      CASE_L_RESETTLE_BUDGET_MS,
    );
    if (result.violation !== null) {
      fail(
        `O: leg ${legId} (${legDescription}) — the settled state did not hold through the trigger's ${CASE_O_WATCH_MS}ms window (invariants strict-continuous, excursions densely counted): ${result.violation}`,
      );
      return;
    }
    const zeroArm = result.excursionCount === 0 && result.growth === 0;
    const designedArm = result.excursionCount === 1 && result.growth === 1;
    if (!zeroArm && !designedArm) {
      fail(
        `O: leg ${legId} (${legDescription}) — outside the Corrections-2026-11-23-#2 envelope: ${result.excursionCount} excursion(s) (${result.excursionTotalMs}ms cumulative, max ${result.excursionMaxMs}ms, inside the ${CASE_L_RESETTLE_BUDGET_MS}ms budget) and history.length growth +${result.growth}; the envelope is zero excursions/zero growth OR exactly one designed restore cycle (a single self-healed excursion within the budget, growth exactly 1)`,
      );
      return;
    }
    const arm = zeroArm
      ? 'zero excursions / zero growth'
      : `exactly one designed restore cycle (self-healed in ${result.excursionMaxMs}ms, history growth +1)`;
    arms.push(`leg ${legId}: ${arm}`);
    pass(
      `O: leg ${legId} (${legDescription}) — envelope held: ${arm}`,
    );
  }
  note(
    `O: envelope arms observed (BAR observables) — ${arms.join('; ')} (recorded honestly: which arm fires is timing-dependent — the designed restore/re-seed consumer races the assimilation beat, runbook §10.3; the channel leg below is a DISTINCT observable family — channel ≠ bar, Corrections 2026-11-23 #3 (c))`,
  );
  await caseOChannelLeg(page);
  note(
    'O: binding (F6 post-redeploy live-defects hotfix Track 1, W1) — the armed $browser.url guard swallows exactly the standing-mismatch flush (the equivalent hybrid of the current document URL), so the transient write never lands: no flicker, no history push, no hashchange → no GTM beacon; the designed restore/re-seed class (dev-only — natural hashchanges carry fragments) is inside the bar envelope by Corrections 2026-11-23 #2; case O\'s committed behavioral RED/GREEN is the CHANNEL leg above (Corrections 2026-11-23 #3 — "flush write lands" pre-fix / "swallowed" post-W1), and the operative zero-gates are case M and the live row-8 twin',
  );
}

// --- case-P helpers (F6 post-redeploy live-defects hotfix, Task 4; local
// to this harness for the same ownership reason as the case-O machinery
// above — A–O are byte-untouched by hard pin, so NEW local helpers are the
// sanctioned vehicle) -------------------------------------------------------

// One read of the journey's two competing outcomes plus the Corrections-#1
// error-state observables, on whatever document is currently committed:
//   geneH1 — the report success observable (a connected h1.gene-symbol
//     carrying the probe symbol — the harness family's route-resolution
//     proof);
//   errH1 — the error state's rendered h1.title, byte-exact "Symbol report
//     error" (Corrections 2026-11-23 #1: the error page's distinguishing
//     text lives in the RENDERED h1, NOT document.title — the shell static
//     stays the plural root there); errH1s carries every h1.title found,
//     for diagnostics;
//   errDl — the error view's <dl>, scoped by its adjacency to the error h1
//     (error.html renders h1.title followed by the ng-if <dl> — a rendered
//     REPORT's own definition lists can never match this selector).
// One evaluate round-trip per read (dense-poll friendly). The caller
// catches the transient execution-context destruction at navigation
// commit boundaries and retries — a destroyed context is "still
// navigating", never an outcome.
async function casePJourneyOutcome(page, symbol) {
  return page.evaluate((expectedSymbol) => {
    const errH1s = Array.from(document.querySelectorAll('h1.title')).map((h1) =>
      h1.textContent.trim(),
    );
    return {
      geneH1: Array.from(document.querySelectorAll('h1.gene-symbol')).some((h1) =>
        h1.textContent.includes(expectedSymbol),
      ),
      errH1: errH1s.includes('Symbol report error'),
      errH1s: errH1s.join('|'),
      errDl: document.querySelectorAll('#main > h1.title + dl').length,
      href: window.location.href,
      title: document.title,
    };
  }, symbol);
}

// F6 post-redeploy live-defects hotfix (Task 4 — case P, the
// throttled-network twin, the boundary RED; spec
// f6-post-redeploy-live-defects-hotfix.md, site-maps repo; runbook §10.2/
// §10.4 — the Task-1 pin consumed verbatim; Track 2 / W2).
//
// RED VEHICLE OF RECORD (the sanctioned Never-list form — git worktree +
// dev/-build-output swap ONLY, restored and verified clean after; the
// working tree of neither dev-stack repo is ever swapped, and no tracked
// file is touched — server/hgnc/dev is gitignored BUILD OUTPUT):
//   1. git -C server worktree add /tmp/f6-task4-hgncdev hgnc-dev
//   2. cp -cR server/hgnc/node_modules
//      /tmp/f6-task4-hgncdev/hgnc/node_modules
//      (untracked build inputs the worktree checkout lacks)
//   3. docker run --rm --entrypoint sh \
//        -e CANONICAL_BASE_URL=http://localhost:8079 \
//        -v /tmp/f6-task4-hgncdev:/var/www \
//        hgnc-website-dev-stack-webserver-dev:latest \
//        -c 'cd /var/www/hgnc && gulp build-dev'
//   4. mv server/hgnc/dev /tmp/f6-task4-current-dev (set the served output
//      aside) && cp -cR /tmp/f6-task4-hgncdev/hgnc/dev server/hgnc/dev
//      (serve the hgnc-dev-era bundle through the existing bind mount)
//   5. node scripts/r5c/f6-path-urls.mjs            (the RED battery)
//   6. restore: rm -rf server/hgnc/dev && mv /tmp/f6-task4-current-dev
//      server/hgnc/dev; git -C server worktree remove --force
//      /tmp/f6-task4-hgncdev; git status --porcelain EMPTY in both repos;
//      git -C server worktree list clean — then the mandatory in-container
//      rebuild (docker exec hgnc-webserver-dev sh -c 'cd /var/www/hgnc &&
//      gulp build-dev') regenerates the served bundle from the current
//      tree before the GREEN battery.
// Expected co-failures on the hgnc-dev-era bundle (both post-date hgnc-dev,
// disclosed, never "fixed" here): case O's channel leg (pre-W1 — "flush
// write lands") and case N's re-based leg A3 (pre-W1 — forward() no-ops);
// A–M must stay green there. The Verify gate is THIS case's FAIL with the
// error-state observable named.
//
// The journey (ORGANIC provenance, labeled in the NOTE): fresh dedicated
// context (cold cache + consent cookie — see the file-header catalog)
// → CDP throttle ON at the pinned profile → search page → first-result
// click (full-page nav) → dense-poll race between the report and the
// error state → post-fix: report + no error state + byte-exact bar +
// single canonical + no noindex → throttle OFF → the error-state
// boot-class twin (green-on-arrival). One FAIL max per case (F/G/I/L/O
// sequential-legs precedent): a FAIL in any earlier half stops the case.
async function caseP(sharedPage) {
  // The dedicated context: cold HTTP cache (the shared harness context is
  // bundle-warm after A–O — its cache would fast-path the report boot out
  // of the pinned slow-boot transfer window where the organic interleave
  // lives) + the gdprconsent_status cookie (the GTM-injected consent
  // overlay's invisible gc-window intercepts pointer hit-testing in the
  // dev environment; a consent-recorded user sees no overlay — the real-
  // journey shape, no force-click). The passed page provides only the
  // browser handle (runCase closes it as usual; this context is closed in
  // the finally below).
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
      latency: CASE_P_THROTTLE_LATENCY_MS,
      downloadThroughput: CASE_P_THROTTLE_DOWNLOAD_BPS,
      uploadThroughput: CASE_P_THROTTLE_UPLOAD_BPS,
    });
    // The search page under throttle (the pin's first hop).
    await page.goto(CASE_P_SEARCH_URL, { timeout: CASE_P_THROTTLE_LOAD_MS });
    const firstResult = page.locator('div.search-result a').first();
    await firstResult.waitFor({ state: 'visible', timeout: SETTLED_TIMEOUT_MS });
    // The gene-link pin: the first result must be the pinned gene document
    // (byte-exact legacy link-out — the RAW attribute as rendered by
    // ng-href: a root-relative URL, no origin) — anything else is
    // search-result drift, an environment failure that would void the
    // trigger (named as such).
    const firstHref = await firstResult.getAttribute('href');
    const expectedRawGeneHref = ID_LEGACY_URL.slice(BASE_URL.length);
    if (firstHref !== expectedRawGeneHref) {
      fail(
        `P: organic throttled journey — the first search result is not the pinned gene link: href "${firstHref}" (expected "${expectedRawGeneHref}") — search-result drift (environment); the §10.4 trigger cannot fire`,
      );
      return;
    }
    // The click: full-page navigation to the legacy fragment URL — the
    // direction (a) legacy-fragment boot, exactly the live journey's shape.
    await firstResult.click({ timeout: SETTLED_TIMEOUT_MS });
    // The outcome race: dense-poll (100 ms) until the report renders, the
    // error state renders, or the load budget expires. Navigation commit
    // boundaries transiently destroy the execution context — caught and
    // retried (still navigating, never an outcome).
    const outcomeDeadline = Date.now() + CASE_P_THROTTLE_LOAD_MS;
    let outcome = null;
    for (;;) {
      try {
        outcome = await casePJourneyOutcome(page, GENE_SYMBOL);
      } catch {
        outcome = null; // context destroyed mid-commit — retry
      }
      if (outcome !== null && outcome.errH1) {
        // The pre-fix RED observable (§10.4 pin): let the error state's own
        // URL rewrite settle onto the pinned shape (a real observable wait,
        // bounded), then snapshot — the reads complete well inside the
        // pinned ~54–61 s stability window (renderer death after that is
        // the defect's own spin, never chased).
        await page
          .waitForFunction(
            (shape) => window.location.href.startsWith(shape),
            ERROR_STATE_URL_SHAPE,
            { timeout: 5_000 },
          )
          .catch(() => {});
        const snap = await casePJourneyOutcome(page, GENE_SYMBOL).catch(() => outcome);
        fail(
          `P: organic throttled journey — the ERROR STATE rendered on the search→report journey (the live Track-2 defect): error-state h1.title "${ERROR_STATE_TITLE}" observed (error <dl> ${snap.errDl === 1 ? 'rendered' : `found ×${snap.errDl}`}, error-time URL "${snap.href}" — the …#!/error/ shape, document.title "${snap.title}" stays the shell's plural static per Corrections 2026-11-23 #1) — a benign superseded/ignored rejection class reached the error state through the blanket 2023 onError hook instead of the report rendering; W2 (isHardTransitionError suppression at the report boot seam) is the fix under test`,
        );
        return;
      }
      if (outcome !== null && outcome.geneH1) {
        break; // the report rendered — continue to the post-fix assertions
      }
      if (Date.now() >= outcomeDeadline) {
        const last = outcome ?? { href: page.url() };
        fail(
          `P: organic throttled journey — neither the report (h1.gene-symbol "${GENE_SYMBOL}") nor the error state appeared within F6_THROTTLE_LOAD_MS=${CASE_P_THROTTLE_LOAD_MS}ms of the result click (last read: bar "${last.href}") — the throttled boot produced no observable outcome (environment/navigation failure class, not the defect's error page)`,
        );
        return;
      }
      await page.waitForTimeout(100);
    }
    // The report rendered. No-error-state confirmation (Corrections #1
    // observables — immediate check: the race above already proved neither
    // observable pre-existed; a late hard error would surface here).
    const post = await casePJourneyOutcome(page, GENE_SYMBOL);
    if (post.errH1 || post.errDl > 0 || post.href.includes('#!/error/')) {
      fail(
        `P: organic throttled journey — error-state observables present alongside the rendered report: h1.title "${post.errH1s}", error <dl> ×${post.errDl}, bar "${post.href}" — the error state must be entirely absent post-fix`,
      );
      return;
    }
    pass(
      `P: organic throttled journey — the report rendered ("${GENE_SYMBOL}") with NO error state (no h1.title "${ERROR_STATE_TITLE}", no error <dl>, no …#!/error/ URL)`,
    );
    // The bar settles byte-exact at the path form (case A's conversion on
    // the throttled boot; settle-confirmed per the house form).
    try {
      await waitForSettledBar(page, ID_PATH_URL, CASE_L_SETTLE_CONFIRM_MS, SETTLED_TIMEOUT_MS);
    } catch {
      const state = await settledStateSnapshot(page);
      fail(
        `P: organic throttled journey — the bar never settled at the byte-exact path form after the report rendered: ${state}`,
      );
      return;
    }
    const canonicalOk = await assertSingleCanonical(
      report,
      page,
      'P',
      `throttled-journey report carries the path-form canonical`,
      ID_PATH_URL,
      SETTLED_TIMEOUT_MS,
    );
    if (!canonicalOk) {
      return;
    }
    const noNoindexOk = await assertZeroNoindex(
      report,
      page,
      'P',
      `throttled-journey report carries no noindex`,
      SETTLED_TIMEOUT_MS,
    );
    if (!noNoindexOk) {
      return;
    }
    // Throttle OFF (the acceptance's explicit step — the canonical disable
    // form; the twin below rides a fresh page whose session was never
    // throttled, this reset is the belt).
    await cdp
      .send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 0,
        downloadThroughput: -1,
        uploadThroughput: -1,
      })
      .catch(() => {});
    pass(
      `P: organic throttled journey — bar settled byte-exact "${ID_PATH_URL}", single canonical, no noindex, throttle off`,
    );
    note(
      `P: trigger provenance ORGANIC (runbook §10.4 pin: the Fast-3G-class profile reproduced the error page 3/3 pre-fix; the spec's synthetic-interleave fallback disposition did NOT fire) — profile offline=false latency=${CASE_P_THROTTLE_LATENCY_MS}ms downloadThroughput=${CASE_P_THROTTLE_DOWNLOAD_BPS}B/s uploadThroughput=${CASE_P_THROTTLE_UPLOAD_BPS}B/s, env-tunable F6_THROTTLE_LATENCY_MS/F6_THROTTLE_DOWNLOAD_BPS/F6_THROTTLE_UPLOAD_BPS (+ F6_THROTTLE_LOAD_MS budget), cold-cache dedicated context`,
    );
    // --- the error-state boot-class twin (GREEN-ON-ARRIVAL, labeled) ------
    // The type-6/4 CGI class must STILL redirect to the error state post-W2
    // (the spec's legitimate-purpose pin; the karma matrix was the committed
    // RED in Task 3 — this leg is the boundary confirmation). Malformed-ID
    // fresh boot, the spec's own example form; unthrottled (the CGI
    // hard-error class is network-independent — the throttle dimension is
    // the organic leg's alone).
    const twin = await context.newPage();
    await twin.goto(CASE_P_TWIN_MALFORMED_ID_URL, { timeout: FIRST_LOAD_TIMEOUT_MS });
    try {
      await twin.waitForFunction(
        (expected) => {
          const h1 = document.querySelector('#main > h1.title');
          return (
            h1 !== null &&
            h1.textContent.trim() === expected &&
            document.querySelectorAll('#main > h1.title + dl').length === 1
          );
        },
        ERROR_STATE_TITLE,
        { timeout: FIRST_LOAD_TIMEOUT_MS },
      );
    } catch {
      const href = twin.url();
      fail(
        `P: error-state boot-class twin (green-on-arrival) — the error state did NOT render for the malformed-ID CGI class (${CASE_P_TWIN_MALFORMED_ID_URL} → CGI 400 → type-6/4): no h1.title "${ERROR_STATE_TITLE}" + error <dl> within ${FIRST_LOAD_TIMEOUT_MS}ms (bar "${href}") — W2 over-suppression of the hard class (the error state's legitimate purpose must survive the filter)`,
      );
      return;
    }
    const twinHref = twin.url();
    if (!twinHref.startsWith(ERROR_STATE_URL_SHAPE)) {
      fail(
        `P: error-state boot-class twin (green-on-arrival) — the error state rendered but the URL is not the pinned error-time shape: bar "${twinHref}" (expected the shape prefix "${ERROR_STATE_URL_SHAPE}")`,
      );
      return;
    }
    pass(
      `P: error-state boot-class twin (GREEN-ON-ARRIVAL, labeled — the karma matrix was Task 3's committed RED) — the error state still renders post-W2: h1.title "${ERROR_STATE_TITLE}", error <dl> rendered, URL "${twinHref}"`,
    );
    note(
      'P: binding (F6 post-redeploy live-defects hotfix Track 2, W2) — the throttled search→report boot must render the report, never the error state: benign superseded/ignored rejections are ui-router CONTROL FLOW (a newer transition won), not errors; the type-6/4 CGI class KEEPS redirecting (the twin leg) — suppression is class-scoped at the report boot seam, never blanket',
    );
  } finally {
    await context.close().catch(() => {});
  }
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
    ['K', 'scoping pins (raw fetch: genegroup shell 200 via F11\'s fallback — the shipped 404 expectation superseded, Correction (3), landed 2026-12-02; site path 200)', () => caseK()],
    ['L', 'post-settle re-entry battery (Task-1 pinned triggers a–d)', (page) => caseL(page), newPage],
    ['M', `≥60s load-and-hold soak (F6_HOLD_MS, excursion count recorded)`, (page) => caseM(page), newPage],
    ['N', 'back/forward walk (right record at every stop; TE-P3-4)', (page) => caseN(page), newPage],
    ['O', 'standing-mismatch trigger battery + channel leg (W1; §10.3/§10.4; Corrections 2026-11-23 #3)', (page) => caseO(page), newPage],
    ['P', 'throttled-network twin: organic search→report journey + error-state boot-class twin (W2; §10.4 pin; Corrections 2026-11-23 #1)', (page) => caseP(page), newPage],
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
