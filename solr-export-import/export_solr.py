#!/usr/bin/env python3
import sys
import getopt
import json
import math
from urllib.request import urlopen


class SolrExporter:

    def __init__(self, server, port, core) -> None:
        self.server = server
        self.port = port
        self.core = core

    def _build_url(self) -> str:
        return f"http://{self.server}:{self.port}/solr/{self.core}/select?" \
            "indent=on&q=*:*"

    def _get_num_found(self) -> int:
        select_url = self._build_url()
        select_response = urlopen(select_url + "&rows=0&wt=json")
        num_found: int = 0
        if select_response.getcode() == 200:
            response: object = json.loads(
                select_response.read().decode('utf-8')
            )
            num_found = response['response']['numFound']
        else:
            print("Error receiving count", select_response.getcode())
            sys.exit(500)
        return num_found

    def _get_keep_fields(self) -> list:
        schema_response = urlopen(
            f"http://{self.server}:{self.port}/solr/{self.core}/schema?wt=json"
        )
        keep_fields: list = []
        if schema_response.getcode() == 200:
            schema_result: object = json.loads(
                schema_response.read().decode('utf-8')
            )
            fields: list = schema_result['schema']['fields']
            for field in fields:
                if field['name'].startswith('_'):
                    continue
                keep_fields.append(field['name'])
            copy_fields: list = schema_result['schema']['copyFields']
            for copy_field in copy_fields:
                if copy_field['dest'] in keep_fields:
                    keep_fields.remove(copy_field['dest'])
        else:
            print("Error receiving schema", schema_response.getcode())
            sys.exit(500)
        return keep_fields

    def _get_chunks(self) -> int:
        num_found = self._get_num_found()
        chunks: int = math.ceil(num_found / 10000)
        return chunks

    def export(self) -> None:
        chunks = self._get_chunks()
        keep_fields = self._get_keep_fields()
        for i in range(0, chunks):
            source_file = open(f"./json/{self.core}_{str(i)}.json", 'w')
            start_at: int = i * 10000
            chunk_url: str = self._build_url() + "&rows=10000&start=" \
                + str(start_at) + "&wt=json&fl=" + ",".join(keep_fields)
            chunk_response = urlopen(chunk_url)
            if chunk_response.getcode() == 200:
                chunk_result: object = json.loads(
                    chunk_response.read().decode('utf-8')
                )
                chunk_docs: list = chunk_result['response']['docs']
                print(json.dumps(chunk_docs, indent=4), file=source_file)
            else:
                print("Error receiving chunk", chunk_response.getcode())
                source_file.close()
                sys.exit(500)
            source_file.close()


def main(argv):
    # wp-p1m2-66.ebi.ac.uk
    solr_server: str = ""
    # 8983
    solr_port: str = ""
    # hgnc
    solr_core: str = ""
    opts, args = getopt.getopt(argv, "hs:p:c:", ["server=", "port=", "core="])
    for opt, arg in opts:
        if opt == '-h':
            print("export_solr.py -s <server> -p <port> -c <core>")
            sys.exit()
        elif opt in ("-s", "--server"):
            solr_server = arg
        elif opt in ("-p", "--port"):
            solr_port = arg
        elif opt in ("-c", "--core"):
            solr_core = arg
    if solr_server == "" or solr_port == "" or solr_core == "":
        print("export_solr.py -s <server> -p <port> -c <core>")
        sys.exit(400)
    SolrExporter(solr_server, solr_port, solr_core).export()


if __name__ == "__main__":
    main(sys.argv[1:])
