// api/comments.js
// Vercel Serverless Function — 评论读写 API
// 存储：Vercel KV (Redis)
// 环境变量由 Vercel KV 自动注入：KV_REST_API_URL, KV_REST_API_TOKEN

const KV_KEY = 'meeting:yimei:annotations';

async function kvGet(url, token) {
  const res = await fetch(`${url}/get/${KV_KEY}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const json = await res.json();
  // Vercel KV REST: { result: "..." } or { result: null }
  if (!json.result) return [];
  try { return JSON.parse(json.result); } catch { return []; }
}

async function kvSet(url, token, data) {
  await fetch(`${url}/set/${KV_KEY}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(JSON.stringify(data)),
  });
}

export default async function handler(req, res) {
  // CORS — 允许任意来源（内部文档，无需严格限制）
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const kvUrl   = process.env.KV_REST_API_URL;
  const kvToken = process.env.KV_REST_API_TOKEN;

  if (!kvUrl || !kvToken) {
    return res.status(500).json({ error: 'KV not configured. Please add Vercel KV to this project.' });
  }

  // GET /api/comments — 读取所有评论
  if (req.method === 'GET') {
    const annotations = await kvGet(kvUrl, kvToken);
    return res.status(200).json({ annotations });
  }

  // POST /api/comments — 新增评论
  if (req.method === 'POST') {
    const { annotation } = req.body;
    if (!annotation || !annotation.id) return res.status(400).json({ error: 'Missing annotation' });
    const annotations = await kvGet(kvUrl, kvToken);
    annotations.push(annotation);
    await kvSet(kvUrl, kvToken, annotations);
    return res.status(200).json({ ok: true, annotation });
  }

  // PUT /api/comments — 更新评论（添加回复）
  if (req.method === 'PUT') {
    const { id, replies } = req.body;
    if (!id) return res.status(400).json({ error: 'Missing id' });
    const annotations = await kvGet(kvUrl, kvToken);
    const idx = annotations.findIndex(a => a.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Not found' });
    annotations[idx].replies = replies;
    await kvSet(kvUrl, kvToken, annotations);
    return res.status(200).json({ ok: true });
  }

  // DELETE /api/comments?id=xxx — 删除评论
  if (req.method === 'DELETE') {
    const { id } = req.query;
    if (!id) return res.status(400).json({ error: 'Missing id' });
    let annotations = await kvGet(kvUrl, kvToken);
    annotations = annotations.filter(a => a.id !== id);
    await kvSet(kvUrl, kvToken, annotations);
    return res.status(200).json({ ok: true });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
