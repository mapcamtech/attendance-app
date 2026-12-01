import jwt from 'jsonwebtoken';
import { config } from './config.js';

export function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      organizationId: user.organization_id,
      role: user.role,
      email: user.email,
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

export function signScopedToken(user, scope) {
  return jwt.sign(
    { sub: user.id, organizationId: user.organization_id, role: user.role, email: user.email, scope },
    config.jwtSecret,
    { expiresIn: '15m' }
  );
}

export function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return res.status(401).json({ error: 'Authentication required' });
  try {
    req.auth = jwt.verify(token, config.jwtSecret);
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

export function authenticateMfaToken(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return res.status(401).json({ error: 'Authentication required' });
  try {
    const claims = jwt.verify(token, config.jwtSecret);
    if (claims.scope !== 'mfa_setup' && claims.scope !== 'mfa_confirm') {
      return res.status(403).json({ error: 'MFA setup token required' });
    }
    req.auth = claims;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired MFA setup token' });
  }
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.auth || !allowedRoles.includes(req.auth.role)) return res.status(403).json({ error: 'Insufficient permissions' });
    return next();
  };
}
