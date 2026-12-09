import { MongoClient } from "mongodb";

const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
const db = client.db(process.env.MONGODB_DB);
const user = await db.collection("users").findOne({ email: "arshavsky.pasha@gmail.com" });
const uid = user._id.toString();
console.log("userId:", uid, "plan:", user.plan);
const profile = await db.collection("profiles").findOne({ user_id: uid });
console.log("spending_alerts:", JSON.stringify(profile?.spending_alerts));
const wc = await db.collection("reminders").countDocuments({ user_id: uid, kind: "warranty" });
console.log("warranty reminders:", wc);
const wnd = await db.collection("reminders").countDocuments({ user_id: uid, kind: "warranty", return_deadline: { $exists: false } });
console.log("warranty without return_deadline:", wnd);
const ic = await db.collection("gmail_imports").countDocuments({ user_id: uid });
console.log("gmail_imports:", ic);
await client.close();
