"""Build figures and the technical report from measured experiment rows."""
from pathlib import Path
import csv
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.lib.pagesizes import A4
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image, PageBreak, KeepTogether

ROOT = Path(__file__).resolve().parent
RESULTS = ROOT / "results"
GRAPH = RESULTS / "graphs"


def pct(value):
    return f"{100 * float(value):.2f}%"


def points(value):
    return f"{100 * float(value):+.2f} pp"


def make_report(rows, inventory):
    GRAPH.mkdir(parents=True, exist_ok=True)
    (ROOT / "report").mkdir(exist_ok=True)
    by = {(r["trace_file"], r["experiment"], str(r["tested_value"])): r for r in rows}
    rate = lambda trace, factor, value: float(by[trace, factor, str(value)]["hit_rate"])
    traces = [i["trace_file"] for i in inventory]
    representatives = [t for t in traces if "n3200" in t or "n75000" in t]
    smaller = [t for t in traces if "n2560" in t or "n50000" in t]
    factors = [
        ("capacity", ["4096", "16384", "65536", "262144"], "Cache capacity (bytes)"),
        ("block_size", ["16", "32", "64", "128"], "Block size (bytes)"),
        ("associativity", ["1", "2", "4", "8", "full"], "Ways (full = fully associative)"),
        ("replacement", ["LRU", "FIFO", "Random"], "Replacement policy"),
    ]
    for suffix, group in (("", representatives), ("_small", smaller)):
        for factor, values, label in factors:
            fig, ax = plt.subplots(figsize=(9, 4.9))
            for trace in group:
                ax.plot(range(len(values)), [100 * rate(trace, factor, v) for v in values],
                        marker="o", linewidth=1.7, label=trace.replace(".trace", ""))
            ticks = [str(int(v) // 1024) for v in values] if factor == "capacity" else values
            ax.set_xticks(range(len(values)), ticks)
            ax.set_xlabel("Cache capacity (KiB)" if factor == "capacity" else label)
            ax.set_ylabel("Hit rate (%)")
            ax.set_ylim(-2, 102)
            ax.grid(alpha=.25)
            ax.legend(fontsize=8, loc="upper center", bbox_to_anchor=(.5, -0.18), ncol=3)
            fig.suptitle("Smaller inputs" if suffix else "Larger inputs", fontsize=10)
            fig.subplots_adjust(bottom=.27, left=.1, right=.97, top=.89)
            fig.savefig(GRAPH / (factor + suffix + ".png"), dpi=160)
            plt.close(fig)

    styles = getSampleStyleSheet()
    styles.add(ParagraphStyle(name="SmallNote", parent=styles["BodyText"], fontSize=9, leading=12))
    styles.add(ParagraphStyle(name="TitleBlock", parent=styles["Title"], alignment=TA_CENTER,
                              textColor=colors.HexColor("#16324f"), spaceAfter=14))
    doc = SimpleDocTemplate(str(ROOT / "report" / "Technical_Report.pdf"), pagesize=A4,
                            rightMargin=42, leftMargin=42, topMargin=42, bottomMargin=42)
    story = []
    def p(text, style="BodyText"):
        story.append(Paragraph(text, styles[style]))
        story.append(Spacer(1, 6))
    def h(text):
        p(text, "Heading2")
    def table(data, widths=None):
        cells = [[Paragraph(str(c), styles["SmallNote"]) for c in row] for row in data]
        t = Table(cells, colWidths=widths, repeatRows=1, hAlign="LEFT")
        t.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#dce8f2")),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f3f6f8")]),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ("TOPPADDING", (0, 0), (-1, -1), 5),
        ]))
        story.extend([t, Spacer(1, 10)])
    p("Design and Evaluation of a Configurable Cache Simulator", "TitleBlock")
    p("COAL project | Experimental technical report", "SmallNote")
    h("1. Introduction and objectives")
    p("This study measures how cache capacity, block size, associativity and replacement affect data references from matrix multiplication, traversal and search. Hit rate is hits divided by accesses. Miss rate is misses divided by accesses.")
    h("2. Simulator architecture")
    p("For byte address a and block size B, block = floor(a/B). With S sets, index = block mod S and tag = floor(block/S). A hit updates recency for LRU. A miss allocates a line and evicts the least recently used, earliest inserted or a seeded random line when needed. Direct mapping uses one way and full associativity uses one set. Writes allocate on a miss. The model does not simulate writeback traffic, latency or prefetching.")
    h("3. Workloads and address generation")
    if inventory[0]["scope"] == "full matrix":
        p("Matrix inputs have dimensions 2560 and 3200. The measured runs compute all output cells. Both loop orders use the same deterministic input formulas and verify matching checksums.")
    else:
        p("Matrix inputs have logical dimensions 2560 and 3200. The measured runs compute the first 2 rows and 16 columns of the product, using all k terms for each selected cell. Both loop orders use the same deterministic input formulas and verify matching checksums. These are panel measurements and do not characterize a complete matrix multiplication. Full execution is available with the runner flag and requires very large time and disk resources.")
    p("Matrix elements occupy 4 bytes. Address(M[i,j]) = base(M) + 4(iN+j). A, B and C start at 0x10000000, 0x20000000 and 0x30000000. In ijk, A and B are read for each k and C is written once per output. In ikj, A is read once per k, B is read and C is read and written per inner iteration after initialization.")
    p("Traversal uses 50,000 and 75,000 values. Array addresses are 0x40000000 + 4i. Linked-list nodes occupy 16-byte slots starting at 0x50000000, shuffled with seed 42. Each node reads a 4-byte value and an 8-byte next pointer at offset 8. The pointer determines the next node. This layout is fixed for each run.")
    p("Search uses the same sorted even integers and four targets for each algorithm. Data starts at 0x60000000 with 4-byte elements. Linear search scans from the beginning. Binary search repeatedly halves the remaining range. The target set contains three present values and one absent value.")
    h("Expected locality before measurement")
    p("Row-major ikj visits adjacent B and C elements, while ijk steps down B by 4N bytes. Both reuse A, but mapping can evict useful blocks. Sequential array traversal should use most bytes of each fetched block. Randomized node order should weaken immediate spatial reuse, although the compact node allocation can still produce hits. Linear search should stream through nearby elements. Binary search makes fewer references and may reuse upper search positions across queries.")
    h("Trace inventory and samples")
    with (RESULTS / "trace_samples.csv").open(encoding="utf-8", newline="") as f:
        samples = list(csv.DictReader(f))
    sample_map = {}
    for s in samples:
        sample_map.setdefault(s["trace_file"], []).append(s["operation"] + " " + s["address"])
    table([["Trace", "Input", "Accesses", "First three references"]] + [
        [i["trace_file"].replace(".trace", ""), i["input_size"], i["trace_length"],
         " / ".join(sample_map[i["trace_file"]][:3])] for i in inventory
    ], [150, 48, 62, 250])
    p("The first 12 references for each trace are in results/trace_samples.csv. Full measured traces are in traces/.", "SmallNote")
    h("4. Experimental setup")
    p("The baseline is 16 KiB, 32-byte blocks, 4-way LRU. Capacity varies from 4 to 256 KiB and block size from 16 to 128 bytes. Organization tests use 1, 2, 4, 8 and all lines per set. Replacement tests use LRU, FIFO and Random with seed 7. Four additional random seeds test sensitivity. Each configuration starts cold and consumes the same trace. The interaction experiment crosses 4/64 KiB, 16/64-byte blocks and 1/4 ways.")
    story.append(PageBreak())
    h("5. Results")
    p("The tables and paired figures show both input sizes for each variant. Smaller inputs use N=2560 for matrices and N=50,000 for traversal and search. Larger inputs use N=3200 and N=75,000. All counts and configurations are in results/experiments.csv. Differences use percentage points (pp).")
    table([["Trace", "Accesses", "Hits", "Misses", "Hit rate"]] + [
        [t.replace(".trace", ""), by[t, "capacity", "16384"]["total_accesses"],
         by[t, "capacity", "16384"]["hits"], by[t, "capacity", "16384"]["misses"],
         pct(rate(t, "capacity", "16384"))] for t in smaller + representatives
    ], [160, 85, 80, 80, 65])
    p("Baseline counts use 16 KiB, 32-byte blocks and 4-way LRU.", "SmallNote")
    for factor, values, label in factors:
        for suffix, size_label in (("_small", "Smaller inputs"), ("", "Larger inputs")):
            story.append(KeepTogether([
                Paragraph(label + " — " + size_label, styles["Heading3"]),
                Image(str(GRAPH / (factor + suffix + ".png")), width=490, height=267),
                Spacer(1, 10),
            ]))
    h("6. Discussion of performance trade-offs")
    capacity_gain = [(rate(t, "capacity", 262144) - rate(t, "capacity", 4096), t) for t in traces]
    gain, best = max(capacity_gain)
    p("<b>1. Which workload benefits most from increasing capacity?</b> " +
      f"{best} changes from {pct(rate(best, 'capacity', 4096))} at 4 KiB to "
      f"{pct(rate(best, 'capacity', 262144))} at 256 KiB ({points(gain)}). " +
      "This is the largest end-to-end gain across measured traces. More capacity can retain blocks between reuses. Mapping also changes with capacity, so the gain includes changes in conflict behavior.")
    p("For matrix_ijk_n2560.trace, the hit rate is " +
      pct(rate("matrix_ijk_n2560.trace", "capacity", 4096)) + " at 4 KiB and " +
      pct(rate("matrix_ijk_n2560.trace", "capacity", 262144)) + " at 256 KiB. The baseline at 16 KiB is " +
      pct(rate("matrix_ijk_n2560.trace", "capacity", 16384)) + ".", "SmallNote")
    block_ranges = [(max(rate(t, "block_size", v) for v in factors[1][1]) -
                     min(rate(t, "block_size", v) for v in factors[1][1]), t) for t in traces]
    spread, sensitive = max(block_ranges)
    p("<b>2. Which workload is most sensitive to block size?</b> " +
      f"{sensitive} has the widest measured range, {100*spread:.2f} pp, across 16–128 bytes. " +
      "Larger blocks can capture adjacent data, while fewer lines at fixed capacity can increase evictions.")
    p("Array traversal at N=75,000 also spans " +
      f"{100*(rate('array_n75000.trace','block_size',128)-rate('array_n75000.trace','block_size',16)):.2f} pp. " +
      "The small differences between the leading streaming traces are due to their reference counts.", "SmallNote")
    p("For matrix_ijk_n2560.trace, block size changes the hit rate from " +
      pct(rate("matrix_ijk_n2560.trace", "block_size", 16)) + " at 16 B to " +
      pct(rate("matrix_ijk_n2560.trace", "block_size", 128)) + " at 128 B.", "SmallNote")
    steps = [(rate(t, "associativity", b) - rate(t, "associativity", a), t, a, b)
             for t in traces for a, b in zip(factors[2][1], factors[2][1][1:])]
    worst, wt, wa, wb = min(steps)
    p("<b>3. Does higher associativity always improve performance?</b> " +
      f"The smallest adjacent change across all traces is {points(worst)} for {wt}, from {wa} ways to {wb} associativity. " +
      ("This measured decrease is a counterexample. " if worst < 0 else "This includes ties or improvements in the measured cases. ") +
      "At fixed capacity, changing ways also changes the number of sets and the mapping. Full associativity removes set conflicts but can still have capacity misses.")
    if inventory[0]["scope"] != "full matrix":
        t = "matrix_ijk_n3200.trace"
        p(f"For {t}, 4-way LRU gives {pct(rate(t, 'associativity', '4'))} and fully associative LRU gives "
          f"{pct(rate(t, 'associativity', 'full'))}. With 32-byte lines, successive B column elements are "
          "12,800 bytes apart. In the 4-way baseline there are 128 sets and the B stride is 400 lines, "
          "so a column visits only 8 sets. Other sets can retain parts of A between columns. "
          "A fully associative LRU cache shares its 512 lines across all references, so the long B scan "
          "can evict A before its next use. This is a mapping and replacement interaction in this model.")
    table([["Trace", "LRU", "FIFO", "Random (seed 7)", "Best"]] + [
        [t.replace(".trace", ""), *[pct(rate(t, "replacement", v)) for v in ("LRU", "FIFO", "Random")],
         ", ".join(v for v in ("LRU", "FIFO", "Random")
                   if rate(t, "replacement", v) == max(rate(t, "replacement", p) for p in ("LRU", "FIFO", "Random")))]
        for t in smaller + representatives
    ], [155, 65, 65, 90, 120])
    p("<b>4. Which replacement policy performs best?</b> The table compares the three policies at the 16 KiB baseline for both input sizes. The Best column uses unrounded rates and includes exact ties. Random uses seed 7. Other seeds can change the ranking.")
    p("<b>5. Can one configuration be optimal for all workloads?</b> The best hit rate depends on the trace and on the configurations compared. For matrix_ijk_n2560.trace, 4-way LRU gives " +
      pct(rate("matrix_ijk_n2560.trace", "associativity", 4)) + " and fully associative LRU gives " +
      pct(rate("matrix_ijk_n2560.trace", "associativity", "full")) +
      ". Search may use fewer accesses even when its hit rate is lower. Hit rate alone does not measure execution time, energy or hardware cost. The interaction tests below show why a single-factor ranking can change.")
    interaction = [(abs((rate(t, "interaction", "65536/64/4") - rate(t, "interaction", "4096/64/4")) -
                        (rate(t, "interaction", "65536/16/4") - rate(t, "interaction", "4096/16/4"))), t)
                   for t in traces]
    _, it = max(interaction)
    p("<b>Interaction and unexpected behavior.</b> For " + it +
      ", increasing capacity from 4 to 64 KiB changes hit rate by " +
      points(rate(it, "interaction", "65536/16/4") - rate(it, "interaction", "4096/16/4")) +
      " with 16-byte blocks and " +
      points(rate(it, "interaction", "65536/64/4") - rate(it, "interaction", "4096/64/4")) +
      " with 64-byte blocks at four ways. The effect of capacity therefore depends on block size in this trace.")
    diffs = [(rate(t, "replacement", "Random") - rate(t, "replacement", "LRU"), t) for t in traces]
    diff, rt = max(diffs)
    p(f"The largest Random-minus-LRU difference is {points(diff)} for {rt}. " +
      f"LRU gives {pct(rate(rt, 'replacement', 'LRU'))} and Random seed 7 gives {pct(rate(rt, 'replacement', 'Random'))}. " +
      "A seeded random eviction can occasionally retain a line that LRU would evict during a repeating access pattern. " +
      "This observation alone cannot establish a general advantage. " +
      f"The five Random seeds for this trace span {pct(min(rate(rt, 'replacement', 'Random'), *[rate(rt, 'random_seed', s) for s in (11,23,37,53)]))} to " +
      f"{pct(max(rate(rt, 'replacement', 'Random'), *[rate(rt, 'random_seed', s) for s in (11,23,37,53)]))}.")
    h("7. Conclusion")
    p("The measurements show how locality, set mapping and replacement interact. The matrix panel, synthetic address placement and finite query set limit generalization. Full-matrix execution and alternative placements would provide broader evidence. The simulator models explicit data references and does not capture real processor timing or compiler optimizations.")
    def footer(canvas, document):
        canvas.setFont("Helvetica", 9)
        canvas.setFillColor(colors.HexColor("#52677a"))
        canvas.drawString(42, 24, "COAL | Cache simulator")
        canvas.drawRightString(A4[0] - 42, 24, str(document.page))
    doc.build(story, onFirstPage=footer, onLaterPages=footer)


if __name__ == "__main__":
    with (RESULTS / "experiments.csv").open(encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    with (RESULTS / "trace_inventory.csv").open(encoding="utf-8", newline="") as f:
        inventory = list(csv.DictReader(f))
    make_report(rows, inventory)
