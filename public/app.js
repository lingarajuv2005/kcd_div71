import {initializeApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,onAuthStateChanged,signInWithEmailAndPassword,signOut,sendPasswordResetEmail} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {getFirestore,collection,doc,getDoc,getDocs,setDoc,addDoc,updateDoc,deleteDoc,query,where,limit,orderBy,onSnapshot,serverTimestamp,getCountFromServer,writeBatch,arrayUnion,waitForPendingWrites} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {getStorage,ref,uploadBytes,getBlob} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";
import {getFunctions,httpsCallable} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";
import {getMessaging,getToken} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js";
import {firebaseConfig,features} from "./firebase-config.js";

const fb=initializeApp(firebaseConfig),auth=getAuth(fb),db=getFirestore(fb),st=getStorage(fb),call=n=>httpsCallable(getFunctions(fb,"asia-south1"),n);
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const TOP=["superadmin","dw","ddw"],PW=["pw","dpw"],ALL=[...TOP,...PW,"sw","volunteer"],STAFF=[...TOP,...PW];
const POSTF=["postId","Post ID (or 'all')"];
let me=null,unsubs=[],nu=null,notifs=[];

// Module config: col=collection, r=read roles, w=write roles, scope=query scoping, f=[name,label,type,options,adminOnly]
const M={
 members:{t:"Members & Users",col:"users",r:[...STAFF,"sw"],w:["superadmin"],scope:"user",id:d=>d.uid,
  f:[["uid","Auth UID"],["name","Full name"],["memberId","Member ID"],["role","Designation","select",ALL],["postId","Post ID"],["sectorId","Sector ID"],["phone","Phone"],["email","Email"],["status","Status","select",["active","inactive","suspended"]]]},
 wardens:{t:"Wardens Directory",col:"wardenProfiles",r:ALL,w:["superadmin"],scope:"open",id:d=>d.uid,
  f:[["uid","Auth UID"],["name","Name"],["designation","Designation","select",["Super Admin","DW","DDW","PW","DPW","SW"]],["postId","Post"],["sectorId","Sector"],["photoURL","Photo URL"]]},
 confidential:{t:"Confidential Records",col:"privateMemberRecords",r:TOP,w:["superadmin"],scope:"top",
  f:[["name","Name"],["cform","C-Form number"],["email","Email"]]},
 posts:{t:"Posts",col:"posts",r:ALL,w:["superadmin"],scope:"open",id:d=>d.code,
  after:(d,id)=>setDoc(doc(db,"chatGroups","post_"+id),{type:"post",postId:id,name:"Post group: "+d.name},{merge:true}),
  f:[["code","Post ID"],["name","Post name"],["wardenUid","Post Warden UID"],["deputyUid","Deputy PW UID"],["location","Location"],["description","Description"],["status","Status","select",["active","inactive"]]]},
 sectors:{t:"Sectors",col:"sectors",r:ALL,w:["superadmin"],scope:"open",id:d=>d.code,
  f:[["code","Sector ID"],["name","Sector name"],["postId","Parent post ID"],["wardenUid","Sector Warden UID"],["status","Status","select",["active","inactive"]]]},
 duties:{notify:1,t:"Duties",col:"duties",r:ALL,w:STAFF,scope:"post",
  f:[["title","Duty title"],["category","Category"],["location","Location"],["date","Date","date"],["start","Start","time"],["end","End","time"],POSTF,["sectorId","Sector ID"],["instructions","Instructions","textarea"],["status","Status","select",["scheduled","in progress","completed","cancelled"]]]},
 confirmations:{t:"Duty Confirmation",col:"dutyConfirmations",r:ALL,w:ALL,scope:"post",noAll:1,own:"uid",id:d=>d.dutyId+"_"+me.uid,auto:()=>({uid:me.uid,name:me.name,postId:me.postId||""}),
  f:[["dutyId","Duty ID"],["response","Response","select",["accepted","declined","clarification","pending"]],["note","Note"]]},
 attendance:{t:"Attendance",col:"attendance",r:ALL,w:[...STAFF,"sw"],scope:"post",noAll:1,own:"uid",id:d=>d.dutyId+"_"+d.uid,auto:()=>({markedBy:me.uid,markedByName:me.name}),
  f:[["dutyId","Duty ID"],["uid","Member UID"],POSTF,["status","Status","select",["present","absent","late","excused"]]]},
 incidents:{t:"Incidents",col:"incidents",r:ALL,w:ALL,scope:"post",noAll:1,own:"reportedBy",auto:()=>({reportedBy:me.uid,reportedByName:me.name,postId:me.postId||"",sectorId:me.sectorId||""}),
  f:[["title","Title"],["type","Type"],["description","Description","textarea"],["location","Location"],["severity","Severity","select",["low","medium","high","critical"]],["status","Status","select",["reported","under review","assigned","in progress","resolved","closed"]],["assignedTo","Assigned person (UID)"],["actionTaken","Action taken"],["closure","Closure details","textarea"],["file","Evidence photo","file"]]},
 trainings:{notify:1,t:"Training",col:"trainings",r:ALL,w:STAFF,scope:"post",f:[["title","Title"],["category","Category"],["trainer","Trainer"],["venue","Venue"],["date","Date","date"],["duration","Duration"],POSTF,["status","Status","select",["planned","completed"]],["certificateRef","Certificate ref"]]},
 meetings:{notify:1,t:"Meetings",col:"meetings",r:ALL,w:STAFF,scope:"post",f:[["title","Title"],["agenda","Agenda","textarea"],["date","Date","date"],["time","Time","time"],["venue","Venue / online link"],POSTF,["minutes","Minutes","textarea"],["decisions","Decisions taken","textarea"],["outcome","Outcome","textarea"]]},
 notices:{notify:1,t:"Notices",col:"notices",r:ALL,w:STAFF,scope:"post",f:[["title","Title"],["description","Description","textarea"],["expiry","Expiry date","date"],POSTF,["sectorId","Target sector (optional)"],["roles","Target roles, comma-separated (optional)"],["file","Attachment","file"]]},
 documents:{t:"Documents",col:"documents",r:ALL,w:STAFF,scope:"post",f:[["title","Title"],["category","Category","select",["Official order","Circular","Training material","Duty instruction","Meeting document","Form","Other"]],["file","File","file"],["link","External link (optional)"],["level","Access level (0 everyone, 1 SW+, 2 PW/DPW+, 3 leadership only)","select",["0","1","2","3"]],POSTF]},
 gallery:{t:"Gallery",col:"gallery",r:ALL,w:[...STAFF,"sw"],scope:"post",f:[["title","Caption"],["location","Location"],["date","Date","date"],["album","Event album"],["file","Photo","file"],POSTF]},
 decisions:{notify:1,t:"Decision Register",col:"decisions",r:ALL,w:STAFF,scope:"post",f:[["title","Title"],["description","Description","textarea"],["responsible","Responsible authority"],POSTF,["status","Status","select",["proposed","under discussion","approved","rejected","in progress","completed"]],["assignedTo","Assigned person (UID)"],["dueDate","Due date","date"],["approvedBy","Approved by","text",null,0,1],["decisionDate","Decision date","text",null,0,1]]},
 alerts:{notify:1,t:"Emergency Alerts",col:"emergencyAlerts",r:ALL,w:STAFF,scope:"post",f:[["title","Alert title"],["category","Category","select",["General","Fire","Accident","Flood","Disaster","Duty-related","Other"]],["description","Description","textarea"],["location","Location"],["severity","Severity","select",["low","medium","high","critical"]],POSTF,["sectorId","Target sector (optional)"],["roles","Target roles, comma-separated (optional)"]]},
 feedback:{t:"Feedback & Suggestions",col:"feedback",r:ALL,w:ALL,scope:"mine",auto:()=>({uid:me.uid,name:me.name,status:"submitted"}),
  f:[["category","Category","select",["Suggestion","Feedback","Improvement request","Comment"]],["subject","Subject"],["description","Description","textarea"],["status","Status","select",["submitted","under review","accepted","rejected","implemented"],1],["adminResponse","Admin response","textarea",null,1]]},
 support:{t:"Help & Support",col:"supportTickets",r:ALL,w:ALL,scope:"mine",auto:()=>({uid:me.uid,name:me.name,status:"open"}),
  f:[["category","Category","select",["Login problem","Account problem","Profile problem","Duty problem","Attendance problem","Chat problem","Technical problem","Other"]],["subject","Subject"],["description","Description","textarea"],["file","Screenshot","file"],["status","Status","select",["open","in progress","waiting for user","resolved","closed"],1],["adminResponse","Response","textarea",null,1]]},
 auditlogs:{t:"Audit Logs",col:"auditLogs",r:["superadmin"],scope:"sa",f:[["name","User"],["action","Action"],["type","Record type"],["recordId","Record ID"],["details","Details"],["at","Time"]]}
};
const NAV=["dashboard","profile",...Object.keys(M).slice(0,3),"chat","idcard",...Object.keys(M).slice(3),"reports","settings"];
const TITLES={dashboard:"Dashboard",chat:"Chat & Groups",idcard:"My ID Card",profile:"My Profile",reports:"Reports",settings:"Settings"};

