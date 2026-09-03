# Spec: Migrate VGNC reCAPTCHA v2 → reCAPTCHA Enterprise (port of hgnc-website-dev-stack)

## Context

Port of the HGNC migration (see hgnc-website-dev-stack `.ai/specs/recaptcha-enterprise-migration.md`).
Google is sunsetting the classic v2 flow. `siteverify` and the `angular-no-captcha`
checkbox widget are replaced by reCAPTCHA Enterprise (GCP Fraud Defence):

- **Frontend**: `enterprise.js` is loaded via Google Tag Manager. On submit the
  controller calls `grecaptcha.enterprise.execute(SITE_KEY, {action})` and posts
  the resulting token with the form.
- **Backend**: `HGNC::CaptchaForm` (the role shared by the VGNC form classes)
  must verify tokens via the Create Assessment REST API instead of `siteverify`.

Decision (user): server accepts a submission when `tokenProperties.valid` is true
**and** `tokenProperties.action` matches the expected action. No score threshold.

Decision (user): unlike HGNC, the env vars are **VGNC_-prefixed** so each stack
names its own credentials:

- `VGNC_RECAPTCHA_PROJECT_ID` — GCP project id for the assessment URL
- `VGNC_RECAPTCHA_API_KEY`    — API key (query param `?key=`)
- `VGNC_RECAPTCHA_SITE_KEY`   — public Enterprise site key (sent in the event)

The public site key used by the browser lives in `app.constants.js` **as a
placeholder** until the new GCP key is created (user action; see Out of scope).

VGNC-specific shape differences kept intact (not ported from HGNC): feedback form
has no `changes` field; request-symbol form has `species`/`speciesList` and the
controller is registered as `vgncRequestSymbolCtrl`; services post to VGNC
formspark endpoints; legacy dead `HGNC::CaptchaForm::{Feedback,RequestSymbol}.pm`
copies in `app/lib/perl5/HGNC/` are left untouched.

## API shapes

Request:
```
POST https://recaptchaenterprise.googleapis.com/v1/projects/<PROJECT_ID>/assessments?key=<API_KEY>
Content-Type: application/json
{"event":{"token":"...","siteKey":"...","expectedAction":"feedback"}}
```

Response fields used: `tokenProperties.valid`, `tokenProperties.action`.

Actions: `feedback` (feedback form), `request_symbol` (symbol request form).

## Tasks

Perl tests live in `server/vgnc/t/` (VGNC convention), not `app/t/` (HGNC
convention); lib path is `app/lib/perl5` via FindBin.

1. **Server-side assessment verification**
   Write `t/captcha-form.t` (RED): pins no hardcoded credentials / no
   `siteverify` endpoint, croak on missing/empty `VGNC_RECAPTCHA_*` env vars,
   assessment request shape, valid/action-mismatch/missing-token verdicts, and
   `VGNC::CaptchaForm::RequestSymbol` overriding `expected_action` to
   `request_symbol`. Then rewrite `app/lib/perl5/HGNC/CaptchaForm.pm` (drop
   `JSON::Tiny` for `JSON`, as HGNC did; `libjson-perl` already in build.sh) and
   add the `+expected_action` override to `app/lib/perl5/VGNC/CaptchaForm/RequestSymbol.pm`.
   - Verify: `cd server/vgnc && prove t/captcha-form.t` (fails RED, then GREEN)
2. **Env wiring**
   Write `t/captcha-env-wiring.t` (RED): pins `PerlPassEnv VGNC_RECAPTCHA_*` in
   **both** vhosts of `server/conf.d/jekyll.conf`, the three vars passed to
   `webserver-vgnc-dev` in `docker-compose.yml`, and documented in `sample.env`
   (new file, stack root). Unlike HGNC's map-form entries, VGNC compose uses
   list form: `- VGNC_RECAPTCHA_PROJECT_ID=${VGNC_RECAPTCHA_PROJECT_ID}`.
   - Verify: `cd server/vgnc && prove t/captcha-env-wiring.t`
3. **Karma runner + feedback frontend: execute() flow**
   Port `karma.conf.js` from HGNC (VGNC has specs but no runner config). Write
   `feedback.spec.js` (RED) for `grecaptcha.enterprise.execute` with VGNC fields
   (no `changes`), then update `feedback.controller.js` (drop widget/
   `gRecaptchaResponse`/`noCaptchaCtrl`/`captchaError`), `feedback/index.js`
   (drop `angular-no-captcha`), `app.constants.js` (Enterprise site key
   placeholder + comment), delete `feedback.config.js`, remove the `<no-captcha>`
   block from `_layouts/feedback.html`, align `cgi-bin/contact/feedback` param
   name to `g-recaptcha-response`.
   - Verify: `cd server/vgnc && npx karma start karma.conf.js` (feedback specs green)
4. **Request-symbol frontend (mirror of 3)**
   Same change for `request-symbol` controller/spec/index/layout,
   `cgi-bin/contact/request-symbol` param name; drop `angular-no-captcha` from
   `package.json` + lockfile.
   - Verify: karma request-symbol specs pass

## Out of scope

- **User actions after merge**: create the reCAPTCHA Enterprise key on GCP
  (site key for the VGNC domains + API key in the chosen project), fill
  `sample.env` → `.env` and replace the placeholder in `app.constants.js`; add
  the GTM tag to container `GTM-TXRWGFB` loading
  `https://www.google.com/recaptcha/enterprise.js?render=<SITE_KEY>` (HGNC loads
  it via its GTM container; the controller degrades to a failure modal when the
  script is absent).
- Score thresholds (may be added later behind an env var).
- `vgnc/dist` build-artifact submodule rebuild (release pipeline).
- Fixing pre-existing stale VGNC karma specs unrelated to captcha.
