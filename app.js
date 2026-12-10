/* A J SHORT LINK. Never put the Supabase service-role key in this file. */
const SUPABASE_URL = "https://tjvgaksezrsklsgomrfc.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_yiKHobuQxnHNTST2FihgMQ_I3GpmiSq";
const ADMIN_EMAIL = "noyonhossainaaaaaa@gmail.com";
// Use the same host currently serving the app, so Preview links work in Preview and Production links work in Production.
const SHORT_LINK_BASE = window.location.origin;
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
// Separate auth storage prevents Admin login from replacing the customer's session.
const adminDb = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
 auth: { storageKey: "aj-short-link-admin-auth", autoRefreshToken: true, persistSession: true, detectSessionInUrl: false }
});
const $ = id => document.getElementById(id);
const PLAN_INFO = {
 p7:{label:"$2 · 400 links · 7 days",days:7,links:400,usd:2},
 p15:{label:"$3 · 500 links · 15 days",days:15,links:500,usd:3},
 p30:{label:"$5 · 1,300 links · 30 days",days:30,links:1300,usd:5}
};
let user=null,adminUser=null,authMode="login",selectedPlan=null,isAdminSession=false,adminLoginInProgress=false,availableLinks=0,adminInboxPrimed=false,adminInboxPoll=null;
const show=(id,yes)=>{if($(id))$(id).hidden=!yes};
const setWorkspaceMode=active=>document.body.classList.toggle("workspace-mode",!!active);
function message(id,text,error=false){const el=$(id);if(!el)return;el.textContent=text||"";el.classList.toggle("error",!!error)}
function escapeHtml(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function validHttpUrl(v){try{const u=new URL(v);return u.protocol==="http:"||u.protocol==="https:"}catch{return false}}
function validPassword(p){return p.length>=8&&p.length<=12}
function friendlyError(e){const m=e?.message||"কাজটি সম্পন্ন হয়নি। আবার চেষ্টা করুন।";if(/invalid login credentials/i.test(m))return"Gmail বা পাসওয়ার্ড সঠিক নয়।";if(/email not confirmed/i.test(m))return"Gmail verification সম্পন্ন হয়নি। Verification email আবার পাঠান।";if(/already registered|user already registered/i.test(m))return"এই Gmail দিয়ে আগে অ্যাকাউন্ট খোলা হয়েছে। Log in করুন অথবা verification email আবার পাঠান।";if(/password should be/i.test(m))return"পাসওয়ার্ডের নিয়ম পূরণ হয়নি।";return m}
function setAuthMode(mode){authMode=mode;show("normalAuth",true);show("resetPanel",false);show("newPasswordPanel",false);$("loginTab").classList.toggle("active",mode==="login");$("regTab").classList.toggle("active",mode==="register");$("authTitle").textContent=mode==="login"?"Welcome back":"Create your account";$("authSub").textContent=mode==="login"?"আপনার অ্যাকাউন্টে প্রবেশ করুন।":"Gmail দিয়ে নতুন অ্যাকাউন্ট খুলুন।";$("authGo").textContent=mode==="login"?"Log in →":"Create account →";$("password").autocomplete=mode==="login"?"current-password":"new-password";show("forgotLink",mode==="login");show("resend",false);message("authMsg","")}
$("loginTab").addEventListener("click",()=>setAuthMode("login"));
$("regTab").addEventListener("click",()=>setAuthMode("register"));
document.querySelectorAll("[data-eye]").forEach(b=>b.addEventListener("click",()=>{const input=$(b.dataset.eye);input.type=input.type==="password"?"text":"password";b.textContent=input.type==="password"?"◉":"◎"}));
$("authGo").addEventListener("click",async()=>{
 const email=$("email").value.trim().toLowerCase(),password=$("password").value;
 if(!/^[^\s@]+@gmail\.com$/i.test(email))return message("authMsg","শুধু Gmail address ব্যবহার করুন।",true);
 if(!validPassword(password))return message("authMsg","পাসওয়ার্ড ৮ থেকে ১২ অক্ষরের হতে হবে।",true);
 const btn=$("authGo");btn.disabled=true;btn.textContent="Please wait…";
 try{
  if(authMode==="register"){
   const {data,error}=await db.auth.signUp({email,password,options:{emailRedirectTo:location.origin}});
   if(error)throw error;
   if(data?.user&&!data.session){message("authMsg","রেজিস্ট্রেশন অনুরোধ হয়েছে। Gmail inbox/spam-এ verification link দেখুন। না এলে নিচের Resend চাপুন।");show("resend",true)}
   else message("authMsg","রেজিস্ট্রেশন সফল। এখন লগইন করুন।");
  }else{
   const {error}=await db.auth.signInWithPassword({email,password});if(error)throw error;
   message("authMsg","লগইন সফল। ড্যাশবোর্ড খুলছে…");
  }
 }catch(e){message("authMsg",friendlyError(e),true);if(/already registered|user already registered|email not confirmed/i.test(e.message||""))show("resend",true)}
 finally{btn.disabled=false;btn.textContent=authMode==="login"?"Log in →":"Create account →"}
});
$("resend").addEventListener("click",async()=>{const email=$("email").value.trim().toLowerCase();if(!/^[^\s@]+@gmail\.com$/i.test(email))return message("authMsg","আগে সঠিক Gmail লিখুন।",true);const {error}=await db.auth.resend({type:"signup",email,options:{emailRedirectTo:location.origin}});message("authMsg",error?friendlyError(error):"Verification email পাঠানোর অনুরোধ করা হয়েছে। Inbox ও Spam দেখুন।",!!error)});
$("forgotLink").addEventListener("click",()=>{show("normalAuth",false);show("resetPanel",true);message("authMsg","")});
$("backLogin").addEventListener("click",()=>setAuthMode("login"));
$("sendReset").addEventListener("click",async()=>{const email=$("email").value.trim().toLowerCase();if(!/^[^\s@]+@gmail\.com$/i.test(email))return message("authMsg","আগে আপনার Gmail লিখুন।",true);const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:location.origin});message("authMsg",error?friendlyError(error):"Password reset link পাঠানো হয়েছে। Gmail inbox ও Spam দেখুন।",!!error)});
$("savePassword").addEventListener("click",async()=>{const p=$("newPassword").value;if(!validPassword(p))return message("authMsg","নতুন পাসওয়ার্ড ৮ থেকে ১২ অক্ষরের হতে হবে।",true);const {error}=await db.auth.updateUser({password:p});message("authMsg",error?friendlyError(error):"পাসওয়ার্ড পরিবর্তন হয়েছে।",!!error);if(!error){show("newPasswordPanel",false);show("normalAuth",true)}});
$("googleBtn").addEventListener("click",async()=>{const {error}=await db.auth.signInWithOAuth({provider:"google",options:{redirectTo:location.origin,queryParams:{access_type:"offline",prompt:"select_account"}}});if(error)message("authMsg",friendlyError(error),true)});
async function openApp(currentUser){user=currentUser;isAdminSession=false;setWorkspaceMode(true);show("auth",false);show("dashboard",true);show("adminPanel",false);show("logout",false);show("features",false);showCustomerView("myLinksView");await refreshDashboard()}
async function refreshDashboard(){
 if(!user)return;
 const {data:profile,error:pErr}=await db.from("profiles").select("*").eq("id",user.id).single();
 if(pErr||!profile){message("linkMsg","প্রোফাইল লোড হয়নি। পেজ Refresh করুন। "+(pErr?.message||""),true);return}
 const {data:links,error:lErr}=await db.from("links").select("id,slug,destination_url,clicks,unique_clicks,is_active,created_at").eq("user_id",user.id).order("created_at",{ascending:false});
 if(lErr){message("linkMsg",friendlyError(lErr),true);return}
 const now=Date.now(),paidEnd=profile.subscription_expires_at?new Date(profile.subscription_expires_at):null,paid=paidEnd&&paidEnd.getTime()>now;
 const trialEnd=new Date(new Date(profile.trial_started_at).getTime()+3*86400000),trial=!paid&&trialEnd.getTime()>now;
 const remaining=paid?profile.subscription_links_total-profile.subscription_links_used:trial?profile.trial_links_total-profile.trial_links_used:0,end=paid?paidEnd:trial?trialEnd:null;
 availableLinks=Math.max(0,remaining);$("longUrl").disabled=availableLinks<=0;$("make").disabled=availableLinks<=0;
 if(availableLinks<=0)message("linkMsg","আপনার Link limit বা মেয়াদ শেষ। নতুন প্যাকেজ চালু হলে আবার Link তৈরি করতে পারবেন।");else if($("linkMsg").textContent.includes("Link limit")||$("linkMsg").textContent.includes("মেয়াদ শেষ"))message("linkMsg","");
 const planName=paid?(profile.subscription_links_total===400?PLAN_INFO.p7.label:profile.subscription_links_total===600?"$2 · 600 links · 7 days (legacy)":profile.subscription_links_total===500?PLAN_INFO.p15.label:profile.subscription_links_total===1300?PLAN_INFO.p30.label:"Paid subscription"):trial?"Free Trial · 20 links · 3 days":"Expired — choose a plan";
 $("left").textContent=Math.max(0,remaining);$("days").textContent=end?Math.max(0,Math.ceil((end.getTime()-now)/86400000)):0;
 $("total").textContent=links.length;$("clicks").textContent=links.reduce((s,x)=>s+Number(x.clicks||0),0);$("uniqueClicks").textContent=links.reduce((s,x)=>s+Number(x.unique_clicks||0),0);
 await loadPaymentHistory();
  $("rows").innerHTML=links.length?links.map(x=>{const shortUrl=`${SHORT_LINK_BASE}/r/${encodeURIComponent(x.slug)}`;return `<tr><td class="link-cell original-cell"><a class="original-url" href="${escapeHtml(x.destination_url)}" target="_blank" rel="noopener">${escapeHtml(x.destination_url)}</a></td><td class="link-cell short-cell"><a class="short-url" href="${escapeHtml(shortUrl)}" target="_blank" rel="noopener">${escapeHtml(shortUrl)}</a></td><td><b>${Number(x.clicks||0)}</b></td><td><b>${Number(x.unique_clicks||0)}</b></td><td><span class="${x.is_active?"status-on":"status-off"}">${x.is_active?"Active":"Stopped"}</span></td><td><div class="actions"><button class="action-copy" data-action="copy" data-slug="${escapeHtml(x.slug)}">Copy</button><button data-action="edit" data-id="${escapeHtml(x.id)}" data-url="${encodeURIComponent(x.destination_url)}">Edit</button><button data-action="toggle" data-id="${escapeHtml(x.id)}" data-active="${!x.is_active}">${x.is_active?"Stop":"Start"}</button><button class="action-delete" data-action="delete" data-id="${escapeHtml(x.id)}">Delete</button></div></td></tr>`}).join(""):'<tr><td colspan="6" class="empty">এখনো কোনো লিংক তৈরি করেননি।</td></tr>';
}
$("rows").addEventListener("click",async e=>{const b=e.target.closest("button[data-action]");if(!b)return;const a=b.dataset.action;b.disabled=true;try{
 if(a==="copy"){await navigator.clipboard.writeText(`${SHORT_LINK_BASE}/r/${encodeURIComponent(b.dataset.slug)}`);b.textContent="Copied!"}
 else if(a==="edit"){const old=decodeURIComponent(b.dataset.url||""),next=prompt("নতুন Destination URL লিখুন:",old);if(next===null)return;if(!validHttpUrl(next.trim()))throw Error("সঠিক http:// অথবা https:// URL দিন।");const {error}=await db.from("links").update({destination_url:next.trim()}).eq("id",b.dataset.id);if(error)throw error;await refreshDashboard()}
 else if(a==="toggle"){const {error}=await db.from("links").update({is_active:b.dataset.active==="true"}).eq("id",b.dataset.id);if(error)throw error;await refreshDashboard()}
 else if(a==="delete"){if(!confirm("এই short link স্থায়ীভাবে delete করবেন?"))return;const {error}=await db.from("links").delete().eq("id",b.dataset.id);if(error)throw error;await refreshDashboard()}
 }catch(e){alert(friendlyError(e))}finally{b.disabled=false}});