// ---- Auth
$("#lf").onsubmit=async e=>{e.preventDefault();$("#err").textContent="";try{await signInWithEmailAndPassword(auth,$("#em").value,$("#pw").value)}catch{$("#err").textContent="Sign-in failed. Check your email and password."}};
$("#fp").onclick=async e=>{e.preventDefault();if(!$("#em").value)return $("#err").textContent="Enter your email first.";try{await sendPasswordResetEmail(auth,$("#em").value);$("#err").textContent="Reset email sent if the account exists."}catch{$("#err").textContent="Could not send reset email."}};
$("#lo").onclick=()=>signOut(auth);$("#mb").onclick=()=>$("#nav").classList.toggle("open");$("#more").onclick=e=>{e.preventDefault();$("#nav").classList.toggle("open")};
addEventListener("offline",()=>$("#offline").hidden=false);addEventListener("online",async()=>{const o=$("#offline");o.hidden=false;o.textContent="Back online. Syncing…";try{await waitForPendingWrites(db);o.textContent="All changes are saved to the cloud."}catch{}setTimeout(()=>{o.hidden=true;o.textContent="Offline. Changes are not saved until the connection returns."},3000)});if(!navigator.onLine)$("#offline").hidden=false;
onAuthStateChanged(auth,async u=>{
 clearSubs();
 if(!u){nu&&nu();uu.forEach(x=>x());uu=[];me=null;$("#app").hidden=true;$("#login").hidden=false;return}
 try{const s=await getDoc(doc(db,"users",u.uid));
  if(!s.exists()||s.data().status!=="active"){await signOut(auth);$("#err").textContent="This account is not active or not set up. Contact the Super Admin.";return}
  me={uid:u.uid,...s.data()};
 }catch{await signOut(auth);$("#err").textContent="Could not load your profile. Check the connection.";return}
 $("#login").hidden=true;$("#app").hidden=false;$("#who").textContent=me.name+" ("+me.role+")";
 $("#nav").innerHTML=NAV.filter(k=>["dashboard","chat","idcard","profile"].includes(k)||(SP[k]||M[k].r).includes(me.role)).map(k=>`<a href="#${k}" data-k="${k}">${esc(TITLES[k]||M[k].t)}</a>`).join("");
 if(me.role==="superadmin")ensureGroups();watchNotifs();watchUnread();
 go();
});
addEventListener("hashchange",()=>me&&go());
async function ensureGroups(){for(const [id,g] of [["division",{type:"division",name:"Main Division Group"}],["senior",{type:"senior",name:"Senior Leadership"}],["leadership",{type:"leadership",name:"Leadership & Post Wardens"}]])try{await setDoc(doc(db,"chatGroups",id),g,{merge:true})}catch{}}
function clearSubs(){unsubs.forEach(u=>u());unsubs=[]}
function go(){clearSubs();$("#nav").classList.remove("open");const [k,arg]=(location.hash.slice(1)||"dashboard").split("/");
 document.querySelectorAll("#bn a").forEach(a=>a.classList.toggle("on",a.getAttribute("href")==="#"+k));document.querySelectorAll("#nav a").forEach(a=>a.classList.toggle("on",a.dataset.k===k));
 if(k==="dashboard")return dash();if(k==="chat")return chat();if(SP[k]&&!SP[k].includes(me.role))return $("#main").textContent="Not available for your role.";if(k==="reports")return reports();if(k==="settings")return settings();if(k==="profile")return profile();if(k==="idcard")return idcard(arg);if(k==="notifications")return notifsView();if(M[k]&&M[k].r.includes(me.role))return mod(k);$("#main").textContent="Not available for your role."}

// ---- Query scoping (must match Security Rules)
function qs(m){const c=collection(db,m.col),w=(f,v)=>query(c,where(f,"==",v),...(m.col==="documents"?[where("level","<=",UL())]:[]),limit(300));
 if(m.scope==="open"||m.scope==="sa"||(m.scope==="mine"&&me.role==="superadmin")||(m.scope!=="mine"&&isTop()))return [query(c,limit(300))];
 if(m.scope==="mine")return [w("uid",me.uid)];
 if(m.scope==="user")return [me.role==="sw"?w("sectorId",me.sectorId||"-"):w("postId",me.postId||"-")];
 if(m.own&&(me.role==="volunteer"))return [w(m.own,me.uid)];
 return [...(m.noAll?[w("postId",me.postId||"-")]:[w("postId","all"),w("postId",me.postId||"-")]),...(m.col==="duties"?[query(c,where("assignedUids","array-contains",me.uid),limit(300))]:[])]}
const isTop=()=>TOP.includes(me.role);
const ms=v=>v&&v.toMillis?v.toMillis():0,tm=r=>ms(r.createdAt)||ms(r.at);const SP={reports:[...STAFF,"sw"],settings:["superadmin"]};
const fmt=v=>v&&v.toDate?v.toDate().toLocaleString():Array.isArray(v)?v.join(", "):v;

// ---- Dashboard (role-specific panels)
const DES={superadmin:"Super Admin",dw:"DW",ddw:"DDW",pw:"PW",dpw:"DPW",sw:"SW",volunteer:"Volunteer"};
const getAll=async k=>{try{const r=await Promise.all(qs(M[k]).map(q=>getDocs(q)));return [...new Map(r.flatMap(s=>s.docs.map(d=>[d.id,{id:d.id,...d.data()}]))).values()]}catch{return []}};
const recent=async g=>{try{return (await getDocs(query(collection(db,"chatGroups",g,"messages"),orderBy("createdAt","desc"),limit(3)))).docs.map(d=>d.data())}catch{return []}};
async function dash(){
 const today=new Date().toLocaleDateString("en-CA"),R=me.role,top=isTop(),pw=PW.includes(R);
 $("#main").innerHTML=`<h2>Welcome, ${esc(me.name)}</h2><p>${esc(DES[R])} | Member ID ${esc(me.memberId||"-")} | Post ${esc(me.postId||"-")} | Sector ${esc(me.sectorId||"-")}</p><div id="al"></div><div class="cards" id="cd"></div><div class="cards pn" id="pn"></div>`;
 const pn=(t,rows,link)=>$("#pn").insertAdjacentHTML("beforeend",`<div class="card"><b>${esc(t)}</b>${rows.length?"<ul>"+rows.map(r=>`<li>${r}</li>`).join("")+"</ul>":"<p>Nothing to show.</p>"}${link?`<a href="#${link}">Open</a>`:""}</div>`);
 const cnt=(a,f)=>Object.entries(a.reduce((o,x)=>(o[x[f]||"-"]=(o[x[f]||"-"]||0)+1,o),{})).map(([k,v])=>esc(k)+": "+v);
 const [duties,inc,meet,notes,trn,alr,att,dec,conf,mem]=await Promise.all(["duties","incidents","meetings","notices","trainings","alerts","attendance","decisions","confirmations","members"].map(k=>M[k].r.includes(R)&&(k!=="members"||M[k].r.includes(R))?getAll(k):[]));
 const urgent=alr.filter(a=>["high","critical"].includes(a.severity));
 $("#al").innerHTML=urgent.map(a=>`<div class="alertb"><b>${esc(a.category||"Alert")}: ${esc(a.title)}</b> ${esc(a.location||"")}<br>${esc(a.description||"")}</div>`).join("");
 const cards=[["Members",mem.length,"members"],["Duties",duties.length,"duties"],["Incidents",inc.length,"incidents"],["Meetings",meet.length,"meetings"],["Notices",notes.length,"notices"],["Alerts",alr.length,"alerts"]].filter(c=>c[0]!=="Members"||M.members.r.includes(R));
 for(const k of ["posts","sectors"])if(top)cards.push([M[k].t,(await getAll(k)).length,k]);
 $("#cd").innerHTML=cards.map(c=>`<a class="card" href="#${c[2]}" style="text-decoration:none;color:inherit"><b>${c[1]}</b>${esc(c[0])}</a>`).join("");
 const up=(a,f="date")=>a.filter(x=>(x[f]||"")>=today).sort((x,y)=>(x[f]||"").localeCompare(y[f]||"")).slice(0,5);
 const rec=a=>[...a].sort((x,y)=>tm(y)-tm(x)).slice(0,5);
 if(R==="sw")pn("Today's duty",duties.filter(d=>d.date===today).map(d=>esc(d.title)+" "+esc(d.start||"")+" "+esc(d.location||"")),"duties");
 if(R==="pw"||R==="dpw")pn("Quick actions",['<a href="#duties">Create duty</a>','<a href="#notices">Publish notice</a>','<a href="#attendance">Mark attendance</a>','<a href="#members">Volunteers & wardens</a>']);
 if(R==="superadmin")pn("User management",['<a href="#members">Create / manage users</a>','<a href="#posts">Posts</a>','<a href="#sectors">Sectors</a>','<a href="#auditlogs">Audit logs</a>']);
 if(R==="volunteer"){pn("Duty confirmations",cnt(conf,"response"),"confirmations");pn("My ID card",['<a href="#idcard">Open digital ID card</a>'])}
 pn("Upcoming duties",up(duties).map(d=>esc(d.title)+" | "+esc(d.date)+" | "+esc(d.location||"")),"duties");
 const a2=cnt(att,"status"),tot=att.length,ok=att.filter(a=>["present","late"].includes(a.status)).length;
 pn(R==="volunteer"?"My attendance":"Attendance summary",tot?[...a2,"Attendance rate: "+Math.round(ok*100/tot)+"%"]:[],"attendance");
 pn(R==="volunteer"?"My incident reports":"Recent incidents",rec(inc).map(i=>esc(i.title)+" ("+esc(i.status||"")+")"),"incidents");
 pn("Upcoming meetings",up(meet).map(m=>esc(m.title)+" | "+esc(m.date)),"meetings");
 pn("Notices",rec(notes).filter(n=>!n.expiry||n.expiry>=today).map(n=>esc(n.title)),"notices");
 pn("Training",up(trn).map(t=>esc(t.title)+" | "+esc(t.date)),"trainings");
 if(top||pw){pn("Pending decisions",dec.filter(d=>["proposed","under discussion"].includes(d.status)).map(d=>esc(d.title)),"decisions");pn("Strength by designation",cnt(mem,"role"),"members")}
 if(R==="sw")pn("Sector members",cnt(mem,"role"),"members");
 if(R==="superadmin"){const au=await getAll("auditlogs");pn("Recent activity",rec(au).map(a=>esc(a.name)+": "+esc(a.action)+" "+esc(a.type)),"auditlogs");
  try{const ps=(await getDocs(query(collection(db,"chatGroups","division","messages"),where("type","==","poll"),limit(100)))).docs.map(d=>d.data());pn("Poll activity (division group)",["Total polls: "+ps.length,"Open: "+ps.filter(p=>!p.closed).length],"chat")}catch{}}
 try{const sn=await getDoc(doc(db,"settings","app"));if(sn.exists()&&sn.data().announcement)$("#al").insertAdjacentHTML("afterbegin",`<div class="card"><b>Announcement</b><br>${esc(sn.data().announcement)}</div>`)}catch{}
 const msgs=[...(await recent("division")),...(R!=="volunteer"&&me.postId?await recent("post_"+me.postId):[]),...(top?await recent("senior"):[])];
 pn("Group messages",msgs.map(m=>esc(m.senderName)+": "+esc((m.text||m.question||"").slice(0,60))),"chat");
}
// ---- Profile
async function profile(){
 const tb=(t,h,rows)=>`<h3>${t}</h3><div class="tw"><table><tr>${h.map(x=>`<th>${x}</th>`).join("")}</tr>${rows.length?rows.map(r=>"<tr>"+r.map(c=>`<td>${esc(fmt(c))}</td>`).join("")+"</tr>").join(""):`<tr><td colspan="4">No records yet.</td></tr>`}</table></div>`;
 $("#main").innerHTML=`<h2>My Profile</h2><div class="card"><img id="pimg" width="90" height="110" alt="" style="object-fit:cover;border-radius:6px;background:#e5e9f2"><p><b>${esc(me.name)}</b><br>${esc(DES[me.role])} | Member ID ${esc(me.memberId||"-")}<br>Post ${esc(me.postId||"-")} | Sector ${esc(me.sectorId||"-")} | Status ${esc(me.status)}<br>${esc(auth.currentUser.email)}</p><a href="#idcard">View ID card</a></div>
 <div class="card" style="margin-top:.8rem"><form id="pform" class="fgrid"><label>Phone<input name="phone" value="${esc(me.phone||"")}"></label><label>Address<input name="address" value="${esc(me.address||"")}"></label><label>Emergency contact<input name="emergencyContact" value="${esc(me.emergencyContact||"")}"></label><label>Change photo<input id="pf" type="file" accept="image/*"></label><button>Save changes</button><button type="button" id="rs">Send password reset email</button>${features.push?'<button type="button" id="pushb">Enable push on this device</button>':""}</form><span id="ps"></span></div><div id="hist">Loading history…</div>`;
 if(me.photoPath)getBlob(ref(st,me.photoPath)).then(b=>$("#pimg").src=URL.createObjectURL(b)).catch(()=>{});
 $("#rs").onclick=async()=>{try{await sendPasswordResetEmail(auth,auth.currentUser.email);$("#ps").textContent="Reset email sent."}catch{$("#ps").textContent="Could not send."}};
 if($("#pushb"))$("#pushb").onclick=enablePush;
 $("#pform").onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector("button");b.disabled=true;$("#ps").textContent="Saving…";
  try{const d=Object.fromEntries(new FormData(e.target)),f=$("#pf").files[0];delete d.undefined;const u={phone:d.phone,address:d.address,emergencyContact:d.emergencyContact};if(f)u.photoPath=(await upload(f,"photo")).path;
   await updateDoc(doc(db,"users",me.uid),u);Object.assign(me,u);$("#ps").textContent="Saved to cloud."}catch(x){$("#ps").textContent="Not saved: "+x.message}b.disabled=false};
 const q=c=>getDocs(query(collection(db,c),where("uid","==",me.uid),limit(200))).then(s=>s.docs.map(d=>d.data())).catch(()=>[]);
 const [cf,at,tr]=await Promise.all([q("dutyConfirmations"),q("attendance"),getAll("trainings")]);
 $("#hist").innerHTML=tb("Duty history",["Duty ID","Response","Updated"],cf.map(c=>[c.dutyId,c.response,c.updatedAt]))+tb("Attendance history",["Duty ID","Status","Marked by"],at.map(a=>[a.dutyId,a.status,a.markedByName]))+tb("Training history",["Title","Date","Status"],tr.filter(t=>(t.participants||"").includes(me.uid)).map(t=>[t.title,t.date,t.status]));
}

