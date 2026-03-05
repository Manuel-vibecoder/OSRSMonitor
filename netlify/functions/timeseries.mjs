const OSRS_API_BASE = "https://prices.runescape.wiki/api/v1/osrs";
const USER_AGENT = "osrs-price-monitor - osrsmonitor.netlify.app";

export default async (req) => {
  try {
    // Extract item ID from the URL path
    const url = new URL(req.url);
    const pathParts = url.pathname.split("/").filter(Boolean);
    // Path is /.netlify/functions/timeseries/<item_id> or /api/timeseries/<item_id>
    const itemId = pathParts[pathParts.length - 1];

    if (!itemId || isNaN(Number(itemId))) {
      return new Response(JSON.stringify({ error: "Invalid item ID" }), {
        status: 400,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    let timestep = url.searchParams.get("timestep") || "6h";
    if (!["5m", "1h", "6h", "24h"].includes(timestep)) {
      timestep = "6h";
    }

    const apiUrl = `${OSRS_API_BASE}/timeseries?id=${itemId}&timestep=${timestep}`;
    const resp = await fetch(apiUrl, {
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
        "Cache-Control": "public, max-age=1800",
      },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
    });
  }
};
