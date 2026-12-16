import assert from 'node:assert/strict';
import net from 'node:net';
import { VersioningType } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { HealthController } from '../src/modules/health/health.controller';
import { PrismaService } from '../src/database/prisma.service';
import { RedisService } from '../src/database/redis.service';
import { CacheService } from '../src/modules/cache/cache.service';

function createMockConfigService(overrides: Record<string, any> = {}): ConfigService {
  const defaults: Record<string, any> = {
    'app.redis.host': '127.0.0.1',
    'app.redis.port': 63999,
    'app.redis.password': undefined,
    'app.cache.enabled': true,
    'app.cache.prefix': 'test',
    ...overrides,
  };
  return {
    get: (key: string, defaultValue?: any) =>
      key in defaults && defaults[key] !== undefined ? defaults[key] : defaultValue,
  } as unknown as ConfigService;
}

function createMockPrisma(healthy: boolean): PrismaService {
  return {
    $queryRaw: async () => {
      if (!healthy) {
        throw new Error('ECONNREFUSED: PostgreSQL unavailable');
      }
      return [{ '?column?': 1 }];
    },
  } as unknown as PrismaService;
}

function startMockRedisServer(options: { stall?: boolean } = {}): Promise<{
  port: number;
  close: () => Promise<void>;
}> {
  const store = new Map<string, string>();
  return new Promise((resolve) => {
    const sockets = new Set<net.Socket>();
    const server = net.createServer((socket) => {
      sockets.add(socket);
      socket.on('close', () => sockets.delete(socket));
      if (options.stall) {
        // Keep socket open without replying to verify timeout guard
        return;
      }

      let buf = Buffer.alloc(0);

      const tryParseCommand = (): string[] | null => {
        const str = buf.toString('utf8');
        if (!str.startsWith('*')) {
          const idx = str.indexOf('\r\n');
          if (idx === -1) return null;
          const line = str.slice(0, idx);
          buf = buf.subarray(Buffer.byteLength(line) + 2);
          return line.split(' ').filter(Boolean);
        }

        let pos = 1;
        const firstCr = str.indexOf('\r\n', pos);
        if (firstCr === -1) return null;
        const argCount = parseInt(str.slice(pos, firstCr), 10);
        pos = firstCr + 2;

        const args: string[] = [];
        for (let i = 0; i < argCount; i++) {
          if (str[pos] !== '$') return null;
          const lenCr = str.indexOf('\r\n', pos + 1);
          if (lenCr === -1) return null;
          const byteLen = parseInt(str.slice(pos + 1, lenCr), 10);
          const dataStart = lenCr + 2;
          const dataEnd = dataStart + byteLen;
          if (str.length < dataEnd + 2) return null;
          args.push(str.slice(dataStart, dataEnd));
          pos = dataEnd + 2;
        }

        buf = Buffer.from(str.slice(pos), 'utf8');
        return args;
      };

      const safeWrite = (data: string) => {
        if (!socket.destroyed && socket.writable) {
          socket.write(data);
        }
      };

      socket.on('data', (chunk) => {
        buf = Buffer.concat([buf, chunk]);
        let args: string[] | null;
        while ((args = tryParseCommand()) !== null) {
          const cmd = (args[0] || '').toUpperCase();
          if (cmd === 'HELLO') {
            safeWrite("-ERR unknown command 'HELLO'\r\n");
          } else if (cmd === 'PING') {
            safeWrite('+PONG\r\n');
          } else if (cmd === 'QUIT') {
            safeWrite('+OK\r\n');
            socket.end();
            break;
          } else if (cmd === 'INFO') {
            const payload = 'redis_version:7.0\r\n';
            safeWrite(`$${Buffer.byteLength(payload)}\r\n${payload}\r\n`);
          } else if (cmd === 'CLIENT' || cmd === 'SELECT' || cmd === 'AUTH') {
            safeWrite('+OK\r\n');
          } else if (cmd === 'SET') {
            store.set(args[1], args[2] ?? '');
            safeWrite('+OK\r\n');
          } else if (cmd === 'GET') {
            const val = store.get(args[1]);
            if (val === undefined) {
              safeWrite('$-1\r\n');
            } else {
              safeWrite(`$${Buffer.byteLength(val)}\r\n${val}\r\n`);
            }
          } else if (cmd === 'DEL') {
            let deleted = 0;
            for (const k of args.slice(1)) {
              if (store.delete(k)) deleted++;
            }
            safeWrite(`:${deleted}\r\n`);
          } else {
            safeWrite('+OK\r\n');
          }
        }
      });
    });

    server.listen(0, '127.0.0.1', () => {
      const address = server.address() as net.AddressInfo;
      resolve({
        port: address.port,
        close: () =>
          new Promise<void>((resClose) => {
            for (const s of sockets) {
              s.destroy();
            }
            server.close(() => resClose());
          }),
      });
    });
  });
}

