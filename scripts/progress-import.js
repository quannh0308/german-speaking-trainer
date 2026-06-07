#!/usr/bin/env node
/**
 * Import user progress from local backup into DynamoDB Scores table.
 * Use after migrating to a new AWS account.
 * Input: data/progress-backup.json
 */
const { DynamoDBDocumentClient, PutCommand } = require('@aws-sdk/lib-dynamodb');
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const fs = require('fs');
const path = require('path');

const client = DynamoDBDocumentClient.from(new DynamoDBClient({ region: 'us-east-1' }));
const TABLE = 'GermanTrainer-Storage-Scores';
const INPUT = path.join(__dirname, '..', 'data', 'progress-backup.json');

async function run() {
  if (!fs.existsSync(INPUT)) { console.error('No backup file found:', INPUT); process.exit(1); }
  const items = JSON.parse(fs.readFileSync(INPUT, 'utf8'));
  let ok = 0, err = 0;
  for (const item of items) {
    try { await client.send(new PutCommand({ TableName: TABLE, Item: item })); ok++; }
    catch (e) { err++; if (err < 3) console.error(e.message); }
  }
  console.log(`Imported ${ok} records, ${err} errors`);
}
run();
