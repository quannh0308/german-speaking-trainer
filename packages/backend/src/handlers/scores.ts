import { APIGatewayProxyHandler } from "aws-lambda";
import { handler as summaryHandler } from "./scores-summary.js";
import { handler as contentHandler } from "./scores-content.js";
import { handler as activityHandler } from "./activity-scores.js";

export const handler: APIGatewayProxyHandler = async (event, context, callback) => {
  const params = event.queryStringParameters || {};
  const path = event.path || "";

  // Route /scores/activity to activity-scores handler
  if (path.endsWith("/activity") || params.activity !== undefined) {
    return activityHandler(event, context, callback) as any;
  }
  if (params.contentId) {
    return contentHandler(event, context, callback) as any;
  }
  if (params.type === 'weekly') {
    // Return weekly data by calling summary and extracting weekly field
    const result = await summaryHandler(event, context, callback) as any;
    if (result.statusCode === 200) {
      const body = JSON.parse(result.body);
      return { ...result, body: JSON.stringify({ weeks: [body.weekly] }) };
    }
    return result;
  }
  return summaryHandler(event, context, callback) as any;
};