function makeShortCode(){const chars="abcdefghjkmnpqrstuvwxyz23456789",bytes=new Uint8Array(7);crypto.getRandomValues(bytes);return Array.from(bytes,v=>chars[v%chars.length]).join("")}
$("make").addEventListener("click",async()=>{if(availableLinks<=0)return message("linkMsg","আপনার Link limit শেষ। নতুন প্যাকেজ চালু করুন।",true);const dest=$("longUrl").value.trim();if(!validHttpUrl(dest))return message("linkMsg","সঠিক http:// অথবা https:// URL দিন।",true);const b=$("make");b.disabled=true;b.textContent="Creating…";try{let slug="",created=false;for(let attempt=0;attempt<5;attempt++){slug=makeShortCode();const {error}=await db.rpc("create_short_link",{p_slug:slug,p_destination_url:dest});if(!error){created=true;break}if(error.code!=="23505")throw error}if(!created)throw Error("নতুন Short Code তৈরি হয়নি। আবার চেষ্টা করুন।");$("longUrl").value="";message("linkMsg",`সফল! আপনার ছোট short link: ${SHORT_LINK_BASE}/r/${slug}`);await refreshDashboard()}catch(e){message("linkMsg",friendlyError(e),true)}finally{b.disabled=false;b.textContent="Shorten URL →"}});
document.querySelectorAll("[data-plan]").forEach(b=>b.addEventListener("click",()=>{selectedPlan=b.dataset.plan;$("selected").textContent=`Selected: ${PLAN_INFO[selectedPlan].label}`;document.querySelectorAll("[data-plan]").forEach(x=>x.classList.toggle("btn-primary",x.dataset.plan===selectedPlan));show("paymentCheckout",true);$("paymentCheckout").scrollIntoView({behavior:"smooth",block:"start"});}));
$("method").addEventListener("change",()=>{const bk=$("method").value==="bkash";$("txn").disabled=!bk;$("txn").placeholder=bk?"bKash Transaction ID (required)":"Binance Pay-তে Transaction ID প্রয়োজন নেই"});
$("submitOrder").addEventListener("click",async()=>{const file=$("proof").files[0],method=$("method").value,txn=$("txn").value.trim();if(!selectedPlan)return message("orderMsg","আগে একটি প্যাকেজ নির্বাচন করুন।",true);if(!file)return message("orderMsg","পেমেন্টের screenshot আপলোড করুন।",true);if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>5*1024*1024)return message("orderMsg","শুধু PNG/JPG/WEBP ছবি দিন (সর্বোচ্চ 5MB)।",true);if(method==="bkash"&&!txn)return message("orderMsg","bKash Transaction ID দিন।",true);const b=$("submitOrder");b.disabled=true;b.textContent="Uploading…";try{const name=file.name.replace(/[^a-z0-9._-]/gi,"_").slice(-90),path=`${user.id}/${crypto.randomUUID()}-${name}`;const {error:upErr}=await db.storage.from("payment-proofs").upload(path,file,{contentType:file.type,upsert:false});if(upErr)throw upErr;const {error}=await db.from("orders").insert({user_id:user.id,email:user.email,plan:selectedPlan,payment_method:method,transaction_id:method==="bkash"?txn:null,proof_path:path});if(error){await db.storage.from("payment-proofs").remove([path]);throw error}$("proof").value="";$("txn").value="";message("orderMsg","আপনার অর্ডার Admin-এর কাছে জমা হয়েছে। যাচাই শেষে সাবস্ক্রিপশন চালু হবে।")}catch(e){message("orderMsg",friendlyError(e),true)}finally{b.disabled=false;b.textContent="Submit payment for review"}});
document.querySelectorAll("[data-customer-view]").forEach(b=>b.addEventListener("click",()=>showCustomerView(b.dataset.customerView)));
function showCustomerView(view){document.querySelectorAll(".customer-view").forEach(s=>s.hidden=s.id!==view);document.querySelectorAll(".customer-nav[data-customer-view]").forEach(b=>b.classList.toggle("active",b.dataset.customerView===view));if(view==="paymentHistory")loadPaymentHistory();}
$("adminLoginOpen").addEventListener("click",()=>{setWorkspaceMode(true);show("dashboard",false);show("adminLoginPage",true);show("auth",false);show("features",false);message("adminMsg","");});
$("adminLoginBack").addEventListener("click",()=>{setWorkspaceMode(!!user);show("adminLoginPage",false);show("dashboard",!!user);show("auth",!user);show("features",false);});
$("customerReset").addEventListener("click",async()=>{const {error}=await db.auth.resetPasswordForEmail(user.email,{redirectTo:location.origin});alert(error?friendlyError(error):"আপনার Gmail-এ password reset link পাঠানো হয়েছে।")});
$("adminLoginBtn").addEventListener("click",async()=>{
 const email=$("adminEmail").value.trim().toLowerCase(),password=$("adminPassword").value;
 if(email!==ADMIN_EMAIL)return message("adminMsg","এই Gmail Admin হিসেবে অনুমোদিত নয়।",true);
 if(!validPassword(password))return message("adminMsg","Admin password ৮–১২ অক্ষরের হতে হবে।",true);
 if(adminLoginInProgress)return;adminLoginInProgress=true;$("adminLoginBtn").disabled=true;
 try{const {error}=await adminDb.auth.signInWithPassword({email,password});if(error)throw error;const {data:{user:verified}}=await adminDb.auth.getUser();if((verified?.email||"").toLowerCase()!==ADMIN_EMAIL)throw Error("Admin verification failed");adminUser=verified;isAdminSession=true;setWorkspaceMode(true);show("auth",false);show("features",false);show("dashboard",false);show("adminLoginPage",false);show("adminPanel",true);show("logout",false);show("settings",false);setAdminView("dashboard");await loadAdminInbox();startAdminInboxPolling();await loadAdminOverview()}
 catch(e){message("adminMsg",friendlyError(e),true)}
 finally{adminLoginInProgress=false;$("adminLoginBtn").disabled=false}
});
$("adminForgot").addEventListener("click",async()=>{const email=$("adminEmail").value.trim().toLowerCase();if(email!==ADMIN_EMAIL)return message("adminMsg","অনুমোদিত Admin Gmail লিখুন।",true);const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:location.origin});message("adminMsg",error?friendlyError(error):"Admin Gmail-এ reset link পাঠানোর অনুরোধ করা হয়েছে। Reset link খুলে নতুন পাসওয়ার্ড দিন।",!!error)});
function startAdminInboxPolling(){if(adminInboxPoll)clearInterval(adminInboxPoll);adminInboxPoll=setInterval(()=>{if(isAdminSession&&document.visibilityState==="visible")loadAdminInbox()},15000)}
function stopAdminInboxPolling(){if(adminInboxPoll){clearInterval(adminInboxPoll);adminInboxPoll=null}adminInboxPrimed=false;lastPendingOrderIds=new Set()}
$("adminBack").addEventListener("click",()=>{stopAdminInboxPolling();setWorkspaceMode(!!user);show("adminPanel",false);show("adminLoginPage",false);show("dashboard",!!user);show("auth",!user);show("features",false);show("logout",!!user);isAdminSession=false});
$("adminLogout").addEventListener("click",async()=>{await adminDb.auth.signOut();stopAdminInboxPolling();adminUser=null;isAdminSession=false;setWorkspaceMode(!!user);show("adminPanel",false);show("adminLoginPage",false);show("dashboard",!!user);show("auth",!user);show("features",false);show("logout",!!user);message("adminMsg","Admin থেকে Logout হয়েছে।")});
$("refreshOrders").addEventListener("click",loadAdminInbox);\n$("refreshAdminPayments").addEventListener("click",loadAdminPaymentHistory);\n$("adminPasswordReset").addEventListener("click",async()=>{const {error}=await adminDb.auth.resetPasswordForEmail(ADMIN_EMAIL,{redirectTo:location.origin});message("adminSettingsMsg",error?friendlyError(error):"Admin Gmail-এ password reset link পাঠানোর অনুরোধ করা হয়েছে।",!!error)});
$("refreshPaymentHistory").addEventListener("click",loadPaymentHistory);
async function loadPaymentHistory(){
 if(!user)return;
 try{
  const {data,error}=await db.from("orders").select("id,plan,payment_method,transaction_id,status,created_at").eq("user_id",user.id).order("created_at",{ascending:false});
  if(error)throw error;
  $("paymentRows").innerHTML=data.length?data.map(o=>"<tr><td>"+escapeHtml(new Date(o.created_at).toLocaleString())+"</td><td>"+escapeHtml(PLAN_INFO[o.plan]?.label||o.plan)+"</td><td>"+(o.payment_method==="binance"?"Binance Pay":"bKash")+"</td><td>"+escapeHtml(o.transaction_id||"—")+"</td><td>"+(o.status==="approved"?"<span class=\"status-on\">Approved</span>":o.status==="rejected"?"<span class=\"status-off\">Rejected</span>":"<span class=\"pill\">Pending</span>")+"</td></tr>").join(""):"<tr><td colspan=\"5\" class=\"empty\">এখনো কোনো পেমেন্ট জমা দেননি।</td></tr>";
  message("paymentHistoryMsg","");
 }catch(e){$("paymentRows").innerHTML="<tr><td colspan=\"5\" class=\"empty\">পেমেন্ট হিস্ট্রি লোড হয়নি।</td></tr>";message("paymentHistoryMsg",friendlyError(e),true)}
}
async function loadAdminPaymentHistory(){if(!isAdminSession)return;try{const {orders}=await adminRequest("orders");$("adminPaymentRows").innerHTML=orders.length?orders.map(o=>`<tr><td>${escapeHtml(new Date(o.created_at).toLocaleString())}</td><td>${escapeHtml(o.email)}</td><td>${escapeHtml(PLAN_INFO[o.plan]?.label||o.plan)}</td><td>${o.payment_method==="binance"?"Binance Pay":"bKash"}</td><td>${escapeHtml(o.transaction_id||"—")}</td><td>${escapeHtml(o.status)}</td></tr>`).join(""):`<tr><td colspan="6" class="empty">কোনো পেমেন্ট রেকর্ড নেই।</td></tr>`}catch(e){message("adminDataMsg",friendlyError(e),true)}}\nasync function loadAdminInbox(){if(!isAdminSession||(adminUser?.email||"").toLowerCase()!==ADMIN_EMAIL)return;try{const {orders:data}=await adminRequest("orders");const pendingOrders=data.filter(o=>o.status==="pending");const currentIds=new Set(pendingOrders.map(o=>o.id));if(adminInboxPrimed){const newlyArrived=pendingOrders.filter(o=>!lastPendingOrderIds.has(o.id));if(newlyArrived.length){message("adminDataMsg",`🔔 নতুন ${newlyArrived.length}টি Payment Order এসেছে। Order Inbox দেখুন।`);if("Notification"in window&&Notification.permission==="granted")new Notification("A J SHORT LINK — নতুন অর্ডার",{body:`${newlyArrived.length}টি নতুন পেমেন্ট যাচাইয়ের অপেক্ষায় আছে।`});}}adminInboxPrimed=true;lastPendingOrderIds=currentIds;$("orderCount").textContent=pendingOrders.length;$("pendingCount").textContent=pendingOrders.length;$("inbox").innerHTML=data.length?data.map(o=>`<article class="order-card"><b>${escapeHtml(o.email)}</b><p>${escapeHtml(PLAN_INFO[o.plan]?.label||o.plan)} · ${o.payment_method==="binance"?"USD payment":"bKash payment"} · <b>${escapeHtml(o.status)}</b></p><p>Transaction ID: ${escapeHtml(o.transaction_id||"Not required")}</p><p>Submitted: ${escapeHtml(new Date(o.created_at).toLocaleString())}</p><div class="order-actions"><button data-admin-action="proof" data-path="${escapeHtml(o.proof_path)}">View proof</button>${o.status==="pending"?`<button class="btn btn-primary" data-admin-action="approve" data-id="${escapeHtml(o.id)}">Approve</button><button data-admin-action="reject" data-id="${escapeHtml(o.id)}">Reject</button>`:""}</div></article>`).join(""):'<p class="muted">এখনো কোনো অর্ডার জমা হয়নি।</p>'}catch(e){message("adminDataMsg",friendlyError(e),true)}}
$("inbox").addEventListener("click",async e=>{const b=e.target.closest("button[data-admin-action]");if(!b)return;b.disabled=true;try{if(b.dataset.adminAction==="proof"){const w=window.open("about:blank","_blank");const data=await adminRequest("proof",{path:b.dataset.path});if(w)w.location.href=data.url;else alert("Popup allow করে আবার চাপুন।")}else if(b.dataset.adminAction==="approve"){if(!confirm("পেমেন্ট যাচাই করেছেন? Approve করলে সাবস্ক্রিপশন চালু হবে।"))return;await adminRequest("approve",{id:b.dataset.id});await loadAdminInbox();await loadAdminOverview()}else if(b.dataset.adminAction==="reject"){if(!confirm("এই অর্ডার Reject করবেন?"))return;await adminRequest("reject",{id:b.dataset.id});await loadAdminInbox();await loadAdminOverview()}}catch(e){alert(friendlyError(e))}finally{b.disabled=false}});
$("customerLogout").addEventListener("click",async()=>{if(!confirm("আপনি কি Logout করতে চান?"))return;await db.auth.signOut();location.reload()});
$("logout").addEventListener("click",async()=>{await db.auth.signOut();location.reload()});
$("theme").addEventListener("click",()=>{document.body.classList.toggle("dark");$("theme").textContent=document.body.classList.contains("dark")?"☀":"☾"});
db.auth.onAuthStateChange(async(event,session)=>{if(event==="PASSWORD_RECOVERY"){setWorkspaceMode(false);show("auth",true);show("dashboard",false);show("features",false);show("normalAuth",false);show("resetPanel",false);show("newPasswordPanel",true);return}if(session?.user&&(event==="SIGNED_IN"||event==="INITIAL_SESSION"||event==="TOKEN_REFRESHED")){if(!user||user.id!==session.user.id)await openApp(session.user)}else if(event==="SIGNED_OUT")location.reload()});
adminDb.auth.onAuthStateChange(async(event,session)=>{if(session?.user&&(event==="SIGNED_IN"||event==="INITIAL_SESSION"||event==="TOKEN_REFRESHED")&&(session.user.email||"").toLowerCase()===ADMIN_EMAIL){adminUser=session.user;isAdminSession=true;setWorkspaceMode(true);show("adminPanel",true);show("adminLoginPage",false);show("dashboard",false);show("auth",false);show("features",false);show("logout",false);setAdminView("dashboard");await loadAdminInbox();startAdminInboxPolling();await loadAdminOverview()}});
(async()=>{const {data:{session}}=await db.auth.getSession();if(session?.user)await openApp(session.user);else{setWorkspaceMode(false);show("auth",true);show("features",false)}})();

