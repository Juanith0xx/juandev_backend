/* ============================================
   SIMPLE IN-MEMORY RATE LIMITER

   Adecuado para una única instancia del backend.
   Si Railway escala a múltiples instancias, migrar
   este contador a Redis o a un rate limiter externo.
============================================ */

const createRateLimiter = ({
  windowMs,
  max,
  message,
}) => {
  const hits = new Map();

  const cleanup = setInterval(() => {
    const now = Date.now();

    for (const [key, entry] of hits.entries()) {
      if (entry.resetAt <= now) {
        hits.delete(key);
      }
    }
  }, Math.min(windowMs, 60_000));

  cleanup.unref?.();

  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || req.socket?.remoteAddress || "unknown";

    let entry = hits.get(key);

    if (!entry || entry.resetAt <= now) {
      entry = {
        count: 0,
        resetAt: now + windowMs,
      };

      hits.set(key, entry);
    }

    entry.count += 1;

    res.setHeader(
      "RateLimit-Limit",
      String(max)
    );

    res.setHeader(
      "RateLimit-Remaining",
      String(
        Math.max(
          0,
          max - entry.count
        )
      )
    );

    res.setHeader(
      "RateLimit-Reset",
      String(
        Math.ceil(
          entry.resetAt / 1000
        )
      )
    );

    if (entry.count > max) {
      const retryAfterSeconds =
        Math.max(
          1,
          Math.ceil(
            (entry.resetAt - now) /
              1000
          )
        );

      res.setHeader(
        "Retry-After",
        String(retryAfterSeconds)
      );

      return res.status(429).json({
        success: false,
        message,
      });
    }

    next();
  };
};

export const globalRateLimiter =
  createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 500,
    message:
      "Demasiadas solicitudes. Intenta nuevamente en unos minutos.",
  });

export const authRateLimiter =
  createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message:
      "Demasiados intentos de inicio de sesión. Intenta nuevamente más tarde.",
  });

export const publicWriteRateLimiter =
  createRateLimiter({
    windowMs: 60 * 60 * 1000,
    max: 30,
    message:
      "Has enviado demasiadas solicitudes. Intenta nuevamente más tarde.",
  });
