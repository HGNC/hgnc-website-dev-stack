#!/bin/bash
SOURCE_SOLR_HOST='wp-p2m-66.ebi.ac.uk'
SOLR_CHUNK_SIZE=10000
DUMP_DIR='./xml/'

indexesfile='solr-indexes.txt'
for index in `cat $indexesfile`; do
  solrurl="http://${SOURCE_SOLR_HOST}:8983/solr/$index/select?indent=on&q=*:*&wt=xml"
  curl "${solrurl}&rows=10" -o ./tmp/$index.xml
  numfound=`grep -i numfound ./tmp/$index.xml | sed -e 's/.*numFound=\"\([0-9]*\)\".*/\1/'`
  chunks=$(expr $numfound / $SOLR_CHUNK_SIZE )
  # echo "Chunks $chunks; Numfound: $numfound";
  for chunk in $( eval echo {0..$chunks}); do
    start_at=$(expr $chunk \* $SOLR_CHUNK_SIZE )
    curl "${solrurl}&rows=${SOLR_CHUNK_SIZE}&start=${start_at}" -o ${DUMP_DIR}solr/${index}_${chunk}.xml
    sed -i '' 's/<long name="_version_">[[:digit:]]*<\/long>//' ${DUMP_DIR}solr/${index}_${chunk}.xml
    sed -i '' -e '/str name="uuid"/d' ${DUMP_DIR}solr/${index}_${chunk}.xml
  done
  rm ./tmp/$index.xml
done