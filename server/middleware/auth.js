import jwt from 'jsonwebtoken';

export function requireAuth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Missing token' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: payload.sub, customerId: payload.cid, userType: payload.type, email: payload.email }; // ← email
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

