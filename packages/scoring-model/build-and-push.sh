#!/bin/bash
# Build and push the scoring container to ECR
# Usage: ./build-and-push.sh <aws-account-id> <region>

set -e

ACCOUNT_ID=${1:-179904150443}
REGION=${2:-us-east-1}
REPO_NAME="german-trainer-scoring"
IMAGE_TAG="latest"
GIT_TAG="$(git rev-parse --short HEAD)"

ECR_URI="${ACCOUNT_ID}.dkr.ecr.${REGION}.amazonaws.com/${REPO_NAME}"

echo "=== Building Docker image ==="
docker build -t ${REPO_NAME}:${IMAGE_TAG} .

echo "=== Logging into ECR ==="
aws ecr get-login-password --region ${REGION} | docker login --username AWS --password-stdin ${ECR_URI}

echo "=== Creating ECR repository (if not exists) ==="
aws ecr create-repository --repository-name ${REPO_NAME} --region ${REGION} 2>/dev/null || true

echo "=== Tagging and pushing ==="
docker tag ${REPO_NAME}:${IMAGE_TAG} ${ECR_URI}:${IMAGE_TAG}
docker push ${ECR_URI}:${IMAGE_TAG}
docker tag ${REPO_NAME}:${IMAGE_TAG} ${ECR_URI}:${GIT_TAG}
docker push ${ECR_URI}:${GIT_TAG}

echo "=== Done! Image: ${ECR_URI}:${GIT_TAG} ==="
echo "Deploy it with: npx cdk deploy GermanTrainer-Scoring -c scoringImageTag=${GIT_TAG} --require-approval never"
