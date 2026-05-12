import * as cdk from "aws-cdk-lib";
import * as iam from "aws-cdk-lib/aws-iam";
import { Construct } from "constructs";

/**
 * AIStack — IAM roles for AI service access in the German Speaking Trainer.
 *
 * Creates an IAM role that Lambda functions can assume to call:
 *  - Amazon Bedrock (translation, scoring, content generation, image generation)
 *  - Amazon Polly (German TTS with neural voices)
 *  - Amazon Transcribe (speech-to-text for pronunciation analysis)
 *
 * Policies for each service are attached separately (tasks 4.2–4.4).
 */
export class AIStack extends cdk.Stack {
  /** IAM role for Lambda functions that need to invoke AI services. */
  public readonly aiServiceRole: iam.Role;

  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    this.aiServiceRole = new iam.Role(this, "AIServiceRole", {
      roleName: `${cdk.Stack.of(this).stackName}-AIServiceRole`,
      assumedBy: new iam.ServicePrincipal("lambda.amazonaws.com"),
      description:
        "Role assumed by Lambda functions to invoke AI services (Bedrock, Polly, Transcribe)",
    });

    // Bedrock model invocation policy — covers Claude (translation/scoring/generation)
    // and Titan/Stability (image generation). Uses wildcard for model ARNs since
    // foundation models are AWS-managed (no account ID) and specific model IDs may change.
    this.aiServiceRole.addToPolicy(
      new iam.PolicyStatement({
        sid: "BedrockModelInvocation",
        actions: [
          "bedrock:InvokeModel",
          "bedrock:InvokeModelWithResponseStream",
        ],
        resources: ["arn:aws:bedrock:*::foundation-model/*"],
      })
    );

    // Amazon Polly policy — German TTS with neural voices for word/phrase pronunciation
    // and content generation audio. Polly does not support resource-level permissions
    // for these actions, so Resource is "*".
    this.aiServiceRole.addToPolicy(
      new iam.PolicyStatement({
        sid: "PollySpeechSynthesis",
        actions: [
          "polly:SynthesizeSpeech",
          "polly:DescribeVoices",
          "polly:StartSpeechSynthesisTask",
          "polly:GetSpeechSynthesisTask",
        ],
        resources: ["*"],
      })
    );

    // Amazon Transcribe policy — speech-to-text for pronunciation analysis.
    // Used to transcribe Learner recordings and compare against expected German text.
    // Transcribe does not support resource-level permissions for these actions,
    // so Resource is "*".
    this.aiServiceRole.addToPolicy(
      new iam.PolicyStatement({
        sid: "TranscribeSpeechToText",
        actions: [
          "transcribe:StartTranscriptionJob",
          "transcribe:GetTranscriptionJob",
          "transcribe:DeleteTranscriptionJob",
        ],
        resources: ["*"],
      })
    );

    // --- Stack Outputs ---

    new cdk.CfnOutput(this, "AIServiceRoleArn", {
      value: this.aiServiceRole.roleArn,
      description: "ARN of the IAM role for AI service access (Bedrock, Polly, Transcribe)",
      exportName: `${this.stackName}-AIServiceRoleArn`,
    });

    new cdk.CfnOutput(this, "AIServiceRoleName", {
      value: this.aiServiceRole.roleName,
      description: "Name of the IAM role for AI service access",
      exportName: `${this.stackName}-AIServiceRoleName`,
    });
  }
}
