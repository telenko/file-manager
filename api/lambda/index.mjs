import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, UpdateCommand } from "@aws-sdk/lib-dynamodb";

const s3 = new S3Client({});
const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));

const FILES = [
  "v1/model_text.onnx",
  "v1/model_vision.onnx",
  "v1/text_tokenizer.json",
];

export const handler = async (event) => {
  const secret = event.headers?.["x-app-secret"];
  if (secret !== process.env.APP_SHARED_SECRET) {
    return { statusCode: 401, body: JSON.stringify({ error: "Unauthorized" }) };
  }

  const monthKey = new Date().toISOString().slice(0, 7); // e.g. "2026-11"
  const limit = Number(process.env.MONTHLY_LIMIT || 400);

  try {
    // Atomically increment only if current count is below limit
    await ddb.send(
      new UpdateCommand({
        TableName: process.env.TABLE_NAME,
        Key: { monthKey },
        UpdateExpression: "SET downloads = if_not_exists(downloads, :zero) + :inc",
        ConditionExpression: "attribute_not_exists(downloads) OR downloads < :limit",
        ExpressionAttributeValues: {
          ":zero": 0,
          ":inc": 1,
          ":limit": limit,
        },
      })
    );
  } catch (err) {
    if (err.name === "ConditionalCheckFailedException") {
      return {
        statusCode: 429,
        body: JSON.stringify({ error: "Monthly free download limit reached" }),
      };
    }
    throw err;
  }

  const urls = {};
  for (const key of FILES) {
    const fileName = key.split("/").pop();
    const cmd = new GetObjectCommand({
      Bucket: process.env.BUCKET_NAME,
      Key: key,
    });
    urls[fileName] = await getSignedUrl(s3, cmd, { expiresIn: 900 }); // 15 min
  }

  return {
    statusCode: 200,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ urls }),
  };
};