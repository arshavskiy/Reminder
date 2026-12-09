/**
 * Diagnose S3 storage for a specific document or all recent docs.
 * Usage:
 *   node server/scripts/check-doc-storage.mjs [documentId]
 *
 * Env vars needed: MONGODB_URI (or MONGODB_PRODUCTION_URI), MONGODB_DB,
 * plus one set of S3 vars (BUCKET_* or ENDPOINT/ACCESS_KEY_ID/SECRET_ACCESS_KEY).
 */
import { MongoClient, ObjectId } from "mongodb";
import { S3Client, HeadObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const uri = process.env.MONGODB_URI ?? process.env.MONGODB_PRODUCTION_URI;
const dbName = process.env.MONGODB_DB ?? "reminder-app";
const docId = process.argv[2];

if (!uri) {
  console.error("MONGODB_URI env var required");
  process.exit(1);
}

// --- Reconstruct S3 config same as spaces.ts ---
function normalise(ep) {
  return ep.startsWith("http://") || ep.startsWith("https://") ? ep : `https://${ep}`;
}

function getStorageConfig() {
  const endpoint = process.env.BUCKET_ENDPOINT ?? process.env.ENDPOINT;
  const bucket = process.env.BUCKET_NAME ?? process.env.BUCKET;
  const key = process.env.BUCKET_ACCESS_KEY_ID ?? process.env.ACCESS_KEY_ID;
  const secret = process.env.BUCKET_SECRET_ACCESS_KEY ?? process.env.SECRET_ACCESS_KEY;
  const region = process.env.BUCKET_REGION ?? process.env.REGION ?? "auto";
  if (endpoint && bucket && key && secret) {
    return { endpoint: normalise(endpoint), region, key, secret, bucket,
             forcePathStyle: process.env.BUCKET_FORCE_PATH_STYLE === "true" };
  }
  // DO Spaces fallback
  const doEp = process.env.DO_SPACES_ENDPOINT;
  const doKey = process.env.DO_SPACES_KEY;
  const doSecret = process.env.DO_SPACES_SECRET;
  const doBucket = process.env.DO_SPACES_BUCKET;
  if (doEp && doKey && doSecret && doBucket) {
    return { endpoint: normalise(doEp), region: process.env.DO_SPACES_REGION ?? "fra1",
             key: doKey, secret: doSecret, bucket: doBucket, forcePathStyle: false };
  }
  return null;
}

const config = getStorageConfig();
console.log("\n=== S3 CONFIG ===");
if (!config) {
  console.error("❌ No S3 config found. Check BUCKET_ENDPOINT/BUCKET_NAME/BUCKET_ACCESS_KEY_ID/BUCKET_SECRET_ACCESS_KEY");
} else {
  console.log("endpoint:", config.endpoint);
  console.log("bucket  :", config.bucket);
  console.log("region  :", config.region);
  console.log("key     :", config.key.slice(0, 6) + "...");
  console.log("pathStyle:", config.forcePathStyle);
}

const s3 = config ? new S3Client({
  endpoint: config.endpoint,
  region: config.region,
  credentials: { accessKeyId: config.key, secretAccessKey: config.secret },
  forcePathStyle: config.forcePathStyle,
}) : null;

// --- MongoDB ---
const mongo = new MongoClient(uri);
await mongo.connect();
const db = mongo.db(dbName);

async function checkDoc(doc) {
  console.log(`\n--- doc ${doc._id} ---`);
  console.log("file_name :", doc.file_name ?? "(none)");
  console.log("spaces_key:", doc.spaces_key ?? "(none — local file only)");
  console.log("signed_url_expires_at:", doc.signed_url_expires_at ?? "(none)");

  if (!doc.spaces_key) {
    console.log("⚠️  No spaces_key — document is local only, not in S3.");
    return;
  }
  if (!s3 || !config) {
    console.log("❌ S3 not configured — cannot check if key exists.");
    return;
  }
  try {
    await s3.send(new HeadObjectCommand({ Bucket: config.bucket, Key: doc.spaces_key }));
    console.log("✅ Key EXISTS in S3");
    const url = await getSignedUrl(s3, new GetObjectCommand({ Bucket: config.bucket, Key: doc.spaces_key }), { expiresIn: 300 });
    console.log("Signed URL (5min):", url);
  } catch (err) {
    const httpStatus = err?.$metadata?.httpStatusCode;
    const code = err?.name ?? err?.Code ?? String(httpStatus);
    if (code === "NotFound" || code === "NoSuchKey" || httpStatus === 404) {
      console.log("❌ Key MISSING in S3 (HeadObject returned", code, ")");
      console.log("   Key was:", doc.spaces_key);
    } else {
      console.log("❌ HeadObject error name:", err?.name);
      console.log("❌ HeadObject error message:", err?.message);
      console.log("❌ HTTP status:", httpStatus);
      console.log("❌ Code:", err?.Code ?? err?.code);
      console.log("❌ Full err:", JSON.stringify(err, null, 2));
    }
  }
}

if (docId) {
  let doc;
  try {
    doc = await db.collection("documents").findOne({ _id: new ObjectId(docId) });
  } catch {
    doc = await db.collection("documents").findOne({ _id: docId });
  }
  if (!doc) { console.error("Document not found:", docId); }
  else await checkDoc(doc);
} else {
  // Check last 10 docs with spaces_key
  const docs = await db.collection("documents")
    .find({ spaces_key: { $exists: true, $ne: null } })
    .sort({ created_at: -1 })
    .limit(10)
    .toArray();
  console.log(`\nChecking last ${docs.length} S3-backed documents...`);
  for (const d of docs) await checkDoc(d);
}

await mongo.close();
