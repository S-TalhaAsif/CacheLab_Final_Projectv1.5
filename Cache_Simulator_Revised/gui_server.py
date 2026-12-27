"""Local, dependency-free HTTP interface for the cache simulator."""
import argparse
import csv
import hashlib
import json
import threading
import urllib.error
import urllib.request
import webbrowser
from functools import lru_cache
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

from cache_simulator import CacheConfig, CacheSimulator

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "gui"
CUSTOM = {}
MAX_BODY = 3 * 1024 * 1024


def read_csv(path):
    with path.open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


CATALOG = {r["trace_file"]: r for r in read_csv(ROOT / "results/trace_inventory.csv")}


@lru_cache(maxsize=16)
def load_trace(name):
    if name in CUSTOM:
        return CUSTOM[name]["events"]
    if name not in CATALOG:
        raise ValueError("Unknown trace")
    events = []
    with (ROOT / "traces" / name).open(encoding="utf-8") as f:
        for line in f:
            if line.strip() and not line.startswith("#"):
                op, address = line.strip().split(",", 1)
                events.append((op.strip().upper(), int(address.strip(), 0)))
    return events


def parse_config(raw):
    capacity = int(raw.get("capacity", 16384))
    block = int(raw.get("block_size", 32))
    ways = int(raw.get("ways", 4))
    if not 16 <= capacity <= 1048576 or not 1 <= block <= 4096 or not 1 <= ways <= 16384:
        raise ValueError("Configuration is outside the supported range")
    config = CacheConfig(capacity, block, raw.get("organization", "set_associative"),
                         ways, raw.get("policy", "LRU"), int(raw.get("seed", 7)))
    if capacity // block > 65536:
        raise ValueError("Maximum 65,536 cache lines")
    return config


def simulate(name, raw, detail=True):
    events = load_trace(name)
    config = parse_config(raw)
    sim = CacheSimulator(config)
    count = len(events)
    buckets = min(80, count) if detail else 0
    timeline = [dict(accesses=0, hits=0, misses=0) for _ in range(buckets)]
    preview = []
    for i, (op, address) in enumerate(events):
        if detail and i < 256:
            block = address // config.block_size
            index, tag = block % sim.num_sets, block // sim.num_sets
            lines = sim.sets[index]
            before = set(lines) if lines else set()
        hit = sim.access(op, address)
        if detail:
            bucket = timeline[min(buckets - 1, i * buckets // count)]
            bucket["accesses"] += 1
            bucket["hits" if hit else "misses"] += 1
            if i < 256:
                after = sim.sets[index]
                removed = before.difference(after) if not hit else set()
                preview.append(dict(step=i + 1, op=op, address=hex(address), block=block,
                                    index=index, tag=tag, hit=hit, occupied=len(after),
                                    evicted=next(iter(removed), None)))
    result = dict(trace=name, config=dict(capacity=config.capacity, block_size=config.block_size,
                  organization=config.organization, ways=sim.ways, policy=config.replacement,
                  seed=config.seed), sets=sim.num_sets, lines=sim.ways * sim.num_sets,
                  **sim.statistics())
    if detail:
        # Group sets for readable visualization even for very large caches.
        groups = min(64, sim.num_sets)
        occupancy = []
        for g in range(groups):
            start = g * sim.num_sets // groups
            end = (g + 1) * sim.num_sets // groups
            used = sum(len(s) if s else 0 for s in sim.sets[start:end])
            occupancy.append(dict(start=start, end=end - 1, used=used,
                                  total=(end - start) * sim.ways))
        result.update(timeline=timeline, preview=preview, occupancy=occupancy)
    return result


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB), **kwargs)

    def send_json(self, data, status=200):
        payload = json.dumps(data, separators=(",", ":")).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/health":
            self.send_json({"app": "cachelab", "version": 1})
        elif path == "/api/catalog":
            self.send_json(list(CATALOG.values()) + [v["meta"] for v in CUSTOM.values()])
        elif path == "/api/results":
            self.send_json(read_csv(ROOT / "results/experiments.csv"))
        elif path.startswith("/api/"):
            self.send_json({"error": "Unknown endpoint"}, 404)
        else:
            super().do_GET()

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > MAX_BODY:
                raise ValueError("Request must be between 1 byte and 3 MiB")
            body = json.loads(self.rfile.read(length))
            path = urlparse(self.path).path
            if path == "/api/run":
                self.send_json(simulate(body["trace"], body.get("config", {})))
            elif path == "/api/batch":
                jobs = body.get("jobs", [])
                if not 1 <= len(jobs) <= 12:
                    raise ValueError("Batch must contain 1 to 12 jobs")
                self.send_json([simulate(j["trace"], j.get("config", {}), False) for j in jobs])
            elif path == "/api/import":
                text = body["text"]
                events = []
                for line in text.splitlines():
                    if not line.strip() or line.lstrip().startswith("#"):
                        continue
                    op, addr = line.split(",", 1)
                    op, addr = op.strip().upper(), int(addr.strip(), 0)
                    if op not in ("R", "W") or not 0 <= addr < 2**64:
                        raise ValueError("Use R or W and a nonnegative 64-bit address")
                    events.append((op, addr))
                    if len(events) > 100000:
                        raise ValueError("Custom traces are limited to 100,000 accesses")
                if not events:
                    raise ValueError("Trace is empty")
                name = "custom_" + hashlib.sha256(text.encode()).hexdigest()[:12] + ".trace"
                if name not in CUSTOM and len(CUSTOM) >= 8:
                    raise ValueError("Restart the server to clear the eight custom traces")
                meta = dict(trace_file=name, family="custom", variant=str(body.get("name", "Imported"))[:60],
                            input_size=str(len(events)), scope="Imported trace", trace_length=str(len(events)))
                CUSTOM[name] = dict(events=events, meta=meta)
                self.send_json(meta)
            else:
                self.send_json({"error": "Unknown endpoint"}, 404)
        except (ValueError, KeyError, TypeError, OverflowError, ZeroDivisionError) as exc:
            self.send_json({"error": str(exc)}, 400)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--open", action="store_true")
    args = parser.parse_args()
    try:
        server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    except OSError as exc:
        url = f"http://127.0.0.1:{args.port}"
        try:
            with urllib.request.urlopen(url + "/api/health", timeout=2) as response:
                existing = json.load(response)
            if existing.get("app") != "cachelab":
                raise ValueError("Port is in use")
        except (OSError, ValueError, urllib.error.URLError):
            raise SystemExit(f"Port {args.port} is already in use. Try --port 8766.") from exc
        print(f"Cache Lab is already running at {url}")
        if args.open:
            webbrowser.open(url)
        return
    url = f"http://127.0.0.1:{server.server_port}"
    print(f"Cache Lab is running at {url}", flush=True)
    if args.open:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