// ---- Generic module (list, search, add/edit, CSV, live sync)
function mod(k){
 const m=M[k],can=m.w&&m.w.includes(me.role),fields=m.f.filter(f=>(!f[4]||me.role==="superadmin")&&!f[5]);
 $("#main").innerHTML=`<h2>${esc(m.t)}</h2><input id="q" placeholder="Search"><span id="fl">${fhtml(m)}</span>${k==="auditlogs"?`<select id="ft"><option value="">All record types</option>${[...new Set(Object.values(M).map(x=>x.col))].map(c=>`<option>${c}</option>`).join("")}</select> <input id="d1" type="date"> <input id="d2" type="date">`:""} ${can?'<button id="add">Add</button>':""} <button id="csv">Export CSV</button>${k==="members"&&me.role==="superadmin"&&features.functions?' <button id="ca">Create account</button>':""} <span id="st"></span><div id="fm" hidden></div><div id="mp" class="card" hidden></div><div class="tw"><table id="tb"></table></div>`;
 const queries=qs(m),parts=queries.map(()=>new Map());let rows=[];
 const tg=r=>tgt(k,r)&&(k!=="auditlogs"||((!$("#ft").value||r.type===$("#ft").value)&&(!$("#d1").value||tm(r)>=new Date($("#d1").value).getTime())&&(!$("#d2").value||tm(r)<=new Date($("#d2").value).getTime()+864e5)));
 const draw=()=>{const s=$("#q").value.toLowerCase();
  rows=[...new Map(parts.flatMap(p=>[...p])).values()].sort((a,b)=>tm(b)-tm(a)).filter(tg).filter(flt).filter(r=>JSON.stringify(r).toLowerCase().includes(s));
  $("#tb").innerHTML="<tr>"+m.f.map(f=>`<th>${esc(f[1])}</th>`).join("")+"<th></th>"+"</tr>"+(rows.length?rows.map(r=>`<tr class="sev-${esc(r.severity||"")}">`+m.f.map(f=>`<td>${f[2]==="file"?(r.filePath?`<button data-f="${esc(r.filePath)}">Open</button>`:""):esc(fmt(r[f[0]]))}</td>`).join("")+(can||(me.role==="superadmin"&&(k==="feedback"||k==="support"))?`<td><button data-e="${esc(r.id)}">Edit</button>${xtra(k,r)}</td>`:xtra(k,r)?`<td>${xtra(k,r)}</td>`:"")+"</tr>").join(""):`<tr><td colspan="9">No records yet.</td></tr>`)};
 queries.forEach((q,i)=>unsubs.push(onSnapshot(q,s=>{parts[i]=new Map(s.docs.map(d=>[d.id,{id:d.id,...d.data()}]));draw()},e=>{$("#tb").innerHTML=`<tr><td>${esc(e.message)}</td></tr>`})));
 $("#q").oninput=draw;$("#fl").addEventListener("input",draw);if($("#ca"))$("#ca").onclick=createAccount;["ft","d1","d2"].forEach(i=>{const e=$("#"+i);if(e)e.oninput=draw});
 $("#csv").onclick=()=>{const c=v=>'"'+String(fmt(v)??"").replace(/"/g,'""')+'"';const t=[m.f.map(f=>c(f[1])).join(",")].concat(rows.map(r=>m.f.map(f=>c(r[f[0]])).join(","))).join("\n");const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([t],{type:"text/csv"}));a.download=k+".csv";a.click()};
 const canEdit=can||(me.role==="superadmin"&&(k==="feedback"||k==="support"));
 const form=row=>{const fm=$("#fm");fm.hidden=false;
  fm.innerHTML="<form>"+fields.map(f=>{const v=row?row[f[0]]??"":"",n=f[0];
   const inp=f[2]==="select"?`<select name="${n}">${f[3].map(o=>`<option ${String(o)===String(v)?"selected":""}>${esc(o)}</option>`).join("")}</select>`:f[2]==="file"?`<input name="${n}" type="file" accept="image/*,.pdf,.doc,.docx">`:f[2]==="textarea"?`<textarea name="${n}">${esc(v)}</textarea>`:`<input name="${n}" type="${f[2]||"text"}" value="${esc(v)}">`;
   return `<label>${esc(f[1])}${inp}</label>`}).join("")+`<button>Save to cloud</button></form>`;
  fm.querySelector("form").onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector("button");b.disabled=true;$("#st").textContent="Saving…";
   const d=Object.fromEntries(new FormData(e.target)),fl=d.file;delete d.file;
   try{
    if(fl&&fl.size){const up=await upload(fl,m.col);d.filePath=up.path;d.fileName=fl.name}
    if(m.scope==="post"&&!isTop()&&!m.noAll)d.postId=me.postId||"";
    if(!row&&m.auto)Object.assign(d,m.auto());
    if(row&&m.auto&&m.noAll)Object.assign(d,m.auto());
    if(k==="decisions"&&["approved","rejected"].includes(d.status)&&(!row||row.status!==d.status)){d.approvedBy=me.name;d.decisionDate=new Date().toLocaleDateString("en-CA")}
    d.updatedAt=serverTimestamp();d.updatedBy=me.uid;if(!row){d.createdAt=serverTimestamp();d.createdBy=me.uid}
    const id=row?row.id:m.id?m.id(d):null;
    if(k==="members"&&d.memberId&&(!row||row.memberId!==d.memberId)){if(d.memberId.includes("/"))throw new Error("Member ID cannot contain /");try{await setDoc(doc(db,"memberIds",d.memberId),{uid:d.uid||row.id})}catch{throw new Error("Member ID "+d.memberId+" is already in use.")}if(row&&row.memberId)deleteDoc(doc(db,"memberIds",row.memberId)).catch(()=>{})}
    if(k==="documents")d.level=parseInt(d.level)||0;
    let nid=id;if(id){await setDoc(doc(db,m.col,id),d,{merge:true})}else nid=(await addDoc(collection(db,m.col),d)).id;
    if(m.after)await m.after(d,id);if(m.notify&&!row)notifyPost(d,m,k);
    afterSave(k,m,row,d,nid);
    $("#st").textContent="Saved to cloud.";fm.hidden=true;
   }catch(err){$("#st").textContent="Not saved: "+err.message;b.disabled=false}}};
 if(can)$("#add").onclick=()=>form(null);
 $("#tb").onclick=e=>{if(e.target.dataset.x)return act(k,e.target.dataset.x,e.target.dataset.i,rows);if(e.target.dataset.f)return openFile(e.target.dataset.f);const id=e.target.dataset.e;if(id&&canEdit)form(rows.find(r=>r.id===id))};
}

// ---- Chat & Groups (real-time; membership enforced by Security Rules)
const sha=async s=>[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)))].map(b=>b.toString(16).padStart(2,"0")).join("");
const voteId=(mid,x)=>x.anonymous?sha(me.uid+mid):Promise.resolve(me.uid);
const imgCache=new Map();
async function loadMembers(g){try{const T=["superadmin","dw","ddw"],L=[...T,"pw","dpw"];
 if(isTop()){const c=collection(db,"users"),qq=g.type==="senior"?[query(c,where("role","in",T))]:g.type==="leadership"?[query(c,where("role","in",L))]:g.type==="post"?[query(c,where("postId","==",g.postId)),query(c,where("role","in",T))]:[query(c,limit(500))];
  const r=await Promise.all(qq.map(q=>getDocs(q)));return [...new Map(r.flatMap(s=>s.docs.map(d=>[d.id,{uid:d.id,name:d.data().name,role:d.data().role}]))).values()].filter(u=>g.type==="division"||u.role!=="volunteer")}
 const D=["Super Admin","DW","DDW"],ok=g.type==="senior"?D:g.type==="leadership"?[...D,"PW","DPW"]:null;
 return (await getDocs(collection(db,"wardenProfiles"))).docs.map(d=>({uid:d.id,name:d.data().name,role:d.data().designation,postId:d.data().postId})).filter(u=>g.type==="division"||(ok?ok.includes(u.role):D.includes(u.role)||u.postId===g.postId))}catch{return []}}
