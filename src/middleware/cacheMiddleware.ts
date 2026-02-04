import { Request, Response, NextFunction } from 'express';

interface CacheOptions {
  ttl?: number; // Time to live in seconds
  key?: string; // Custom cache key
  vary?: string[]; // Vary by headers or query params
}

// Simple in-memory cache (for development - use Redis in production)
class MemoryCache {
  private cache = new Map<string, { data: any; timestamp: number; ttl: number }>();

  set(key: string, data: any, ttl: number = 300): void {
    this.cache.set(key, {
      data,
      timestamp: Date.now(),
      ttl: ttl * 1000 // Convert to milliseconds
    });
  }

  get(key: string): any | null {
    const item = this.cache.get(key);
    if (!item) return null;

    const now = Date.now();
    if (now - item.timestamp > item.ttl) {
      this.cache.delete(key);
      return null;
    }

    return item.data;
  }

  delete(key: string): void {
    this.cache.delete(key);
  }

  clear(): void {
    this.cache.clear();
  }

  // Clean expired entries
  cleanup(): void {
    const now = Date.now();
    for (const [key, item] of this.cache.entries()) {
      if (now - item.timestamp > item.ttl) {
        this.cache.delete(key);
      }
    }
  }
}

const cache = new MemoryCache();

// Cleanup expired cache entries every 5 minutes
setInterval(() => cache.cleanup(), 5 * 60 * 1000);

/**
 * Cache middleware for API responses
 */
export const cacheMiddleware = (options: CacheOptions = {}) => {
  const { ttl = 300, vary = [] } = options; // Default 5 minutes

  return (req: Request, res: Response, next: NextFunction) => {
    // Skip caching for non-GET requests
    if (req.method !== 'GET') {
      return next();
    }

    // Generate cache key
    let cacheKey = options.key || `${req.originalUrl}:${(req as any).userId || 'anonymous'}`;

    // Add vary parameters to cache key
    if (vary.length > 0) {
      const varyValues = vary.map(param => {
        if (req.query[param]) return `${param}=${req.query[param]}`;
        if (req.headers[param]) return `${param}=${req.headers[param]}`;
        return `${param}=null`;
      }).join('&');
      cacheKey += `:${varyValues}`;
    }

    // Try to get from cache
    const cachedData = cache.get(cacheKey);
    if (cachedData) {
      res.set('X-Cache', 'HIT');
      return res.json(cachedData);
    }

    // Store original json method
    const originalJson = res.json.bind(res);

    // Override json method to cache the response
    res.json = function (data: any) {
      // Only cache successful responses
      if (res.statusCode >= 200 && res.statusCode < 300) {
        cache.set(cacheKey, data, ttl);
        res.set('X-Cache', 'MISS');
      }
      return originalJson(data);
    };

    next();
  };
};

/**
 * Cache invalidation helpers
 */
export const invalidateCache = {
  // Invalidate user-specific caches
  user: (userId: string) => {
    const keysToDelete: string[] = [];
    for (const [key] of (cache as any).cache.entries()) {
      if (key.includes(userId)) {
        keysToDelete.push(key);
      }
    }
    keysToDelete.forEach(key => cache.delete(key));
  },

  // Invalidate specific endpoint caches
  endpoint: (endpoint: string) => {
    const keysToDelete: string[] = [];
    for (const [key] of (cache as any).cache.entries()) {
      if (key.includes(endpoint)) {
        keysToDelete.push(key);
      }
    }
    keysToDelete.forEach(key => cache.delete(key));
  },

  // Clear all cache
  all: () => {
    cache.clear();
  }
};

/**
 * Pre-defined cache configurations
 */
export const cacheConfigs = {
  // Short cache for frequently changing data
  short: { ttl: 60 }, // 1 minute

  // Medium cache for semi-static data
  medium: { ttl: 300 }, // 5 minutes

  // Long cache for static data
  long: { ttl: 3600 }, // 1 hour

  // Analytics cache with period variation
  analytics: {
    ttl: 600, // 10 minutes
    vary: ['period', 'division', 'startDate', 'endDate']
  },

  // Dashboard cache with period variation
  dashboard: {
    ttl: 300, // 5 minutes
    vary: ['period']
  }
};