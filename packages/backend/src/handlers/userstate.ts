import type { APIGatewayProxyHandler } from "aws-lambda";
import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { docClient } from "../utils/dynamodb.js";
import { corsHeaders } from "../utils/cors.js";
import { getUserId } from "../utils/identity.js";
import { userPk, userStateSk } from "@german-trainer/shared";

function res(statusCode: number, body: unknown) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json", ...corsHeaders() },
    body: JSON.stringify(body),
  };
}

export const handler: APIGatewayProxyHandler = async (event) => {
  if (event.httpMethod === "OPTIONS") return res(200, "");

  const tableName = process.env.SCORES_TABLE_NAME;
  if (!tableName) return res(500, { error: "SCORES_TABLE_NAME not configured" });

  const userId = getUserId(event);
  if (!userId) return res(401, { error: "Unauthorized" });

  const stateType = event.pathParameters?.type;
  if (!stateType) return res(400, { error: "Missing state type" });

  const pk = userPk(userId);
  const sk = userStateSk(stateType);

  if (event.httpMethod === "GET") {
    const result = await docClient.send(new GetCommand({ TableName: tableName, Key: { pk, sk } }));
    return res(200, result.Item?.data ?? null);
  }

  if (event.httpMethod === "PUT") {
    const body = JSON.parse(event.body || "null");
    if (!body) return res(400, { error: "Missing body" });
    await docClient.send(new PutCommand({
      TableName: tableName,
      Item: { pk, sk, data: body, updatedAt: new Date().toISOString() },
    }));
    return res(200, { success: true });
  }

  return res(405, { error: "Method not allowed" });
};
