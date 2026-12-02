// Local backup/restore using the Admin SDK. Run on YOUR computer only. NEVER commit the service account key.
// Setup: npm i firebase-admin ; download a service-account key from Firebase Console > Project settings > Service accounts.
// Backup:  GOOGLE_APPLICATION_CREDENTIALS=key.json node scripts/backup.js backup backup.json
// Restore: GOOGLE_APPLICATION_CREDENTIALS=key.json node scripts/backup.js restore backup.json
const admin=require("firebase-admin"),fs=require("fs");admin.initializeApp();const db=admin.firestore(),[,,mode,file]=process.argv;
const enc=v=>v&&v.toDate?{__ts:v.toMillis()}:Array.isArray(v)?v.map(enc):v&&typeof v==="object"?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,enc(x)])):v;
const dec=v=>v&&v.__ts!==undefined?admin.firestore.Timestamp.fromMillis(v.__ts):Array.isArray(v)?v.map(dec):v&&typeof v==="object"?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,dec(x)])):v;
async function walk(col,out){for(const d of (await col.get()).docs){out[d.ref.path]=enc(d.data());for(const c of await d.ref.listCollections())await walk(c,out)}}
(async()=>{if(mode==="backup"){const out={};for(const c of await db.listCollections())await walk(c,out);fs.writeFileSync(file,JSON.stringify(out));console.log("Saved",Object.keys(out).length,"documents")}
else if(mode==="restore"){const all=JSON.parse(fs.readFileSync(file));for(const [p,d] of Object.entries(all))await db.doc(p).set(dec(d));console.log("Restored",Object.keys(all).length,"documents")}
else console.log("Usage: backup|restore <file>")})();
