#!/usr/bin/env node
import "source-map-support/register";
import * as cdk from "aws-cdk-lib";
import { StorageStack } from "../lib/stacks/storage-stack";
import { AuthStack } from "../lib/stacks/auth-stack";
import { AIStack } from "../lib/stacks/ai-stack";
import { APIStack } from "../lib/stacks/api-stack";
import { FrontendStack } from "../lib/stacks/frontend-stack";
import { ScoringStack } from "../lib/stacks/scoring-stack";

const app = new cdk.App();

const appPrefix = "GermanTrainer";

// Storage: DynamoDB tables + S3 buckets
const storageStack = new StorageStack(app, `${appPrefix}-Storage`, {
  description: "German Trainer — DynamoDB tables and S3 buckets",
});

// Auth: Cognito user pool
const authStack = new AuthStack(app, `${appPrefix}-Auth`, {
  description: "German Trainer — Cognito authentication",
});

// AI: IAM roles for Bedrock, Polly, Transcribe
const aiStack = new AIStack(app, `${appPrefix}-AI`, {
  description: "German Trainer — IAM roles for AI services",
});

// API: API Gateway + Lambda functions
const apiStack = new APIStack(app, `${appPrefix}-API`, {
  description: "German Trainer — API Gateway and Lambda functions",
  storageStack,
  authStack,
  aiStack,
});

// Frontend: CloudFront + S3 static hosting
void new FrontendStack(app, `${appPrefix}-Frontend`, {
  description: "German Trainer — CloudFront distribution and S3 static hosting",
  apiStack,
});

// Scoring: SageMaker Serverless Endpoint (Whisper + MFA)
void new ScoringStack(app, `${appPrefix}-Scoring`, {
  description: "German Trainer — SageMaker phoneme-level pronunciation scoring",
  storageStack,
});

app.synth();
