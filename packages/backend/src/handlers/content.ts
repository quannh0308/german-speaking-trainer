import { APIGatewayProxyHandler } from "aws-lambda";
import { handler as listHandler } from "./content-list.js";
import { handler as getHandler } from "./content-get.js";
import { handler as generateHandler } from "./content-generate.js";

export const handler: APIGatewayProxyHandler = async (event, context, callback) => {
  const method = event.httpMethod;
  const path = event.path || event.resource || "";

  if (method === "POST") {
    return generateHandler(event, context, callback) as any;
  }
  if (method === "GET" && path.includes("/content/")) {
    return getHandler(event, context, callback) as any;
  }
  return listHandler(event, context, callback) as any;
};
