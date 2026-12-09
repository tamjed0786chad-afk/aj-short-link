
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

    try {
      await fetch(`${url}/rest/v1/rpc/increment_link_click`, {
        method: "POST",
        headers: {
          ...headers,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ link_id: link.id })
      });
    } catch (error) {
      console.error("Click count error:", error.message);
    }

    return res.redirect(302, link.destination_url);

  } catch (error) {
    console.error("Redirect error:", error.message);
    return res.status(502).send("Temporary error");
  }
}
