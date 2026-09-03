# Spec: Migrate reCAPTCHA v2 → reCAPTCHA Enterprise (GCP Fraud Defence)

## Context

Google is sunsetting the classic v2 flow. `siteverify` and the `angular-no-captcha`
checkbox widget are replaced by reCAPTCHA Enterprise (GCP Fraud Defence):

- **Frontend**: `enterprise.js` is loaded via Google Tag Manager. On submit the
  controller calls `grecaptcha.enterprise.execute(SITE_KEY, {action})` and posts
  the resulting token with the form.
- **Backend**: `HGNC::CaptchaForm` must verify tokens via the Create Assessment
  REST API instead of `siteverify`.

Decision (user): server accepts a submission when `tokenProperties.valid` is true
**and** `tokenProperties.action` matches the expected action. No score threshold.

## Environment

Replaces `HGNC_RECAPTCHA_SECRET` (v2 secret) everywhere (jekyll.conf PerlPassEnv,
docker-compose, sample.env):

- `HGNC_RECAPTCHA_PROJECT_ID` — GCP project id for the assessment URL
- `HGNC_RECAPTCHA_API_KEY`    — API key (query param `?key=`)
- `HGNC_RECAPTCHA_SITE_KEY`   — public Enterprise site key (sent in the event)

The public site key used by the browser lives in `app.constants.js` (as today).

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

1. **Server-side assessment verification**
   Rewrite `t/captcha_form.t` for the assessments endpoint (env vars, JSON body,
   valid/action verdicts), then update `CaptchaForm.pm`.
   - Verify: `cd server/hgnc/app && prove -l t/captcha_form.t` (fails RED, then GREEN)
2. **Env wiring**
   Update `t/captcha_env_wiring.t` to pin the three new env vars through
   jekyll.conf + docker-compose; update `sample.env`.
   - Verify: `prove -l t/captcha_env_wiring.t`
3. **Feedback frontend: execute() flow**
   Rewrite feedback controller specs for `grecaptcha.enterprise.execute`, then
   update `feedback.controller.js` (drop widget/`gRecaptchaResponse`/`noCaptchaCtrl`),
   `feedback/index.js` (drop `angular-no-captcha`), `app.constants.js` (new site key),
   delete `feedback.config.js`; align `cgi-bin/contact/feedback` param name to
   `g-recaptcha-response`.
   - Verify: karma feedback specs pass
4. **Request-symbol frontend (mirror of 3)**
   Same change for `request-symbol` controller/spec/index/config/layout,
   `CaptchaForm/RequestSymbol.pm` (`expected_action => 'request_symbol'`),
   `cgi-bin/contact/request-symbol` param name; drop `angular-no-captcha` from
   `package.json`.
   - Verify: karma request-symbol specs pass

## Out of scope

- Score thresholds (may be added later behind an env var).
- GTM tag configuration (user-owned; script URL must include `?render=<SITE_KEY>`).
