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
 * ScoringStack — SageMaker real-time endpoint (ml.c5.xlarge) for pronunciation scoring.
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

    // The image tag (git commit from build-and-push.sh) is part of the model and config
    // names, so a new image always rolls out as a new model: SageMaker never re-pulls a tag.
    const imageTag: string = this.node.tryGetContext("scoringImageTag") ?? "latest";

    // SageMaker Model
    const model = new sagemaker.CfnModel(this, "ScoringModel", {
      modelName: `${this.stackName}-model-${imageTag}`,
      executionRoleArn: sagemakerRole.roleArn,
      primaryContainer: {
        image: repository.repositoryUriForTag(imageTag),
        environment: {
          WHISPER_MODEL: "tiny",
          AWS_REGION: this.region,
        },
      },
    });

    // Real-time endpoint: always warm, no cold starts. ml.c5.xlarge = 4 vCPU (~$0.20/h list price).
    // The config name carries the instance type because endpoint configs are immutable.
    const instanceType = "ml.c5.xlarge";
    const endpointConfig = new sagemaker.CfnEndpointConfig(this, "ScoringEndpointConfigRealtime", {
      endpointConfigName: `${this.stackName}-${instanceType.replace(/\./g, "-")}-${imageTag}`,
      productionVariants: [{
        modelName: model.modelName!,
        variantName: "default",
        instanceType,
        initialInstanceCount: 1,
        initialVariantWeight: 1,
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