async function chat(){
 const staff=STAFF.includes(me.role);
 $("#main").innerHTML=`<h2>Chat & Groups</h2><div class="bar"><select id="gs"></select><input id="ms" placeholder="Search messages"><button id="ol">Load older</button><button id="gi">Group info</button><button id="ph">Poll history</button>${staff?'<button id="np">New poll</button>':""}</div><div id="panel" class="card" hidden></div><div id="msgs" class="msgs"></div><div id="rp" hidden></div>
 <form id="cf" class="bar"><select id="mn"${me.role==="volunteer"?" hidden":""}><option value="">Mention</option></select><select id="dr"><option value="">Decision reference</option></select><input id="cfile" type="file" accept="image/*,.pdf,.doc,.docx"><input id="ct" maxlength="2000" placeholder="Message" autocomplete="off" style="flex:1"><button>Send</button></form><small>Polls collect opinions only. Official decisions are approved in the Decision Register.</small>`;
 const ids=["division"];if(isTop())ids.push("senior");if(isTop()||PW.includes(me.role))ids.push("leadership");
 if(isTop()){try{(await getDocs(collection(db,"posts"))).forEach(p=>ids.push("post_"+p.id))}catch{}}else if(me.postId&&me.role!=="volunteer")ids.push("post_"+me.postId);
 const gl=[];for(const id of ids){try{const s=await getDoc(doc(db,"chatGroups",id));if(s.exists())gl.push({id,...s.data()})}catch{}}
 let lmt=50,gid="",docs=[],members=[],reads=new Map(),mention=new Map(),reply=null,gu=[],lu=[],pu=[],decs=[];const last={},mine={};
 unsubs.push(()=>{gu.forEach(u=>u());lu.forEach(u=>u());pu.forEach(u=>u())});
 const msgCol=()=>collection(db,"chatGroups",gid,"messages"),panel=h=>{$("#panel").hidden=!h;$("#panel").innerHTML=h||""};
 const labels=()=>{const cur=$("#gs").value||(gl[0]&&gl[0].id)||"";$("#gs").innerHTML=gl.map(g=>`<option value="${esc(g.id)}">${last[g.id]>(mine[g.id]||0)&&g.id!==cur?"* ":""}${esc(g.name||g.id)}</option>`).join("");$("#gs").value=cur};
 labels();
 gl.forEach(g=>{lu.push(onSnapshot(query(collection(db,"chatGroups",g.id,"messages"),orderBy("createdAt","desc"),limit(1)),s=>{last[g.id]=s.docs[0]?ms(s.docs[0].data().createdAt):0;labels()},()=>{}));lu.push(onSnapshot(doc(db,"chatGroups",g.id,"reads",me.uid),s=>{mine[g.id]=s.exists()?ms(s.data().at):0;labels()},()=>{}))});
 try{decs=await getAll("decisions");$("#dr").innerHTML+=decs.map(d=>`<option value="${esc(d.id)}">${esc(d.title)} (${esc(d.status)})</option>`).join("")}catch{}
 const setReply=()=>{$("#rp").hidden=!reply;$("#rp").innerHTML=reply?`Replying to ${esc(reply.name)}: ${esc(reply.text)} <button type="button" id="rx">Cancel</button>`:""};
 const vote=async(mid,choices)=>{const x=docs.find(d=>d.id===mid).data();if(x.demo)return alert("Demonstration poll: your selection is not recorded.");if(x.anonymous){try{await call("castVote")({gid,mid,choices});return}catch(e){return alert("Vote not recorded: "+e.message)}}
  try{await setDoc(doc(db,"chatGroups",gid,"messages",mid,"votes",await voteId(mid,x)),{choices,at:serverTimestamp(),...(x.anonymous?{}:{voterName:me.name})})}catch(e){alert("Vote not recorded (closed or already voted): "+e.message)}};
 const render=()=>{pu.forEach(u=>u());pu=[];const s=$("#ms").value.toLowerCase(),box=$("#msgs");
  const list=docs.filter(d=>!s||JSON.stringify(d.data()).toLowerCase().includes(s)).reverse();
  box.innerHTML=list.map(d=>{const x=d.data(),own=x.senderUid===me.uid,t=ms(x.createdAt),seen=own&&t?[...reads].filter(([u,v])=>u!==me.uid&&v>=t).length:0;let body;
   if(x.type==="poll")body=`<b>${esc(x.question)}</b>${x.demo?' <mark>DEMONSTRATION: votes are not recorded</mark>':""}${x.anonymous?" <small>(anonymous)</small>":""}${x.multi?" <small>(multiple choice)</small>":""}<div id="pv-${d.id}"></div>${staff&&!x.closed?`<button data-c="${d.id}">Close poll</button>`:""}`;
   else{const tx=(x.mentionNames||[]).reduce((h,n)=>h.split("@"+esc(n)).join("<mark>@"+esc(n)+"</mark>"),esc(x.text||""));
    body=`${x.replyTo?`<blockquote>${esc(x.replyTo.name)}: ${esc(x.replyTo.text)}</blockquote>`:""}${tx}${x.filePath?`<br>${x.isImage?`<img class="ci" data-img="${esc(x.filePath)}" alt="">`:""}<button data-f="${esc(x.filePath)}">Open ${esc(x.fileName||"file")}</button>`:""}${x.decisionRef?`<br><a href="#decisions">Decision: ${esc(x.decisionRef.title)} (${esc(x.decisionRef.status)})</a>`:""}`}
   return `<div class="m ${own?"mine":""} ${x.pinned?"pin":""}"><small>${esc(x.senderName)} | ${esc(fmt(x.createdAt)||"sending…")}${x.edited?" | edited":""}${x.pinned?" | pinned":""}</small><br>${body}<br><button data-r="${d.id}">Reply</button>${staff?`<button data-p="${d.id}" data-v="${x.pinned?1:0}">${x.pinned?"Unpin":"Pin"}</button>`:""}${own&&x.type!=="poll"&&x.text?`<button data-e="${d.id}">Edit</button>`:""}${own||me.role==="superadmin"?`<button data-d="${d.id}">Delete</button>`:""}${own&&t?` <small>Seen by ${seen}</small>`:""}</div>`}).join("");
  box.scrollTop=box.scrollHeight;
  box.querySelectorAll("[data-img]").forEach(async i=>{const p=i.dataset.img;if(!imgCache.has(p))imgCache.set(p,getBlob(ref(st,p)).then(URL.createObjectURL).catch(()=>""));i.src=await imgCache.get(p)});
  if(docs[0]&&ms(docs[0].data().createdAt)>(mine[gid]||0)&&document.visibilityState==="visible")setDoc(doc(db,"chatGroups",gid,"reads",me.uid),{at:serverTimestamp()}).catch(()=>{});
  list.filter(d=>d.data().type==="poll").forEach(d=>{const x=d.data();pu.push(onSnapshot(collection(db,"chatGroups",gid,"messages",d.id,"votes"),async vs=>{
   const vid=me.uid,n=x.options.map(()=>0),names=[];let my=(x.anonymous&&await getDoc(doc(db,"chatGroups",gid,"messages",d.id,"voters",me.uid)).then(z=>z.exists()?[]:null).catch(()=>null))||null;
   vs.forEach(v=>{const c=v.data();c.choices.forEach(i=>{if(n[i]!==undefined)n[i]++});if(v.id===vid)my=c.choices;if(c.voterName)names.push(c.voterName)});
   const tot=vs.size,closed=x.closed||(x.closesAt&&ms(x.closesAt)<=Date.now()),el=document.getElementById("pv-"+d.id);if(!el)return;const can=!closed&&!my;
   el.innerHTML=x.options.map((o,i)=>`<div class="opt2">${x.multi&&can?`<input type="checkbox" class="cb" data-m="${d.id}" value="${i}">`:""}<button class="opt" ${x.multi||!can?"disabled":`data-m="${d.id}" data-i="${i}"`}><span>${esc(o)}${my&&my.includes(i)?" (your vote)":""}</span><span>${n[i]} (${tot?Math.round(n[i]*100/tot):0}%)</span></button></div>`).join("")+(x.multi&&can?`<button data-sv="${d.id}">Submit vote</button>`:"")+`<small>${tot} voters | ${closed?"closed"+(x.closedBy?" by "+esc(x.closedBy):""):"open"+(x.closesAt?" until "+esc(fmt(x.closesAt)):"")}${names.length?" | "+esc(names.join(", ")):""}</small>`},()=>{}))})};
 const open=async()=>{gu.forEach(u=>u());gu=[];gid=$("#gs").value;if(!gid)return;docs=[];reads=new Map();reply=null;mention.clear();setReply();panel("");
  members=await loadMembers(gl.find(x=>x.id===gid));$("#mn").innerHTML='<option value="">Mention</option>'+members.filter(u=>u.uid!==me.uid).map(u=>`<option value="${esc(u.uid)}">${esc(u.name)}</option>`).join("");
  gu.push(onSnapshot(query(msgCol(),orderBy("createdAt","desc"),limit(lmt)),s=>{docs=s.docs;render()},e=>$("#msgs").textContent=e.message));
  gu.push(onSnapshot(collection(db,"chatGroups",gid,"reads"),s=>{reads=new Map(s.docs.map(d=>[d.id,ms(d.data().at)]));render()},()=>{}))};
 $("#gs").onchange=()=>{lmt=50;open()};$("#ol").onclick=()=>{lmt+=50;open()};$("#ms").oninput=render;open();
 $("#mn").onchange=e=>{const u=members.find(x=>x.uid===e.target.value);if(u){mention.set(u.uid,u.name);$("#ct").value+="@"+u.name+" "}e.target.value=""};
 $("#gi").onclick=()=>{const g=gl.find(x=>x.id===gid),pins=docs.filter(d=>d.data().pinned);panel(`<b>${esc(g.name||g.id)}</b> (${esc(g.type)})<br>${members.length} members${me.role==="volunteer"?" (wardens shown)":""}<ul>${members.map(u=>`<li>${esc(u.name)} <small>${esc(DES[u.role]||u.role||"")}</small></li>`).join("")}</ul><b>Pinned</b><ul>${pins.map(d=>`<li>${esc(d.data().text||d.data().question||"")}</li>`).join("")||"<li>None</li>"}</ul>`)};
 $("#ph").onclick=async()=>{try{const s=(await getDocs(query(msgCol(),where("type","==","poll"),limit(100)))).docs.sort((a,b)=>ms(b.data().createdAt)-ms(a.data().createdAt));
  const rows=await Promise.all(s.map(async d=>{const x=d.data(),v=(await getCountFromServer(collection(db,"chatGroups",gid,"messages",d.id,"votes"))).data().count;return `<li>${esc(x.question)}${x.demo?" [DEMO]":""} | by ${esc(x.senderName)} | ${esc(fmt(x.createdAt))} | ${x.closed?"closed by "+esc(x.closedBy||"-"):x.closesAt&&ms(x.closesAt)<=Date.now()?"closed (time)":"open"} | ${v} votes</li>`}));panel("<b>Poll history</b><ul>"+(rows.join("")||"<li>No polls yet.</li>")+"</ul>")}catch(e){panel(esc(e.message))}};
 if(staff)$("#np").onclick=()=>{panel(`<form id="pf2" class="fgrid"><label>Question<input name="q" required></label><label>Options (one per line, 2-10)<textarea name="o" required></textarea></label><label>Closes at (optional)<input type="datetime-local" name="c"></label><label><input type="checkbox" name="multi"> Multiple choice</label>${features.functions?'<label><input type="checkbox" name="anon"> Anonymous (private, server-recorded)</label>':""}<label><input type="checkbox" name="demo"> Demonstration poll</label><button>Post poll to this group</button></form>`);
  $("#pf2").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),o=f.get("o").split("\n").map(s=>s.trim()).filter(Boolean).slice(0,10);if(o.length<2)return alert("Add at least 2 options.");
   try{await addDoc(msgCol(),{type:"poll",question:f.get("q"),options:o,multi:!!f.get("multi"),anonymous:!!f.get("anon"),demo:!!f.get("demo"),closed:false,...(f.get("c")?{closesAt:new Date(f.get("c"))}:{}),senderUid:me.uid,senderName:me.name,createdAt:serverTimestamp()}).then(pr=>{auditLog("poll created","chatGroups/"+gid,pr.id);notifyUids(members.map(u=>u.uid),"New poll: "+f.get("q"),"#chat")});panel("")}catch(x){alert("Poll not created: "+x.message)}}};
 $("#cf").onsubmit=async e=>{e.preventDefault();const t=$("#ct").value.trim(),f=$("#cfile").files[0];if(!gid||(!t&&!f))return;const b=e.target.querySelector("button:last-child");b.disabled=true;
  const nm=[...mention].filter(([,n])=>t.includes("@"+n)),dr=decs.find(x=>x.id===$("#dr").value);
  const m={senderUid:me.uid,senderName:me.name,createdAt:serverTimestamp(),...(reply?{replyTo:reply}:{}),...(nm.length?{mentions:nm.map(n=>n[0]),mentionNames:nm.map(n=>n[1])}:{}),...(dr?{decisionRef:{id:dr.id,title:dr.title,status:dr.status}}:{})};
  try{if(f){const up=await upload(f,"chat");Object.assign(m,{type:"file",text:t,filePath:up.path,fileName:f.name,isImage:f.type.startsWith("image/")})}else Object.assign(m,{type:"text",text:t});
   await addDoc(msgCol(),m);
   if(nm.length&&me.role!=="volunteer"){const bt=writeBatch(db);nm.forEach(([u])=>bt.set(doc(collection(db,"notifications")),{toUid:u,fromUid:me.uid,title:me.name+" mentioned you in "+(gl.find(x=>x.id===gid).name||"chat"),link:"#chat",read:false,createdAt:serverTimestamp()}));await bt.commit().catch(()=>{})}
   $("#ct").value="";$("#cfile").value="";$("#dr").value="";reply=null;mention.clear();setReply()}catch(err){alert("Message not sent: "+err.message)}b.disabled=false};
 $("#rp").onclick=e=>{if(e.target.id==="rx"){reply=null;setReply()}};
 $("#msgs").onclick=async e=>{const t=e.target.dataset,r=id=>doc(db,"chatGroups",gid,"messages",id);
  try{if(t.f)return openFile(t.f);if(t.r){const x=docs.find(d=>d.id===t.r).data();reply={id:t.r,name:x.senderName,text:(x.text||x.question||x.fileName||"").slice(0,80)};setReply();$("#ct").focus()}
   else if(t.p)await updateDoc(r(t.p),{pinned:t.v!=="1"});else if(t.d){if(confirm("Delete this message?"))await deleteDoc(r(t.d))}
   else if(t.e){const x=docs.find(d=>d.id===t.e).data(),n=prompt("Edit message",x.text);if(n&&n.trim()&&n!==x.text)await updateDoc(r(t.e),{text:n.trim(),edited:true})}
   else if(t.c){await updateDoc(r(t.c),{closed:true,closedBy:me.name,closedAt:serverTimestamp()});auditLog("poll closed","chatGroups/"+gid,t.c);notifyUids(members.map(u=>u.uid),"Poll closed","#chat")}
   else if(t.i)await vote(t.m,[+t.i]);
   else if(t.sv){const c=[...document.querySelectorAll(`.cb[data-m="${t.sv}"]:checked`)].map(i=>+i.value);if(!c.length)return alert("Select at least one option.");await vote(t.sv,c)}}catch(err){alert("Not allowed: "+err.message)}};
}

