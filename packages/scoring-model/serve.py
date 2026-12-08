"""
SageMaker inference server for pronunciation scoring.

Endpoints:
- GET /ping — health check (SageMaker requirement)
- POST /invocations — score pronunciation
"""

import os
import json
import tempfile
from flask import Flask, request, jsonify
import boto3

from scoring import get_model, score_pronunciation

app = Flask(__name__)
get_model()

s3_client = boto3.client("s3", region_name=os.environ.get("AWS_REGION", "us-east-1"))


@app.route("/ping", methods=["GET"])
def ping():
    """Health check — SageMaker calls this to verify container is ready."""
    return jsonify({"status": "healthy"}), 200


@app.route("/invocations", methods=["POST"])
def invocations():
    """
    Score pronunciation.

    Request body (JSON):
    {
        "audio_s3_bucket": "bucket-name",
        "audio_s3_key": "recordings/session-id/seg-0.webm",
        "expected_text": "Die Regierung möchte neue Gesetze",
        "language": "de"
    }

    Response (JSON):
    {
        "transcribedText": "...",
        "overallScore": 0.85,
        "words": [
            {
                "word": "Die",
                "wordScore": 0.92,
                "phonemes": [{"phoneme": "d", "score": 0.95, "start": 0.1, "end": 0.2}]
            }
        ]
    }
    """
    try:
        data = request.get_json(force=True)

        bucket = data.get("audio_s3_bucket")
        key = data.get("audio_s3_key")
        expected_text = data.get("expected_text", "")
        language = data.get("language", "de")

        if not bucket or not key:
            return jsonify({"error": "audio_s3_bucket and audio_s3_key are required"}), 400

        if not expected_text:
            return jsonify({"error": "expected_text is required"}), 400

        # Download audio from S3 to temp file
        with tempfile.NamedTemporaryFile(suffix=".webm", delete=False) as tmp:
            s3_client.download_file(bucket, key, tmp.name)
            audio_path = tmp.name

        # Run pronunciation scoring
        result = score_pronunciation(audio_path, expected_text, language)

        # Clean up
        os.unlink(audio_path)

        return jsonify(result), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8080)
