// Netlify Serverless Function: /.netlify/functions/gemini
// Reads GEMINI_API_KEY safely from Netlify Environment Variables — zero key exposed to browser!
exports.handler = async function (event) {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
  if (!apiKey) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: 'GEMINI_API_KEY is not set in Netlify Environment Variables.' })
    };
  }

  let body = {};
  try { body = JSON.parse(event.body || '{}'); } catch (e) {}
  const prompt = String(body.prompt || '').trim();
  const expectJson = Boolean(body.expectJson);
  if (!prompt) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Missing prompt' }) };
  }

  const models = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];
  const payload = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: expectJson ? { responseMimeType: 'application/json' } : {}
  };

  let lastErr = 'All Gemini models failed';
  for (const model of models) {
    try {
      const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + encodeURIComponent(apiKey);
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const errTxt = await res.text();
        lastErr = model + ' HTTP ' + res.status + ': ' + errTxt.slice(0, 200);
        continue;
      }
      const data = await res.json();
      const text = (
        data && data.candidates && data.candidates[0] &&
        data.candidates[0].content && data.candidates[0].content.parts
      ) ? data.candidates[0].content.parts.map(p => p.text || '').join('') : '';
      if (text) {
        return { statusCode: 200, headers, body: JSON.stringify({ text, model }) };
      }
      lastErr = model + ' returned empty response';
    } catch (err) {
      lastErr = model + ': ' + (err.message || String(err));
    }
  }

  return { statusCode: 502, headers, body: JSON.stringify({ error: lastErr }) };
};
