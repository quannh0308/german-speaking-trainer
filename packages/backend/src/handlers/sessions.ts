import { APIGatewayProxyHandler } from "aws-lambda";
import { handler as createHandler } from "./session-create.js";
import { handler as recordingHandler } from "./session-recording.js";
import { handler as analyzeStartHandler } from "./session-analyze-start.js";
import { handler as analyzeStatusHandler } from "./session-analyze-status.js";

export const handler: APIGatewayProxyHandler = async (event, context, callback) => {
  const method = event.httpMethod;
  const path = event.path || event.resource || "";

  if (method === "POST" && path.includes("/analyze")) {
    return analyzeStartHandler(event, context, callback) as any;
  }
  if (method === "GET" && path.includes("/analyze/")) {
    return analyzeStatusHandler(event, context, callback) as any;
  }
  if (method === "POST" && path.includes("/recordings")) {
    return recordingHandler(event, context, callback) as any;
  }
  return createHandler(event, context, callback) as any;
};
