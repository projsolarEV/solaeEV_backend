// server/middleware/admin.js
export function requireAdmin(req, res, next) {
  if (req.user?.email === 'solarev@gmail.com') return next();
  return res.status(403).json({ error: 'Forbidden (admin only)' });
}
