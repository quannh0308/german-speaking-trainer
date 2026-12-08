import type { APIGatewayProxyHandler } from "aws-lambda";
import { QueryCommand } from "@aws-sdk/lib-dynamodb";
import { docClient } from "../utils/dynamodb.js";
import { getEnv } from "../utils/env.js";
import { getPresignedGetUrl } from "../utils/s3.js";
import { corsHeaders } from "../utils/cors.js";
import { META_SK, SEGMENT_SK_PREFIX, contentPk, segmentAudioKey, segmentIndexFromSk } from "@german-trainer/shared";

export const handler: APIGatewayProxyHandler = async (event) => {
  try {
    const env = getEnv();
    const tableName = env.CONTENT_TABLE_NAME;
    const mediaBucket = env.MEDIA_BUCKET_NAME;

    const contentId = event.pathParameters?.id;
    if (!contentId) {
      return response(400, { error: "Missing content ID in path parameters." });
    }

    // Query all records for this content item (META + all SEG# records)
    const result = await docClient.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: "pk = :pk",
        ExpressionAttributeValues: {
          ":pk": contentPk(contentId),
        },
      }),
    );

    const items = result.Items ?? [];

    // Separate META record from segment records
    const metaRecord = items.find((item) => item.sk === META_SK);
    if (!metaRecord) {
      return response(404, { error: "Content not found." });
    }

    const segments = items
      .filter((item) => typeof item.sk === "string" && item.sk.startsWith(SEGMENT_SK_PREFIX))
      .sort((a, b) => {
        return segmentIndexFromSk(a.sk as string) - segmentIndexFromSk(b.sk as string);
      });

    // Generate presigned GET URLs for media fields
    let presignedMediaUrl: string | undefined;
    let presignedCoverImageUrl: string | undefined;
    let presignedVideoUrl: string | undefined;

    if (metaRecord.videoUrl) {
      presignedVideoUrl = await getPresignedGetUrl(mediaBucket, metaRecord.videoUrl as string);
    }

    if (metaRecord.mediaUrl) {
      presignedMediaUrl = await getPresignedGetUrl(mediaBucket, metaRecord.mediaUrl as string);
    }

    if (metaRecord.coverImageUrl) {
      presignedCoverImageUrl = await getPresignedGetUrl(mediaBucket, metaRecord.coverImageUrl as string);
    }

    // Generate presigned URLs for each segment's audio
    const segmentsWithAudio = await Promise.all(
      segments.map(async (seg, i) => {
        const audioUrl = await getPresignedGetUrl(mediaBucket, segmentAudioKey(contentId, i));
        const imageUrl = seg.imageUrl
          ? await getPresignedGetUrl(mediaBucket, seg.imageUrl as string)
          : undefined;
        return { ...seg, audioUrl, imageUrl };
      })
    );

    return response(200, {
      ...metaRecord,
      mediaUrl: presignedMediaUrl ?? metaRecord.mediaUrl,
      coverImageUrl: presignedCoverImageUrl ?? metaRecord.coverImageUrl,
      videoUrl: presignedVideoUrl,
      segments: segmentsWithAudio,
    });
  } catch (err) {
    console.error("Error fetching content:", err);
    return response(500, { error: "Internal server error" });
  }
};

function response(statusCode: number, body: unknown) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type,Authorization",
    },
    body: JSON.stringify(body),
  };
}
