# hgnc-website-dev-stack

Docker development environment for genenames.org

__To set up the project:__

cd into your working directory
```bash
git clone https://github.com/HGNC/hgnc-website-dev-stack.git;
cd hgnc-website-dev-stack;
git clone -b dev https://github.com/HGNC/hgnc-website-container.git server;
cd server
git submodule update --init --recursive
cd ..
docker-compose up --build
```

Then in a new terminal
```bash
cd docker-genenames-dev;
docker exec -it hgnc-website-dev-stack-webserver-1 bash;
cd hgnc
apachectl start
```


Open a browser such as chrome and go to [http://localhost:8079/](http://localhost:8079)

__How to use the stack:__
```
hgnc-website-dev-stack/
├─ server/ (Contains [hgnc-website-container](https://github.com/HGNC/hgnc-website-container/tree/dev) project)
│  ├─ build.sh (builds the environment of the container)
│  ├─ Dockerfile (Controls the building of the server container)
│  ├─ conf.d/
│  │  ├─ jekyll.conf (controls how apache2 behaves)
│  │
│  ├─ hgnc/ (Contains the [genenames_jekyll - cloud-dev branch](https://github.com/HGNC/genenames_jekyll/tree/cloud-dev) project)
│  │  ├─ .vscode/
│  │  ├─ app/ (Contains the src code for HGNC)
│  │  ├─ dist/ (Contains [genenames_jekyll - cloud-live branch](https://github.com/HGNC/genenames_jekyll/tree/cloud-live))
│  │  ├─ .gitignore
│  │  ├─ .gitmodules
│  │  ├─ .jshintrc
│  │  ├─ README.md
│  │  ├─ _config.build.yml
│  │  ├─ _config.yml
│  │  ├─ gulpfile.js (Controls the building of the dev and live builds)
│  │  ├─ karma.conf.js
│  │  ├─ package-lock.json
│  │  ├─ package.json
│  │
│  ├─ README.md (README for the [hgnc-website-container](https://github.com/HGNC/hgnc-website-container/tree/dev) project)
│
├─ solr/ (Solr files ignore for development of HGNC)
│  ├─ ...
│
├─ sql/ (SQL files ignore for development of HGNC
│  ├─ ...
│
├─ docker-compose.yml
├─ README.md
```

Development of the HGNC code is conducted as described in the [hgnc-website-container README](https://github.com/HGNC/hgnc-website-container/blob/dev/README.md).
