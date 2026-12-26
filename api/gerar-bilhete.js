// POST /proposta-api/gerar-bilhete
// Body: JSON com os dados estruturados do bilhete (ver proposta-api/gerador_bilhete.py).
// Resposta: PDF binary (application/pdf) com Content-Disposition attachment.
// Sem auth check — a app do Foguete já autentica no front via Supabase.

export const config = { runtime: 'nodejs', maxDuration: 60 }

const API_URL = process.env.PROPOSTA_API_URL || 'https://ubusiness-proposta-api.onrender.com'
const API_KEY = process.env.PROPOSTA_API_KEY

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.status(405).end(); return }
  if (!API_KEY) { res.status(500).json({ detail: 'PROPOSTA_API_KEY nao configurada no Vercel' }); return }
  try {
    const payload = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {})
    const upstream = await fetch(`${API_URL}/gerar-bilhete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': API_KEY },
      body: payload,
    })
    const buf = Buffer.from(await upstream.arrayBuffer())
    res.status(upstream.status)
    const ct = upstream.headers.get('content-type')
    if (ct) res.setHeader('content-type', ct)
    const cd = upstream.headers.get('content-disposition')
    if (cd) res.setHeader('content-disposition', cd)
    res.end(buf)
  } catch (err) {
    console.error('[gerar-bilhete] erro:', err)
    res.status(502).json({ detail: `Proxy falhou: ${err.message}` })
  }
}
