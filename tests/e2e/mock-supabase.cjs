// A tiny stand-in for Supabase, for the end-to-end tests only.
const C="11111111-1111-4111-8111-111111111111",U="22222222-2222-4222-8222-222222222222",L="33333333-3333-4333-8333-333333333333";
const S1="44444444-4444-4444-8444-444444444444",S2="55555555-5555-4555-8555-555555555555",S3="66666666-6666-4666-8666-666666666666";
const UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
let sessions=[{id:S1,created_at:"2026-12-01T08:00:00Z",last_active_at:new Date().toISOString(),user_agent:UA,ip:"203.0.113.7",aal:"aal1"},{id:S2,created_at:"2026-11-20T08:00:00Z",last_active_at:"2026-12-09T10:00:00Z",user_agent:"Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",ip:"198.51.100.4",aal:"aal1"},{id:S3,created_at:"2026-10-02T08:00:00Z",last_active_at:"2026-11-30T10:00:00Z",user_agent:"okhttp/4.12.0",ip:"198.51.100.9",aal:"aal1"}];
let events=[{id:S1,event_type:"login_success",ip_address:"203.0.113.7",user_agent:UA,metadata:{suspicious:false},created_at:"2026-12-10T09:00:00Z"},{id:S2,event_type:"profile_updated",ip_address:null,user_agent:UA,metadata:{fields:["bio","city"]},created_at:"2026-12-08T09:00:00Z"}];
let lastPassword=null,lastEmail=null;
const user=()=>({id:U,aud:"authenticated",role:"authenticated",email:"a@b.c",email_confirmed_at:"2025-01-01T00:00:00Z",new_email:lastEmail,identities:[{identity_id:S1,id:U,provider:"email",identity_data:{email:"a@b.c"},created_at:"2025-01-01T00:00:00Z",last_sign_in_at:"2026-12-10T09:00:00Z"}],created_at:global.newAccount?new Date().toISOString():"2025-01-01T00:00:00Z",user_metadata:{full_name:"Test User",...(global.newAccount?{requested_designation:global.newAccount}:{}),terms_accepted_at:"2025-01-01T00:00:00Z",terms_version:"2026-11-28"},app_metadata:{},factors:global.mfa?[{id:C,status:"verified",factor_type:"totp"}]:[]});
let cards=[{id:C,front:"What is H|0>?",back:"plus state",interval_days:1,due_at:"2025-01-01T00:00:00Z"}];
let consent=null,member=null,settings={user_id:U},invite=null,codes=[],attempts=0,quiz=null;
let videoNotes=null;
let mcComments=[];const eqp=(u,k)=>(u.searchParams.get(k)||"").replace("eq.","");
let mcVideos=[{code:"L001",youtube_id:"MOCKVIDEO01",duration_seconds:529,chapters:[{t:0,title:"A new kind of computer"},{t:50,title:"Feynman's problem"},{t:96,title:"Where speed-ups are known"}],published:true,updated_at:"2026-11-29"}],mcProgress={};
const byCode=(rows,u)=>{const c=(u.searchParams.get("code")||"").replace("eq.","");return c?rows.filter(x=>x.code==c):rows};
let order=null,ticket=null,messages=[],live=null,ltiState=null,launch=null,ltiLink=null,attended=0;
const {privateKey,publicKey}=require("crypto").generateKeyPairSync("rsa",{modulusLength:2048});
const tables={products:()=>[{id:C,kind:"plus",course_id:null,title:"Plus month",description:"More AI",amount_paise:19900,days:30,active:true}],orders:()=>order?[order]:[],
organizations:()=>[{id:C,name:"=Test College",join_code:"ABCD2345",seats:5,license_until:null}],organization_members:()=>[{organization_id:C,user_id:U,role:global.orgRole||"manager"}],
support_tickets:()=>ticket?[ticket]:[],support_messages:()=>messages,class_sessions:()=>live?[live]:[],class_attendance:()=>attended?[{user_id:U}]:[],
lti_platforms:()=>[{id:C,client_id:"client",deployment_id:"d1",auth_url:"https://lms.example/auth",jwks_url:"http://127.0.0.1:5999/jwks"}],
lti_launches:()=>launch?[{...launch,user_id:null,lti_platforms:{name:"Moodle",organization_id:C,issuer:"https://lms.example",client_id:"client",auth_url:"",token_url:"",jwks_url:"",organizations:{name:"Test College"}}}]:[],lti_links:()=>ltiLink?[ltiLink]:[],push_tokens:()=>[],invite_codes:()=>invite?[invite]:[],referrals:()=>[{referred_id:L}],leaderboard_members:()=>member?[member]:[],lesson_quiz_results:()=>quiz?[quiz]:[],lesson_translations:()=>[{body:"# Anuvad\n\nnamaste"}],tutor_accuracy_results:()=>[{run_id:C,question_id:"entanglement-1",model:"m",correct:false,reply:"ANSWER: B",created_at:"2026-11-26"}],guardian_consents:()=>consent?[consent]:[],mfa_recovery_codes:()=>codes,profiles:()=>[{id:U,role:global.role||"admin",full_name:"Test User",age:global.noAge?null:global.age??20}],courses:()=>[{id:C,slug:"quantum-computing-fundamentals",title:"Fundamentals",level:"Beginner",description:"Desc"}],
lessons:()=>[{id:L,course_id:C,slug:"entanglement",title:"Lesson One",content:"Hello",order_index:1,duration_minutes:5}],user_progress:()=>[{lesson_id:L,completed:true}],
course_enrollments:()=>[{course_id:C}],video_notes:()=>videoNotes?[videoNotes]:[],lesson_notes:()=>[{lesson_id:L,body:"saved note"}],flashcards:()=>cards,
lesson_editorial:()=>[{lesson_id:L,author:"A. Author",reviewer:"Dr R",reviewer_title:"Professor",reviewed_on:"2026-11-01",sources:"https://example.org/paper\nA book",youtube_id:"dQw4w9WgXcQ"}],
content_corrections:()=>[{id:C,place:"Lesson 1",description:"Fixed a sign",corrected_on:"2026-11-01"}],
classes:()=>[{id:C,owner_id:U,name:"Physics 101",join_code:"ABCD2345"}],class_members:()=>[{class_id:C,user_id:U}],
class_assignments:()=>[{id:C,class_id:C,kind:"lesson",ref_id:L,title:"Lesson One",href:"/learn/s1",due_on:null}],
course_projects:()=>[{id:C,course_id:C,user_id:L,title:"My sim",url:"https://example.org",description:"d",status:"submitted",feedback:null}],
course_reviews:()=>[{id:C,user_id:U,course_id:C,rating:4,comment:"Good",hidden_at:null}],ai_conversations:()=>global.aiCleared?[]:[{id:C}],account_settings:()=>[settings],security_events:()=>events};
require("http").createServer((q,r)=>{let b="";q.on("data",c=>b+=c);q.on("end",()=>{const u=new URL(q.url,"http://x"),p=u.pathname;let d=[];
const h={"content-type":"application/json","access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"*"};
if(q.method=="OPTIONS"){r.writeHead(200,h);return r.end()}
if(p=="/ctl"){Object.assign(global,JSON.parse(b));}
else if(p=="/brevo"){}
else if(p=="/jwks")d={keys:[{...publicKey.export({format:"jwk"}),kid:"k1"}]};
else if(p=="/lti-sign"){const t=["eyJhbGciOiJSUzI1NiIsImtpZCI6ImsxIn0",Buffer.from(b).toString("base64url")].join(".");d={token:t+"."+require("crypto").sign("RSA-SHA256",Buffer.from(t),privateKey).toString("base64url"),state:ltiState}}
else if(p=="/rzp/orders")global.rzpOrder={...JSON.parse(b),id:"order_1",status:"created",amount_paid:0},d=global.rzpOrder;
else if(p=="/rzp/orders/order_1/payments")d={items:global.paid?[{id:"pay_1",order_id:"order_1",amount:global.rzpOrder.amount,currency:"INR",status:"captured",method:"upi"}]:[]};
else if(p.startsWith("/rzp/payments/"))d={id:"rfnd_1",status:"processed"};
else if(p.includes("rpc/mark_order_paid")){const v=JSON.parse(b);d=order?.status=="created";if(d)order={...order,status:"paid",payment_id:v.p_payment_id,receipt_no:42,paid_at:new Date().toISOString(),access_until:new Date(Date.now()+30*864e5).toISOString()}}
else if(p.includes("rpc/create_order")){const v=JSON.parse(b),c=(global.coupons||[]).find(x=>x.id==v.p_coupon_id);if(v.p_dry_run)d={id:null};else{order={id:C,user_id:U,product_id:v.p_product_id,kind:"plus",course_id:null,title:"Plus month",days:30,list_paise:19900,discount_paise:v.p_discount_paise,amount_paise:19900-v.p_discount_paise,coupon_id:c?.id||null,coupon_code:c?.code||null,status:"created",created_at:new Date().toISOString(),access_until:null,payment_id:null,rzp_order_id:null};d={id:C}}}
else if(p.includes("rpc/has_plus"))d=order?.status=="paid";
else if(p.includes("rpc/has_masterclass"))d=!!global.mcPass||!!global.tier;
else if(p.includes("rpc/premium_status"))d=global.tier?{tier:global.tier,until:new Date(Date.now()+20*864e5).toISOString()}:{tier:null,until:null};
else if(p.includes("rpc/report_masterclass_comment"))d=1;
else if(p=="/mc-comment"){const v={id:require("crypto").randomUUID(),code:"L001",user_id:L,parent_id:null,t:42,kind:"comment",resolved_at:null,hidden_at:null,created_at:new Date().toISOString(),...JSON.parse(b)};mcComments.push(v);d=v}
else if(p.includes("rpc/join_organization"))d="joined";
else if(p.includes("rpc/organization_report"))d=[{user_id:L,role:"student",full_name:"=cmd()",email:"s@x.y",joined_at:"2026-11-01",last_active:null,lessons:3,quiz_percent:80,tests_passed:1,certificates:0}];
else if(p.includes("/admin/users/")&&p.includes("/factors"))d=q.method=="DELETE"?(global.mfa=false,{id:C}):user().factors;
else if(p=="/auth/v1/admin/users"&&q.method=="GET")d={users:[{...user(),email_confirmed_at:"2025-01-01T00:00:00Z",last_sign_in_at:"2026-12-01T00:00:00Z"}],aud:"authenticated"};
else if(p=="/auth/v1/user"){if(q.method=="PUT"){const v=JSON.parse(b||"{}");if(v.email)lastEmail=v.email}d=user()}
else if(p=="/auth/v1/token"){const v=JSON.parse(b||"{}");if(v.password=="Wrong-pass1"){r.writeHead(400,h);return r.end(JSON.stringify({code:400,error_code:"invalid_credentials",msg:"Invalid login credentials"}))}d={access_token:"a.b.c",token_type:"bearer",expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,refresh_token:"r",user:user()}}
else if(p=="/auth/v1/admin/users/"+U&&q.method=="PUT"){lastPassword=JSON.parse(b||"{}").password||lastPassword;d=user()}
else if(p.includes("rpc/account_list_sessions"))d=sessions;
else if(p.includes("rpc/account_revoke_session")){const id=JSON.parse(b).p_session_id,n=sessions.length;sessions=sessions.filter(s=>s.id!=id);d=sessions.length<n}
else if(p.includes("rpc/account_revoke_other_sessions")){const keep=JSON.parse(b).p_keep,n=sessions.length;sessions=sessions.filter(s=>s.id==keep);d=n-sessions.length}
else if(p.startsWith("/rest/v1/rpc/"))d=p.includes("leaderboard")?(member?[{user_id:U,nickname:member.nickname,points:40}]:[]):p.includes("reminder_candidates")?[{user_id:U,email:"a@b.c",full_name:"T"}]:p.includes("rating")?[{course_id:C,average:4.5,total:2}]:p.includes("stats")?[{course_id:C,title:"Fundamentals",is_published:true,enrolled:3,completed:1,active:1,inactive:1}]:p.includes("rate_limit")?(/"p_action":"ai_daily"/.test(b||"")&&(global.lastAiLimit=JSON.parse(b).p_limit),!(global.aiLimited&&/"p_action":"ai_daily"/.test(b||""))):p.includes("is_admin")?true:null;
else if(p.startsWith("/rest/v1/")){const t=p.slice(9);const one=(q.headers.accept||"").includes("vnd.pgrst.object");
 if(q.method=="GET"&&t=="masterclass_videos")d=byCode(mcVideos,u);
 else if(t=="masterclass_comments"&&global.mcNoComments){r.writeHead(404,h);return r.end(JSON.stringify({code:"PGRST205",message:"Could not find the table"}))}
 else if(q.method=="GET"&&t=="masterclass_comments"){const id=eqp(u,"id"),c=eqp(u,"code"),k=eqp(u,"kind");const ids=id.startsWith("in.(")?id.slice(4,-1).split(","):id?[id]:null;d=mcComments.filter(x=>(!ids||ids.includes(x.id))&&(!c||x.code==c)&&(!k||x.kind==k))}
 else if(t=="masterclass_comments"){const id=eqp(u,"id");if(q.method=="POST"){const v={id:require("crypto").randomUUID(),resolved_at:null,hidden_at:null,created_at:new Date().toISOString(),...JSON.parse(b)};mcComments.push(v);d=[v]}else if(q.method=="PATCH"){mcComments=mcComments.map(x=>x.id==id?{...x,...JSON.parse(b)}:x);d=[]}else if(q.method=="DELETE"){mcComments=mcComments.filter(x=>x.id!=id&&x.parent_id!=id);d=[]}}
 else if(q.method=="GET"&&t=="masterclass_progress")d=byCode(Object.values(mcProgress),u);
 else if(q.method=="GET"&&t=="coupons"){const c=eqp(u,"code");d=(global.coupons||[]).filter(x=>!c||x.code==c)}
 else if(t=="coupons"&&q.method!="GET"){const v=JSON.parse(b||"{}");if(q.method=="POST"){const row={id:require("crypto").randomUUID(),active:true,created_at:new Date().toISOString(),...v};global.coupons=[...(global.coupons||[]),row];d=[row]}else{const id=eqp(u,"id");global.coupons=(global.coupons||[]).map(x=>x.id==id?{...x,...v}:x);d=global.coupons.filter(x=>x.id==id)}}
 else if(q.method=="GET"&&t=="products"){const k=eqp(u,"kind"),id=eqp(u,"id"),a=eqp(u,"active"),kin=k.startsWith("in.(")?k.slice(4,-1).split(","):k?[k]:null;d=[...tables.products(),...(global.mcSale?[{id:L,kind:"masterclass",course_id:null,title:"Masterclass pass",description:"",amount_paise:99900,days:null,active:true}]:[]),...(global.tierSale?[{id:"88888888-8888-4888-8888-888888888888",kind:"premium",course_id:null,title:"Premium",description:"",amount_paise:29900,days:30,active:true},{id:"99999999-9999-4999-8999-999999999999",kind:"pro",course_id:null,title:"Premium Pro",description:"",amount_paise:79900,days:30,active:true}]:[])].filter(x=>(!kin||kin.includes(x.kind))&&(!id||x.id==id)&&(!a||String(x.active)==a));h["content-range"]="0-0/"+d.length}
 else if(q.method=="GET"&&t=="class_assignments"&&eqp(u,"kind")=="lab")d=(global.labs||[]).filter(x=>x.id==eqp(u,"id"));
 else if(q.method=="GET"&&t=="class_assignments")d=[...tables.class_assignments(),...(global.labs||[])];
 else if(q.method=="GET"&&t=="class_members"&&global.notMember)d=[];
 else if(t=="signup_alerts"&&q.method=="POST"){if(global.announced){r.writeHead(409,h);return r.end(JSON.stringify({code:"23505",message:"duplicate key"}))}global.announced=true;d=[]}
 else if(t=="role_requests"){const now=new Date().toISOString(),x=global.roleRequest,st=eqp(u,"status");if(q.method=="POST"){global.roleRequest={id:C,status:"pending",created_at:now,...JSON.parse(b)};d=[global.roleRequest]}else if(q.method=="PATCH"){if(x&&(!st||x.status==st)){Object.assign(x,JSON.parse(b));d=[x]}else d=[]}else{d=x&&(!st||x.status==st)?[x]:[];h["content-range"]="0-0/"+d.length}}
 else if(t=="profiles"&&eqp(u,"id")==L&&global.roleRequest){if(q.method=="PATCH")global.otherRole=JSON.parse(b).role;d=[{id:L,role:global.otherRole||"student",full_name:"Other Person"}]}
 else if(q.method=="GET"&&t=="class_lab_results")d=(global.labResults||[]).filter(x=>!u.searchParams.has("solved_at")||x.solved_at);
 else if(q.method=="GET"&&t=="classes"&&global.otherTeacher)d=tables.classes().map(x=>({...x,owner_id:L}));
 else if(q.method=="GET"&&t=="security_events"){const et=eqp(u,"event_type");d=events.filter(e=>!et||e.event_type==et).slice(0,+u.searchParams.get("limit")||99)}
 else if(q.method=="GET"||q.method=="HEAD"){d=(tables[t]||(()=>[]))();h["content-range"]="0-0/"+(t=="assessment_attempts"?(u.searchParams.has("submitted_at")?0:attempts):d.length)}
 else{console.log(q.method,t,u.search,b);
  if(t=="masterclass_videos"){if(q.method=="DELETE"){const c=(u.searchParams.get("code")||"").replace("eq.","");mcVideos=mcVideos.filter(x=>x.code!=c)}else{const v=JSON.parse(b);mcVideos=[...mcVideos.filter(x=>x.code!=v.code),v]}d=[]}
  else if(t=="masterclass_progress"){const v=JSON.parse(b);mcProgress[v.code]={...mcProgress[v.code],...v};d=[]}
  else if(t=="orders"){order={id:C,created_at:new Date().toISOString(),status:"created",access_until:null,payment_id:null,...order,...JSON.parse(b)};d=[order]}
  else if(t=="video_notes"){videoNotes=q.method=="DELETE"?null:JSON.parse(b);d=[]}
  else if(t=="support_tickets"){ticket={id:C,status:"open",updated_at:new Date().toISOString(),...ticket,...JSON.parse(b)};d=[ticket]}
  else if(t=="support_messages"){messages.push({id:"m"+messages.length,created_at:new Date().toISOString(),...JSON.parse(b)});d=[]}
  else if(t=="class_sessions"){live=q.method=="DELETE"?null:{id:C,recording_url:null,...live,...JSON.parse(b)};d=live?[live]:[]}
  else if(t=="class_attendance"){attended++;d=[]}
  else if(t=="class_assignments"&&q.method=="POST"&&JSON.parse(b).kind=="lab"){const v=JSON.parse(b);global.labs=[v];d=[v]}
  else if(t=="class_lab_results"){const v=JSON.parse(b);global.labResults=[v];d=[v]}
  else if(t=="lti_states"){if(q.method=="POST"){ltiState=JSON.parse(b);d=[]}else if(u.searchParams.has("state")){d=ltiState&&u.searchParams.get("state")=="eq."+ltiState.state?[ltiState]:[];if(d.length)ltiState=null}}
  else if(t=="lti_launches"){if(q.method=="POST")launch={id:C,...JSON.parse(b)};d=launch?[launch]:[]}
  else if(t=="lti_links"){ltiLink=JSON.parse(b);d=[]}
  else if(t=="account_settings"){settings={...settings,...JSON.parse(b)};d=[settings]}
  else if(t=="security_events"){events.unshift({id:require("crypto").randomUUID(),created_at:new Date().toISOString(),...JSON.parse(b)});d=[]}
  else if(t=="ai_conversations"&&q.method=="DELETE"){global.aiCleared=true;d=[]}
  else if(t=="ai_messages"){d=[]}
  else if(t=="invite_codes"){invite=JSON.parse(b);d=[invite]}
  else if(t=="leaderboard_members"){member=q.method=="DELETE"?null:{blocked:false,...member,...JSON.parse(b||"{}")};d=member?[member]:[]}
  else if(t=="assessment_attempts"){attempts++;global.lastAttempt=JSON.parse(b);d=[{id:C}]}
  else if(t=="lesson_quiz_results"){quiz=JSON.parse(b);d=[quiz]}
  else if(t=="guardian_consents"){consent={user_id:U,...consent,...JSON.parse(b)};d=[consent]}
  else if(t=="mfa_recovery_codes"){if(q.method=="POST")codes=JSON.parse(b);else{const h=(u.searchParams.get("code_hash")||"").replace("eq.","");const hit=h?codes.filter(c=>c.code_hash==h):codes;codes=codes.filter(c=>!hit.includes(c));d=hit}}
  else if(t=="flashcards")d=q.method=="POST"?{id:L,...JSON.parse(b),interval_days:0,due_at:new Date().toISOString()}:[];
  else d=(tables[t]||(()=>[{}]))()}
 if(one&&Array.isArray(d))d=d[0]||null}
if(p=="/state")d={roleRequest:global.roleRequest??null,announced:!!global.announced,otherRole:global.otherRole??null,lastAiLimit:global.lastAiLimit??null,coupons:global.coupons||[],sessions:sessions.length,events,lastPassword,lastEmail,aiCleared:!!global.aiCleared,mcComments,mcVideos,mcProgress,videoNotes,order,ticket,messages,attended,launch,ltiLink,settings,quiz,lastAttempt:global.lastAttempt,consent,codes:codes.length,mfa:!!global.mfa};r.writeHead(200,h);r.end(JSON.stringify(d))})}).listen(5999);
