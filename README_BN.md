# A J SHORT LINK — সেটআপ নির্দেশিকা (বাংলা)

## প্রজেক্টে যা আছে
- Gmail দিয়ে Register/Login এবং email verification flow
- ৩ দিনের / ২০ লিংকের trial (ডাটাবেস ফাংশন দ্বারা quota check)
- $2 / ৭ দিন / ৬০০ লিংক, $3 / ১৫ দিন / ৫০০ লিংক, $5 / ৩০ দিন / ১,৩০০ লিংক
- Link create, copy, edit destination, stop/start, delete এবং click count
- bKash / Binance Pay screenshot জমা দিয়ে Admin manual approval
- Admin inbox, dark mode এবং support link
- Vercel redirect endpoint `/r/:slug`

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
আপনার Supabase-এ আগেই `profiles`, `links`, `orders`, RPC functions, trigger এবং policies তৈরি হয়েছে বলে জানা গেছে। **পুরো `schema.sql` আবার চালাবেন না**—আগে তৈরি trigger/table-এ duplicate error হতে পারে।

## পেমেন্ট
- bKash: +880 1777-986976
- Binance Pay ID: 1175782255
- Admin screenshot ও bKash Transaction ID যাচাই করে তারপর Approve করবেন। Binance-এ USD amount; bKash-এর BDT amount Admin-এর কাছ থেকে নিশ্চিত করতে হবে, কারণ exchange rate এখনো নির্ধারিত নয়।
- এটি manual verification; automatic payment verification নেই।

## প্রকাশের আগে পরীক্ষা
নতুন test Gmail দিয়ে registration, email verification, login, trial link create, link redirect, click count, edit/stop/start/delete, order submit, Admin proof view, approve/reject এবং expiry/quota পরীক্ষা করুন। Production customer নেওয়ার আগে এসব পরীক্ষা শেষ করুন।


## নতুন Plan Management Migration
Admin Panel-এর Manage Plans থেকে package price, duration ও link quota পরিবর্তন করতে Supabase SQL Editor-এ এই migration চালাতে হবে:

`supabase/migrations/202612100001_database_backed_plan_management.sql`

এই migration subscription plan catalog, admin-only update policy, server-assigned order term snapshots এবং approval function আপডেট করে। নতুন migration চালানোর আগে আগের migration-গুলো একই Supabase project-এ সঠিক ক্রমে প্রয়োগ করা আছে কি না যাচাই করুন।
