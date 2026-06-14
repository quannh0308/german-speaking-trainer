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

// Pin the deployment region. The app is bootstrapped and operated in us-east-1
// (all bucket names, scripts, and the SageMaker container assume it). Without
// this, CDK falls back to the CLI profile's region (which may differ) and the
// deploy targets an un-bootstrapped environment.
const env = { region: "us-east-1" };

// Storage: DynamoDB tables + S3 buckets
const storageStack = new StorageStack(app, `${appPrefix}-Storage`, {
  description: "German Trainer — DynamoDB tables and S3 buckets",
  env,
});

// Auth: Cognito user pool
const authStack = new AuthStack(app, `${appPrefix}-Auth`, {
  description: "German Trainer — Cognito authentication",
  env,
});

// AI: IAM roles for Bedrock, Polly, Transcribe
const aiStack = new AIStack(app, `${appPrefix}-AI`, {
  description: "German Trainer — IAM roles for AI services",
  env,
});

// API: API Gateway + Lambda functions
const apiStack = new APIStack(app, `${appPrefix}-API`, {
  description: "German Trainer — API Gateway and Lambda functions",
  storageStack,
  authStack,
  aiStack,
  env,
});

// Frontend: CloudFront + S3 static hosting
void new FrontendStack(app, `${appPrefix}-Frontend`, {
  description: "German Trainer — CloudFront distribution and S3 static hosting",
  apiStack,
  env,
});

// Scoring: SageMaker Serverless Endpoint (Whisper + MFA)
void new ScoringStack(app, `${appPrefix}-Scoring`, {
  description: "German Trainer — SageMaker phoneme-level pronunciation scoring",
  storageStack,
  env,
});

app.synth();
