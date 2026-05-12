import * as cdk from "aws-cdk-lib";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as cloudfront from "aws-cdk-lib/aws-cloudfront";
import * as origins from "aws-cdk-lib/aws-cloudfront-origins";
import { Construct } from "constructs";
import { APIStack } from "./api-stack";

/**
 * Props for FrontendStack — accepts cross-stack reference to the API Gateway URL.
 */
export interface FrontendStackProps extends cdk.StackProps {
  apiStack: APIStack;
}

/**
 * FrontendStack — S3 bucket for SPA static hosting and CloudFront distribution.
 *
 * The S3 bucket blocks all public access and is served exclusively via CloudFront.
 * No website hosting configuration is set on the bucket — CloudFront handles SPA routing.
 */
export class FrontendStack extends cdk.Stack {
  /** S3 bucket hosting the frontend SPA static assets. */
  public readonly websiteBucket: s3.Bucket;

  /** CloudFront distribution serving the SPA. */
  public readonly distribution: cloudfront.Distribution;

  constructor(scope: Construct, id: string, props: FrontendStackProps) {
    super(scope, id, props);

    // S3 bucket for SPA static assets — served via CloudFront
    this.websiteBucket = new s3.Bucket(this, "WebsiteBucket", {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    // Origin Access Identity for CloudFront to read from the private S3 bucket
    const originAccessIdentity = new cloudfront.OriginAccessIdentity(
      this,
      "OAI",
      {
        comment: `OAI for ${this.stackName} website bucket`,
      }
    );

    // Grant CloudFront OAI read access to the S3 bucket
    this.websiteBucket.grantRead(originAccessIdentity);

    // CloudFront distribution — HTTPS only, SPA routing via custom error responses
    this.distribution = new cloudfront.Distribution(this, "Distribution", {
      defaultBehavior: {
        origin: new origins.S3Origin(this.websiteBucket, {
          originAccessIdentity,
        }),
        viewerProtocolPolicy:
          cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
      },
      defaultRootObject: "index.html",
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
      // SPA routing: redirect 403/404 errors to index.html so client-side routing works
      errorResponses: [
        {
          httpStatus: 403,
          responseHttpStatus: 200,
          responsePagePath: "/index.html",
          ttl: cdk.Duration.minutes(5),
        },
        {
          httpStatus: 404,
          responseHttpStatus: 200,
          responsePagePath: "/index.html",
          ttl: cdk.Duration.minutes(5),
        },
      ],
    });

    // Stack outputs
    new cdk.CfnOutput(this, "CloudFrontUrl", {
      value: `https://${this.distribution.distributionDomainName}`,
      description: "CloudFront distribution URL for the frontend SPA",
      exportName: `${this.stackName}-CloudFrontUrl`,
    });

    new cdk.CfnOutput(this, "CloudFrontDistributionId", {
      value: this.distribution.distributionId,
      description: "CloudFront distribution ID (useful for cache invalidation)",
      exportName: `${this.stackName}-CloudFrontDistributionId`,
    });

    new cdk.CfnOutput(this, "WebsiteBucketName", {
      value: this.websiteBucket.bucketName,
      description: "S3 bucket name hosting the frontend static assets",
      exportName: `${this.stackName}-WebsiteBucketName`,
    });
  }
}
