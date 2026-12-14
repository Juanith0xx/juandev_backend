// In-process, bounded fixed window. Existing global limiter remains in place.
export function createLabRateLimiter({ now = Date.now, windowMs = 60_000, maxIps = 2048, maxTotal = 3000, maxPerIp = 90, maxCreates = 8 } = {}) {
  let windowStart = now();
  let total = 0;
  const clients = new Map();
  return (req, res, next) => {
    const time = now();
    if (time - windowStart >= windowMs) { clients.clear(); total = 0; windowStart = time; }
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const create = req.method === 'POST' && /^\/sessions\/?$/i.test(req.path);
    const client = clients.get(ip) || { count: 0, creates: 0 };
    if (total >= maxTotal || (!clients.has(ip) && clients.size >= maxIps) || client.count >= maxPerIp || (create && client.creates >= maxCreates)) {
      res.set('Retry-After', String(Math.max(1, Math.ceil((windowMs - (time - windowStart)) / 1000))));
      return res.status(429).json({ success: false, message: 'Límite de peticiones del laboratorio. Intenta más tarde.' });
    }
    total++; client.count++; if (create) client.creates++;
    clients.set(ip, client); return next();
  };
}
export const labRateLimit = createLabRateLimiter();
