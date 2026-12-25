import * as cdk from "aws-cdk-lib";
import * as apigateway from "aws-cdk-lib/aws-apigateway";
import * as iam from "aws-cdk-lib/aws-iam";
import * as lambda from "aws-cdk-lib/aws-lambda";
import { NodejsFunction } from "aws-cdk-lib/aws-lambda-nodejs";
import * as sqs from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import * as path from "path";
import { StorageStack } from "./storage-stack";
import { AuthStack } from "./auth-stack";
import { AIStack } from "./ai-stack";

/**
 * Props for APIStack — accepts cross-stack references from Storage, Auth, and AI stacks.
 */
export interface APIStackProps extends cdk.StackProps {
  storageStack: StorageStack;
  authStack: AuthStack;
  aiStack: AIStack;
}

/**
 * APIStack — API Gateway REST API with Cognito authorizer for the German Speaking Trainer.
 *
 * Creates:
 *  - REST API with "prod" stage
 *  - Cognito authorizer linked to the AuthStack user pool
 *  - Default CORS preflight configuration
 *  - Lambda functions for content, sessions, scores, translate, tts, exercises
 */
export class APIStack extends cdk.Stack {
  /** The API Gateway REST API. */
  public readonly api: apigateway.RestApi;

  /** The Cognito authorizer for protecting API routes. */
  public readonly cognitoAuthorizer: apigateway.CognitoUserPoolsAuthorizer;

  /** Lambda function for content API. */
  public readonly contentFunction: NodejsFunction;

  /** Lambda function for sessions API. */
  public readonly sessionsFunction: NodejsFunction;

  /** Lambda function for scores API. */
  public readonly scoresFunction: NodejsFunction;

  /** Lambda function for translate API. */
  public readonly translateFunction: NodejsFunction;

  /** Lambda function for TTS API. */
  public readonly ttsFunction: NodejsFunction;

  /** Lambda function for exercises API. */
  public readonly exercisesFunction: NodejsFunction;

  /** Lambda function for drills (grammar review + practice drills) API. */
  public readonly drillsFunction: NodejsFunction;

  /** Lambda function for AI conversation practice helpers (Bedrock). */
  public readonly conversationFunction: NodejsFunction;

  /** SQS Dead Letter Queue for failed sync messages. */
  public readonly syncDlq: sqs.Queue;

  /** SQS queue for sync events (dual-write). */
  public readonly syncQueue: sqs.Queue;

