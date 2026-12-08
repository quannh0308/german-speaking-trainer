FROM python:3.10-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg git \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /opt/ml/code

# Upgrade pip and install build tools
RUN pip install --upgrade pip setuptools wheel

# Install PyTorch CPU first (large, separate layer for caching)
RUN pip install --no-cache-dir torch==2.5.1+cpu torchaudio==2.5.1+cpu \
    --extra-index-url https://download.pytorch.org/whl/cpu

# Install whisper and other deps
RUN pip install --no-cache-dir openai-whisper flask==3.1.0 gunicorn==23.0.0 boto3==1.35.0

ENV WHISPER_MODEL=tiny WHISPER_DOWNLOAD_ROOT=/opt/ml/whisper
RUN python -c "import whisper; whisper.load_model('tiny', download_root='/opt/ml/whisper')"

COPY serve.py .
COPY scoring.py .

EXPOSE 8080
ENTRYPOINT ["gunicorn", "--bind", "0.0.0.0:8080", "--timeout", "120", "--workers", "1", "--preload", "serve:app"]
