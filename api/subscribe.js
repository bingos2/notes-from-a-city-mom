// Newsletter subscriptions are closed. Preserve existing contact and consent records.
export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  return res.status(410).json({ error: 'Newsletter subscriptions are closed.' });
}
