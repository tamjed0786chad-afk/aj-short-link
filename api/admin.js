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
   const rows=await rest("orders?select=id,user_id,email,plan,plan_price_usd,plan_duration_days,plan_link_quota,payment_method,transaction_id,proof_path,status,created_at&order=created_at.desc");
   return res.status(200).json({orders:rows});
  }
  if(action==="overview"){
   // The database RPC reads auth.users/profiles under an explicit allowlist check.
   // Use the customer's verified JWT here; never expose service-role data to the browser.
   const directoryRes=await fetch(url+"/rest/v1/rpc/aj_admin_list_registered_users",{method:"POST",headers:{apikey:anon,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:"{}"});
   if(!directoryRes.ok)throw Error(await directoryRes.text()||"Could not load registered users");
   const directory=await directoryRes.json();
   const orders=await rest("orders?select=id,user_id,plan,status,created_at");
   const users=(Array.isArray(directory)?directory:[]).map(u=>({
    id:u.id,email:u.email||"",created_at:u.registered_at||null,status:u.status,
    active:u.status==="FREE"||u.status==="PAID",type:u.plan_type||u.status,
    package:u.package_name||"—",days:Number(u.days_remaining||0),
    used:Number(u.links_used||0),remaining:Number(u.links_remaining||0),
    links_created:Number(u.links_created||0)
   }));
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