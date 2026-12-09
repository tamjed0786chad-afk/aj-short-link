// Server-side protected admin API. Service-role key never reaches the browser.
export default async function handler(req,res){
 const allowed="noyonhossainaaaaaa@gmail.com";
 const PLAN_LABELS={p7:"$2 · 400 links · 7 days",p15:"$3 · 500 links · 15 days",p30:"$5 · 1,300 links · 30 days"};
 const url=process.env.SUPABASE_URL, service=process.env.SUPABASE_SERVICE_ROLE_KEY;
 const anon=process.env.SUPABASE_ANON_KEY||process.env.SUPABASE_PUBLISHABLE_KEY||"sb_publishable_yiKHobuQxnHNTST2FihgMQ_I3GpmiSq";
 if(!url||!service)return res.status(503).json({error:"Server configuration missing"});
 const token=(req.headers.authorization||"").replace(/^Bearer\s+/i,"");
 if(!token)return res.status(401).json({error:"Authentication required"});
 try{
  const auth=await fetch(url+"/auth/v1/user",{headers:{apikey:anon,Authorization:"Bearer "+token}});
  if(!auth.ok)return res.status(401).json({error:"Invalid session"});
  const who=await auth.json();
  if((who.email||"").toLowerCase()!==allowed)return res.status(403).json({error:"Admin access denied"});
  const headers={apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json"};
  const rest=async(path,opts={})=>{const {headers:extraHeaders,...fetchOpts}=opts;const r=await fetch(url+"/rest/v1/"+path,{...fetchOpts,headers:{...headers,...(extraHeaders||{})}});const t=await r.text();if(!r.ok)throw Error(t||"Database request failed");return t?JSON.parse(t):null};
  const action=req.method==="GET"?(req.query?.action||"overview"):req.body?.action;
  if(action==="orders"){
   const rows=await rest("orders?select=id,user_id,email,plan,payment_method,transaction_id,proof_path,status,created_at&order=created_at.desc");
   return res.status(200).json({orders:rows});
  }
  if(action==="overview"){
   const [profiles,orders,links]=await Promise.all([
    rest("profiles?select=*"),rest("orders?select=id,user_id,plan,status,created_at"),rest("links?select=id,user_id")
   ]);
   const authUsers=[];for(let page=1;page<=20;page++){const authRes=await fetch(url+"/auth/v1/admin/users?page="+page+"&per_page=1000",{headers});if(!authRes.ok)throw Error("Could not load registered users");const au=await authRes.json();authUsers.push(...(au.users||[]));if(!au.users||au.users.length<1000)break;}
   const pmap=new Map(profiles.map(p=>[p.id,p]));
   const latestApproved=new Map();for(const o of orders.filter(x=>x.status==="approved").sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)))if(!latestApproved.has(o.user_id))latestApproved.set(o.user_id,o);
   const linkCounts=new Map();for(const l of links)linkCounts.set(l.user_id,(linkCounts.get(l.user_id)||0)+1);
   const now=Date.now(),users=authUsers.map((u)=>{
    const p=pmap.get(u.id)||{},paidEnd=p.subscription_expires_at?new Date(p.subscription_expires_at):null;
    const paid=!!paidEnd&&paidEnd.getTime()>now;
    const trialStart=p.trial_started_at?new Date(p.trial_started_at):null,trialEnd=trialStart?new Date(trialStart.getTime()+3*86400000):null;
    const trial=!paid&&!!trialEnd&&trialEnd.getTime()>now;
    const status=paid?"PAID":trial?"FREE":"EXPIRED";
    const total=paid?Number(p.subscription_links_total||0):trial?Number(p.trial_links_total||20):0;
    const used=paid?Number(p.subscription_links_used||0):trial?Number(p.trial_links_used||0):0;
    const end=paid?paidEnd:trial?trialEnd:null,days=end?Math.max(0,Math.ceil((end.getTime()-now)/86400000)):0;
    const active=paid||trial;
    return {id:u.id,email:u.email||"",created_at:u.created_at||null,status,active,type:paid?"PAID":trial?"FREE":"EXPIRED",package:paid?(PLAN_LABELS[latestApproved.get(u.id)?.plan]||p.subscription_plan||p.current_plan||"Paid subscription"):trial?"Free Trial":"—",days,used,remaining:Math.max(0,total-used),total,links_created:linkCounts.get(u.id)||0};
   });
   const pending=orders.filter(o=>o.status==="pending").length,live=users.filter(u=>u.active);
   return res.status(200).json({users,live,pending,orderCount:orders.length});
  }
  if(action==="approve"||action==="reject"){
   const id=req.body?.id;if(!id)return res.status(400).json({error:"Order ID required"});
   if(action==="approve"){const r=await fetch(url+"/rest/v1/rpc/approve_subscription_order",{method:"POST",headers:{apikey:anon,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({order_id:id})});if(!r.ok)throw Error(await r.text()||"Approval failed");}
   else await rest("orders?id=eq."+encodeURIComponent(id)+"&status=eq.pending",{method:"PATCH",headers:{"Prefer":"return=minimal"},body:JSON.stringify({status:"rejected"})});
   return res.status(200).json({success:true});
  }
  if(action==="proof"){
   const path=req.body?.path;if(!path)return res.status(400).json({error:"Proof path required"});
   const r=await fetch(url+"/storage/v1/object/sign/payment-proofs/"+path.split("/").map(encodeURIComponent).join("/"),{method:"POST",headers,body:JSON.stringify({expiresIn:300})});
   const d=await r.json();if(!r.ok)throw Error(d.message||"Could not open payment proof");
   return res.status(200).json({url:d.signedURL?.startsWith("http")?d.signedURL:url+"/storage/v1"+d.signedURL});
  }
  return res.status(400).json({error:"Unknown action"});
 }catch(e){console.error("Admin API:",e);return res.status(500).json({error:e.message||"Admin request failed"});}
}