/* Admin dashboard data is fetched only through the server-verified admin API. */
async function adminRequest(action,extra={},method="POST"){
 const {data:{session}}=await adminDb.auth.getSession();if(!session?.access_token)throw Error("Admin session expired. আবার লগইন করুন।");
 const response=await fetch("/api/admin",{method,headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},...(method==="GET"?{}:{body:JSON.stringify({action,...extra})})});
 const data=await response.json();if(!response.ok)throw Error(data.error||"Admin request failed");return data;
}
function setAdminView(view){
 document.querySelectorAll(".admin-view").forEach(x=>x.hidden=true);
 const target={dashboard:"adminDashboardView",orders:"adminOrdersView",live:"adminLiveView",users:"adminUsersView",payments:"adminPaymentsView",plans:"adminPlansView",settings:"adminSettingsView"}[view];
 if(target)$(target).hidden=false;
 document.querySelectorAll(".admin-nav").forEach(b=>b.classList.toggle("active",b.dataset.adminView===view));
}
document.querySelectorAll(".admin-nav").forEach(b=>b.addEventListener("click",async()=>{const view=b.dataset.adminView;setAdminView(view);if(view==="orders")await loadAdminInbox();else if(view==="payments")await loadAdminPaymentHistory();else if(["dashboard","live","users"].includes(view))await loadAdminOverview()}));
let adminUserRows=[];
async function loadAdminOverview(){
 if(!isAdminSession)return;
 try{const d=await adminRequest("overview");adminUserRows=d.users;$("pendingCount").textContent=d.pending;$("liveCount").textContent=d.live.length;$("registeredCount").textContent=d.users.length;$("dashboardPending").textContent=d.pending;$("dashboardLive").textContent=d.live.length;$("dashboardUsers").textContent=d.users.length;
  $("liveRows").innerHTML=d.live.length?d.live.map((u,i)=>'<tr><td>'+(i+1)+'</td><td>'+escapeHtml(u.email)+'</td><td><span class="status-on">ACTIVE</span></td><td>'+u.type+'</td><td>'+escapeHtml(u.package)+'</td><td>'+u.days+'</td><td>'+u.used+' / '+u.remaining+'</td></tr>').join(""):'<tr><td colspan="7" class="empty">কোনো active account নেই।</td></tr>';
  $("userRows").innerHTML=d.users.length?d.users.map((u,i)=>'<tr><td>'+(i+1)+'</td><td><button class="text-link user-detail-btn" data-user-index="'+i+'">'+escapeHtml(u.email)+'</button></td><td>'+ (u.created_at?escapeHtml(new Date(u.created_at).toLocaleDateString()):"—")+'</td><td>'+(u.status==="EXPIRED"?'<span class="status-off">EXPIRED</span>':'<span class="status-on">'+u.status+'</span>')+'</td><td>'+u.type+'</td></tr>').join(""):'<tr><td colspan="5" class="empty">কোনো registered user পাওয়া যায়নি।</td></tr>';$("userDetail").hidden=true;$("userDetail").innerHTML="";
 }catch(e){message("adminDataMsg",friendlyError(e),true)}
}
document.querySelectorAll("[data-admin-refresh]").forEach(b=>b.addEventListener("click",loadAdminOverview));

$("userRows").addEventListener("click",e=>{const b=e.target.closest(".user-detail-btn");if(!b)return;const u=adminUserRows[Number(b.dataset.userIndex)];if(!u)return;$("userDetail").hidden=false;$("userDetail").innerHTML='<h3>Account Details</h3><p><b>Gmail:</b> '+escapeHtml(u.email)+'</p><p><b>Registered:</b> '+(u.created_at?escapeHtml(new Date(u.created_at).toLocaleString()):"—")+'</p><p><b>Status:</b> '+u.status+' · '+u.type+'</p><p><b>Package:</b> '+escapeHtml(u.package)+'</p><p><b>Days remaining:</b> '+u.days+'</p><p><b>Links:</b> '+u.links_created+' created · '+u.used+' used · '+u.remaining+' remaining</p>';});
