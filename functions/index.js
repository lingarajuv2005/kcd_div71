// Cloud Functions (needs the Blaze plan). Region asia-south1.
const {setGlobalOptions}=require("firebase-functions/v2");
const {onDocumentCreated}=require("firebase-functions/v2/firestore");
const {onSchedule}=require("firebase-functions/v2/scheduler");
const {onCall,HttpsError}=require("firebase-functions/v2/https");
const admin=require("firebase-admin"),crypto=require("crypto");
admin.initializeApp();const db=admin.firestore(),TS=()=>admin.firestore.FieldValue.serverTimestamp();
setGlobalOptions({region:"asia-south1",maxInstances:5});
const TOP=["superadmin","dw","ddw"],ROLES=["superadmin","dw","ddw","pw","dpw","sw","volunteer"];
const DES={superadmin:"Super Admin",dw:"DW",ddw:"DDW",pw:"PW",dpw:"DPW",sw:"SW",volunteer:"Volunteer"};

async function tokensFor(uids){const out=[];for(let i=0;i<uids.length;i+=300){const refs=uids.slice(i,i+300).map(u=>db.doc("pushTokens/"+u));(await db.getAll(...refs)).forEach(s=>s.exists&&out.push(...(s.data().tokens||[])))}return [...new Set(out)]}
async function push(uids,title,body,link){const tokens=await tokensFor(uids);for(let i=0;i<tokens.length;i+=500)await admin.messaging().sendEachForMulticast({tokens:tokens.slice(i,i+500),notification:{title,body:body||"KCD Div 71"},data:{link:link||"#dashboard"}})}

// Push for every in-app notification
exports.onNotification=onDocumentCreated("notifications/{id}",async e=>{const d=e.data.data();await push([d.toUid],d.title,"",d.link)});

// Push for every chat message, to that group's members only
exports.onChatMessage=onDocumentCreated("chatGroups/{gid}/messages/{mid}",async e=>{
 const m=e.data.data(),g=(await db.doc("chatGroups/"+e.params.gid).get()).data();if(!g)return;
 const ids=async q=>(await q.get()).docs.filter(d=>d.data().status==="active").map(d=>({id:d.id,...d.data()})),U=db.collection("users");let us;
 if(g.type==="division")us=await ids(U);else if(g.type==="senior")us=await ids(U.where("role","in",TOP));
 else if(g.type==="leadership")us=await ids(U.where("role","in",[...TOP,"pw","dpw"]));
 else us=[...(await ids(U.where("postId","==",g.postId))).filter(u=>["pw","dpw","sw"].includes(u.role)),...await ids(U.where("role","in",TOP))];
 await push([...new Set(us.map(u=>u.id))].filter(u=>u!==m.senderUid),g.name||"Chat",(m.senderName+": "+(m.text||m.question||m.fileName||"")).slice(0,120),"#chat")});

// Daily 07:00 IST reminders for duties today / tomorrow (creates notifications, which trigger push)
exports.dutyReminders=onSchedule({schedule:"0 7 * * *",timeZone:"Asia/Kolkata"},async()=>{
 const t=new Date(Date.now()+5.5*3600e3),today=t.toISOString().slice(0,10),tom=new Date(t.getTime()+864e5).toISOString().slice(0,10);
 for(const d of (await db.collection("duties").where("date","in",[today,tom]).get()).docs){const x=d.data();let uids=x.assignedUids||[];
  if(!uids.length&&x.postId&&x.postId!=="all")uids=(await db.collection("users").where("postId","==",x.postId).get()).docs.map(u=>u.id);
  if(!uids.length)continue;const b=db.batch();
  uids.slice(0,400).forEach(u=>b.set(db.collection("notifications").doc(),{toUid:u,fromUid:"system",title:(x.date===today?"Duty today: ":"Duty tomorrow: ")+x.title,link:"#duties",read:false,createdAt:TS()}));await b.commit()}});

async function requireSA(req){if(!req.auth)throw new HttpsError("unauthenticated","Sign in first.");const s=await db.doc("users/"+req.auth.uid).get();
 if(!s.exists||s.data().role!=="superadmin"||s.data().status!=="active")throw new HttpsError("permission-denied","Super Admin only.");return s.data()}
