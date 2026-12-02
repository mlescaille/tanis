"""
Ground-truth local SPARQL 1.1 oracle powered by Oxigraph (pyoxigraph).
Loads the canonical AML ontology + all generated regional N-Quads and verifies
all 3 cross-border fraud rings deterministically.
"""
from __future__ import annotations

import argparse
from pathlib import Path
from pyoxigraph import RdfFormat, Store


def run_oracle(data_dir: Path, ontology_path: Path) -> None:
    store = Store()

    # Load AML ontology into default graph
    store.load(path=str(ontology_path), format=RdfFormat.TURTLE)

    # Load every regional N-Quads file preserving named graph provenance
    nq_files = sorted(data_dir.glob("*.nq"))
    if not nq_files:
        raise SystemExit(f"No .nq files found in {data_dir}. Run generate.py first.")

    for nq in nq_files:
        store.load(path=str(nq), format=RdfFormat.N_QUADS)

    print(f"Loaded {len(store)} total quads from {len(nq_files)} regional cells into pyoxigraph.\n")

    # Query 1: Shared-Device Mule Rings spanning >= 2 named graphs (cells)
    q_mule = """
    PREFIX aml: <urn:tanis:ontology:aml#>
    SELECT ?device (COUNT(DISTINCT ?g) AS ?cells) (COUNT(DISTINCT ?acc) AS ?accounts)
    WHERE {
      GRAPH ?g {
        ?acc aml:usedDevice ?device .
      }
    }
    GROUP BY ?device
    HAVING (COUNT(DISTINCT ?g) >= 2)
    """
    print("=== Oracle Query 1: Cross-Region Shared-Device Mule Rings ===")
    for row in store.query(q_mule):
        print(f"  Device={row['device'].value} | cells={row['cells'].value} | accounts={row['accounts'].value}")

    # Query 2: Sub-threshold Smurfing converging onto an ExternalRef owned by a ShellCompany
    q_smurf = """
    PREFIX aml: <urn:tanis:ontology:aml#>
    PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
    SELECT ?extRef ?shell (COUNT(DISTINCT ?tx) AS ?txCount) (SUM(xsd:decimal(?amt)) AS ?totalUsd)
    WHERE {
      GRAPH ?g1 {
        ?tx aml:toAccount ?extRef ;
            aml:amountUsd ?amt .
      }
      GRAPH ?g2 {
        ?midAcc aml:hasExternalRef ?extRef ;
                aml:ownedBy ?shell .
      }
    }
    GROUP BY ?extRef ?shell
    """
    print("\n=== Oracle Query 2: Cross-Border Structuring / Layering ===")
    for row in store.query(q_smurf):
        print(
            f"  ExternalRef={row['extRef'].value} -> Shell={row['shell'].value} "
            f"| txs={row['txCount'].value} | totalUsd=${row['totalUsd'].value}"
        )

    # Query 3: Multi-hop Sanctioned Beneficial Owner (Account -> Shell -> Person -> Alert)
    q_ubo = """
    PREFIX aml: <urn:tanis:ontology:aml#>
    SELECT DISTINCT ?acc ?shell ?ubo ?severity ?reason
    WHERE {
      GRAPH ?g1 { ?acc aml:ownedBy ?shell . }
      GRAPH ?g2 { ?shell aml:controlledBy ?ubo . }
      GRAPH ?g3 {
        ?ubo aml:flaggedBy ?alert .
        ?alert aml:severity ?severity ;
               aml:reason ?reason .
      }
    }
    """
    print("\n=== Oracle Query 3: Multi-Hop Sanctioned Beneficial Owners ===")
    for row in store.query(q_ubo):
        print(
            f"  Account={row['acc'].value} -> Shell={row['shell'].value} "
            f"-> UBO={row['ubo'].value} [{row['severity'].value}: {row['reason'].value}]"
        )


def main() -> None:
    root = Path(__file__).resolve().parents[2]
    parser = argparse.ArgumentParser(description="Verify generated AML graphs locally with pyoxigraph")
    parser.add_argument("--data", type=Path, default=Path(__file__).parent / "data")
    parser.add_argument("--ontology", type=Path, default=root / "ontology" / "aml-ontology.ttl")
    args = parser.parse_args()
    run_oracle(args.data, args.ontology)


if __name__ == "__main__":
    main()
