import { randomUUID } from "node:crypto";


export default async function handler(req, res) {
  const { slug } = req.query;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    return res.status(503).send("Service not configured");
  }

  try {
    const headers = { apikey: key };

    const response = await fetch(
      `${url}/rest/v1/links?slug=eq.${encodeURIComponent(slug)}&select=id,destination_url,is_active&limit=1`,
      { headers }
    );

    if (!response.ok) {
      console.error("Supabase error:", await response.text());
      return res.status(502).send("Temporary error");
    }

    const rows = await response.json();
    const link = rows[0];

    if (!link || !link.is_active) {
      return res.status(404).send("Link unavailable");
    }

    const cookies = String(req.headers.cookie || "").split(";").map(v => v.trim());
    const visitorCookie = cookies.find(v => v.startsWith("ajsl_vid="));
    let visitorId = visitorCookie ? visitorCookie.slice("ajsl_vid=".length) : "";
    if (!/^[0-9a-f-]{36}$/i.test(visitorId)) {
      visitorId = randomUUID();
      res.setHeader("Set-Cookie", `ajsl_vid=${visitorId}; Path=/r; Max-Age=31536000; HttpOnly; SameSite=Lax; Secure`);
    }

    try {
      const countResponse = await fetch(`${url}/rest/v1/rpc/record_link_click`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ p_link_id: link.id, p_visitor_id: visitorId })
      });
      if (!countResponse.ok) console.error("Click count error:", await countResponse.text());
    } catch (error) {
      console.error("Click count error:", error.message);
    }

    return res.redirect(302, link.destination_url);

  } catch (error) {
    console.error("Redirect error:", error.message);
    return res.status(502).send("Temporary error");
  }
}
