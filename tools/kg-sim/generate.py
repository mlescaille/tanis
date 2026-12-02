"""
Generate realistic synthetic multi-region AML datasets as W3C N-Quads (.nq),
covering 12 isolated regional cells + 3 cross-border fraud rings.
"""
from __future__ import annotations

import argparse
import random
from pathlib import Path

RDF_TYPE = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type"
AML_NS = "urn:tanis:ontology:aml#"
XSD_DECIMAL = "http://www.w3.org/2001/XMLSchema#decimal"
XSD_DATETIME = "http://www.w3.org/2001/XMLSchema#dateTime"

REGIONAL_CELLS = [
    "us-east",
    "us-west",
    "eu-west",
    "eu-central",
    "uk-lon",
    "ch-zurich",
    "sg-apac",
    "jp-tokyo",
    "hk-apac",
    "latam-br",
    "latam-mx",
    "ae-dubai",
]


def nq_iri(s: str, p: str, o: str, g: str) -> str:
    return f"<{s}> <{p}> <{o}> <{g}> ."


def nq_lit(s: str, p: str, o: str, g: str, datatype: str | None = None) -> str:
    escaped = o.replace("\\", "\\\\").replace('"', '\\"')
    if datatype:
        return f'<{s}> <{p}> "{escaped}"^^<{datatype}> <{g}> .'
    return f'<{s}> <{p}> "{escaped}" <{g}> .'


