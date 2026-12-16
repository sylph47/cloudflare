import { Inject, Injectable, OnModuleDestroy, OnModuleInit, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { CacheKeys } from './cache.keys';

@Injectable()
export class CacheService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CacheService.name);
  private redis: Redis | null = null;
  private memoryCache = new Map<string, { value: string; expiresAt: number }>();
  private isEnabled = true;
  private prefix = 'development';
  private useMemoryFallback = false;

  constructor(
    @Inject(ConfigService)
    private readonly configService: ConfigService,
  ) {
    this.isEnabled = this.configService.get<boolean>('app.cache.enabled', true);
    this.prefix = this.configService.get<string>('app.cache.prefix', 'development');
  }

  async onModuleInit() {
    if (!this.isEnabled) {
      this.logger.log('Caching is disabled via configuration.');
      return;
    }

    const host = this.configService.get<string>('app.redis.host', 'localhost');
    const port = this.configService.get<number>('app.redis.port', 6379);
    const password = this.configService.get<string>('app.redis.password');

    this.logger.log(`Initializing Redis client on ${host}:${port}...`);

    this.redis = new Redis({
      host,
      port,
      password: password || undefined,
      lazyConnect: true,
      maxRetriesPerRequest: 0,
      connectTimeout: 1000,
      commandTimeout: 1000,
      enableOfflineQueue: false,
      retryStrategy: () => null,
      reconnectOnError: () => false,
    });

    this.redis.on('ready', () => {
      this.useMemoryFallback = false;
    });

    this.redis.on('error', (err) => {
      this.logger.warn(`Redis error: ${err.message}. Falling back to in-memory caching.`);
      this.useMemoryFallback = true;
    });

    this.redis.on('close', () => {
      this.useMemoryFallback = true;
    });

    this.redis.on('end', () => {
      this.useMemoryFallback = true;
    });

    try {
      await this.redis.connect();
      this.logger.log('Successfully connected to Redis.');
      this.useMemoryFallback = false;
    } catch (err: any) {
      this.logger.warn(`Failed to connect to Redis: ${err.message}. Gracefully falling back to in-memory caching.`);
      this.useMemoryFallback = true;
    }
  }

  async onModuleDestroy() {
    if (this.redis) {
      try {
        if (this.redis.status === 'ready') {
          await this.redis.quit();
        } else {
          this.redis.disconnect();
        }
      } catch {
        try {
          this.redis.disconnect();
        } catch {
          // silent
        }
      }
    }
  }

  getStatus(): {
    enabled: boolean;
    backend: 'redis' | 'in-memory-fallback' | 'disabled';
    inMemoryFallbackActive: boolean;
    redisStatus: string;
  } {
    if (!this.isEnabled) {
      return {
        enabled: false,
        backend: 'disabled',
        inMemoryFallbackActive: false,
        redisStatus: 'disabled',
      };
    }

    const redisReady = Boolean(this.redis && this.redis.status === 'ready');
    const inMemoryFallbackActive = this.useMemoryFallback || !redisReady;

    return {
      enabled: true,
      backend: inMemoryFallbackActive ? 'in-memory-fallback' : 'redis',
      inMemoryFallbackActive,
      redisStatus: this.redis?.status ?? 'uninitialized',
    };
  }

  private buildKey(key: string): string {
    return `${this.prefix}:${key}`;
  }

  async set(key: string, value: any, ttlSeconds: number): Promise<void> {
    if (!this.isEnabled) return;
    const fullKey = this.buildKey(key);
    const serialized = JSON.stringify(value);

    if (this.useMemoryFallback || !this.redis) {
      const expiresAt = Date.now() + ttlSeconds * 1000;
      this.memoryCache.set(fullKey, { value: serialized, expiresAt });
      return;
    }

    try {
      await this.redis.set(fullKey, serialized, 'EX', ttlSeconds);
    } catch (err: any) {
      this.logger.warn(`Redis set error: ${err.message}. Writing to in-memory cache.`);
      const expiresAt = Date.now() + ttlSeconds * 1000;
      this.memoryCache.set(fullKey, { value: serialized, expiresAt });
    }
  }

  async get<T>(key: string): Promise<T | null> {
    if (!this.isEnabled) return null;
    const fullKey = this.buildKey(key);

    if (this.useMemoryFallback || !this.redis) {
      const cached = this.memoryCache.get(fullKey);
      if (!cached) return null;
      if (Date.now() > cached.expiresAt) {
        this.memoryCache.delete(fullKey);
        return null;
      }
      try {
        return JSON.parse(cached.value) as T;
      } catch {
        return null;
      }
    }

    try {
      const value = await this.redis.get(fullKey);
      if (!value) return null;
      return JSON.parse(value) as T;
    } catch (err: any) {
      this.logger.warn(`Redis get error: ${err.message}. Checking in-memory cache.`);
      const cached = this.memoryCache.get(fullKey);
      if (!cached) return null;
      if (Date.now() > cached.expiresAt) {
        this.memoryCache.delete(fullKey);
        return null;
      }
      try {
        return JSON.parse(cached.value) as T;
      } catch {
        return null;
      }
    }
  }

  async del(key: string): Promise<void> {
    if (!this.isEnabled) return;
    const fullKey = this.buildKey(key);

    this.memoryCache.delete(fullKey);

    if (!this.useMemoryFallback && this.redis) {
      try {
        await this.redis.del(fullKey);
      } catch (err: any) {
        this.logger.warn(`Redis del error: ${err.message}`);
      }
    }
  }

  async delPattern(pattern: string): Promise<void> {
    if (!this.isEnabled) return;

    const fullPattern = this.buildKey(pattern);

    // 1. Invalidate memory cache
    const regexPattern = new RegExp(
      '^' + fullPattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$'
    );
    for (const key of this.memoryCache.keys()) {
      if (regexPattern.test(key)) {
        this.memoryCache.delete(key);
      }
    }

    // 2. Invalidate Redis cache
    if (!this.useMemoryFallback && this.redis) {
      try {
        let cursor = '0';
        do {
          const [nextCursor, keys] = await this.redis.scan(
            cursor,
            'MATCH',
            fullPattern,
            'COUNT',
            100
          );
          cursor = nextCursor;
          if (keys.length > 0) {
            await this.redis.del(...keys);
          }
        } while (cursor !== '0');
      } catch (err: any) {
        this.logger.warn(`Redis delPattern error: ${err.message}`);
      }
    }
  }

  async wrap<T>(key: string, ttlSeconds: number, fetchFn: () => Promise<T>): Promise<T> {
    if (!this.isEnabled) {
      return fetchFn();
    }

    try {
      const cached = await this.get<T>(key);
      if (cached !== null) {
        return cached;
      }
    } catch (err: any) {
      this.logger.warn(`Cache wrap get error: ${err.message}. Fetching fresh data.`);
    }

    const freshData = await fetchFn();

    if (freshData !== undefined && freshData !== null) {
      try {
        await this.set(key, freshData, ttlSeconds);
      } catch (err: any) {
        this.logger.warn(`Cache wrap set error: ${err.message}`);
      }
    }

    return freshData;
  }

  /**
   * Centralized invalidation helper for tournament-wide mutations/updates
   */
  async invalidateTournament(tournamentId: string, slug?: string): Promise<void> {
    if (!this.isEnabled) return;
    this.logger.log(`Invalidating cache for tournament: ${tournamentId}`);
    try {
      await Promise.all([
        this.del(CacheKeys.getTournamentKey(tournamentId)),
        ...(slug ? [this.del(CacheKeys.getTournamentKey(slug))] : []),
        this.delPattern(CacheKeys.getTournamentListPattern()),
        this.del(CacheKeys.getBracketKey(tournamentId)),
        this.delPattern(CacheKeys.getBracketPattern(tournamentId)),
        this.delPattern(CacheKeys.getBracketsListPattern(tournamentId)),
        this.del(CacheKeys.getStandingsKey(tournamentId)),
        this.delPattern(CacheKeys.getStandingsPattern(tournamentId)),
        this.del(CacheKeys.getStatisticsKey(tournamentId)),
        this.delPattern(CacheKeys.getLeaderboardPattern(tournamentId)),
        this.delPattern(CacheKeys.getPublicApiPattern(tournamentId)),
      ]);
    } catch (err: any) {
      this.logger.error(`Error invalidating tournament ${tournamentId}: ${err.message}`);
    }
  }

  /**
   * Invalidates tournament-level metadata/summaries/lists/stats without wiping individual stage caches
   */
  async invalidateTournamentSummary(tournamentId: string, slug?: string): Promise<void> {
    if (!this.isEnabled) return;
    try {
      await Promise.all([
        this.del(CacheKeys.getTournamentKey(tournamentId)),
        ...(slug ? [this.del(CacheKeys.getTournamentKey(slug))] : []),
        this.delPattern(CacheKeys.getTournamentListPattern()),
        this.del(CacheKeys.getBracketsListKey(tournamentId)),
        this.del(CacheKeys.getStatisticsKey(tournamentId)),
        this.delPattern(CacheKeys.getLeaderboardPattern(tournamentId)),
      ]);
    } catch (err: any) {
      this.logger.error(`Error invalidating tournament summary ${tournamentId}: ${err.message}`);
    }
  }

  /**
   * Invalidation helper for bracket caches (strictly stage-scoped when stageId is provided)
   */
  async invalidateBracket(tournamentId: string, stageId?: string): Promise<void> {
    if (!this.isEnabled) return;
    try {
      if (stageId) {
        await Promise.all([
          this.del(CacheKeys.getBracketKey(tournamentId, stageId)),
          this.del(CacheKeys.getBracketsListKey(tournamentId)),
        ]);
        return;
      }

      await Promise.all([
        this.del(CacheKeys.getBracketKey(tournamentId)),
        this.delPattern(CacheKeys.getBracketPattern(tournamentId)),
        this.del(CacheKeys.getBracketsListKey(tournamentId)),
      ]);
    } catch (err: any) {
      this.logger.error(`Error invalidating bracket for tournament ${tournamentId}: ${err.message}`);
    }
  }

  /**
   * Stage-scoped invalidation helper
   */
  async invalidateStage(tournamentId: string, stageId: string): Promise<void> {
    if (!this.isEnabled) return;
    try {
      await Promise.all([
        this.del(CacheKeys.getBracketKey(tournamentId, stageId)),
        this.del(CacheKeys.getBracketsListKey(tournamentId)),
        this.del(CacheKeys.getStandingsKey(tournamentId, stageId)),
        this.del(CacheKeys.getStandingsKey(tournamentId, `groups:${stageId}`)),
        this.del(CacheKeys.getPublicApiKey('groups', tournamentId, stageId)),
        this.del(CacheKeys.getPublicApiKey('group_fixtures', tournamentId, stageId)),
        this.del(CacheKeys.getLeaderboardKey(`${tournamentId}:stage:${stageId}`)),
        this.del(CacheKeys.getLeaderboardKey(tournamentId)),
        this.del(CacheKeys.getStatisticsKey(tournamentId)),
        this.del(CacheKeys.getTournamentKey(tournamentId)),
      ]);
    } catch (err: any) {
      this.logger.error(`Error invalidating stage ${stageId} for tournament ${tournamentId}: ${err.message}`);
    }
  }
}
