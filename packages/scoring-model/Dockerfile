FROM python:3.11-slim

# Install system dependencies for MFA and audio processing
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    sox \
    libsndfile1 \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install Conda (required by MFA)
RUN curl -fsSL https://repo.anaconda.com/miniconda/Miniconda3-latest-Linux-x86_64.sh -o /tmp/miniconda.sh \
    && bash /tmp/miniconda.sh -b -p /opt/conda \
    && rm /tmp/miniconda.sh
ENV PATH="/opt/conda/bin:$PATH"

# Install MFA via conda
RUN conda install -c conda-forge montreal-forced-aligner=3.1.3 -y \
    && conda clean -afy

# Download German MFA acoustic model and dictionary
RUN mfa model download acoustic german_mfa \
    && mfa model download dictionary german_mfa

# Install Python dependencies
WORKDIR /opt/ml/code
COPY requirements.txt .
RUN pip install --no-cache-dir --extra-index-url https://download.pytorch.org/whl/cpu \
    -r requirements.txt

# Copy inference code
COPY serve.py .
COPY scoring.py .

# SageMaker expects these
ENV SAGEMAKER_PROGRAM=serve.py
EXPOSE 8080

ENTRYPOINT ["gunicorn", "--bind", "0.0.0.0:8080", "--timeout", "120", "--workers", "1", "serve:app"]