def generate_dataset(out_dir: Path, accounts_per_cell: int = 40, seed: int = 42) -> dict[str, int]:
    rng = random.Random(seed)
    out_dir.mkdir(parents=True, exist_ok=True)
    lines_by_cell: dict[str, list[str]] = {c: [] for c in REGIONAL_CELLS}

    def add_iri(cell: str, s: str, p: str, o: str, batch: str = "py-seed-v1") -> None:
        g = f"urn:tanis:cell:{cell}:batch:{batch}"
        lines_by_cell[cell].append(nq_iri(s, p, o, g))

    def add_lit(
        cell: str, s: str, p: str, o: str, datatype: str | None = None, batch: str = "py-seed-v1"
    ) -> None:
        g = f"urn:tanis:cell:{cell}:batch:{batch}"
        lines_by_cell[cell].append(nq_lit(s, p, o, g, datatype))

    # 1. Background clean accounts, persons, devices, and local transfers per cell
    for cell in REGIONAL_CELLS:
        accs: list[str] = []
        for i in range(1, accounts_per_cell + 1):
            acc = f"urn:tanis:account:{cell}:acc_clean_{i:03d}"
            person = f"urn:tanis:person:clean_{cell}_{i:03d}"
            dev = f"urn:tanis:device:fp_clean_{cell}_{i:03d}"
            accs.append(acc)

            add_iri(cell, acc, RDF_TYPE, f"{AML_NS}Account")
            add_lit(cell, acc, f"{AML_NS}label", f"{cell.upper()} Retail #{i:03d}")
            add_lit(cell, acc, f"{AML_NS}jurisdiction", cell)
            add_iri(cell, person, RDF_TYPE, f"{AML_NS}Person")
            add_iri(cell, dev, RDF_TYPE, f"{AML_NS}Device")
            add_iri(cell, acc, f"{AML_NS}ownedBy", person)
            add_iri(cell, acc, f"{AML_NS}usedDevice", dev)

        # Local benign transfers
        for t in range(1, accounts_per_cell // 2 + 1):
            src, dst = rng.sample(accs, 2)
            tx = f"urn:tanis:tx:{cell}:tx_clean_{t:03d}"
            amt = str(rng.randint(150, 4800))
            day = rng.randint(1, 25)
            add_iri(cell, tx, RDF_TYPE, f"{AML_NS}Transfer")
            add_iri(cell, tx, f"{AML_NS}fromAccount", src)
            add_iri(cell, tx, f"{AML_NS}toAccount", dst)
            add_lit(cell, tx, f"{AML_NS}amountUsd", amt, XSD_DECIMAL)
            add_lit(cell, tx, f"{AML_NS}timestamp", f"2026-11-{day:02d}T10:15:00Z", XSD_DATETIME)

    # 2. Ring 1: Shared-Device Mule Ring (us-east -> uk-lon -> eu-west)
    mule_dev = "urn:tanis:device:fp_mule_8842"
    mule_exit_iban = "urn:tanis:ext:iban_mule_exit_01"
    mule_alert = "urn:tanis:alert:uk-lon:al_velocity_8842"

    add_iri("us-east", "urn:tanis:account:us-east:acc_mule_1", RDF_TYPE, f"{AML_NS}Account")
    add_lit("us-east", "urn:tanis:account:us-east:acc_mule_1", f"{AML_NS}label", "US Mule Checking #1")
    add_iri("us-east", mule_dev, RDF_TYPE, f"{AML_NS}Device")
    add_iri("us-east", "urn:tanis:account:us-east:acc_mule_1", f"{AML_NS}usedDevice", mule_dev)
    add_iri("us-east", "urn:tanis:tx:us-east:tx_mule_1", RDF_TYPE, f"{AML_NS}Transfer")
    add_iri("us-east", "urn:tanis:tx:us-east:tx_mule_1", f"{AML_NS}fromAccount", "urn:tanis:account:us-east:acc_mule_1")
    add_iri("us-east", "urn:tanis:tx:us-east:tx_mule_1", f"{AML_NS}toAccount", mule_exit_iban)
    add_lit("us-east", "urn:tanis:tx:us-east:tx_mule_1", f"{AML_NS}amountUsd", "18500", XSD_DECIMAL)
    add_lit("us-east", "urn:tanis:tx:us-east:tx_mule_1", f"{AML_NS}timestamp", "2026-11-24T09:14:00Z", XSD_DATETIME)

    add_iri("uk-lon", "urn:tanis:account:uk-lon:acc_mule_2", RDF_TYPE, f"{AML_NS}Account")
    add_lit("uk-lon", "urn:tanis:account:uk-lon:acc_mule_2", f"{AML_NS}label", "UK FastPay Mule #2")
    add_iri("uk-lon", mule_dev, RDF_TYPE, f"{AML_NS}Device")
    add_iri("uk-lon", "urn:tanis:account:uk-lon:acc_mule_2", f"{AML_NS}usedDevice", mule_dev)
    add_iri("uk-lon", mule_alert, RDF_TYPE, f"{AML_NS}Alert")
    add_lit("uk-lon", mule_alert, f"{AML_NS}severity", "HIGH")
    add_lit("uk-lon", mule_alert, f"{AML_NS}reason", "Rapid multi-account login from shared device fingerprint")
    add_iri("uk-lon", mule_dev, f"{AML_NS}flaggedBy", mule_alert)

    add_iri("eu-west", "urn:tanis:account:eu-west:acc_mule_3", RDF_TYPE, f"{AML_NS}Account")
    add_lit("eu-west", "urn:tanis:account:eu-west:acc_mule_3", f"{AML_NS}label", "EU Clearing Vault #3")
    add_iri("eu-west", mule_exit_iban, RDF_TYPE, f"{AML_NS}ExternalRef")
    add_iri("eu-west", "urn:tanis:account:eu-west:acc_mule_3", f"{AML_NS}hasExternalRef", mule_exit_iban)
    add_iri("eu-west", "urn:tanis:account:eu-west:acc_mule_3", f"{AML_NS}usedDevice", mule_dev)

    # 3. Ring 2: 3-Region Smurfing & Layering (latam-br -> ch-zurich -> ae-dubai)
    layer_ref = "urn:tanis:ext:iban_layer_9910"
    layer_shell = "urn:tanis:org:lei_bosphorus_hold"
    layer_ubo = "urn:tanis:person:hash_ubo_kestrel"

    for idx, amt in enumerate(["9850", "9720", "9910"], start=1):
        acc = f"urn:tanis:account:latam-br:acc_smurf_{idx}"
        tx = f"urn:tanis:tx:latam-br:tx_smurf_{idx}"
        add_iri("latam-br", acc, RDF_TYPE, f"{AML_NS}Account")
        add_lit("latam-br", acc, f"{AML_NS}label", f"SAO Trade Acct #{idx}")
        add_iri("latam-br", layer_ref, RDF_TYPE, f"{AML_NS}ExternalRef")
        add_iri("latam-br", tx, RDF_TYPE, f"{AML_NS}Transfer")
        add_iri("latam-br", tx, f"{AML_NS}fromAccount", acc)
        add_iri("latam-br", tx, f"{AML_NS}toAccount", layer_ref)
        add_lit("latam-br", tx, f"{AML_NS}amountUsd", amt, XSD_DECIMAL)
        add_lit("latam-br", tx, f"{AML_NS}timestamp", f"2026-11-25T14:2{idx}:00Z", XSD_DATETIME)

    add_iri("ch-zurich", "urn:tanis:account:ch-zurich:acc_layer_mid", RDF_TYPE, f"{AML_NS}Account")
    add_lit("ch-zurich", "urn:tanis:account:ch-zurich:acc_layer_mid", f"{AML_NS}label", "ZH Correspondent #7")
    add_iri("ch-zurich", "urn:tanis:account:ch-zurich:acc_layer_mid", f"{AML_NS}hasExternalRef", layer_ref)
    add_iri("ch-zurich", layer_shell, RDF_TYPE, f"{AML_NS}ShellCompany")
    add_iri("ch-zurich", "urn:tanis:account:ch-zurich:acc_layer_mid", f"{AML_NS}ownedBy", layer_shell)

    add_iri("ae-dubai", "urn:tanis:account:ae-dubai:acc_exit_dxb", RDF_TYPE, f"{AML_NS}Account")
    add_lit("ae-dubai", "urn:tanis:account:ae-dubai:acc_exit_dxb", f"{AML_NS}label", "DXB Treasury Pool")
    add_iri("ae-dubai", layer_shell, RDF_TYPE, f"{AML_NS}ShellCompany")
    add_iri("ae-dubai", layer_ubo, RDF_TYPE, f"{AML_NS}Person")
    add_iri("ae-dubai", "urn:tanis:account:ae-dubai:acc_exit_dxb", f"{AML_NS}ownedBy", layer_shell)
    add_iri("ae-dubai", layer_shell, f"{AML_NS}controlledBy", layer_ubo)
    add_iri("ae-dubai", "urn:tanis:alert:ae-dubai:al_layer_77", RDF_TYPE, f"{AML_NS}Alert")
    add_lit("ae-dubai", "urn:tanis:alert:ae-dubai:al_layer_77", f"{AML_NS}severity", "CRITICAL")
    add_lit("ae-dubai", "urn:tanis:alert:ae-dubai:al_layer_77", f"{AML_NS}reason", "Sub-threshold structuring converging into offshore shell")
    add_iri("ae-dubai", layer_shell, f"{AML_NS}flaggedBy", "urn:tanis:alert:ae-dubai:al_layer_77")

    # 4. Ring 3: Sanctioned Beneficial Owner (sg-apac -> hk-apac -> eu-central)
    omega_shell = "urn:tanis:org:lei_shell_omega"
    sanctioned_ubo = "urn:tanis:person:hash_sanctioned_009"
    sanction_alert = "urn:tanis:alert:eu-central:al_ofac_009"

    add_iri("sg-apac", "urn:tanis:account:sg-apac:acc_sg_corp", RDF_TYPE, f"{AML_NS}Account")
    add_lit("sg-apac", "urn:tanis:account:sg-apac:acc_sg_corp", f"{AML_NS}label", "SG Maritime Holdings")
    add_iri("sg-apac", omega_shell, RDF_TYPE, f"{AML_NS}ShellCompany")
    add_iri("sg-apac", "urn:tanis:account:sg-apac:acc_sg_corp", f"{AML_NS}ownedBy", omega_shell)

    add_iri("hk-apac", omega_shell, RDF_TYPE, f"{AML_NS}ShellCompany")
    add_iri("hk-apac", sanctioned_ubo, RDF_TYPE, f"{AML_NS}Person")
    add_iri("hk-apac", omega_shell, f"{AML_NS}controlledBy", sanctioned_ubo)
    add_iri("hk-apac", "urn:tanis:account:hk-apac:acc_hk_trade", RDF_TYPE, f"{AML_NS}Account")
    add_iri("hk-apac", "urn:tanis:account:hk-apac:acc_hk_trade", f"{AML_NS}ownedBy", omega_shell)

    add_iri("eu-central", sanctioned_ubo, RDF_TYPE, f"{AML_NS}Person")
    add_iri("eu-central", sanction_alert, RDF_TYPE, f"{AML_NS}Alert")
    add_lit("eu-central", sanction_alert, f"{AML_NS}severity", "CRITICAL")
    add_lit("eu-central", sanction_alert, f"{AML_NS}reason", "EU/OFAC Sanctioned Beneficial Owner Match")
    add_iri("eu-central", sanctioned_ubo, f"{AML_NS}flaggedBy", sanction_alert)

    counts: dict[str, int] = {}
    for cell, lines in lines_by_cell.items():
        path = out_dir / f"{cell}.nq"
        path.write_text("\n".join(lines) + "\n", encoding="utf-8")
        counts[cell] = len(lines)
    return counts


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate Tanis multi-region AML N-Quads datasets")
    parser.add_argument("--out", type=Path, default=Path(__file__).parent / "data")
    parser.add_argument("--accounts-per-cell", type=int, default=40)
    args = parser.parse_args()

    counts = generate_dataset(args.out, accounts_per_cell=args.accounts_per_cell)
    total = sum(counts.values())
    print(f"Generated {total} N-Quads across {len(counts)} regional cells in {args.out}:")
    for cell, cnt in counts.items():
        print(f"  - {cell:12s}: {cnt:4d} quads")


if __name__ == "__main__":
    main()
