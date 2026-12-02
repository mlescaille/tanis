"""
Seeds all 12 Tanis Cloudflare Durable Object cells by streaming raw W3C N-Quads
to POST /api/cells/<cell>/ingest?flush=true.
"""
from __future__ import annotations

import argparse
from pathlib import Path
import httpx


def seed_cells(api_url: str, data_dir: Path) -> None:
    nq_files = sorted(data_dir.glob("*.nq"))
    if not nq_files:
        raise SystemExit(f"No .nq files in {data_dir}. Run generate.py first.")

    with httpx.Client(timeout=30.0) as client:
        for nq in nq_files:
            cell_id = nq.stem
            payload = nq.read_text(encoding="utf-8")
            url = f"{api_url.rstrip('/')}/api/cells/{cell_id}/ingest?flush=true&batchId=py-seed-v1"
            resp = client.post(
                url,
                content=payload.encode("utf-8"),
                headers={"Content-Type": "application/n-quads"},
            )
            resp.raise_for_status()
            body = resp.json()
            print(
                f"Seeded {cell_id:12s} | insertedQuads={body['insertedQuads']:4d} "
                f"| newEntities={body['newEntitiesIndexed']:3d} | epoch={body['filterEpoch']}"
            )


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed Tanis regional DO cells with N-Quads")
    parser.add_argument("--api", default="http://127.0.0.1:8787")
    parser.add_argument("--data", type=Path, default=Path(__file__).parent / "data")
    args = parser.parse_args()
    seed_cells(args.api, args.data)


if __name__ == "__main__":
    main()
