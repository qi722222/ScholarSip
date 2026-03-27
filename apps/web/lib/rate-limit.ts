interface RateLimitEntry {
  count: number
  resetAt: number
}

const store = new Map<string, RateLimitEntry>()

interface RateLimitResult {
  success: boolean
  remaining: number
  resetAt: number
}

/**
 * Simple in-memory rate limiter (resets on server restart).
 * NOTE: Not suitable for multi-instance deployments — each instance has its own store.
 * @param key    Unique key per subject, e.g. `"parse-arxiv:${userId}"`
 * @param limit  Max requests allowed within the window
 * @param windowMs  Window duration in milliseconds
 */
export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now()

  // Purge expired entries to prevent unbounded memory growth
  for (const [k, v] of store) {
    if (now > v.resetAt) store.delete(k)
  }

  const entry = store.get(key)

  if (!entry || now > entry.resetAt) {
    const resetAt = now + windowMs
    store.set(key, { count: 1, resetAt })
    return { success: true, remaining: limit - 1, resetAt }
  }

  if (entry.count >= limit) {
    return { success: false, remaining: 0, resetAt: entry.resetAt }
  }

  entry.count++
  return { success: true, remaining: limit - entry.count, resetAt: entry.resetAt }
}
