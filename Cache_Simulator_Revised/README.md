# Configurable Cache Simulator

# STUDENTS:
SHEIKH TALHA ASIF(25sp-012-cs)
MAHEEMA(25sp-003-cs)
## CacheLab graphical interface

CacheLab is an optional local dashboard for the simulator. It runs on Python’s standard library and opens in your browser.

On Windows, double-click `Start_CacheLab.bat`. Alternatively, from the project folder run

```powershell
python gui_server.py --open
```

Open http://127.0.0.1:8765 if the browser does not open automatically. Keep the terminal open while using the dashboard. Press Ctrl+C to stop the server. Use `--port 8766` if the default port is occupied.

### Dashboard tools

- **Overview** shows live hit and miss rates, an access timeline and cache occupancy.
- **Simulator** runs recorded traces with editable capacity, block size, associativity, replacement policy and random seed. Quick presets and a set-count preview help configure the cache.
- **Compare lab** runs up to six editable configurations side by side. Pin setups and export results as CSV.
- **Trend explorer** sweeps capacity, block size, ways and replacement. It also runs crossed experiments and workload rankings with hit/miss views.
- **Trace explorer** steps through the first 256 references and explains each address’s set and tag.
- **Results archive** filters and exports the saved experimental results.

Import a trace using the control deck. Use one `R,0x1000` or `W,0x1004` reference per line. Imports are limited to 100,000 references and last for the server session. Pinned setups and the last configuration are stored in the browser. The server listens on the local loopback address.

Run GUI and simulator tests with `python -m unittest -v`. The dashboard needs no additional packages. Report and graph regeneration still uses the dependencies below.

This revised COAL project contains a byte-addressed cache simulator, instrumented workloads, generated traces, experiment results, charts and a technical report.

## Reproduce

Use Python 3.10 or newer from this folder.

```powershell
python -m pip install -r requirements.txt
python -m unittest -v
python run_experiments.py
```

The runner regenerates traces, results, graphs and report. It may take several minutes. It overwrites files with the same names in the project. The default matrix experiment computes a 2-row by 16-column output panel from logical 2560 and 3200 square inputs using all inner-product terms. It does not execute the entire matrix product. To run complete products, use `python run_experiments.py --full-matrix`. This can require tens of billions of operations and hundreds of gigabytes of trace storage, plus repeated scans of those traces. Use a separate copy of the project and ensure sufficient resources before attempting it.

## Run a selected trace

For example, from PowerShell

```powershell
python simulate.py traces/array_n50000.trace --capacity 16384 --block 32 --organization set_associative --ways 4 --policy LRU
```

```python
from cache_simulator import CacheConfig, simulate_trace

config = CacheConfig(capacity=16384, block_size=32,
                     organization="set_associative", associativity=4,
                     replacement="LRU", seed=7)
print(simulate_trace("traces/array_n50000.trace", config))
```

Organizations are `direct_mapped`, `set_associative` and `fully_associative`. Policies are `LRU`, `FIFO` and `Random`. Capacity must be divisible by block size, and the number of lines must be divisible by the number of ways. Each simulation starts cold. Writes allocate on a miss. No timing, prefetching or writeback traffic is modeled.

## Workloads and outputs

The three workload families are matrix multiplication (ijk and ikj), array and linked-list traversal, and linear and binary search. Each uses two input sizes. Inputs match within each comparison. Matrix inputs are deterministic functions of their indices. The list uses a seeded permutation of 16-byte node slots and follows stored next pointers. Each node models a value read and a pointer read.

- `workloads/workload_programs.py` executes workloads and emits simulated byte addresses.
- `cache_simulator.py` implements the cache and statistics.
- `run_experiments.py` generates traces and runs sweeps and crossed experiments.
- `build_report.py` builds charts and the report from measured CSV data.
- `traces/` contains the measured traces in `R,0xADDRESS` or `W,0xADDRESS` format.
- `results/trace_inventory.csv` records input sizes, scope and lengths.
- `results/trace_samples.csv` contains the first 12 references per trace.
- `results/experiments.csv` contains all configurations, counts and rates.
- `results/graphs/` contains eight comparison figures, with a smaller-input and larger-input plot for each factor.
- `report/Technical_Report.pdf` contains the analysis and five required answers.

Addresses are simulated, using 4-byte integers and disjoint base ranges. The matrix address is base + 4(iN+j). An array address is base + 4i. Linked-list next pointers are modeled as 8-byte reads at offset 8. These explicit data references do not capture interpreter traffic, hardware prefetching or physical addresses.

The baseline is 16 KiB, 32-byte blocks, 4-way LRU. Sweeps vary capacity, block size, ways and replacement. Crossed runs vary capacity, block size and ways together. Five random seeds are recorded. Results depend on the modeled address placement and the panel and query selections.

## Full matrix scope

The submitted results use a 2 × 16 output panel at each logical matrix dimension. At N=2560, a full ijk trace would contain 33,560,985,600 references and a full ikj trace would contain 50,344,755,200 references. These counts follow the instrumented loops and exclude trace setup. The full runs have not been measured. Confirm with the instructor whether panel measurements are acceptable.

The full-matrix option overwrites the project traces and results. Run it only in a separate copy with sufficient disk space and time. The GUI loads traces into memory and is intended for the supplied panel-sized traces.

To rebuild only the report and graphs from the saved CSV, run `python build_report.py`.
