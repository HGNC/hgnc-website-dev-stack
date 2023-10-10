#!/usr/bin/env python3
import json
import sys
import math
from urllib.request import urlopen

select_url = "http://wp-p1m2-66.ebi.ac.uk:8983/solr/hgnc/select?indent=on&q=*:*"
select_response = urlopen(select_url + "&rows=0&wt=json")
num_found: int = 0
if select_response.getcode() == 200:
    response: object = json.loads(select_response.read().decode('utf-8'))
    num_found = response['response']['numFound']
else:
    print("Error receiving count", select_response.getcode())
    sys.exit(500)

schema_response = urlopen(
    "http://wp-p1m2-66.ebi.ac.uk:8983/solr/hgnc/schema?wt=json"
)

keep_fields: list = []
if schema_response.getcode() == 200:
    schema_result: object = json.loads(schema_response.read().decode('utf-8'))
    fields: list = schema_result['schema']['fields']
    for field in fields:
        if field['name'].startswith('_'):
            continue
        keep_fields.append(field['name'])
    copy_fields: list = schema_result['schema']['copyFields']
    for copy_field in copy_fields:
        keep_fields.remove(copy_field['dest'])
else:
    print("Error receiving schema", schema_response.getcode())
    sys.exit(500)

chunks: int = math.ceil(num_found / 10000)
for i in range(0, chunks):
    source_file = open("./json/hgnc_" + str(i) + ".json", 'w')
    start_at: int = i * 10000
    chunk_url: str = select_url + "&rows=10000&start=" \
        + str(start_at) + "&wt=json&fl=" + ",".join(keep_fields)
    chunk_response = urlopen(chunk_url)
    if chunk_response.getcode() == 200:
        chunk_result: object = json.loads(chunk_response.read().decode('utf-8'))
        chunk_docs: list = chunk_result['response']['docs']
        print(json.dumps(chunk_docs, indent=4), file=source_file)
    else:
        print("Error receiving chunk", chunk_response.getcode())
        source_file.close()
        sys.exit(500)
    source_file.close()