// ---- Uploads (compressed, stored in Firebase Storage; opened via authenticated download, no public links)
async function compress(f){if(!f.type.startsWith("image/"))return f;const bm=await createImageBitmap(f),k=Math.min(1,1280/Math.max(bm.width,bm.height)),c=document.createElement("canvas");c.width=Math.round(bm.width*k);c.height=Math.round(bm.height*k);c.getContext("2d").drawImage(bm,0,0,c.width,c.height);return new Promise(r=>c.toBlob(r,"image/jpeg",.72))}
async function upload(f,area){const b=await compress(f),path=`uploads/${me.uid}/${area}/${Date.now()}_${f.name.replace(/[^\w.-]/g,"_")}`;await uploadBytes(ref(st,path),b,{contentType:b.type||f.type});return {path}}
async function openFile(p){const w=window.open("","_blank");try{const b=await getBlob(ref(st,p));w.location=URL.createObjectURL(b)}catch(e){w&&w.close();alert("Cannot open file: "+e.message)}}

// ---- Notifications
function watchNotifs(){nu&&nu();nu=onSnapshot(query(collection(db,"notifications"),where("toUid","==",me.uid),limit(100)),s=>{notifs=s.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>ms(b.createdAt)-ms(a.createdAt));$("#nc").textContent=notifs.filter(n=>!n.read).length;if(location.hash==="#notifications"&&$("#nl"))renderNotifs()},()=>{})}
function renderNotifs(){$("#nl").innerHTML=notifs.length?notifs.map(n=>`<div class="card" style="margin:.4rem 0;${n.read?"":"border-color:#14284b;font-weight:600"}"><a href="${String(n.link||"").startsWith("#")?esc(n.link):"#notifications"}" data-n="${n.id}">${esc(n.title)}</a><br><small>${esc(fmt(n.createdAt)||"")}</small></div>`).join(""):"No notifications yet."}
function notifsView(){$("#main").innerHTML='<h2>Notifications</h2><button id="ma">Mark all as read</button><div id="nl"></div>';renderNotifs();
 $("#ma").onclick=async()=>{const b=writeBatch(db);notifs.filter(n=>!n.read).forEach(n=>b.update(doc(db,"notifications",n.id),{read:true}));try{await b.commit()}catch{}};
 $("#nl").onclick=e=>{const id=e.target.dataset.n;if(id)updateDoc(doc(db,"notifications",id),{read:true}).catch(()=>{})}}
