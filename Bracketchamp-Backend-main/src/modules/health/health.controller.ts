import {
  Controller,
  Get,
  Logger,
  Inject,
  Optional,
  Res,
  HttpStatus,
  VERSION_NEUTRAL,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../database/redis.service';
import { CacheService } from '../cache/cache.service';

@ApiTags('Health')
@Controller({
  path: 'health',
  version: [VERSION_NEUTRAL, '1'],
})
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(
    @Inject(PrismaService)
    private readonly prismaService: PrismaService,
    @Inject(RedisService)
    private readonly redisService: RedisService,
    @Optional()
    @Inject(CacheService)
    private readonly cacheService?: CacheService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Get application health status' })
  @ApiResponse({
    status: 200,
    description: 'Application and database are healthy (status is ok or degraded when Redis is unavailable)',
    schema: {
      type: 'object',
      properties: {
        status: { type: 'string', example: 'ok', enum: ['ok', 'degraded', 'error'] },
        services: {
          type: 'object',
          properties: {
            api: { type: 'string', example: 'up' },
            database: { type: 'string', example: 'up' },
            redis: { type: 'string', example: 'up' },
          },
        },
        cache: {
          type: 'object',
          properties: {
            backend: {
              type: 'string',
              example: 'redis',
              enum: ['redis', 'in-memory-fallback', 'disabled'],
            },
            inMemoryFallbackActive: { type: 'boolean', example: false },
          },
        },
        uptime: { type: 'number', example: 120.5 },
        version: { type: 'string', example: '0.0.1' },
        memoryUsage: {
          type: 'object',
          properties: {
            rss: { type: 'string', example: '85.20 MB' },
            heapTotal: { type: 'string', example: '42.10 MB' },
            heapUsed: { type: 'string', example: '25.50 MB' },
            external: { type: 'string', example: '1.20 MB' },
          },
        },
        timestamp: { type: 'string', example: '2026-07-15T07:51:14Z' },
      },
    },
  })
  @ApiResponse({
    status: 503,
    description: 'Service unavailable when mandatory PostgreSQL dependency is down',
  })
  async getHealth(@Res() res: Response) {
    const details = await this.getHealthDetails();
    const statusCode =
      details.services.database === 'up' ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE;
    return res.status(statusCode).json(details);
  }

  @Get('live')
  @ApiOperation({ summary: 'Get application liveness status' })
  @ApiResponse({
    status: 200,
    description: 'Liveness check',
  })
  getLive(@Res() res: Response) {
    // Liveness checks if the process is running and responsive.
    // It is fast and does not require checking external dependencies.
    const memory = process.memoryUsage();
    const toMB = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(2)} MB`;

    return res.status(HttpStatus.OK).json({
      status: 'ok',
      services: {
        api: 'up',
      },
      uptime: process.uptime(),
      version: '0.0.1',
      memoryUsage: {
        rss: toMB(memory.rss),
        heapTotal: toMB(memory.heapTotal),
        heapUsed: toMB(memory.heapUsed),
        external: toMB(memory.external),
      },
      timestamp: new Date().toISOString(),
    });
  }

  @Get('ready')
  @ApiOperation({ summary: 'Get application readiness status' })
  @ApiResponse({
    status: 200,
    description: 'Application and mandatory PostgreSQL database are ready',
  })
  @ApiResponse({
    status: 503,
    description: 'Application is not ready because PostgreSQL is unavailable',
  })
  async getReady(@Res() res: Response) {
    const details = await this.getHealthDetails();
    const statusCode =
      details.services.database === 'up' ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE;
    return res.status(statusCode).json(details);
  }

  private async getHealthDetails() {
    let dbStatus: 'up' | 'down' = 'up';
    let redisStatus: 'up' | 'down' = 'up';

    try {
      await this.prismaService.$queryRaw`SELECT 1`;
    } catch (error: any) {
      this.logger.error(`Database health check failed: ${error.message}`);
      dbStatus = 'down';
    }

    try {
      const pingRes = await this.redisService.ping();
      if (pingRes !== 'PONG') {
        redisStatus = 'down';
      }
    } catch (error: any) {
      this.logger.warn(
        `Redis health check failed (using in-memory cache fallback if caching is enabled): ${error.message}`,
      );
      redisStatus = 'down';
    }

    const cacheState = this.cacheService?.getStatus();
    const cachingEnabled = cacheState ? cacheState.enabled : true;
    const inMemoryFallbackActive =
      cachingEnabled && ((cacheState?.inMemoryFallbackActive ?? false) || redisStatus !== 'up');
    const cacheBackend: 'redis' | 'in-memory-fallback' | 'disabled' = !cachingEnabled
      ? 'disabled'
      : inMemoryFallbackActive
        ? 'in-memory-fallback'
        : 'redis';

    const memory = process.memoryUsage();
    const toMB = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(2)} MB`;

    let overallStatus: 'ok' | 'degraded' | 'error';
    if (dbStatus !== 'up') {
      overallStatus = 'error';
    } else if (redisStatus !== 'up') {
      overallStatus = 'degraded';
    } else {
      overallStatus = 'ok';
    }

    return {
      status: overallStatus,
      services: {
        api: 'up',
        database: dbStatus,
        redis: redisStatus,
      },
      cache: {
        backend: cacheBackend,
        inMemoryFallbackActive,
      },
      uptime: process.uptime(),
      version: '0.0.1',
      memoryUsage: {
        rss: toMB(memory.rss),
        heapTotal: toMB(memory.heapTotal),
        heapUsed: toMB(memory.heapUsed),
        external: toMB(memory.external),
      },
      timestamp: new Date().toISOString(),
    };
  }
}
