// Creates the first Super Admin (Auth login + profile). Run once on your computer.
// GOOGLE_APPLICATION_CREDENTIALS=path/to/serviceAccountKey.json node scripts/create-admin.js   (never commit the key)
const admin=require("firebase-admin"),rl=require("readline").createInterface({input:process.stdin,output:process.stdout});
const ask=q=>new Promise(r=>rl.question(q,r));
(async()=>{admin.initializeApp();const email=(await ask("Super Admin email: ")).trim(),name=(await ask("Full name: ")).trim(),pw=await ask("Password (min 8 characters): "),mid=(await ask("Member ID (e.g. KCD71-001): ")).trim();
 const u=await admin.auth().createUser({email,password:pw,displayName:name}),db=admin.firestore(),now=admin.firestore.FieldValue.serverTimestamp();
 await db.doc("users/"+u.uid).set({name,email,role:"superadmin",status:"active",memberId:mid,createdAt:now});
 await db.doc("memberIds/"+mid).set({uid:u.uid});await db.doc("wardenProfiles/"+u.uid).set({uid:u.uid,name,designation:"Super Admin"});
 console.log("Super Admin created. UID:",u.uid,"\nSign in at your site with that email and password.");rl.close()})().catch(e=>{console.error("Failed:",e.message);process.exit(1)});
