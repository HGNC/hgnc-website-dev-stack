# hgnc-website-dev-stack

Docker development environment for genenames.org

__To set up the project:__

cd into your working directory
```bash
git clone https://github.com/HGNC/hgnc-website-dev-stack.git;
cd hgnc-website-dev-stack/server;
git clone -b dev https://github.com/HGNC/hgnc-website-container.git;
cd ..
docker-compose up --build
```

Then in a new terminal
```bash
cd docker-genenames-dev;
docker exec -it hgnc-website-dev-stack_webserver_1 bash;
cd genenames_jekyll
npm install;
cd app/cpan;
cpanm -L . --installdeps .
cd ../..
gulp build-dev
```


Open a browser such as chrome and go to [http://localhost:8000/](http://localhost:8000)
