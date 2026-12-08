/* A J SHORT LINK — browser client. Publishable key is intended for browser use;
   never place the Supabase service-role/secret key in this file. */
const SUPABASE_URL = "https://tjvgaksezrsklsgomrfc.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_yiKHobuQxnHNTST2FihgMQ_I3GpmiSq";
const ADMIN_EMAIL = "noyonhossainaaaaaa@gmail.com";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = id => document.getElementById(id);
const PLAN_INFO = {
  p7: { label: "$2 · 400 links · 7 days", days: 7, links: 400, usd: 2 },
  p15: { label: "$3 · 500 links · 15 days", days: 15, links: 500, usd: 3 },
  p30: { label: "$5 · 1,300 links · 30 days", days: 30, links: 1300, usd: 5 }
};
let user = null, authMode = "login", selectedPlan = null, isAdmin = false;

function message(id, text, error = false) {
  const el = $(id); if (!el) return;
  el.textContent = text || ""; el.classList.toggle("error", !!error);
}
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function validHttpUrl(value) {
  try { const u = new URL(value); return u.protocol === "http:" || u.protocol === "https:"; }
  catch { return false; }
}
function setAuthMode(mode) {
  authMode = mode;
  $("loginTab").classList.toggle("active", mode === "login");
  $("regTab").classList.toggle("active", mode === "register");
  $("authTitle").textContent = mode === "login" ? "Welcome back" : "Create your account";
  $("authSub").textContent = mode === "login" ? "আপনার অ্যাকাউন্টে প্রবেশ করুন।" : "Gmail দিয়ে নতুন অ্যাকাউন্ট খুলুন।";
  $("authGo").innerHTML = mode === "login" ? 'Log in <span>→</span>' : 'Create account <span>→</span>';
  $("password").autocomplete = mode === "login" ? "current-password" : "new-password";
  message("authMsg", "");
}
$("loginTab").addEventListener("click", () => setAuthMode("login"));
$("regTab").addEventListener("click", () => setAuthMode("register"));
$("authGo").addEventListener("click", async () => {
  const email = $("email").value.trim().toLowerCase();
  const password = $("password").value;
  if (!/^[^\s@]+@gmail\.com$/i.test(email)) return message("authMsg", "শুধু Gmail address ব্যবহার করুন।", true);
  if (password.length < 8) return message("authMsg", "পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।", true);
  const btn = $("authGo"); btn.disabled = true; btn.textContent = "Please wait…";
  try {
    if (authMode === "register") {
      const { error } = await db.auth.signUp({ email, password, options: { emailRedirectTo: location.origin } });
      if (error) throw error;
      message("authMsg", "রেজিস্ট্রেশন হয়েছে। Gmail inbox খুলে verification link-এ ক্লিক করুন, তারপর Log in করুন।");
    } else {
      const { error } = await db.auth.signInWithPassword({ email, password });
      if (error) throw error;
      message("authMsg", "লগইন সফল। ড্যাশবোর্ড খুলছে…");
    }
  } catch (e) { message("authMsg", friendlyError(e), true); }
  finally { btn.disabled = false; btn.innerHTML = authMode === "login" ? 'Log in <span>→</span>' : 'Create account <span>→</span>'; }
});
function friendlyError(e) {
  const m = e?.message || "কাজটি সম্পন্ন হয়নি। আবার চেষ্টা করুন।";
  if (/invalid login credentials/i.test(m)) return "Gmail বা পাসওয়ার্ড সঠিক নয়।";
  if (/email not confirmed/i.test(m)) return "আগে Gmail verification সম্পন্ন করুন।";
  if (/already registered|user already registered/i.test(m)) return "এই Gmail দিয়ে আগে অ্যাকাউন্ট খোলা হয়েছে। Log in করুন।";
  return m;
}
async function openApp(currentUser) {
  user = currentUser;
  isAdmin = (user.email || "").toLowerCase() === ADMIN_EMAIL;
  $("auth").hidden = true; $("dashboard").hidden = false; $("logout").hidden = false;
  $("features").hidden = true; $("adminArea").hidden = !isAdmin;
  await refreshDashboard();
}
async function refreshDashboard() {
  if (!user) return;
  const { data: profile, error: pErr } = await db.from("profiles").select("*").eq("id", user.id).single();
  if (pErr || !profile) { message("linkMsg", "প্রোফাইল লোড হয়নি। পেজ Refresh করুন। " + (pErr?.message || ""), true); return; }
  const { data: links, error: lErr } = await db.from("links").select("id,slug,destination_url,clicks,is_active,created_at").eq("user_id", user.id).order("created_at", { ascending: false });
  if (lErr) { message("linkMsg", lErr.message, true); return; }
  const now = Date.now();
  const paidEnd = profile.subscription_expires_at ? new Date(profile.subscription_expires_at) : null;
  const paid = paidEnd && paidEnd.getTime() > now;
  const trialEnd = new Date(new Date(profile.trial_started_at).getTime() + 3 * 86400000);
  const trial = !paid && trialEnd.getTime() > now;
  const remaining = paid ? profile.subscription_links_total - profile.subscription_links_used : trial ? profile.trial_links_total - profile.trial_links_used : 0;
  const end = paid ? paidEnd : trial ? trialEnd : null;
  $("left").textContent = Math.max(0, remaining);
  $("days").textContent = end ? Math.max(0, Math.ceil((end.getTime() - now) / 86400000)) : 0;
  $("total").textContent = links.length;
  $("clicks").textContent = links.reduce((sum, x) => sum + Number(x.clicks || 0), 0);
  $("rows").innerHTML = links.length ? links.map(x => {
    const shortUrl = `${location.origin}/r/${encodeURIComponent(x.slug)}`;
    return `<tr><td><a href="${escapeHtml(shortUrl)}" target="_blank" rel="noopener">${escapeHtml(shortUrl)}</a><br><small>${escapeHtml(x.destination_url)}</small></td><td>${Number(x.clicks || 0)}</td><td>${x.is_active ? "<span class='status-on'>Active</span>" : "<span class='status-off'>Stopped</span>"}</td><td><div class="actions"><button type="button" data-action="copy" data-slug="${escapeHtml(x.slug)}">Copy</button><button type="button" data-action="edit" data-id="${escapeHtml(x.id)}" data-url="${encodeURIComponent(x.destination_url)}">Edit</button><button type="button" data-action="toggle" data-id="${escapeHtml(x.id)}" data-active="${!x.is_active}">${x.is_active ? "Stop" : "Start"}</button><button type="button" data-action="delete" data-id="${escapeHtml(x.id)}">Delete</button></div></td></tr>`;
  }).join("") : '<tr><td colspan="4" class="empty">এখনো কোনো লিংক তৈরি করেননি।</td></tr>';
}
$("rows").addEventListener("click", async event => {
  const b = event.target.closest("button[data-action]"); if (!b) return;
  const action = b.dataset.action; b.disabled = true;
  try {
    if (action === "copy") {
      const url = `${location.origin}/r/${encodeURIComponent(b.dataset.slug)}`;
      await navigator.clipboard.writeText(url); b.textContent = "Copied!";
    } else if (action === "edit") {
      const current = decodeURIComponent(b.dataset.url || "");
      const next = prompt("নতুন Destination URL লিখুন:", current);
      if (next === null) return;
      if (!validHttpUrl(next.trim())) throw new Error("সঠিক http:// অথবা https:// URL দিন।");
      const { error } = await db.from("links").update({ destination_url: next.trim() }).eq("id", b.dataset.id);
      if (error) throw error; await refreshDashboard();
    } else if (action === "toggle") {
      const { error } = await db.from("links").update({ is_active: b.dataset.active === "true" }).eq("id", b.dataset.id);
      if (error) throw error; await refreshDashboard();
    } else if (action === "delete") {
      if (!confirm("এই short link স্থায়ীভাবে delete করবেন?")) return;
      const { error } = await db.from("links").delete().eq("id", b.dataset.id);
      if (error) throw error; await refreshDashboard();
    }
  } catch (e) { alert(friendlyError(e)); }
  finally { b.disabled = false; }
});
$("make").addEventListener("click", async () => {
  const destination = $("longUrl").value.trim();
  if (!validHttpUrl(destination)) return message("linkMsg", "সঠিক http:// অথবা https:// URL দিন।", true);
  const btn = $("make"); btn.disabled = true; btn.textContent = "Creating…";
  try {
    const slug = crypto.randomUUID().replaceAll("-", "").slice(0, 10);
    const { error } = await db.rpc("create_short_link", { p_slug: slug, p_destination_url: destination });
    if (error) throw error;
    $("longUrl").value = ""; message("linkMsg", `সফল! আপনার short link: ${location.origin}/r/${slug}`); await refreshDashboard();
  } catch (e) { message("linkMsg", friendlyError(e), true); }
  finally { btn.disabled = false; btn.innerHTML = 'Shorten URL <span>→</span>'; }
});