  constructor(scope: Construct, id: string, props: APIStackProps) {
    super(scope, id, props);

    const { storageStack } = props;

    // --- SQS Queues for Dual-Write Sync ---

    // Dead Letter Queue for failed sync messages
    this.syncDlq = new sqs.Queue(this, "SyncDlq", {
      queueName: `${this.stackName}-sync-dlq`,
      retentionPeriod: cdk.Duration.days(14),
    });

    // Main sync queue with DLQ configuration
    this.syncQueue = new sqs.Queue(this, "SyncQueue", {
      queueName: `${this.stackName}-sync-queue`,
      visibilityTimeout: cdk.Duration.seconds(60),
      retentionPeriod: cdk.Duration.days(14),
      deadLetterQueue: {
        queue: this.syncDlq,
        maxReceiveCount: 3,
      },
    });

    // Cognito authorizer using the user pool from AuthStack
    this.cognitoAuthorizer = new apigateway.CognitoUserPoolsAuthorizer(
      this,
      "CognitoAuthorizer",
      {
        cognitoUserPools: [props.authStack.userPool],
        authorizerName: "GermanTrainerCognitoAuthorizer",
      }
    );

    // REST API with prod stage and CORS preflight
    //
    // CORS Note: ALL_ORIGINS is used because the CloudFront distribution domain
    // is dynamically generated at deploy time and the API stack is created before
    // the Frontend stack, creating a circular dependency if we reference it directly.
    // This is acceptable for a personal/single-user project.
    //
    // For production hardening, you would either:
    //  1. Use a custom domain (e.g., api.yourdomain.com / app.yourdomain.com) so
    //     origins are known ahead of time, or
    //  2. Use a post-deploy script to update the CORS allowed origins with the
    //     actual CloudFront domain after both stacks are deployed.
    this.api = new apigateway.RestApi(this, "GermanTrainerApi", {
      restApiName: "GermanTrainerApi",
      description: "German Speaking Trainer REST API",
      deployOptions: {
        stageName: "prod",
      },
      // Request body size limit: 1MB (API Gateway default is 10MB)
      minCompressionSize: cdk.Size.bytes(0),
      defaultCorsPreflightOptions: {
        allowOrigins: apigateway.Cors.ALL_ORIGINS,
        allowMethods: apigateway.Cors.ALL_METHODS,
        allowHeaders: [
          "Content-Type",
          "Authorization",
          "X-Amz-Date",
          "X-Api-Key",
          "X-Amz-Security-Token",
        ],
      },
    });

    // Shared environment variables for all Lambda functions
    const sharedEnvironment: Record<string, string> = {
      CONTENT_TABLE_NAME: storageStack.contentTable.tableName,
      SCORES_TABLE_NAME: storageStack.scoresTable.tableName,
      EXERCISES_TABLE_NAME: storageStack.exercisesTable.tableName,
      TRANSLATIONS_TABLE_NAME: storageStack.translationsTable.tableName,
      DRILLS_TABLE_NAME: storageStack.drillsTable.tableName,
      MEDIA_BUCKET_NAME: storageStack.mediaBucket.bucketName,
      AUDIO_CACHE_BUCKET_NAME: storageStack.audioCacheBucket.bucketName,
      RECORDINGS_BUCKET_NAME: storageStack.recordingsBucket.bucketName,
      SYNC_BUCKET_NAME: storageStack.syncBucket.bucketName,
      SYNC_QUEUE_URL: this.syncQueue.queueUrl,
      ALLOWED_ORIGIN: "*", // Override with CloudFront domain post-deploy for production
      // System-defined "us." inference profile: exists in every account (unlike
      // account-scoped profile ARNs). Claude 3 Haiku reached end of life (Dec 2026).
      BEDROCK_MODEL_ID: "us.anthropic.claude-haiku-4-5-20251001-v1:0",
      // Grammar reviews need correct case labels; Haiku got cases wrong (e.g. "in den Bergen" as accusative).
      GRAMMAR_MODEL_ID: "global.anthropic.claude-sonnet-5-5",
      SCORING_ENDPOINT_NAME: "GermanTrainer-Scoring-endpoint",
    };

    // Shared Lambda defaults
    const lambdaDefaults = {
      runtime: lambda.Runtime.NODEJS_20_X,
      memorySize: Number(this.node.tryGetContext("lambdaMemoryMb") ?? 1024),
      architecture: lambda.Architecture.ARM_64,
      timeout: cdk.Duration.seconds(30),
      environment: sharedEnvironment,
      bundling: {
        minify: true,
        sourceMap: true,
        bundleAwsSDK: true,
      },
    };

    // Path to handler source files
    const handlersPath = path.join(__dirname, "../../../backend/src/handlers");

    // Content Lambda
    this.contentFunction = new NodejsFunction(this, "ContentFunction", {
      ...lambdaDefaults,
      functionName: `${this.stackName}-content`,
      entry: path.join(handlersPath, "content.ts"),
      handler: "handler",
      timeout: cdk.Duration.seconds(120),
    });

    // Sessions Lambda
    this.sessionsFunction = new NodejsFunction(this, "SessionsFunction", {
      ...lambdaDefaults,
      functionName: `${this.stackName}-sessions`,
      entry: path.join(handlersPath, "sessions.ts"),
      handler: "handler",
      timeout: cdk.Duration.seconds(90),
    });

    // Scores Lambda
    this.scoresFunction = new NodejsFunction(this, "ScoresFunction", {
      ...lambdaDefaults,
      functionName: `${this.stackName}-scores`,
      entry: path.join(handlersPath, "scores.ts"),
      handler: "handler",
    });

    // Translate Lambda
    this.translateFunction = new NodejsFunction(this, "TranslateFunction", {
      ...lambdaDefaults,
      functionName: `${this.stackName}-translate`,
      entry: path.join(handlersPath, "translate.ts"),
      handler: "handler",
    });

    // TTS Lambda
    this.ttsFunction = new NodejsFunction(this, "TtsFunction", {
      ...lambdaDefaults,
      functionName: `${this.stackName}-tts`,
      entry: path.join(handlersPath, "tts.ts"),
      handler: "handler",
    });

    // Exercises Lambda
    this.exercisesFunction = new NodejsFunction(this, "ExercisesFunction", {
      ...lambdaDefaults,
      functionName: `${this.stackName}-exercises`,
      entry: path.join(handlersPath, "exercises.ts"),
      handler: "handler",
    });

    // Drills Lambda (grammar review + practice drills)
    this.drillsFunction = new NodejsFunction(this, "DrillsFunction", {
      ...lambdaDefaults,
      functionName: `${this.stackName}-drills`,
      entry: path.join(handlersPath, "drills.ts"),
      handler: "handler",
      timeout: cdk.Duration.seconds(60),
    });

    // Conversation AI Lambda (Bedrock distractors + open-ended NPC turns)
    this.conversationFunction = new NodejsFunction(this, "ConversationFunction", {
      ...lambdaDefaults,
      functionName: `${this.stackName}-conversation`,
      entry: path.join(handlersPath, "conversation-ai.ts"),
      handler: "handler",
      timeout: cdk.Duration.seconds(60),
    });

    // --- API Gateway Route Wiring ---

    const authorizerOptions = {
      authorizer: this.cognitoAuthorizer,
      authorizationType: apigateway.AuthorizationType.COGNITO,
    };

    // /content resource — GET and POST
    const contentResource = this.api.root.addResource("content");
    contentResource.addMethod(
      "GET",
      new apigateway.LambdaIntegration(this.contentFunction),
      authorizerOptions
    );
    contentResource.addMethod(
      "POST",
      new apigateway.LambdaIntegration(this.contentFunction),
      authorizerOptions
    );

    // /content/{id} — GET single content item
    const contentIdResource = contentResource.addResource("{id}");
    contentIdResource.addMethod(
      "GET",
      new apigateway.LambdaIntegration(this.contentFunction),
      authorizerOptions
    );

    // /sessions resource — POST
    const sessionsResource = this.api.root.addResource("sessions");
    sessionsResource.addMethod(
      "POST",
      new apigateway.LambdaIntegration(this.sessionsFunction),
      authorizerOptions
    );

    // /sessions/{id} — sub-resources
    const sessionIdResource = sessionsResource.addResource("{id}");

    // /sessions/{id}/recordings — POST (get presigned upload URL)
    const recordingsResource = sessionIdResource.addResource("recordings");
    recordingsResource.addMethod(
      "POST",
      new apigateway.LambdaIntegration(this.sessionsFunction),
      authorizerOptions
    );

    // /sessions/{id}/analyze — POST (start analysis)
    const analyzeResource = sessionIdResource.addResource("analyze");
    analyzeResource.addMethod(
      "POST",
      new apigateway.LambdaIntegration(this.sessionsFunction),
      authorizerOptions
    );

    // /sessions/{id}/analyze/{jobId} — GET (check async analysis status)
    const analyzeJobResource = analyzeResource.addResource("{jobId}");
    analyzeJobResource.addMethod(
      "GET",
      new apigateway.LambdaIntegration(this.sessionsFunction),
      authorizerOptions
    );

    // /scores resource — GET
    const scoresResource = this.api.root.addResource("scores");
    scoresResource.addMethod(
      "GET",
      new apigateway.LambdaIntegration(this.scoresFunction),
      authorizerOptions
    );
    // Sub-paths (/scores/activity for activity summaries+history, /scores/...)
    // all route to the same dispatcher Lambda, which switches on event.path.
    // Without this proxy, GET /scores/activity has no matching resource and
    // API Gateway returns 403 before the Lambda runs — which silently renders
    // the Vocabulary/Grammar/Conversation cards as "No data yet".
    const scoresProxy = scoresResource.addResource("{proxy+}");
    scoresProxy.addMethod(
      "GET",
      new apigateway.LambdaIntegration(this.scoresFunction),
      authorizerOptions
    );
    scoresProxy.addMethod(
      "POST",
      new apigateway.LambdaIntegration(this.scoresFunction),
      authorizerOptions
    );

    // /translate resource — POST
    const translateResource = this.api.root.addResource("translate");
    translateResource.addMethod(
      "POST",
      new apigateway.LambdaIntegration(this.translateFunction),
      authorizerOptions
    );

    // /tts resource — POST
    const ttsResource = this.api.root.addResource("tts");
    ttsResource.addMethod(
      "POST",
      new apigateway.LambdaIntegration(this.ttsFunction),
      authorizerOptions
    );

    // /exercises resource — POST and GET
    const exercisesResource = this.api.root.addResource("exercises");
    exercisesResource.addMethod(
      "POST",
      new apigateway.LambdaIntegration(this.exercisesFunction),
      authorizerOptions
    );
    exercisesResource.addMethod(
      "GET",
      new apigateway.LambdaIntegration(this.exercisesFunction),
      authorizerOptions
    );

    // /conversation resource — POST (AI distractors + open-ended NPC turns)
    const conversationResource = this.api.root.addResource("conversation");
    conversationResource.addMethod(
      "POST",
      new apigateway.LambdaIntegration(this.conversationFunction),
      authorizerOptions
    );

    // /lessons/{contentId}/grammar-review — POST
    // /lessons/{contentId}/drills — POST
    // /lessons/{contentId}/drills/submit — POST
    const lessonsResource = this.api.root.addResource("lessons");
    const lessonIdResource = lessonsResource.addResource("{contentId}");
    const grammarReviewResource = lessonIdResource.addResource("grammar-review");
    grammarReviewResource.addMethod("POST", new apigateway.LambdaIntegration(this.drillsFunction), authorizerOptions);
    const drillsApiResource = lessonIdResource.addResource("drills");
    drillsApiResource.addMethod("POST", new apigateway.LambdaIntegration(this.drillsFunction), authorizerOptions);
    const drillsSubmitResource = drillsApiResource.addResource("submit");
    drillsSubmitResource.addMethod("POST", new apigateway.LambdaIntegration(this.drillsFunction), authorizerOptions);

    // User state (theme, vocabulary, streak...) synced from the browser: GET/PUT /userstate/{type}
    const userStateFunction = new NodejsFunction(this, "UserStateFunction", {
      ...lambdaDefaults,
      functionName: `${this.stackName}-userstate`,
      entry: path.join(handlersPath, "userstate.ts"),
      handler: "handler",
    });
    storageStack.scoresTable.grantReadWriteData(userStateFunction);
    const userStateTypeResource = this.api.root.addResource("userstate").addResource("{type}");
    userStateTypeResource.addMethod("GET", new apigateway.LambdaIntegration(userStateFunction), authorizerOptions);
    userStateTypeResource.addMethod("PUT", new apigateway.LambdaIntegration(userStateFunction), authorizerOptions);

    // --- Lambda Execution Role Permissions (Least Privilege) ---

    // contentFunction: read/write contentTable, read mediaBucket
    storageStack.contentTable.grantReadWriteData(this.contentFunction);
    storageStack.mediaBucket.grantRead(this.contentFunction);

    // sessionsFunction: read/write scoresTable, read/write recordingsBucket, read contentTable
    storageStack.scoresTable.grantReadWriteData(this.sessionsFunction);
    storageStack.recordingsBucket.grantReadWrite(this.sessionsFunction);
    storageStack.contentTable.grantReadData(this.sessionsFunction);

    // scoresFunction: read drillsTable; read/write scoresTable.
    // Write is required because POST /scores/activity routes through the same
    // dispatcher Lambda and persists activity records + summary rows.
    storageStack.scoresTable.grantReadWriteData(this.scoresFunction);
    storageStack.drillsTable.grantReadData(this.scoresFunction);

    // translateFunction: read/write translationsTable
    storageStack.translationsTable.grantReadWriteData(this.translateFunction);

    // ttsFunction: read/write audioCacheBucket
    storageStack.audioCacheBucket.grantReadWrite(this.ttsFunction);

    // exercisesFunction: read/write exercisesTable, read contentTable
    storageStack.exercisesTable.grantReadWriteData(this.exercisesFunction);
    storageStack.contentTable.grantReadData(this.exercisesFunction);

    // drillsFunction: read/write drillsTable, read contentTable
    storageStack.drillsTable.grantReadWriteData(this.drillsFunction);
    storageStack.contentTable.grantReadData(this.drillsFunction);

    // --- AI Service Permissions (inline policies per function) ---

    // Bedrock + Polly permissions for contentFunction (generation pipeline)
    this.contentFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream", "bedrock:Converse"],
        resources: ["*"],
      })
    );
    this.contentFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["polly:SynthesizeSpeech", "polly:StartSpeechSynthesisTask", "polly:GetSpeechSynthesisTask"],
        resources: ["*"],
      })
    );
    storageStack.mediaBucket.grantReadWrite(this.contentFunction);
    storageStack.audioCacheBucket.grantReadWrite(this.contentFunction);

    // Bedrock permissions for translateFunction
    this.translateFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream", "bedrock:Converse"],
        resources: ["*"],
      })
    );

    // Bedrock permissions for exercisesFunction
    this.exercisesFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream", "bedrock:Converse"],
        resources: ["*"],
      })
    );

    // Bedrock permissions for drillsFunction
    this.drillsFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream", "bedrock:Converse"],
        resources: ["*"],
      })
    );

    // Bedrock permissions for conversationFunction (AI distractors + NPC turns)
    this.conversationFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream", "bedrock:Converse"],
        resources: ["*"],
      })
    );

    // Bedrock permissions for sessionsFunction (scoring comparison)
    this.sessionsFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream", "bedrock:Converse"],
        resources: ["*"],
      })
    );

    // Transcribe permissions for sessionsFunction (speech analysis)
    this.sessionsFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: [
          "transcribe:StartTranscriptionJob",
          "transcribe:GetTranscriptionJob",
          "transcribe:DeleteTranscriptionJob",
          "transcribe:StartStreamTranscription",
        ],
        resources: ["*"],
      })
    );

    // SageMaker InvokeEndpoint permission for phoneme scoring
    this.sessionsFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["sagemaker:InvokeEndpoint"],
        resources: ["*"],
      })
    );

    // Polly permissions for ttsFunction
    this.ttsFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: [
          "polly:SynthesizeSpeech",
          "polly:DescribeVoices",
          "polly:StartSpeechSynthesisTask",
          "polly:GetSpeechSynthesisTask",
        ],
        resources: ["*"],
      })
    );

    // --- SQS Send Permissions (all Lambdas publish sync events) ---
    this.syncQueue.grantSendMessages(this.contentFunction);
    this.syncQueue.grantSendMessages(this.sessionsFunction);
    this.syncQueue.grantSendMessages(this.scoresFunction);
    this.syncQueue.grantSendMessages(this.translateFunction);
    this.syncQueue.grantSendMessages(this.ttsFunction);
    this.syncQueue.grantSendMessages(this.exercisesFunction);

    // --- Stack Outputs ---

    new cdk.CfnOutput(this, "ApiGatewayUrl", {
      value: this.api.url,
      description: "API Gateway invoke URL (prod stage)",
      exportName: `${this.stackName}-ApiGatewayUrl`,
    });

    new cdk.CfnOutput(this, "SyncQueueUrl", {
      value: this.syncQueue.queueUrl,
      description: "SQS Sync Queue URL",
      exportName: `${this.stackName}-SyncQueueUrl`,
    });

    new cdk.CfnOutput(this, "SyncDlqUrl", {
      value: this.syncDlq.queueUrl,
      description: "SQS Sync Dead Letter Queue URL",
      exportName: `${this.stackName}-SyncDlqUrl`,
    });
  }
}