const clean=(v,n=120)=>String(v||"").trim().slice(0,n);

// Create login + profile (+ directory entry). Returns a one-time password-setup link; no password is ever shown.
exports.createMemberAccount=onCall(async req=>{const me=await requireSA(req),d=req.data||{};
 const email=clean(d.email).toLowerCase(),name=clean(d.name),role=clean(d.role),mid=clean(d.memberId,40),postId=clean(d.postId,40),sectorId=clean(d.sectorId,40);
 if(!/^\S+@\S+\.\S+$/.test(email)||!name||!ROLES.includes(role))throw new HttpsError("invalid-argument","Valid email, name and designation are required.");
 if(mid.includes("/"))throw new HttpsError("invalid-argument","Member ID cannot contain /.");
 if(mid&&(await db.doc("memberIds/"+mid).get()).exists)throw new HttpsError("already-exists","Member ID already in use.");
 const u=await admin.auth().createUser({email,displayName:name,password:crypto.randomBytes(18).toString("base64url")});
 try{const b=db.batch();
  b.set(db.doc("users/"+u.uid),{name,email,role,postId,sectorId,memberId:mid,phone:clean(d.phone,20),status:"active",createdAt:TS(),createdBy:req.auth.uid});
  if(mid)b.set(db.doc("memberIds/"+mid),{uid:u.uid});
  if(role!=="volunteer")b.set(db.doc("wardenProfiles/"+u.uid),{uid:u.uid,name,designation:DES[role],postId,sectorId});
  b.set(db.collection("auditLogs").doc(),{uid:req.auth.uid,name:me.name,action:"account created",type:"users",recordId:u.uid,details:role+" "+email,at:TS()});
  await b.commit()}catch(e){await admin.auth().deleteUser(u.uid);throw new HttpsError("internal","Could not save profile: "+e.message)}
 return {uid:u.uid,resetLink:await admin.auth().generatePasswordResetLink(email)}});

// Enable/disable the Auth account itself (used by Suspend / Activate)
exports.setAccountDisabled=onCall(async req=>{await requireSA(req);const {uid,disabled}=req.data||{};
 if(!uid||uid===req.auth.uid)throw new HttpsError("invalid-argument","Invalid account.");await admin.auth().updateUser(uid,{disabled:!!disabled});return {ok:true}});

// Anonymous poll voting: the vote is stored under a random ID with no link to the voter; a separate marker prevents re-voting.
function canChat(g,u){const r=u.role;return u.status==="active"&&(g.type==="division"||(g.type==="senior"&&TOP.includes(r))||(g.type==="leadership"&&[...TOP,"pw","dpw"].includes(r))||(g.type==="post"&&(TOP.includes(r)||(["pw","dpw","sw"].includes(r)&&u.postId===g.postId))))}
exports.castVote=onCall(async req=>{if(!req.auth)throw new HttpsError("unauthenticated","Sign in first.");
 const {gid,mid,choices}=req.data||{},uid=req.auth.uid,u=(await db.doc("users/"+uid).get()).data(),g=(await db.doc("chatGroups/"+gid).get()).data();
 if(!u||!g||!canChat(g,u))throw new HttpsError("permission-denied","Not a member of this group.");
 const mr=db.doc(`chatGroups/${gid}/messages/${mid}`),vr=mr.collection("voters").doc(uid);
 await db.runTransaction(async t=>{const m=(await t.get(mr)).data();
  if(!m||m.type!=="poll"||m.closed||m.demo||(m.closesAt&&m.closesAt.toMillis()<=Date.now()))throw new HttpsError("failed-precondition","Poll is closed or not votable.");
  if(!Array.isArray(choices)||!choices.length||choices.length>m.options.length||(!m.multi&&choices.length!==1)||choices.some(i=>!Number.isInteger(i)||i<0||i>=m.options.length))throw new HttpsError("invalid-argument","Invalid choice.");
  if((await t.get(vr)).exists)throw new HttpsError("already-exists","You have already voted.");
  t.set(vr,{at:TS()});t.set(mr.collection("votes").doc(),{choices,at:TS(),...(m.anonymous?{}:{voterName:u.name,voterUid:uid})})});
 return {ok:true}});
