// Historical email links no longer collect newsletter signups.
export default function handler(req, res) {
  return res.redirect(302, '/weekly-note');
}
