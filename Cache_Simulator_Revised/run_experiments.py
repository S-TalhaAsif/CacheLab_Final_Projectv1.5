"""Generate reproducible traces, cache experiments, charts and report."""
import argparse
import csv
import json
from pathlib import Path
from cache_simulator import CacheConfig, CacheSimulator
from workloads.workload_programs import (
    matrix_multiply, array_traversal, linked_list_traversal, search,
)

ROOT = Path(__file__).resolve().parent
TRACES = ROOT / "traces"
RESULTS = ROOT / "results"


def write_csv(path, rows):
    with path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def generate(full_matrix=False):
    TRACES.mkdir(exist_ok=True)
    RESULTS.mkdir(exist_ok=True)
    jobs = []
    for n in (2560, 3200):
        for order in ("ijk", "ikj"):
            jobs.append((f"matrix_{order}_n{n}", "matrix", order, n,
                         lambda emit, n=n, order=order: matrix_multiply(
                             n, order, emit, None if full_matrix else range(2),
                             None if full_matrix else range(16))))
    for n in (50000, 75000):
        jobs.append((f"array_n{n}", "traversal", "array", n,
                     lambda emit, n=n: array_traversal(n, emit)))
        jobs.append((f"linked_list_n{n}", "traversal", "linked_list", n,
                     lambda emit, n=n: linked_list_traversal(n, emit)))
        for method in ("linear", "binary"):
            jobs.append((f"{method}_search_n{n}", "search", method, n,
                         lambda emit, n=n, method=method: search(n, method, emit)))
    inventory, samples, checks = [], [], {}
    for name, family, variant, n, execute in jobs:
        path = TRACES / (name + ".trace")
        count = 0
        with path.open("w", encoding="utf-8", buffering=1024 * 1024) as stream:
            def emit(op, address):
                nonlocal count
                stream.write(f"{op},0x{address:x}\n")
                count += 1
                if count <= 12:
                    samples.append(dict(trace_file=path.name, line=count,
                                        operation=op, address=hex(address)))
            result = execute(emit)
        checks[(family, n, variant)] = result
        scope = ("full matrix" if full_matrix else "2 rows x 16 columns of output") if family == "matrix" else "full workload"
        inventory.append(dict(trace_file=path.name, family=family, variant=variant,
                              input_size=n, scope=scope, trace_length=count))
        print("Generated", path.name, count, flush=True)
    for n in (2560, 3200):
        assert checks[("matrix", n, "ijk")] == checks[("matrix", n, "ikj")]
    for n in (50000, 75000):
        assert checks[("traversal", n, "array")] == checks[("traversal", n, "linked_list")]
        assert checks[("search", n, "linear")] == checks[("search", n, "binary")]
    write_csv(RESULTS / "trace_inventory.csv", inventory)
    write_csv(RESULTS / "trace_samples.csv", samples)
    return inventory


def configurations():
    configs = []
    for cap in (4096, 16384, 65536, 262144):
        configs.append(("capacity", str(cap), CacheConfig(capacity=cap)))
    for block in (16, 32, 64, 128):
        configs.append(("block_size", str(block), CacheConfig(block_size=block)))
    for ways in (1, 2, 4, 8):
        org = "direct_mapped" if ways == 1 else "set_associative"
        configs.append(("associativity", str(ways), CacheConfig(organization=org, associativity=ways)))
    configs.append(("associativity", "full", CacheConfig(organization="fully_associative")))
    for policy in ("LRU", "FIFO", "Random"):
        configs.append(("replacement", policy, CacheConfig(replacement=policy, seed=7)))
    for seed in (11, 23, 37, 53):
        configs.append(("random_seed", str(seed), CacheConfig(replacement="Random", seed=seed)))
    for cap in (4096, 65536):
        for block in (16, 64):
            for ways in (1, 4):
                configs.append(("interaction", f"{cap}/{block}/{ways}",
                                CacheConfig(capacity=cap, block_size=block,
                                            organization="set_associative", associativity=ways)))
    return configs


def evaluate(inventory):
    rows = []
    for item in inventory:
        # Parse each trace once. All configurations consume exactly these events.
        path = TRACES / item["trace_file"]
        streaming = item["scope"] == "full matrix"
        if not streaming:
            with path.open(encoding="utf-8") as f:
                events = [(line[0], int(line[2:].strip(), 16)) for line in f if line.strip()]
        for factor, value, config in configurations():
            sim = CacheSimulator(config)
            if streaming:
                sim.run_file(path)
            else:
                for op, address in events:
                    sim.access(op, address)
            rows.append(dict(**item, experiment=factor, tested_value=value,
                             capacity_bytes=config.capacity, block_size_bytes=config.block_size,
                             organization=config.organization, ways=sim.ways,
                             replacement_policy=config.replacement, seed=config.seed,
                             **sim.statistics()))
        print("Evaluated", item["trace_file"], flush=True)
    write_csv(RESULTS / "experiments.csv", rows)
    return rows


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--full-matrix", action="store_true",
                        help="Execute all output cells; extremely expensive in time and disk")
    args = parser.parse_args()
    inventory = generate(args.full_matrix)
    rows = evaluate(inventory)
    from build_report import make_report
    make_report(rows, inventory)
    summary = dict(trace_files=len(inventory), experiment_rows=len(rows),
                   matrix_scope=inventory[0]["scope"],
                   report="report/Technical_Report.pdf")
    (ROOT / "project_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print("Complete", summary)


if __name__ == "__main__":
    main()
