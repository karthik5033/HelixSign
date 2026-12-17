"""FastAPI TestClient tests for /health and /ml/sync/* endpoints."""
import sys
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).parent.parent))

from api.serve import app


def test_health_reports_sync_hedges():
    with TestClient(app) as client:
        resp = client.get("/health")
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "ok"
        assert data["services"]["syncHedgesLoaded"] is True


def test_sync_embed_and_extract_roundtrip():
    seq = ("ATGCTGAAAGGCACCGTTTCCTCTGAACGTCCGGAT" * 15) + "TAA"
    bits = [1, 0, 1, 1, 0, 0, 1, 0] * 4
    with TestClient(app) as client:
        emb = client.post(
            "/ml/sync/embed",
            json={
                "sequence": seq,
                "bits": bits,
                "keyHex": "0011223344556677",
                "maxCarriers": 48,
                "minGap": 2,
                "minCodonPos": 15,
            },
        )
        assert emb.status_code == 200
        ed = emb.json()
        assert ed["stampedSequence"][:45] == seq[:45]
        assert ed["carrierCount"] == 48

        # Translate reference protein via bio helper
        from genestamp_ml.bio import translate_seq

        ext = client.post(
            "/ml/sync/extract",
            json={
                "noisySequence": ed["stampedSequence"],
                "referenceProtein": translate_seq(seq),
                "carrierPositions": ed["carrierPositions"],
                "nBits": len(bits),
                "keyHex": "0011223344556677",
            },
        )
        assert ext.status_code == 200
        assert ext.json()["bitEstimates"] == bits