async function notifyPost(d,m,k){try{const c=collection(db,"users"),all=!d.postId||d.postId==="all",q=all?(isTop()?query(c,limit(500)):null):query(c,where("postId","==",d.postId),limit(500));if(!q)return;
 const s=await getDocs(q),b=writeBatch(db);let n=0;s.forEach(u=>{const ud=u.data();if(u.id!==me.uid&&(!d.sectorId||ud.sectorId===d.sectorId||STAFF.includes(ud.role))&&(!d.roles||d.roles.split(",").map(x=>x.trim().toLowerCase()).includes(ud.role))){b.set(doc(collection(db,"notifications")),{toUid:u.id,fromUid:me.uid,title:m.t+": "+(d.title||""),link:"#"+k,read:false,createdAt:serverTimestamp()});n++}});if(n)await b.commit()}catch{}}

// ---- Digital ID card
async function idcard(arg){
 const uid=arg||me.uid;if(uid!==me.uid&&!isTop())return $("#main").textContent="Not allowed.";
 let u,c;try{u=(await getDoc(doc(db,"users",uid))).data();const cs=await getDoc(doc(db,"idCards",uid));c=cs.exists()?cs.data():null}catch(e){return $("#main").textContent="Could not load: "+e.message}
 if(!u)return $("#main").textContent="Member not found.";
 const sa=me.role==="superadmin",st2=!c?"not issued":u.status!=="active"?u.status:c.status;
 $("#main").innerHTML=`<h2>Digital ID Card</h2>${c?`<div class="idc"><div class="idh"><img src="logo.svg" alt="Civil Defence logo"><div><b>Civil Defence</b><br>Division 71, Konanakunte</div></div><div class="idb"><img id="idp" alt="" width="90" height="110"><div><b>${esc(u.name)}</b><br>ID: ${esc(u.memberId||"-")}<br>${esc(u.role)}<br>Post: ${esc(u.postId||"-")}${u.sectorId?" | Sector: "+esc(u.sectorId):""}<br>Status: <b>${esc(st2)}</b></div></div><div id="qr"></div><small>Scan to verify</small></div>`:"<p>No card has been issued yet.</p>"}
 <p class="noprint">${c?'<button id="pr">Print / save as PDF</button> ':""}${sa?`<button data-a="issue">${c?"Refresh details":"Issue card"}</button> ${c?'<button data-a="replace">Replace card</button> <button data-a="expire">Mark expired</button>':""}`:""}</p>`;
 if(c){try{const q=qrcode(0,"M");q.addData(location.origin+"/verify.html#"+c.token);q.make();$("#qr").innerHTML=q.createSvgTag(4)}catch{}
  if(u.photoPath)getBlob(ref(st,u.photoPath)).then(b=>$("#idp").src=URL.createObjectURL(b)).catch(()=>{});$("#pr").onclick=()=>print()}
 $("#main").onclick=async e=>{const a=e.target.dataset.a;if(!a||!sa)return;e.target.disabled=true;
  try{const old=c&&c.token,token=a==="replace"||!old?crypto.randomUUID().replace(/-/g,""):old,status=a==="expire"?"expired":"active";
   if(a==="replace"&&old)await setDoc(doc(db,"idVerify",old),{status:"replaced"},{merge:true});
   await setDoc(doc(db,"idVerify",token),{name:u.name,memberId:u.memberId||"",designation:u.role,postId:u.postId||"",sectorId:u.sectorId||"",status:u.status==="active"?status:u.status,issuedAt:serverTimestamp()});
   await setDoc(doc(db,"idCards",uid),{uid,token,status,issuedAt:serverTimestamp(),version:c?c.version+(a==="replace"?1:0):1});
   addDoc(collection(db,"auditLogs"),{uid:me.uid,name:me.name,action:"idcard "+a,type:"idCards",recordId:uid,at:serverTimestamp()}).catch(()=>{});idcard(arg)}catch(x){alert("Not saved: "+x.message);e.target.disabled=false}}}

// ---- Batch 3: helpers, audit, notifications to named users
const auditLog=(action,type,recordId,details="")=>addDoc(collection(db,"auditLogs"),{uid:me.uid,name:me.name,action,type,recordId,details,at:serverTimestamp()}).catch(()=>{});
async function notifyUids(uids,title,link){try{const b=writeBatch(db);let n=0;[...new Set(uids)].filter(u=>u&&u!==me.uid).slice(0,400).forEach(u=>{b.set(doc(collection(db,"notifications")),{toUid:u,fromUid:me.uid,title,link,read:false,createdAt:serverTimestamp()});n++});if(n)await b.commit()}catch{}}
const tgt=(k,r)=>{if(!["notices","alerts"].includes(k)||isTop()||PW.includes(me.role))return true;if(r.sectorId&&r.sectorId!==me.sectorId)return false;if(r.roles&&!r.roles.split(",").map(x=>x.trim().toLowerCase()).includes(me.role))return false;return true};
const xtra=(k,r)=>{const b=(x,l)=>`<button data-x="${x}" data-i="${esc(r.id)}">${l}</button>`,sa=me.role==="superadmin",st2=STAFF.includes(me.role);
 if(k==="members")return (isTop()?`<a href="#idcard/${esc(r.id)}">ID card</a>`:"")+(sa?b("hist","History")+(r.status==="active"?b("susp","Suspend"):b("act","Activate"))+b("reset","Reset access"):"");
 if(k==="duties")return b("ack1","Accept")+b("ack2","Decline")+b("ack3","Clarify")+(st2?b("asg","Assign / responses"):"");
 if(k==="trainings"||k==="meetings")return st2?b("ros","Participants & attendance"):"";
 if(k==="decisions")return b("dh","History");if(k==="feedback"||k==="support")return b("conv","Conversation");
 if(k==="alerts")return b("ack","Acknowledge")+(st2?b("acks","Acknowledgements"):"");
 return ""};