document.querySelectorAll("[data-plan]").forEach(button => button.addEventListener("click", () => {
  selectedPlan = button.dataset.plan; $("selected").textContent = `Selected: ${PLAN_INFO[selectedPlan].label}`;
  document.querySelectorAll("[data-plan]").forEach(x => x.classList.toggle("btn-primary", x.dataset.plan === selectedPlan));
}));
$("method").addEventListener("change", () => {
  const bkash = $("method").value === "bkash";
  $("txn").disabled = !bkash; $("txn").placeholder = bkash ? "bKash Transaction ID (required)" : "Binance Pay-তে Transaction ID প্রয়োজন নেই";
});
$("submitOrder").addEventListener("click", async () => {
  const file = $("proof").files[0], method = $("method").value, txn = $("txn").value.trim();
  if (!selectedPlan || !PLAN_INFO[selectedPlan]) return message("orderMsg", "আগে একটি প্যাকেজ নির্বাচন করুন।", true);
  if (!file) return message("orderMsg", "পেমেন্টের screenshot আপলোড করুন।", true);
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024) return message("orderMsg", "শুধু PNG/JPG/WEBP ছবি দিন (সর্বোচ্চ 5MB)।", true);
  if (method === "bkash" && !txn) return message("orderMsg", "bKash Transaction ID দিন।", true);
  const btn = $("submitOrder"); btn.disabled = true; btn.textContent = "Uploading…";
  try {
    const safeName = file.name.replace(/[^a-z0-9._-]/gi, "_").slice(-90);
    const path = `${user.id}/${crypto.randomUUID()}-${safeName}`;
    const { error: uploadError } = await db.storage.from("payment-proofs").upload(path, file, { contentType: file.type, upsert: false });
    if (uploadError) throw uploadError;
    const { error } = await db.from("orders").insert({ user_id: user.id, email: user.email, plan: selectedPlan, payment_method: method, transaction_id: method === "bkash" ? txn : null, proof_path: path });
    if (error) { await db.storage.from("payment-proofs").remove([path]); throw error; }
    $("proof").value = ""; $("txn").value = "";
    message("orderMsg", "আপনার অর্ডার Admin-এর কাছে জমা হয়েছে। পেমেন্ট যাচাই শেষে সাবস্ক্রিপশন চালু হবে।");
  } catch (e) { message("orderMsg", friendlyError(e), true); }
  finally { btn.disabled = false; btn.textContent = "Submit payment for review"; }
});
$("settingsBtn").addEventListener("click", () => { $("settings").hidden = !$("settings").hidden; if (!$("settings").hidden) $("settings").scrollIntoView({ behavior: "smooth", block: "start" }); });
$("admin").addEventListener("click", loadAdminInbox);
async function loadAdminInbox() {
  if (!isAdmin) return alert("Admin access denied");
  const { data, error } = await db.from("orders").select("id,user_id,email,plan,payment_method,transaction_id,proof_path,status,created_at").order("created_at", { ascending: false });
  if (error) return alert(friendlyError(error));
  $("inbox").innerHTML = data.length ? data.map(o => `<article class="order-card"><b>${escapeHtml(o.email)}</b><p>${escapeHtml(PLAN_INFO[o.plan]?.label || o.plan)} · ${o.payment_method === "binance" ? "USD payment" : "bKash payment (BDT amount to confirm)"} · <b>${escapeHtml(o.status)}</b></p><p>Transaction ID: ${escapeHtml(o.transaction_id || "Not required")}</p><p>Submitted: ${escapeHtml(new Date(o.created_at).toLocaleString())}</p><div class="order-actions"><button class="btn btn-outline" data-admin-action="proof" data-path="${escapeHtml(o.proof_path)}">View proof</button>${o.status === "pending" ? `<button class="btn btn-primary" data-admin-action="approve" data-id="${escapeHtml(o.id)}">Approve</button><button class="btn btn-outline" data-admin-action="reject" data-id="${escapeHtml(o.id)}">Reject</button>` : ""}</div></article>`).join("") : '<p class="muted">এখনো কোনো অর্ডার জমা হয়নি।</p>';
}
$("inbox").addEventListener("click", async event => {
  const b = event.target.closest("button[data-admin-action]"); if (!b) return;
  b.disabled = true;
  try {
    if (b.dataset.adminAction === "proof") {
      const proofWindow = window.open("about:blank", "_blank");
      const { data, error } = await db.storage.from("payment-proofs").createSignedUrl(b.dataset.path, 300);
      if (error) { proofWindow?.close(); throw error; }
      if (proofWindow) proofWindow.location.href = data.signedUrl; else alert("Browser popup blocked. আবার View proof চাপুন এবং popup allow করুন।");
    } else if (b.dataset.adminAction === "approve") {
      if (!confirm("পেমেন্ট যাচাই করেছেন? Approve করলে সাবস্ক্রিপশন চালু হবে।")) return;
      const { error } = await db.rpc("approve_subscription_order", { order_id: b.dataset.id }); if (error) throw error; await loadAdminInbox();
    } else if (b.dataset.adminAction === "reject") {
      if (!confirm("এই অর্ডার Reject করবেন?")) return;
      const { error } = await db.from("orders").update({ status: "rejected" }).eq("id", b.dataset.id); if (error) throw error; await loadAdminInbox();
    }
  } catch (e) { alert(friendlyError(e)); }
  finally { b.disabled = false; }
});
$("logout").addEventListener("click", async () => { await db.auth.signOut(); location.reload(); });
$("theme").addEventListener("click", () => { document.body.classList.toggle("dark"); $("theme").textContent = document.body.classList.contains("dark") ? "☀" : "☾"; });

db.auth.onAuthStateChange(async (event, session) => {
  if (session?.user) { if (event === "SIGNED_IN" || event === "INITIAL_SESSION" || event === "TOKEN_REFRESHED") await openApp(session.user); }
  else if (event === "SIGNED_OUT") location.reload();
});
(async () => {
  const { data: { session } } = await db.auth.getSession();
  if (session?.user) await openApp(session.user);
})();
