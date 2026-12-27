import json
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

from gui_server import Handler, simulate


class GuiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.url = f"http://127.0.0.1:{cls.server.server_port}"

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()

    def request(self, path, body=None):
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(self.url + path, data=data,
                                     headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=15) as response:
            return json.load(response)

    def test_catalog_and_health(self):
        self.assertEqual(self.request("/api/health")["app"], "cachelab")
        self.assertEqual(len(self.request("/api/catalog")), 12)
        self.assertEqual(len(self.request("/api/results")), 336)

    def test_live_run_and_batch(self):
        meta = self.request("/api/import", {"name": "Test", "text": "R,0x1000\nW,0x1004\nR,0x1040"})
        job = {"trace": meta["trace_file"], "config": {"capacity": 64, "block_size": 16,
               "organization": "direct_mapped", "ways": 1, "policy": "LRU"}}
        result = self.request("/api/run", job)
        self.assertEqual((result["hits"], result["misses"]), (1, 2))
        self.assertEqual(sum(b["accesses"] for b in result["timeline"]), 3)
        self.assertEqual(result["preview"][1]["hit"], True)
        self.assertEqual(sum(g["used"] for g in result["occupancy"]), 1)
        self.assertEqual(self.request("/api/batch", {"jobs": [job]})[0]["hits"], 1)

    def test_invalid_requests(self):
        for path, body in [
            ("/api/import", {"text": "R,negative"}),
            ("/api/run", {"trace": "../secret", "config": {}}),
            ("/api/run", {"trace": "array_n50000.trace", "config": {"capacity": 33}}),
            ("/api/batch", {"jobs": []}),
        ]:
            with self.assertRaises(urllib.error.HTTPError) as error:
                self.request(path, body)
            self.assertEqual(error.exception.code, 400)


if __name__ == "__main__":
    unittest.main()
