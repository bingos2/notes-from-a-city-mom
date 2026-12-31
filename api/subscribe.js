import { registerNewsletterConsent, SubscriptionError, validEmail } from './_newsletter.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  const { email, consent, website } = req.body || {};
  if (website) return res.status(200).json({ ok: true });
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (normalizedEmail.length > 254 || !validEmail(normalizedEmail)) return res.status(400).json({ error: 'Please enter a valid email.' });
  if (consent !== true) return res.status(400).json({ error: 'Please confirm that you would like to receive new parenting notes.' });
  try {
    const subscription = await registerNewsletterConsent(normalizedEmail, 'website-newsletter-form');
    return res.status(200).json({ ok: true, alreadySubscribed: !subscription.newSubscription });
  } catch (error) {
    const status = error instanceof SubscriptionError ? error.statusCode : 502;
    console.error('Newsletter subscription error', { status });
    return res.status(status).json({ error: 'We could not confirm your subscription. Please try again.' });
  }
}