function getUnusedPort(): Promise<number> {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => {
      const port = (s.address() as net.AddressInfo).port;
      s.close(() => resolve(port));
    });
  });
}

async function createHttpHealthServer(params: {
  dbHealthy: boolean;
  redisPort: number;
  cacheEnabled?: boolean;
}) {
  const configService = createMockConfigService({
    'app.redis.port': params.redisPort,
    'app.cache.enabled': params.cacheEnabled ?? true,
  });
  const prismaService = createMockPrisma(params.dbHealthy);
  const redisService = new RedisService(configService);
  redisService.onModuleInit();

  const cacheService = new CacheService(configService);
  await cacheService.onModuleInit();

  const controller = new HealthController(prismaService, redisService, cacheService);

  const { Module } = await import('@nestjs/common');

  @Module({
    controllers: [HealthController],
    providers: [
      { provide: PrismaService, useValue: prismaService },
      { provide: RedisService, useValue: redisService },
      { provide: CacheService, useValue: cacheService },
    ],
  })
  class TestHealthModule {}

  const app = await NestFactory.create(TestHealthModule, { logger: false });
  app.setGlobalPrefix('api', {
    exclude: ['.well-known/{*path}', 'apple-app-site-association'],
  });
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });
  await app.listen(0, '127.0.0.1');
  const addr = app.getHttpServer().address() as net.AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  return {
    baseUrl,
    cacheService,
    redisService,
    controller,
    close: async () => {
      await cacheService.onModuleDestroy();
      await redisService.onModuleDestroy();
      await app.close();
    },
  };
}

