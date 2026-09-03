# Spec: HGNC live stack reCAPTCHA Enterprise env wiring

## Context

Follow-up to the vgnc-website-dev-stack spec `recaptcha-enterprise-migration.md`.
The container's `hgnc-live` branch already carries the Enterprise
`CaptchaForm.pm` (reads `HGNC_RECAPTCHA_PROJECT_ID/API_KEY/SITE_KEY` from
`%ENV`, verified by the passing `t/captcha_form.t`), but the wiring never
followed: deployed as-is, every contact-form submit croaks on the missing env
var. Unlike dev (per-vhost `PerlPassEnv` in `jekyll.conf`), live uses a single
**global** `PerlPassEnv` block in `conf.d/live_templ.conf`, and the ported
`t/captcha_env_wiring.t` still points at dev-layout paths, so the drift guard
itself dies.

## Tasks

1. **Live env-wiring drift guard (RED → GREEN)**
   Rewrite `hgnc-live/t/captcha_env_wiring.t` for the live layout:
   conf `$Bin/../../conf.d/live_templ.conf` with **1** (global block, not 2
   per-vhost) `PerlPassEnv HGNC_RECAPTCHA_*` each; live `docker-compose.yml`
   list-form `- HGNC_RECAPTCHA_PROJECT_ID=${HGNC_RECAPTCHA_PROJECT_ID}`
   entries; `sample.env` documenting all three.
   - Verify: `cd server/hgnc-live && prove t/captcha_env_wiring.t` (RED, then
     GREEN with `live_templ.conf`, `docker-compose.yml`, `sample.env` updated)
2. **cloud-blueprints-live terraform (prep only, user applies)**
   Add `HGNC_RECAPTCHA_*` env to the `hgnc` Cloud Run service and
   `VGNC_RECAPTCHA_*` to the `vgnc` service: project id + site key as plain
   values, API keys via `google_secret_manager_secret_version_access` data
   sources (existing `DB_PASS` pattern). User creates the secrets and
   reviews/applies.
   - Verify: `terraform fmt -check` + `terraform validate` in cloud-blueprints-live

## Out of scope

- Deploying anything (terraform apply, image builds) — user-gated.
- The dev stack (done) and the vgnc live container branch (no captcha code
  there yet; the vgnc Cloud Run service env is added ahead of it).
