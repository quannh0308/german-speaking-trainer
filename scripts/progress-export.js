#!/usr/bin/env node
/**
 * Export all user progress from DynamoDB Scores table to a local JSON file.
 * This preserves scores, streaks, SRS state across account migrations.
 * Output: data/progress-backup.json (gitignored)
 */
const { DynamoDBClient, ScanCommand } = require('@aws-sdk/client-dynamodb');
const { unmarshall } = require('@aws-sdk/util-dynamodb');
const fs = require('fs');
const path = require('path');

const client = new DynamoDBClient({ region: 'us-east-1' });
const TABLE = 'GermanTrainer-Storage-Scores';
const OUT = path.join(__dirname, '..', 'data', 'progress-backup.json');

async function run() {
  const items = [];
  let lastKey;
  do {
    const resp = await client.send(new ScanCommand({ TableName: TABLE, ExclusiveStartKey: lastKey }));
    for (const item of resp.Items || []) items.push(unmarshall(item));
    lastKey = resp.LastEvaluatedKey;
  } while (lastKey);
  
  fs.writeFileSync(OUT, JSON.stringify(items, null, 2));
  console.log(`Exported ${items.length} score/progress records to ${OUT}`);
}
run();
