import * as cdk from "aws-cdk-lib";
import * as cognito from "aws-cdk-lib/aws-cognito";
import { Construct } from "constructs";

/**
 * AuthStack — Cognito user pool for the German Speaking Trainer.
 *
 * Single-user configuration (personal use app):
 *  - Email as sign-in alias
 *  - No MFA (personal use, not needed)
 *  - Self-sign-up disabled (admin creates the single user)
 *  - Relaxed password policy (minimum 8 chars)
 *  - Account recovery via email
 */
export class AuthStack extends cdk.Stack {
  public readonly userPool: cognito.UserPool;
  public readonly userPoolClient: cognito.UserPoolClient;
  public readonly userPoolDomain: cognito.UserPoolDomain;

  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    this.userPool = new cognito.UserPool(this, "UserPool", {
      userPoolName: `${cdk.Stack.of(this).stackName}-UserPool`,
      selfSignUpEnabled: false,
      signInAliases: { username: true },
      accountRecovery: cognito.AccountRecovery.NONE,
      mfa: cognito.Mfa.OFF,
      passwordPolicy: {
        minLength: 6,
        requireLowercase: false,
        requireUppercase: false,
        requireDigits: false,
        requireSymbols: false,
      },
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    // User pool client for the frontend SPA — no client secret required
    this.userPoolClient = this.userPool.addClient("SPAClient", {
      userPoolClientName: `${cdk.Stack.of(this).stackName}-SPAClient`,
      generateSecret: false,
      oAuth: {
        flows: {
          implicitCodeGrant: true,
          authorizationCodeGrant: true,
        },
        scopes: [
          cognito.OAuthScope.OPENID,
          cognito.OAuthScope.EMAIL,
          cognito.OAuthScope.PROFILE,
        ],
        callbackUrls: ["http://localhost:5173/callback"],
        logoutUrls: ["http://localhost:5173/"],
      },
      authFlows: {
        userSrp: true,
      },
    });

    // Cognito-hosted domain for the login UI (globally unique).
    // Suffix with the account ID so the prefix is unique per account and
    // never collides with a prior account that still owns the old prefix.
    this.userPoolDomain = this.userPool.addDomain("CognitoDomain", {
      cognitoDomain: {
        domainPrefix: `germantrainer-${cdk.Aws.ACCOUNT_ID}`,
      },
    });

    // Stack outputs
    new cdk.CfnOutput(this, "UserPoolId", {
      value: this.userPool.userPoolId,
      description: "Cognito User Pool ID",
      exportName: `${this.stackName}-UserPoolId`,
    });

    new cdk.CfnOutput(this, "UserPoolArn", {
      value: this.userPool.userPoolArn,
      description: "Cognito User Pool ARN",
      exportName: `${this.stackName}-UserPoolArn`,
    });

    new cdk.CfnOutput(this, "UserPoolClientId", {
      value: this.userPoolClient.userPoolClientId,
      description: "Cognito User Pool Client ID",
      exportName: `${this.stackName}-UserPoolClientId`,
    });

    new cdk.CfnOutput(this, "UserPoolDomain", {
      value: `https://${this.userPoolDomain.domainName}.auth.${this.region}.amazoncognito.com`,
      description: "Cognito User Pool Domain URL",
      exportName: `${this.stackName}-UserPoolDomain`,
    });
  }
}
