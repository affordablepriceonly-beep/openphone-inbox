export default async function handler(req, res) {
  const url = req.url || '/';
  const path = url.replace(/^\/api\//, '');

  // CORS headers for browser-based frontend
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Quo-Api-Version');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  // GET /api/status — report whether Quo is configured via env var
  if (path === 'status' && req.method === 'GET') {
    return res.status(200).json({ configured: Boolean(process.env.QUO_API_KEY) });
  }

  const apiKey = process.env.QUO_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      message: 'QUO_API_KEY not configured. Set it in Vercel project environment variables.',
    });
  }

  // POST /api/configure — not supported when key comes from env var
  if (path === 'configure' && req.method === 'POST') {
    return res.status(400).json({
      message: 'API key is configured via Vercel environment variables. Set QUO_API_KEY in the project dashboard.',
    });
  }

  // POST /api/signout — not supported when key comes from env var
  if (path === 'signout' && req.method === 'POST') {
    return res.status(400).json({
      message: 'Cannot sign out when using environment variable configuration.',
    });
  }

  // Proxy everything else to Quo API
  const targetUrl = `https://api.quo.com/${path}`;

  try {
    const headers = {
      Authorization: `Bearer ${apiKey}`,
      'Quo-Api-Version': '2026-03-30',
    };

    let body;
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(req.body);
    }

    const response = await fetch(targetUrl, {
      method: req.method,
      headers,
      ...(body ? { body } : {}),
    });

    const responseText = await response.text();

    res.status(response.status);
    for (const [key, value] of response.headers.entries()) {
      if (key.toLowerCase() === 'content-type') {
        res.setHeader(key, value);
      }
    }

    res.send(responseText);
  } catch (error) {
    res.status(502).json({ message: 'Failed to reach Quo API.' });
  }
}
