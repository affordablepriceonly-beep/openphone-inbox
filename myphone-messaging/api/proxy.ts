export default async function handler(req, res) {
  const url = req.url || '/';
  const path = url.replace(/^\/api\//, '');

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, Quo-Api-Version, X-Selected-Key-Id, X-Quo-API-Key',
  );

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const selectedKeyId = (req.headers['x-selected-key-id'] as string) || '';
  const customKey = (req.headers['x-quo-api-key'] as string) || '';

  // Resolve the API key from: custom header > selected env key > default env key
  let apiKey: string | null = null;
  let keySource: string | null = null;

  if (customKey) {
    apiKey = customKey;
    keySource = 'custom';
  } else if (selectedKeyId) {
    const envVarName = `QUO_API_KEY_${selectedKeyId.replace('key-', '')}`;
    apiKey = process.env[envVarName] || null;
    keySource = selectedKeyId;
  } else {
    apiKey =
      process.env.QUO_API_KEY ||
      process.env.QUO_API_KEY_1 ||
      process.env.QUO_API_KEY_2 ||
      process.env.QUO_API_KEY_3 ||
      null;
    keySource = apiKey ? 'default' : null;
  }

  // GET /api/status — report configuration state
  if (path === 'status' && req.method === 'GET') {
    return res.status(200).json({
      configured: Boolean(apiKey),
      keySource: apiKey ? keySource : null,
    });
  }

  // POST /api/configure — not supported when keys come from env vars / UI selector
  if (path === 'configure' && req.method === 'POST') {
    return res.status(400).json({
      message:
        'Use the key selector to choose a configured key, or add a custom key in the UI.',
    });
  }

  // POST /api/signout — clear key selection
  if (path === 'signout' && req.method === 'POST') {
    return res.status(200).json({ message: 'Key selection cleared.' });
  }

  if (!apiKey) {
    return res.status(503).json({
      message: 'No Quo API key configured. Select or add a key in the UI.',
    });
  }

  // Proxy everything else to Quo API
  const targetUrl = `https://api.quo.com/${path}`;

  try {
    const headers: Record<string, string> = {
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
    res.setHeader('Content-Type', response.headers.get('content-type') || 'application/json');
    res.send(responseText);
  } catch (error) {
    res.status(502).json({ message: 'Failed to reach Quo API.' });
  }
}
