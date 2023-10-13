# hgnc-website-dev-stack (branch vgnc-dev)

Docker development environment for vertebrate.genenames.org

__To set up the project:__

cd into your development directory
```bash
git clone -b vgnc-dev https://github.com/HGNC/hgnc-website-dev-stack.git vgnc-website-dev-stack;
cd vgnc-website-dev-stack;
git submodule update --init --recursive
docker-compose up
```

Open a browser such as chrome and go to [http://localhost:8079/](http://localhost:8079)

__How to use the stack:__


hgnc-website-dev-stack/  
├─ server/ (Contains [hgnc-website-container](https://github.com/HGNC/hgnc-website-container/tree/dev) project)  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ build.sh (builds the environment of the container)  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ Dockerfile (Controls the building of the server container)  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ conf.d/  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ jekyll.conf (controls how apache2 behaves)  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ hgnc/ (Contains the [genenames_jekyll - cloud-dev branch](https://github.com/HGNC/genenames_jekyll/tree/cloud-dev) project)  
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
