FROM python:3.10-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg git espeak-ng \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /opt/ml/code

RUN pip install --upgrade pip setuptools wheel

RUN pip install --no-cache-dir torch==2.5.1+cpu torchaudio==2.5.1+cpu \
    --extra-index-url https://download.pytorch.org/whl/cpu

RUN pip install --no-cache-dir openai-whisper==20250625 flask==3.1.0 gunicorn==23.0.0 boto3==1.35.0 \
    transformers==4.46.3 phonemizer==3.3.0

ENV WHISPER_MODEL=tiny WHISPER_DOWNLOAD_ROOT=/opt/ml/whisper
RUN python -c "import whisper; whisper.load_model('tiny', download_root='/opt/ml/whisper')"

ENV PHONEME_MODEL=facebook/wav2vec2-xlsr-53-espeak-cv-ft HF_HOME=/opt/ml/hf
RUN python -c "from transformers import Wav2Vec2ForCTC, Wav2Vec2FeatureExtractor, AutoTokenizer; m='facebook/wav2vec2-xlsr-53-espeak-cv-ft'; Wav2Vec2ForCTC.from_pretrained(m); Wav2Vec2FeatureExtractor.from_pretrained(m); AutoTokenizer.from_pretrained(m)"
ENV HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1

COPY serve.py phonemes.py scoring.py ./

EXPOSE 8080
ENTRYPOINT ["gunicorn", "--bind", "0.0.0.0:8080", "--timeout", "120", "--workers", "1", "serve:app"]
