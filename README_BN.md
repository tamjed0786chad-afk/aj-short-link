# A J SHORT LINK — সেটআপ নির্দেশিকা (বাংলা)

## প্রজেক্টে যা আছে
- Gmail দিয়ে Register/Login এবং email verification flow
- ৩ দিনের / ২০ লিংকের trial (ডাটাবেস ফাংশন দ্বারা quota check)
- $2 / ৭ দিন / ৪০০ লিংক, $3 / ১৫ দিন / ৫০০ লিংক, $5 / ৩০ দিন / ১,৩০০ লিংক
- Link create, copy, edit destination, stop/start, delete এবং click count
- bKash / Binance Pay screenshot জমা দিয়ে Admin manual approval
- Admin inbox, dark mode এবং support link
- Short-link redirect: `https://your-project.vercel.app/কোড` (পুরোনো `/r/কোড` লিংকও সমর্থিত)

## গুরুত্বপূর্ণ নিরাপত্তা
`app.js`-এ কেবল Supabase Project URL এবং Publishable Key আছে। এগুলো browser client-এর জন্য। **Supabase Secret / service_role key কখনো app.js, GitHub repository, বা browser-এ দেবেন না।** Secret key শুধু Vercel Environment Variables-এ থাকবে।

## চালু করার ধাপ
1. ZIP Extract করুন।
2. ফোল্ডারটি GitHub-এ নতুন repository-তে upload/push করুন। Repository Public করলে Secret বা service_role key যেন কোনো ফাইলে না থাকে।
3. Vercel-এ GitHub repository Import করুন। Framework Preset: Other; Build Command ফাঁকা; Output Directory `.`; Install Command ফাঁকা রাখুন।
4. Vercel → Project → Settings → Environment Variables-এ যোগ করুন:
   - `SUPABASE_URL` = আপনার Supabase project URL
   - `SUPABASE_SERVICE_ROLE_KEY` = Supabase Dashboard → Project Settings → API Keys থেকে Secret/service_role key
   এগুলো Production, Preview, Development প্রয়োজনমতো সেট করুন। Secret key কেবল Vercel-এ paste করবেন।
5. Vercel Deploy করুন। Deploy সফল হলে `https://your-project.vercel.app` URL খুলুন।
6. Supabase Dashboard → Authentication → URL Configuration-এ Site URL হিসেবে Vercel URL দিন এবং Redirect URLs-এ `https://your-project.vercel.app/**` যোগ করুন।
7. Authentication → Providers → Email-এ Email provider চালু এবং Confirm email চালু রাখুন। SMTP deliverability সীমিত হতে পারে; বাস্তব ব্যবহারকারীর জন্য custom SMTP সেট করা ভালো।
8. Supabase Storage-এ `payment-proofs` private bucket আছে কি না দেখুন; file size limit 5MB বা বেশি রাখুন। Existing policies যেন user নিজের ফাইল upload/read করতে পারে এবং admin read করতে পারে তা নিশ্চিত করুন।

## ডাটাবেস
প্রাথমিক সেটআপে `profiles`, `links`, `orders`, প্রয়োজনীয় RPC functions, trigger এবং RLS policies আগে থেকে থাকতে হবে। **পুরো `schema.sql` আবার চালাবেন না**—আগে তৈরি trigger/table-এ duplicate error হতে পারে।

এই repository-র migration-গুলো একই Supabase project-এ প্রয়োগ করতে হবে। বর্তমান A J SHORT LINK প্রজেক্টে নিচের migration-গুলো প্রয়োগ করে যাচাই করা হয়েছে:
1. `supabase/migrations/202612090001_admin_account_directory.sql`
2. `supabase/migrations/202612090003_short_links_and_unique_clicks.sql`
3. `supabase/migrations/202612100001_database_backed_plan_management.sql`
4. `supabase/migrations/202612100002_preserve_pending_order_snapshots.sql`
5. `supabase/migrations/202612100003_security_hardening_and_rls_performance.sql`

**গুরুত্বপূর্ণ:** `202612090002_correct_p7_quota_and_admin_auth.sql` পুরোনো/legacy migration। বর্তমান ডাটাবেসে এর প্রয়োজনীয় Admin authorization ও ৪০০-link quota logic আগে থেকেই আছে; নতুন snapshot-ভিত্তিক approval migration-এর পরে এটি চালালে পুরোনো approval function ফিরে আসতে পারে। তাই বর্তমান প্রজেক্টে এটি আলাদাভাবে চালাবেন না।

Migration প্রয়োগের পর Supabase Migration History, তিনটি plan row, Admin RPC, order snapshot trigger, private payment-proofs bucket এবং unique-click table যাচাই করুন।

## পেমেন্ট
- bKash: +880 1777-986976
- Binance Pay ID: 1175782255
- Admin screenshot ও bKash Transaction ID যাচাই করে তারপর Approve করবেন। Binance-এ USD amount; bKash-এর BDT amount Admin-এর কাছ থেকে নিশ্চিত করতে হবে, কারণ exchange rate এখনো নির্ধারিত নয়।
- এটি manual verification; automatic payment verification নেই।

## প্রকাশের আগে পরীক্ষা
নতুন test Gmail দিয়ে registration, email verification, login, trial link create, link redirect, click count, edit/stop/start/delete, order submit, Admin proof view, approve/reject এবং expiry/quota পরীক্ষা করুন। Production customer নেওয়ার আগে এসব পরীক্ষা শেষ করুন।



