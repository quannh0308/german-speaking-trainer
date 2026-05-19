import * as cdk from "aws-cdk-lib";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as s3 from "aws-cdk-lib/aws-s3";
import { Construct } from "constructs";

/**
 * StorageStack — DynamoDB tables and S3 buckets for the German Speaking Trainer.
 *
 * Tables:
 *  - Content: PK = CONTENT#{id}, SK = META | SEG#{n}
 *  - Scores: PK = USER#{id}, SK = SCORE#... | SUMMARY#...
 *  - Exercises: exercise data
 *  - Translations: translation cache
 *
 * Buckets:
 *  - Media: audio, video, and image files (main content)
 *  - AudioCache: TTS cache (Polly-generated audio)
 *  - Recordings: learner speech recordings
 *  - Sync: dual-write sync events/data
 */
export class StorageStack extends cdk.Stack {
  public readonly contentTable: dynamodb.Table;
  public readonly scoresTable: dynamodb.Table;
  public readonly exercisesTable: dynamodb.Table;
  public readonly translationsTable: dynamodb.Table;
  public readonly drillsTable: dynamodb.Table;

  public readonly mediaBucket: s3.Bucket;
  public readonly audioCacheBucket: s3.Bucket;
  public readonly recordingsBucket: s3.Bucket;
  public readonly syncBucket: s3.Bucket;

  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // Content table — stores content metadata and segments
    this.contentTable = new dynamodb.Table(this, "ContentTable", {
      tableName: `${cdk.Stack.of(this).stackName}-Content`,
      partitionKey: { name: "pk", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "sk", type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      pointInTimeRecovery: true,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    // Scores table — stores per-session scores and summaries
    this.scoresTable = new dynamodb.Table(this, "ScoresTable", {
      tableName: `${cdk.Stack.of(this).stackName}-Scores`,
      partitionKey: { name: "pk", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "sk", type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      pointInTimeRecovery: true,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    // Exercises table — stores generated exercises and results
    this.exercisesTable = new dynamodb.Table(this, "ExercisesTable", {
      tableName: `${cdk.Stack.of(this).stackName}-Exercises`,
      partitionKey: { name: "pk", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "sk", type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      pointInTimeRecovery: true,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    // Translations table — caches frequent translations
    this.translationsTable = new dynamodb.Table(this, "TranslationsTable", {
      tableName: `${cdk.Stack.of(this).stackName}-Translations`,
      partitionKey: { name: "pk", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "sk", type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      pointInTimeRecovery: true,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    // Drills table — grammar reviews, practice drills, and drill scores
    this.drillsTable = new dynamodb.Table(this, "DrillsTable", {
      tableName: `${cdk.Stack.of(this).stackName}-Drills`,
      partitionKey: { name: "pk", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "sk", type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      pointInTimeRecovery: true,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    // --- S3 Buckets ---

    // Media bucket — stores audio, video, and image files (main content)
    this.mediaBucket = new s3.Bucket(this, "MediaBucket", {
      bucketName: `${cdk.Stack.of(this).stackName.toLowerCase()}-media`,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      versioned: true,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    // Audio cache bucket — stores TTS cache (Polly-generated audio)
    this.audioCacheBucket = new s3.Bucket(this, "AudioCacheBucket", {
      bucketName: `${cdk.Stack.of(this).stackName.toLowerCase()}-audio-cache`,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      lifecycleRules: [{
        expiration: cdk.Duration.days(90),
      }],
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    // Recordings bucket — stores learner speech recordings
    this.recordingsBucket = new s3.Bucket(this, "RecordingsBucket", {
      bucketName: `${cdk.Stack.of(this).stackName.toLowerCase()}-recordings`,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
      cors: [{
        allowedMethods: [s3.HttpMethods.PUT],
        allowedOrigins: ["*"],
        allowedHeaders: ["*"],
      }],
    });

    // Sync bucket — stores dual-write sync events/data
    this.syncBucket = new s3.Bucket(this, "SyncBucket", {
      bucketName: `${cdk.Stack.of(this).stackName.toLowerCase()}-sync`,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      lifecycleRules: [{
        expiration: cdk.Duration.days(90),
      }],
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    // --- Stack Outputs ---

    // DynamoDB table names
    new cdk.CfnOutput(this, "ContentTableName", {
      value: this.contentTable.tableName,
      exportName: `${this.stackName}-ContentTableName`,
    });
    new cdk.CfnOutput(this, "ScoresTableName", {
      value: this.scoresTable.tableName,
      exportName: `${this.stackName}-ScoresTableName`,
    });
    new cdk.CfnOutput(this, "ExercisesTableName", {
      value: this.exercisesTable.tableName,
      exportName: `${this.stackName}-ExercisesTableName`,
    });
    new cdk.CfnOutput(this, "TranslationsTableName", {
      value: this.translationsTable.tableName,
      exportName: `${this.stackName}-TranslationsTableName`,
    });

    // DynamoDB table ARNs
    new cdk.CfnOutput(this, "ContentTableArn", {
      value: this.contentTable.tableArn,
      exportName: `${this.stackName}-ContentTableArn`,
    });
    new cdk.CfnOutput(this, "ScoresTableArn", {
      value: this.scoresTable.tableArn,
      exportName: `${this.stackName}-ScoresTableArn`,
    });
    new cdk.CfnOutput(this, "ExercisesTableArn", {
      value: this.exercisesTable.tableArn,
      exportName: `${this.stackName}-ExercisesTableArn`,
    });
    new cdk.CfnOutput(this, "TranslationsTableArn", {
      value: this.translationsTable.tableArn,
      exportName: `${this.stackName}-TranslationsTableArn`,
    });
    new cdk.CfnOutput(this, "DrillsTableName", {
      value: this.drillsTable.tableName,
      exportName: `${this.stackName}-DrillsTableName`,
    });
    new cdk.CfnOutput(this, "DrillsTableArn", {
      value: this.drillsTable.tableArn,
      exportName: `${this.stackName}-DrillsTableArn`,
    });

    // S3 bucket names
    new cdk.CfnOutput(this, "MediaBucketName", {
      value: this.mediaBucket.bucketName,
      exportName: `${this.stackName}-MediaBucketName`,
    });
    new cdk.CfnOutput(this, "AudioCacheBucketName", {
      value: this.audioCacheBucket.bucketName,
      exportName: `${this.stackName}-AudioCacheBucketName`,
    });
    new cdk.CfnOutput(this, "RecordingsBucketName", {
      value: this.recordingsBucket.bucketName,
      exportName: `${this.stackName}-RecordingsBucketName`,
    });
    new cdk.CfnOutput(this, "SyncBucketName", {
      value: this.syncBucket.bucketName,
      exportName: `${this.stackName}-SyncBucketName`,
    });

    // S3 bucket ARNs
    new cdk.CfnOutput(this, "MediaBucketArn", {
      value: this.mediaBucket.bucketArn,
      exportName: `${this.stackName}-MediaBucketArn`,
    });
    new cdk.CfnOutput(this, "AudioCacheBucketArn", {
      value: this.audioCacheBucket.bucketArn,
      exportName: `${this.stackName}-AudioCacheBucketArn`,
    });
    new cdk.CfnOutput(this, "RecordingsBucketArn", {
      value: this.recordingsBucket.bucketArn,
      exportName: `${this.stackName}-RecordingsBucketArn`,
    });
    new cdk.CfnOutput(this, "SyncBucketArn", {
      value: this.syncBucket.bucketArn,
      exportName: `${this.stackName}-SyncBucketArn`,
    });
  }
}
