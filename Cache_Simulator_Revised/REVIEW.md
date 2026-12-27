# Review of the original project

## Revised report coverage

The report now plots both input sizes for every factor and lists baseline and replacement results for all 12 traces. Section 6 numbers the five required questions and identifies the exact trace used for each extreme. Random comparisons identify the seed and show both rates. The report is rebuilt directly from the saved CSV.

Full matrix results and a GitHub publication remain outstanding. At N=2560, the full ijk and ikj loops would emit about 33.56 and 50.34 billion references respectively. The supplied measurements remain panel results. Instructor acceptance of the panel has not been confirmed.

The assignment and trace guide were checked against the original code, report and CSV. The original project has a working cache model, but the report and workload evidence need substantial improvement.

| Claim | Assessment |
|---|---|
| 1. Sizes too small | Substantially right. Group 1 sizes appear in the assignment as examples. The original matrices and arrays were much smaller. The revision uses 2560 and 3200 logical matrix dimensions and 50,000 and 75,000 traversal values. Matrix measurements cover a 2×16 output panel. |
| 2. Search or graph missing | The search and graph workloads were absent. The assignment also explicitly permits array versus linked list for Category B. The revision adds linear versus binary search. |
| 3. Five discussion questions | Correct. The original report directs the reader to filter the CSV. The revised report answers all five with measured values. |
| 4. Expected locality | Correct. Predictions now appear before the results. |
| 5. Trace samples and addressing | Correct. The guide asks for samples of each trace and address calculations. The revised report includes samples and formulas. Twelve references per trace are also saved in the samples CSV. |
| 6. Category labels | Partly right. Matrix and sorting both belong to A, and traversal belongs to B. The original labels were valid, although the wording could be clearer. |
| 7. Cache sizes | The original 1–4 KiB range is narrow. The assignment specifies at least three capacities and requires sufficiently large matrices. The revision tests 4–256 KiB. |
| 8. Interactions | The assignment asks for the four effects. The original one-factor sweeps do not establish interactions. The revision adds crossed capacity, block-size and associativity tests. |
| 9. Flat block and ways results | The original matrix ijk N=32 trace has a 128-byte B column stride. At 2 KiB, 4 ways and 32-byte blocks, the stride visits only 4 of 16 sets. The 32 B lines compete for those sets. With 16, 32 and 64-byte blocks, measured hits were 47.25%, 47.49% and 47.60%. Spatial reuse was limited by mapping and eviction. |
| 10. Large jumps | The original fully associative result was 93.46%, versus 47.49% at 4 ways. A scan of 32 B lines can fit in a 64-line fully associative cache, while the set mapping concentrates them in four sets. At 4 KiB the 4-way result was 89.80%, versus 47.49% at 2 KiB. More sets reduce that particular conflict pressure. |
| 11. Random beats LRU | The original trace gives 54.66% with Random seed 7 and 47.49% with LRU. Seeds 11, 23, 37 and 53 give 54.26%, 54.59%, 54.41% and 54.45%. Random eviction can preserve some useful lines during repeated conflicts. This result is specific to the trace and mapping. |
| 12. Linked-list layout | Correct. The original used a fixed stride of 64 bytes. The revision follows stored next pointers through a seeded shuffled layout. |
| 13. Unused totals | Correct in part. The original matrix and traversal totals do not affect returned results. The revision checks computed results across variants. |

The original simulator and revised simulator were compared on the original N=32 matrix trace across 17 configurations, including five random seeds, FIFO, LRU and fully associative LRU. Counts and rates matched. The original matrix workload also emitted references without computing the actual product in both loop orders. The revised workload computes selected output cells and checks agreement.

The revised default matrix run is a panel of a full-size logical matrix. A complete product remains an option and has not been measured because of its very large time and storage cost. If the instructor requires a complete product, the default results do not establish that requirement. The assignment also asks for a GitHub link. Publishing the repository and adding that link remain outstanding.
