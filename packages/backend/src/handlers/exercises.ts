import { APIGatewayProxyHandler } from "aws-lambda";
import { handler as generateHandler } from "./exercises-generate.js";
import { handler as getHandler } from "./exercises-get.js";
import { handler as submitHandler } from "./exercises-submit.js";

export const handler: APIGatewayProxyHandler = async (event, context, callback) => {
  const method = event.httpMethod;
  const path = event.path || event.resource || "";

  if (method === "POST" && path.includes("/submit")) {
    return submitHandler(event, context, callback) as any;
  }
  if (method === "POST") {
    return generateHandler(event, context, callback) as any;
  }
  return getHandler(event, context, callback) as any;
};
