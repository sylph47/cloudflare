import { Inject, Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

const REDIS_HEALTH_TIMEOUT_MS = 1000;

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client!: Redis;
  private connectPromise: Promise<void> | null = null;

  constructor(
    @Inject(ConfigService)
    private readonly configService: ConfigService,
  ) {}

  onModuleInit() {
    const host = this.configService.get<string>('app.redis.host') || 'localhost';
    const port = this.configService.get<number>('app.redis.port') || 6379;

    this.logger.log(`Initializing Redis client for ${host}:${port} (optional for readiness)...`);
    this.client = this.createClient();
  }

  private createClient(): Redis {
    const host = this.configService.get<string>('app.redis.host') || 'localhost';
    const port = this.configService.get<number>('app.redis.port') || 6379;
    const password = this.configService.get<string>('app.redis.password') || undefined;

    const client = new Redis({
      host,
      port,
      password,
      lazyConnect: true,
      connectTimeout: REDIS_HEALTH_TIMEOUT_MS,
      commandTimeout: REDIS_HEALTH_TIMEOUT_MS,
      maxRetriesPerRequest: 0,
      enableOfflineQueue: false,
      retryStrategy: () => null,
      reconnectOnError: () => false,
    });

    client.on('connect', () => {
      this.logger.log('Redis connected successfully');
    });

    client.on('error', (err) => {
      this.logger.warn(`Redis connection error: ${err?.message || 'Unknown error'}`);
    });

    return client;
  }

  async ping(timeoutMs: number = REDIS_HEALTH_TIMEOUT_MS): Promise<string> {
    if (!this.client || this.client.status === 'end' || this.client.status === 'close') {
      if (this.client) {
        try {
          this.client.disconnect();
        } catch {
          // ignore disconnect errors
        }
      }
      this.client = this.createClient();
      this.connectPromise = null;
    }

    const client = this.client;
    let timer: NodeJS.Timeout | undefined;

    const checkPromise = (async () => {
      if (client.status !== 'ready') {
        if (!this.connectPromise) {
          this.connectPromise = client.connect().finally(() => {
            this.connectPromise = null;
          });
        }
        await this.connectPromise;
      }
      return await client.ping();
    })();

    // Prevent unhandled rejection if timeout fires first
    checkPromise.catch(() => undefined);

    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        try {
          client.disconnect();
        } catch {
          // ignore
        }
        this.connectPromise = null;
        reject(new Error(`Redis ping timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });

    try {
      return await Promise.race([checkPromise, timeoutPromise]);
    } catch (error: any) {
      this.logger.warn(`Redis ping failed: ${error?.message || 'Unknown error'}`);
      throw error;
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }
  }

  async onModuleDestroy() {
    if (this.client) {
      try {
        if (this.client.status === 'ready') {
          await this.client.quit();
        } else {
          this.client.disconnect();
        }
      } catch {
        try {
          this.client.disconnect();
        } catch {
          // ignore
        }
      }
    }
  }

  getClient(): Redis {
    if (!this.client) {
      this.client = this.createClient();
    }
    return this.client;
  }
}