async function runTests() {
  console.log('================================================================');
  console.log('VERIFYING HEALTH & READINESS ENDPOINTS WITH REDIS FALLBACK');
  console.log('================================================================');

  // ------------------------------------------------------------------
  // 1. API healthy + PostgreSQL healthy + Redis unavailable
  // ------------------------------------------------------------------
  console.log('\n[Test 1] API healthy + PostgreSQL healthy + Redis unavailable');
  const closedPort = await getUnusedPort();
  const s1 = await createHttpHealthServer({ dbHealthy: true, redisPort: closedPort });
  try {
    // Verify in-memory cache still works
    await s1.cacheService.set('smoke-key', { ok: true }, 60);
    const cached = await s1.cacheService.get<{ ok: boolean }>('smoke-key');
    assert.deepEqual(cached, { ok: true }, 'CacheService in-memory fallback must serve values');

    for (const path of ['/api/health/live', '/api/v1/health/live']) {
      const res = await fetch(`${s1.baseUrl}${path}`);
      const body = await res.json();
      assert.equal(res.status, 200, `${path} should return 200`);
      assert.equal(body.status, 'ok');
      assert.deepEqual(body.services, { api: 'up' });
    }

    for (const path of ['/api/health', '/api/v1/health', '/api/health/ready', '/api/v1/health/ready']) {
      const t0 = Date.now();
      const res = await fetch(`${s1.baseUrl}${path}`);
      const elapsedMs = Date.now() - t0;
      const body = await res.json();

      assert.equal(res.status, 200, `${path} must return 200 when DB is healthy and Redis is down`);
      assert.equal(body.status, 'degraded', `${path} status must be 'degraded'`);
      assert.equal(body.services.api, 'up');
      assert.equal(body.services.database, 'up');
      assert.equal(body.services.redis, 'down');
      assert.deepEqual(body.cache, {
        backend: 'in-memory-fallback',
        inMemoryFallbackActive: true,
      });
      assert.equal(typeof body.uptime, 'number');
      assert.equal(body.version, '0.0.1');
      assert.ok(body.memoryUsage?.rss);
      assert.ok(body.timestamp);
      assert.ok(elapsedMs < 1500, `${path} must fail fast (<1500ms), took ${elapsedMs}ms`);
    }
    console.log('  ✅ Passed: returns HTTP 200 degraded with in-memory fallback active and fast failure');
  } finally {
    await s1.close();
  }

  // ------------------------------------------------------------------
  // 2. API healthy + PostgreSQL healthy + Redis available
  // ------------------------------------------------------------------
  console.log('\n[Test 2] API healthy + PostgreSQL healthy + Redis available');
  const mockRedis = await startMockRedisServer();
  const s2 = await createHttpHealthServer({ dbHealthy: true, redisPort: mockRedis.port });
  try {
    await s2.cacheService.set('redis-smoke-key', { via: 'redis' }, 60);
    const cachedViaRedis = await s2.cacheService.get<{ via: string }>('redis-smoke-key');
    assert.deepEqual(cachedViaRedis, { via: 'redis' }, 'CacheService must use Redis when available');

    for (const path of ['/api/health', '/api/v1/health', '/api/health/ready', '/api/v1/health/ready']) {
      const res = await fetch(`${s2.baseUrl}${path}`);
      const body = await res.json();

      assert.equal(res.status, 200, `${path} must return 200 when DB and Redis are up`);
      assert.equal(body.status, 'ok', `${path} status must be 'ok'`);
      assert.deepEqual(body.services, {
        api: 'up',
        database: 'up',
        redis: 'up',
      });
      assert.deepEqual(body.cache, {
        backend: 'redis',
        inMemoryFallbackActive: false,
      });
    }
    console.log('  ✅ Passed: returns HTTP 200 ok with Redis active');
  } finally {
    await s2.close();
    await mockRedis.close();
  }

  // ------------------------------------------------------------------
  // 3. PostgreSQL unavailable (Redis available & unavailable)
  // ------------------------------------------------------------------
  console.log('\n[Test 3] PostgreSQL unavailable -> HTTP 503 for health/ready, HTTP 200 for live');
  const mockRedis3 = await startMockRedisServer();
  const s3 = await createHttpHealthServer({ dbHealthy: false, redisPort: mockRedis3.port });
  try {
    const liveRes = await fetch(`${s3.baseUrl}/api/v1/health/live`);
    assert.equal(liveRes.status, 200, 'Liveness must remain 200 even when DB is down');

    for (const path of ['/api/health', '/api/v1/health', '/api/health/ready', '/api/v1/health/ready']) {
      const res = await fetch(`${s3.baseUrl}${path}`);
      const body = await res.json();
      assert.equal(res.status, 503, `${path} must return 503 when PostgreSQL is unavailable`);
      assert.equal(body.status, 'error');
      assert.equal(body.services.api, 'up');
      assert.equal(body.services.database, 'down');
      assert.equal(body.services.redis, 'up');
    }
    console.log('  ✅ Passed: PostgreSQL outage causes 503 error on health/ready while liveness stays 200');
  } finally {
    await s3.close();
    await mockRedis3.close();
  }

  // ------------------------------------------------------------------
  // 4. Stalled/blackholed Redis socket obeys ~1000ms timeout
  // ------------------------------------------------------------------
  console.log('\n[Test 4] Stalled Redis socket obeys ~1000ms timeout guard');
  const stalledRedis = await startMockRedisServer({ stall: true });
  const s4 = await createHttpHealthServer({ dbHealthy: true, redisPort: stalledRedis.port });
  try {
    const t0 = Date.now();
    const res = await fetch(`${s4.baseUrl}/api/v1/health/ready`);
    const elapsedMs = Date.now() - t0;
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.status, 'degraded');
    assert.equal(body.services.redis, 'down');
    assert.equal(body.cache.inMemoryFallbackActive, true);
    assert.ok(elapsedMs < 1800, `Stalled Redis health check must time out cleanly (~1s), took ${elapsedMs}ms`);
    console.log(`  ✅ Passed: stalled Redis timed out cleanly in ${elapsedMs}ms and returned HTTP 200 degraded`);
  } finally {
    await s4.close();
    await stalledRedis.close();
  }

  // ------------------------------------------------------------------
  // 5. Optional CacheService constructor compatibility
  // ------------------------------------------------------------------
  console.log('\n[Test 5] Backwards-compatible 2-arg HealthController construction');
  const config = createMockConfigService({ 'app.redis.port': closedPort });
  const redisOnly = new RedisService(config);
  redisOnly.onModuleInit();
  const controller2Arg = new HealthController(createMockPrisma(true), redisOnly);
  let capturedStatus = 0;
  let capturedBody: any = null;
  const mockRes = {
    status(code: number) {
      capturedStatus = code;
      return {
        json(payload: any) {
          capturedBody = payload;
          return payload;
        },
      };
    },
  } as any;
  await controller2Arg.getReady(mockRes);
  await redisOnly.onModuleDestroy();
  assert.equal(capturedStatus, 200);
  assert.equal(capturedBody.status, 'degraded');
  assert.equal(capturedBody.cache.inMemoryFallbackActive, true);
  console.log('  ✅ Passed: 2-arg HealthController works cleanly');

  console.log('\n================================================================');
  console.log('ALL HEALTH & READINESS VERIFICATION TESTS PASSED!');
  console.log('================================================================');
}

runTests().catch((err) => {
  console.error('❌ Verification failed:', err);
  process.exit(1);
});
