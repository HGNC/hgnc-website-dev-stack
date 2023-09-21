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