async function afterSave(k,m,row,d,id){try{
 const ch=row?m.f.filter(f=>f[2]!=="file"&&d[f[0]]!==undefined&&String(row[f[0]]??"")!==String(d[f[0]]??"")).map(f=>f[0]+": "+(row[f[0]]??"")+" -> "+(d[f[0]]??"")):[];
 let action=row?"update":"create";
 if(k==="members"){action=!row?"account created":ch.some(c=>c.startsWith("role:"))?"role change":ch.some(c=>/^(postId|sectorId):/.test(c))?"assignment change":ch.some(c=>c.startsWith("status:"))?"status change":"update"}
 if(k==="notices"&&!row)action="notice published";if(k==="alerts"&&!row)action="emergency alert";
 if(k==="decisions"&&row&&row.status!==d.status&&["approved","rejected"].includes(d.status))action="decision "+d.status;
 auditLog(action,m.col,id||"",ch.join("; ").slice(0,500));
 if(k==="members"&&row&&ch.length){addDoc(collection(db,"users",id,"history"),{by:me.uid,byName:me.name,changes:ch.join("; "),at:serverTimestamp()}).catch(()=>{});notifyUids([id],"Your account was updated: "+ch.join("; ").slice(0,120),"#profile")}
 if(k==="decisions"&&row&&row.status!==d.status){addDoc(collection(db,"decisions",id,"history"),{status:d.status,by:me.uid,byName:me.name,at:serverTimestamp()}).catch(()=>{});if(row.createdBy)notifyUids([row.createdBy],"Decision updated: "+d.title+" is "+d.status,"#decisions")}
 if((k==="feedback"||k==="support")&&row&&row.uid!==me.uid)notifyUids([row.uid],"Your "+(k==="support"?"ticket":"submission")+" was updated: "+(d.status||""),"#"+k);
 if((k==="incidents"||k==="decisions")&&d.assignedTo&&(!row||row.assignedTo!==d.assignedTo))notifyUids([d.assignedTo],(k==="incidents"?"Incident assigned: ":"Decision action assigned: ")+d.title,"#"+k);
}catch{}}
const userQ=row=>{const c=collection(db,"users");return row.postId&&row.postId!=="all"?query(c,where("postId","==",row.postId),limit(500)):(isTop()?query(c,limit(500)):null)};
async function act(k,x,id,rows){const row=rows.find(r=>r.id===id),mp=$("#mp"),show=h=>{mp.hidden=!h;mp.innerHTML=h||"";mp.scrollIntoView()};
 try{
  if(x==="hist"){const s=await getDocs(query(collection(db,"users",id,"history"),limit(100)));show("<b>Role & assignment history</b><ul>"+s.docs.map(d=>d.data()).sort((a,b)=>ms(b.at)-ms(a.at)).map(h=>`<li>${esc(fmt(h.at))} | ${esc(h.byName)}: ${esc(h.changes)}</li>`).join("")+"</ul>")}
  else if(x==="susp"||x==="act"){const ns=x==="susp"?"suspended":"active";if(!confirm((x==="susp"?"Suspend ":"Activate ")+row.name+"?"))return;await updateDoc(doc(db,"users",id),{status:ns,updatedAt:serverTimestamp()});await afterSave("members",M.members,row,{...row,status:ns},id);if(features.functions)call("setAccountDisabled")({uid:id,disabled:x==="susp"}).catch(()=>{})}
  else if(x==="conv"){const rc=collection(db,M[k].col,id,"replies"),sn=await getDocs(query(rc,limit(200))),ls=sn.docs.map(d=>d.data()).sort((a,b)=>ms(a.at)-ms(b.at));
   show(`<b>${esc(row.subject)}</b><div>${ls.map(h=>`<p><small>${esc(h.name)} | ${esc(fmt(h.at))}</small><br>${esc(h.text)}</p>`).join("")||"<p>No replies yet.</p>"}</div><form id="rf" class="bar"><input id="rt2" placeholder="Write a reply" style="flex:1" required><button>Send</button></form>`);
   $("#rf").onsubmit=async e=>{e.preventDefault();try{await addDoc(rc,{uid:me.uid,name:me.name,text:$("#rt2").value,at:serverTimestamp()});notifyUids([me.uid===row.uid?"":row.uid],"New reply on your "+(k==="support"?"ticket":"submission")+": "+row.subject,"#"+k);act(k,"conv",id,rows)}catch(er){alert("Not sent: "+er.message)}}}
  else if(x==="reset"){if(!row.email)return alert("No email recorded for this member.");await sendPasswordResetEmail(auth,row.email);alert("Password reset email sent to "+row.email)}
  else if(x==="dh"){const s=await getDocs(query(collection(db,"decisions",id,"history"),limit(100)));show(`<b>${esc(row.title)}</b><br>Proposed by: ${esc(row.createdBy||"-")} | Approved by: ${esc(row.approvedBy||"-")} | Decision date: ${esc(row.decisionDate||"-")}<ul>`+s.docs.map(d=>d.data()).sort((a,b)=>ms(b.at)-ms(a.at)).map(h=>`<li>${esc(fmt(h.at))} | ${esc(h.status)} by ${esc(h.byName)}</li>`).join("")+"</ul>")}
  else if(x==="ack"){try{await setDoc(doc(db,"emergencyAlerts",id,"acks",me.uid),{uid:me.uid,name:me.name,at:serverTimestamp()});alert("Alert acknowledged.")}catch{alert("Already acknowledged.")}}
  else if(x==="acks"){const s=await getDocs(collection(db,"emergencyAlerts",id,"acks"));show(`<b>${esc(row.title)}: ${s.size} acknowledged</b><ul>`+s.docs.map(d=>`<li>${esc(d.data().name)} | ${esc(fmt(d.data().at))}</li>`).join("")+"</ul>")}
  else if(/^ack[123]$/.test(x)){const rp=["accepted","declined","clarification"][+x[3]-1];await setDoc(doc(db,"dutyConfirmations",id+"_"+me.uid),{dutyId:id,uid:me.uid,name:me.name,postId:me.postId||"",response:rp,updatedAt:serverTimestamp(),changes:arrayUnion({response:rp,at:Date.now()})},{merge:true});alert("Response recorded: "+rp)}
  else if(x==="asg")await assignPanel(row,show);else if(x==="ros")await roster(k,row,show);
 }catch(e){alert("Not done: "+e.message)}}
async function assignPanel(row,show){const q=userQ(row);if(!q)return show("Division-wide duty: only Super Admin, DW or DDW can assign individuals.");
 const us=(await getDocs(q)).docs.map(d=>({id:d.id,...d.data()})),cur=new Set(row.assignedUids||[]);
 const cq=isTop()?query(collection(db,"dutyConfirmations"),where("dutyId","==",row.id)):query(collection(db,"dutyConfirmations"),where("dutyId","==",row.id),where("postId","==",me.postId||"-"));
 const rs=new Map((await getDocs(cq)).docs.map(d=>[d.data().uid,d.data()])),tl=[...rs.values()],n=r=>tl.filter(x=>x.response===r).length;
 show(`<b>${esc(row.title)}</b><p>Assigned: ${cur.size} | Accepted: ${n("accepted")} | Declined: ${n("declined")} | Clarification: ${n("clarification")} | Pending: ${[...cur].filter(u=>!rs.has(u)).length}</p><div class="bar"><input id="gsec" placeholder="Sector ID" size="8"><button id="gsb" type="button">Select sector</button><select id="grl"><option value="">Select designation</option>${ALL.map(r=>`<option>${r}</option>`).join("")}</select><button id="gall" type="button">Select all</button><button id="gnone" type="button">Clear</button></div><div class="tw"><table><tr><th>Assign</th><th>Name</th><th>Response</th><th>Last change</th></tr>${us.map(u=>{const r=rs.get(u.id),lc=r&&r.changes&&r.changes.length?new Date(r.changes[r.changes.length-1].at).toLocaleString():"";return `<tr data-u="${u.id}"><td><input type="checkbox" class="pi" ${cur.has(u.id)?"checked":""}></td><td>${esc(u.name)} <small>${esc(DES[u.role])}</small></td><td>${esc(r?r.response:cur.has(u.id)?"pending":"")}</td><td>${esc(lc)}</td></tr>`}).join("")}</table></div><button id="sv2">Save assignment</button> <button id="rm2">Remind pending</button>`);
 const setSel=f=>document.querySelectorAll("#mp tr[data-u]").forEach(r=>{if(f(us.find(x=>x.id===r.dataset.u)))r.querySelector(".pi").checked=true});
 $("#gsb").onclick=()=>{const v=$("#gsec").value.trim();if(v)setSel(u=>u.sectorId===v)};$("#grl").onchange=e=>{if(e.target.value)setSel(u=>u.role===e.target.value)};$("#gall").onclick=()=>setSel(()=>true);$("#gnone").onclick=()=>document.querySelectorAll("#mp .pi").forEach(i=>i.checked=false);
 $("#sv2").onclick=async()=>{const sel=[...document.querySelectorAll("#mp tr[data-u]")].filter(r=>r.querySelector(".pi").checked).map(r=>r.dataset.u);
  try{await updateDoc(doc(db,"duties",row.id),{assignedUids:sel});auditLog("duty assignment","duties",row.id,sel.length+" assigned");notifyUids(sel.filter(u=>!cur.has(u)),"New duty assigned: "+row.title,"#duties");alert("Saved to cloud.")}catch(e){alert("Not saved: "+e.message)}};
 $("#rm2").onclick=async()=>{await notifyUids([...cur].filter(u=>!rs.has(u)),"Please respond to duty: "+row.title,"#duties");alert("Reminders sent.")}}
async function roster(k,row,show){const m=M[k],q=userQ(row);if(!q)return show("Only Super Admin, DW or DDW can manage division-wide rosters.");
 const us=(await getDocs(q)).docs.map(d=>({id:d.id,...d.data()})),cur=new Set(Array.isArray(row.participants)?row.participants:String(row.participants||"").split(",").map(s=>s.trim())),at=row.attendance||{},cm=new Set(row.completedUids||[]),tr=k==="trainings";
 show(`<b>${esc(row.title)}: participants & attendance</b><div class="tw"><table><tr><th>In</th><th>Name</th><th>Attendance</th>${tr?"<th>Completed</th>":""}</tr>${us.map(u=>`<tr data-u="${u.id}"><td><input type="checkbox" class="pi" ${cur.has(u.id)?"checked":""}></td><td>${esc(u.name)} <small>${esc(DES[u.role])}</small></td><td><select class="pa">${["","present","absent","late","excused"].map(o=>`<option ${at[u.id]===o?"selected":""}>${o}</option>`).join("")}</select></td>${tr?`<td><input type="checkbox" class="pc" ${cm.has(u.id)?"checked":""}></td>`:""}</tr>`).join("")}</table></div><button id="rs2">Save</button>`);
 $("#rs2").onclick=async()=>{const rw=[...document.querySelectorAll("#mp tr[data-u]")],parts=rw.filter(r=>r.querySelector(".pi").checked).map(r=>r.dataset.u),a2={};rw.forEach(r=>{const v=r.querySelector(".pa").value;if(v)a2[r.dataset.u]=v});
  const d={participants:parts,attendance:a2};if(tr)d.completedUids=rw.filter(r=>r.querySelector(".pc").checked).map(r=>r.dataset.u);
  try{await updateDoc(doc(db,m.col,row.id),d);auditLog("roster update",m.col,row.id);notifyUids(parts.filter(u=>!cur.has(u)),(tr?"Training: ":"Meeting: ")+row.title,"#"+k);alert("Saved to cloud.")}catch(e){alert("Not saved: "+e.message)}}}

