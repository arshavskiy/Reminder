import {MongoClient, ObjectId} from "mongodb";

// One-time repair for the confirmed mailbox/account conflict. Dry run by default.
const ownerId = new ObjectId("6a10a0e0453ac80348bb04b3");
const previousId = new ObjectId("6a9423886b834afe65a172e4");
const email = "arshavsky.pasha@gmail.com";
const fields = ["gmail_email", "gmail_access_token", "gmail_refresh_token", "gmail_token_expires_at", "gmail_scope_granted"];
const preserveExisting = process.argv.includes("--preserve-existing");
if (!process.env.REPAIR_DB_URI || !process.env.REPAIR_DB_NAME) throw new Error("Explicit repair database required");
const client = new MongoClient(process.env.REPAIR_DB_URI, {serverSelectionTimeoutMS: 10000});
try {
  await client.connect();
  const db = client.db(process.env.REPAIR_DB_NAME);
  if (db.databaseName !== (preserveExisting ? "reminder-dev" : "reminder-app")) throw new Error("Target database mismatch");
  const session = client.startSession();
  try {
    await session.withTransaction(async () => {
      const users = db.collection("users");
      const owner = await users.findOne({_id: ownerId}, {session});
      const previous = await users.findOne({_id: previousId}, {session});
      if (owner?.email !== email || previous?.email !== "trial@user.com") throw new Error("Account identity mismatch");
      if (owner.gmail_email === email && !previous.gmail_email) {
        console.log(JSON.stringify({database: db.databaseName, status: "already_repaired"}));
        return;
      }
      if (previous.gmail_email !== email || !previous.gmail_access_token || previous.gmail_scope_granted === false) throw new Error("Source connection mismatch");
      if (preserveExisting) {
        if (!owner.gmail_access_token || !owner.gmail_refresh_token || (owner.gmail_email && owner.gmail_email !== email)) throw new Error("Target connection mismatch");
      } else if (owner.gmail_email || owner.gmail_access_token || owner.gmail_refresh_token) throw new Error("Target already has a connection");
      if (process.argv.includes("--apply")) {
        // MongoDB retains the old unique index key until transaction commit.
        // Transfer credentials atomically, then claim the released email key.
        const connection = preserveExisting ? {} : Object.fromEntries(fields.filter(key => key !== "gmail_email" && previous[key] !== undefined).map(key => [key, previous[key]]));
        await users.updateOne({_id: ownerId}, {$set: {...connection, updated_at: new Date()}}, {session});
        await users.updateOne({_id: previousId}, {$unset: Object.fromEntries(fields.map(key => [key, ""])), $set: {updated_at: new Date()}}, {session});
      }
    });
    if (process.argv.includes("--apply")) {
      await db.collection("users").updateOne({_id: ownerId, email}, {$set: {gmail_email: email}});
    }
    const owners = await db.collection("users").find({gmail_email: email}, {projection: {_id: 1, email: 1}}).toArray();
    console.log(JSON.stringify({database: db.databaseName, applied: process.argv.includes("--apply"), mailboxOwners: owners}));
    if (process.argv.includes("--apply") && (owners.length !== 1 || !owners[0]._id.equals(ownerId))) throw new Error("Repair verification failed");
    if (process.argv.includes("--apply")) {
      const oldAccount = await db.collection("users").findOne({_id: previousId});
      if (fields.some(key => oldAccount[key] !== undefined)) throw new Error("Repair source cleanup failed");
      console.log(JSON.stringify({database: db.databaseName, previousConnectionRemoved: true}));
    }
  } finally {
    await session.endSession();
  }
} catch (error) {
  console.error(error.name, error.code, error.codeName, error.message.startsWith("Account") || error.message.startsWith("Source") || error.message.startsWith("Target") || error.message.startsWith("Repair") ? error.message : "Database operation failed");
  process.exitCode = 1;
} finally {
  await client.close();
}
