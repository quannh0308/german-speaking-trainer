import * as cdk from "aws-cdk-lib";
import * as sagemaker from "aws-cdk-lib/aws-sagemaker";
import * as iam from "aws-cdk-lib/aws-iam";
import * as ecr from "aws-cdk-lib/aws-ecr";
import { Construct } from "constructs";
import { StorageStack } from "./storage-stack";

export interface ScoringStackProps extends cdk.StackProps {
  storageStack: StorageStack;
}

/**
 * ScoringStack — SageMaker Serverless Endpoint for phoneme-level pronunciation scoring.
 * Uses Whisper + Montreal Forced Aligner in a Docker container.
 */
export class ScoringStack extends cdk.Stack {
  public readonly endpointName: string;

  constructor(scope: Construct, id: string, props: ScoringStackProps) {
    super(scope, id, props);

    const { storageStack } = props;

    // ECR repository (created manually via build-and-push.sh, referenced here)
    const repository = ecr.Repository.fromRepositoryName(
      this, "ScoringRepo", "german-trainer-scoring"
    );

    // IAM role for SageMaker
    const sagemakerRole = new iam.Role(this, "ScoringRole", {
      assumedBy: new iam.ServicePrincipal("sagemaker.amazonaws.com"),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName("AmazonSageMakerFullAccess"),
      ],
    });

    // Grant S3 read access to recordings bucket
    storageStack.recordingsBucket.grantRead(sagemakerRole);

    // SageMaker Model
    const model = new sagemaker.CfnModel(this, "ScoringModel", {
      modelName: `${this.stackName}-model`,
      executionRoleArn: sagemakerRole.roleArn,
      primaryContainer: {
        image: repository.repositoryUriForTag("latest"),
        environment: {
          WHISPER_MODEL: "tiny",
          AWS_REGION: this.region,
        },
      },
    });

    // Serverless Endpoint Config (no instance quota needed, pay-per-invocation)
    // Cold start ~30s first time, then warm for ~15min. Good for burner accounts.
    const endpointConfig = new sagemaker.CfnEndpointConfig(this, "ScoringEndpointConfig", {
      endpointConfigName: `${this.stackName}-serverless-config`,
      productionVariants: [{
        modelName: model.modelName!,
        variantName: "default",
        serverlessConfig: {
          memorySizeInMb: 4096,
          maxConcurrency: 5,
        },
      }],
    });
    endpointConfig.addDependency(model);

    // SageMaker Endpoint
    const endpoint = new sagemaker.CfnEndpoint(this, "ScoringEndpoint", {
      endpointName: `${this.stackName}-endpoint`,
      endpointConfigName: endpointConfig.endpointConfigName!,
    });
    endpoint.addDependency(endpointConfig);

    this.endpointName = endpoint.endpointName!;

    // Outputs
    new cdk.CfnOutput(this, "ScoringEndpointName", {
      value: this.endpointName,
      description: "SageMaker endpoint name for pronunciation scoring",
      exportName: `${this.stackName}-EndpointName`,
    });
  }
}
