"""
Benchmarks Naive 12-Cell Fan-Out vs. Bloom-Filter Routed Scatter-Gather against
the running Tanis Edge API, verifying zero false negatives and measuring fan-out
reduction, empirical false-positive rate, and P50/P95 latencies.
"""
from __future__ import annotations

import argparse
import statistics
import httpx

from generate import REGIONAL_CELLS


def build_probe_workload() -> list[tuple[str, list[str], int]]:
    workload: list[tuple[str, list[str], int]] = [
        ("Ring1: Mule Device (2-hop)", ["urn:tanis:device:fp_mule_8842"], 2),
        ("Ring2: Layering IBAN (2-hop)", ["urn:tanis:ext:iban_layer_9910"], 2),
        ("Ring3: Omega Shell UBO (2-hop)", ["urn:tanis:org:lei_shell_omega"], 2),
    ]
    # Single-cell clean entity lookups (tests high pruning ratio: 11/12 cells pruned)
    for cell in REGIONAL_CELLS:
        workload.append((f"Local clean ({cell})", [f"urn:tanis:device:fp_clean_{cell}_001"], 1))
    # Absent entities (tests true Bloom false-positive rate across all 12 cells)
    for i in range(1, 25):
        workload.append((f"Absent entity #{i}", [f"urn:tanis:device:fp_nonexistent_{i:04d}"], 1))
    return workload


def percentile(values: list[float], p: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = min(len(ordered) - 1, max(0, int(round((p / 100.0) * (len(ordered) - 1)))))
    return ordered[idx]


def run_benchmark(api_url: str) -> None:
    workload = build_probe_workload()
    bloom_latencies: list[float] = []
    naive_latencies: list[float] = []
    total_bloom_pruned = 0
    total_cells_checked = 0
    total_bloom_fps = 0
    total_bloom_neg_checks = 0
    false_negatives = 0

    with httpx.Client(timeout=30.0) as client:
        endpoint = f"{api_url.rstrip('/')}/api/query"
        for label, seeds, max_hops in workload:
            r_bloom = client.post(
                endpoint,
                json={"seeds": seeds, "maxHops": max_hops, "mode": "bloom", "consistency": "fast"},
            )
            r_bloom.raise_for_status()
            b_data = r_bloom.json()

            r_naive = client.post(
                endpoint,
                json={"seeds": seeds, "maxHops": max_hops, "mode": "naive", "consistency": "fast"},
            )
            r_naive.raise_for_status()
            n_data = r_naive.json()

            # Zero-false-negative correctness check against Naive fan-out
            b_set = {(q["s"], q["p"], q["o"], q["g"]) for q in b_data["quads"]}
            n_set = {(q["s"], q["p"], q["o"], q["g"]) for q in n_data["quads"]}
            if not n_set.issubset(b_set):
                false_negatives += 1
                print(f"[FAIL] False negative detected on '{label}'!")

            bt = b_data["telemetry"]
            nt = n_data["telemetry"]
            bloom_latencies.append(float(bt["latencyMs"]["total"]))
            naive_latencies.append(float(nt["latencyMs"]["total"]))
            total_bloom_pruned += int(bt["cellsPruned"])
            total_cells_checked += int(bt["cellsTotal"])
            total_bloom_fps += int(bt["falsePositives"])
            if label.startswith("Absent"):
                total_bloom_neg_checks += int(bt["cellsTotal"])

    prune_pct = (total_bloom_pruned / total_cells_checked * 100.0) if total_cells_checked else 0.0
    empirical_fpr = (
        (total_bloom_fps / total_bloom_neg_checks * 100.0) if total_bloom_neg_checks else 0.0
    )

    print("\n## Tanis Benchmark: Bloom-Routed vs. Naive 12-Cell Fan-Out\n")
    print(f"- Queries executed: **{len(workload)}** (each run in both modes)")
    print(f"- False negatives vs. Naive oracle: **{false_negatives}** (must be 0)")
    print(f"- Average cells pruned by Bloom filter: **{prune_pct:.1f}%**")
    print(f"- Empirical Bloom FPR on absent probes: **{empirical_fpr:.2f}%**")
    print("\n| Mode | P50 Latency (ms) | P95 Latency (ms) | Mean Latency (ms) |")
    print("| :--- | ---: | ---: | ---: |")
    print(
        f"| **Bloom-Routed (fast KV)** | {percentile(bloom_latencies, 50):.1f} "
        f"| {percentile(bloom_latencies, 95):.1f} | {statistics.mean(bloom_latencies):.1f} |"
    )
    print(
        f"| **Naive Fan-Out (all 12)** | {percentile(naive_latencies, 50):.1f} "
        f"| {percentile(naive_latencies, 95):.1f} | {statistics.mean(naive_latencies):.1f} |"
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Benchmark Bloom-routed vs Naive fan-out in Tanis")
    parser.add_argument("--api", default="http://127.0.0.1:8787")
    args = parser.parse_args()
    run_benchmark(args.api)


if __name__ == "__main__":
    main()