// ---- Reports
const RP={members:"Strength (members, wardens, volunteers)",duties:"Duties",attendance:"Attendance",incidents:"Incidents",trainings:"Training",meetings:"Meetings",confirmations:"Duty confirmations",activity:"Activity history"};
const dl=(name,h,rows)=>{const c=v=>'"'+String(v??"").replace(/"/g,'""')+'"',t=[h.map(c).join(",")].concat(rows.map(r=>r.map(c).join(","))).join("\n"),a=document.createElement("a");a.href=URL.createObjectURL(new Blob([t],{type:"text/csv"}));a.download=name+".csv";a.click()};
async function reports(){
 $("#main").innerHTML=`<h2>Reports</h2><div class="bar noprint"><select id="rt">${Object.entries(RP).filter(([k])=>k!=="activity"||me.role==="superadmin").map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join("")}</select> From <input id="r1" type="date"> To <input id="r2" type="date"><input id="rpost" placeholder="Post ID"${isTop()?"":" disabled"}><input id="rsec" placeholder="Sector ID"><button id="rg">Run report</button><button id="rpr">Print</button><button id="rcs">CSV</button></div><div id="ro"></div>`;
 let rep={h:[],r:[]};
 $("#rg").onclick=async()=>{const t=$("#rt").value,key=t==="activity"?"auditlogs":t,m=M[key],a=$("#r1").value,z=$("#r2").value,p=$("#rpost").value.trim(),sc=$("#rsec").value.trim();$("#ro").textContent="Loading…";
  const dt=r=>r.date||new Date(tm(r)).toLocaleDateString("en-CA");
  const rows=(await getAll(key)).filter(r=>(!p||r.postId===p)&&(!sc||r.sectorId===sc)&&(!a||dt(r)>=a)&&(!z||dt(r)<=z));
  const grp=f=>Object.entries(rows.reduce((o,x)=>(o[x[f]||"-"]=(o[x[f]||"-"]||0)+1,o),{}));
  const by={members:[["Designation","role"],["Post","postId"],["Sector","sectorId"],["Status","status"]],attendance:[["Status","status"],["Post","postId"],["Sector","sectorId"]],duties:[["Status","status"],["Post","postId"],["Category","category"]],incidents:[["Severity","severity"],["Status","status"],["Post","postId"]],confirmations:[["Response","response"]],trainings:[["Status","status"]],meetings:[["Post","postId"]],activity:[["Action","action"],["Record type","type"]]}[t];
  const cols=m.f.filter(f=>f[2]!=="file"),h=cols.map(f=>f[1]),r=rows.map(x=>cols.map(f=>fmt(x[f[0]])??""));
  let out=`<h3>KCD Div 71: ${esc(RP[t])}</h3><p>Generated ${esc(new Date().toLocaleString())} by ${esc(me.name)} | Records: ${rows.length}${t==="members"?` | Active wardens: ${rows.filter(x=>x.role!=="volunteer"&&x.status==="active").length} | Volunteers: ${rows.filter(x=>x.role==="volunteer").length}`:""}</p>`;
  by.forEach(([l,f])=>{out+=`<b>By ${l}</b><div class="tw"><table>${grp(f).map(([k2,v])=>`<tr><td>${esc(k2)}</td><td>${v}</td></tr>`).join("")}</table></div>`});
  $("#ro").innerHTML=out+`<div class="tw"><table><tr>${h.map(x=>`<th>${esc(x)}</th>`).join("")}</tr>${r.map(x=>"<tr>"+x.map(c=>`<td>${esc(c)}</td>`).join("")+"</tr>").join("")}</table></div>`;rep={h,r}};
 $("#rpr").onclick=()=>print();$("#rcs").onclick=()=>dl("report",rep.h,rep.r);
}
// ---- Settings (Super Admin)
async function settings(){const s=await getDoc(doc(db,"settings","app")).catch(()=>null),d=s&&s.exists()?s.data():{};
 $("#main").innerHTML=`<h2>Settings</h2><div class="card"><form id="sf" class="fgrid"><label>Organization name<input name="orgName" value="${esc(d.orgName||"Civil Defence Division 71")}"></label><label>Helpline / contact<input name="helpline" value="${esc(d.helpline||"")}"></label><label>Support email<input name="supportEmail" value="${esc(d.supportEmail||"")}"></label><label>Dashboard announcement<textarea name="announcement">${esc(d.announcement||"")}</textarea></label><button>Save settings</button></form><span id="ss"></span></div><p>Roles and permissions are enforced by <code>firestore.rules</code>; changing them means deploying new rules.</p>`;
 $("#sf").onsubmit=async e=>{e.preventDefault();try{await setDoc(doc(db,"settings","app"),{...Object.fromEntries(new FormData(e.target)),updatedAt:serverTimestamp(),updatedBy:me.uid},{merge:true});auditLog("settings change","settings","app");$("#ss").textContent="Saved to cloud."}catch(x){$("#ss").textContent="Not saved: "+x.message}}}

// ---- Batch 4: filters, create account, push, unread badge, conversations
const fhtml=m=>{const h=n=>m.f.some(f=>f[0]===n);return (h("role")?`<select id="fr"><option value="">All designations</option>${ALL.map(r=>`<option>${r}</option>`).join("")}</select>`:"")+(h("postId")?'<input id="fp2" placeholder="Post ID" size="8">':"")+(h("sectorId")?'<input id="fs" placeholder="Sector ID" size="8">':"")+(h("location")?'<input id="fl2" placeholder="Location" size="10">':"")+(h("album")?'<input id="fa" placeholder="Album" size="10">':"")+(h("date")?' From <input id="fd1" type="date"> To <input id="fd2" type="date">':"")};
const fv=i=>{const e=document.getElementById(i);return e?e.value.trim().toLowerCase():""};
const flt=r=>(!fv("fr")||r.role===fv("fr"))&&(!fv("fp2")||String(r.postId||"").toLowerCase()===fv("fp2"))&&(!fv("fs")||String(r.sectorId||"").toLowerCase()===fv("fs"))&&(!fv("fl2")||String(r.location||"").toLowerCase().includes(fv("fl2")))&&(!fv("fa")||String(r.album||"").toLowerCase().includes(fv("fa")))&&(!fv("fd1")||(r.date||"")>=fv("fd1"))&&(!fv("fd2")||(r.date||"")<=fv("fd2"));
const UL=()=>isTop()?3:PW.includes(me.role)?2:me.role==="sw"?1:0;
function createAccount(){const mp=$("#mp");mp.hidden=false;
 mp.innerHTML=`<b>Create login and profile</b><form id="caf" class="fgrid"><label>Email<input name="email" type="email" required></label><label>Full name<input name="name" required></label><label>Designation<select name="role">${ALL.map(r=>`<option>${r}</option>`).join("")}</select></label><label>Member ID<input name="memberId"></label><label>Post ID<input name="postId"></label><label>Sector ID<input name="sectorId"></label><label>Phone<input name="phone"></label><button>Create account</button></form>`;
 $("#caf").onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector("button");b.disabled=true;
  try{const r=await call("createMemberAccount")(Object.fromEntries(new FormData(e.target)));mp.innerHTML=`<b>Account created</b><p>UID: ${esc(r.data.uid)}</p><p>Send this one-time link privately to the member so they can set their own password:</p><input readonly value="${esc(r.data.resetLink)}" style="width:100%">`}catch(x){alert("Not created: "+x.message);b.disabled=false}}}
async function enablePush(){try{if(!features.push)return alert("Push is not enabled. See docs/SETUP_GUIDE.md section 6.");
 if(!("serviceWorker" in navigator)||(await Notification.requestPermission())!=="granted")return alert("Notifications are not allowed or not supported on this device/browser.");
 const reg=await navigator.serviceWorker.register("firebase-messaging-sw.js?c="+encodeURIComponent(JSON.stringify(firebaseConfig))),t=await getToken(getMessaging(fb),{vapidKey:features.vapidKey,serviceWorkerRegistration:reg});
 await setDoc(doc(db,"pushTokens",me.uid),{tokens:arrayUnion(t),updatedAt:serverTimestamp()},{merge:true});alert("Push notifications enabled on this device.")}catch(e){alert("Could not enable push: "+e.message)}}
let uu=[];
async function watchUnread(){uu.forEach(x=>x());uu=[];const ids=["division"];if(isTop())ids.push("senior");if(isTop()||PW.includes(me.role))ids.push("leadership");
 if(isTop()){try{(await getDocs(collection(db,"posts"))).forEach(p=>ids.push("post_"+p.id))}catch{}}else if(me.postId&&me.role!=="volunteer")ids.push("post_"+me.postId);
 const last={},mine={},upd=()=>{const n=ids.some(i=>last[i]>(mine[i]||0));document.querySelectorAll('a[href="#chat"]').forEach(a=>{a.dataset.t=a.dataset.t||a.textContent;a.textContent=a.dataset.t+(n?" •":"")})};
 ids.forEach(id=>{uu.push(onSnapshot(query(collection(db,"chatGroups",id,"messages"),orderBy("createdAt","desc"),limit(1)),s=>{last[id]=s.docs[0]?ms(s.docs[0].data().createdAt):0;upd()},()=>{}));uu.push(onSnapshot(doc(db,"chatGroups",id,"reads",me.uid),s=>{mine[id]=s.exists()?ms(s.data().at):0;upd()},()=>{}))})}
