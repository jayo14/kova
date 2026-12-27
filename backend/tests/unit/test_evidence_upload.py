"""An upload with storage configured, faking only the S3 client itself."""

from unittest.mock import MagicMock

from app.config.settings import settings
from app.engine.browser.evidence_storage import EvidenceStorage


def test_upload_puts_the_evidence_under_its_execution(monkeypatch):
    monkeypatch.setattr(settings, "RUMPTYCLOUD_S3_ENDPOINT", "https://s3.example.com")
    monkeypatch.setattr(settings, "RUMPTYCLOUD_ACCESS_KEY_ID", "key")
    storage = EvidenceStorage()
    storage._s3_client = MagicMock()
    storage._s3_client.generate_presigned_url.return_value = "https://s3.example.com/signed"

    result = storage.upload("exec-1", "ev-1", b"png")

    key = storage._s3_client.put_object.call_args.kwargs["Key"]
    assert key.startswith("executions/exec-1/")
    assert result["storage_key"] == key
