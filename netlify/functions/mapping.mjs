const OSRS_API_BASE = "https://prices.runescape.wiki/api/v1/osrs";
const USER_AGENT = "osrs-price-monitor - osrsmonitor.netlify.app";

export default async (req) => {
  try {
    const resp = await fetch(`${OSRS_API_BASE}/mapping`, {
      headers: { "User-Agent": USER_AGENT },
    });

    if (!resp.ok) {
      return new Response(JSON.stringify({ error: `OSRS API error: ${resp.status}` }), {
        status: resp.status,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    const data = await resp.json();

    return new Response(JSON.stringify(data), {
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, max-age=86400",
      },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
    });
  }
};
