import { APIGatewayProxyHandler } from "aws-lambda";
import { handler as summaryHandler } from "./scores-summary.js";
import { handler as contentHandler } from "./scores-content.js";

export const handler: APIGatewayProxyHandler = async (event, context, callback) => {
  const path = event.path || event.resource || "";

  if (path.includes("/content/")) {
    return contentHandler(event, context, callback) as any;
  }
  return summaryHandler(event, context, callback) as any;
};
