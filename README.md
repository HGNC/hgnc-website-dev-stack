# hgnc-website-dev-stack

Docker development environment for genenames.org

__To set up the project:__

cd into your working directory
```bash
git clone https://github.com/HGNC/hgnc-website-dev-stack.git;
cd hgnc-website-dev-stack;
git submodule update --init --recursive
docker-compose up --build
```

Open a browser such as chrome and go to [http://localhost:8079/](http://localhost:8079)

__To verify the running stack:__

```bash
./scripts/stack-proof.sh
```

Brings the stack up if needed (idempotently — it never tears anything down) and asserts mysql health + the `pub_hgnc` table, a 200 with rendered content on [http://localhost:8079/](http://localhost:8079), and the Perl `prove` suite. Exits 0 only when all three hold — re-run it after every submodule pointer bump.

__Canonical gates (specs F2/F3):__

```bash
node scripts/r5c/group-canonical.mjs
node scripts/r5c/symbol-canonical.mjs
cd server/hgnc && FIREFOX_BIN=/Applications/Firefox.app/Contents/MacOS/firefox npx karma start karma-canonical.conf.js
```

The gates for the canonical-link work, run from the superproject root with the stack on :8079 (`npm ci` once installs Playwright). `scripts/r5c/group-canonical.mjs` is the R5c acceptance slice — seven headless-Chrome cases (A–G) over the genegroup app, driving the system Google Chrome via Playwright (`channel: 'chrome'`, no browser download). Its wait budgets are env-tunable for slow hosts: `R5C_FIRST_LOAD_MS` (default 30000 — initial bundle fetch + AngularJS boot) and `R5C_SETTLED_MS` (default 15000 — post-boot transitions and assertions); both accept canonical positive integers only — anything else exits 2 before any browser or network activity. The scoped karma run covers the canonical unit specs (the full suite has pre-existing baseline failures); on macOS it needs `FIREFOX_BIN` (path of record: `/Applications/Firefox.app/Contents/MacOS/firefox` — karma-firefox-launcher cannot find Firefox by itself), and on untrusted networks prefer `LISTEN_ADDR=127.0.0.1` so the karma server binds loopback instead of 0.0.0.0. The symbol-slice gate `node scripts/r5c/symbol-canonical.mjs` (spec F3) runs the same way — ten headless-Chrome cases (A–J) over the symbol-report app with the same `R5C_*_MS` wait knobs and the same exit semantics (0 all pass / 1 case failure / 2 harness or environment error).

__How to use the stack:__


hgnc-website-dev-stack/  
├─ server/ (Contains [hgnc-website-container](https://github.com/HGNC/hgnc-website-container/tree/dev) project)  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ build.sh (builds the environment of the container)  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ Dockerfile (Controls the building of the server container)  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ conf.d/  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ jekyll.conf (controls how apache2 behaves)  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ hgnc/
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ .vscode/  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ app/ (Contains the src code for HGNC)  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ dist/ (Contains [genenames_jekyll - cloud-live branch](https://github.com/HGNC/genenames_jekyll/tree/cloud-live))  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ .gitignore  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ .gitmodules  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ .jshintrc  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ README.md  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ _config.build.yml  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ _config.yml  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ gulpfile.js (Controls the building of the dev and live builds)  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ karma.conf.js  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ package-lock.json  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ package.json  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ README.md (README for the [hgnc-website-container](https://github.com/HGNC/hgnc-website-container/tree/dev) project)  
&nbsp;│  
├─ solr/ (Solr files ignore for development of HGNC)  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ ...  
&nbsp;│  
├─ sql/ (SQL files ignore for development of HGNC  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ ...  
&nbsp;│  
├─ docker-compose.yml  
├─ README.md  

Development of the HGNC code is conducted as described in the [hgnc-website-container README](https://github.com/HGNC/hgnc-website-container/blob/dev/README.md).
