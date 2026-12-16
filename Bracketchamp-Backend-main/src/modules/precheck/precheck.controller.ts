import {
  Controller,
  Get,
  Req,
  Res,
  NotFoundException,
  UnauthorizedException,
  VERSION_NEUTRAL,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiHeader, ApiQuery } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { PrecheckService, PrecheckResult } from './precheck.service';

@ApiTags('Database Precheck (Temporary / Protected)')
@Controller({
  path: 'precheck',
  version: [VERSION_NEUTRAL, '1'],
})
export class PrecheckController {
  constructor(private readonly precheckService: PrecheckService) {}

  @Get('db-migration')
  @ApiOperation({
    summary: 'Temporary read-only database precheck endpoint for migration readiness',
  })
  @ApiQuery({
    name: 'secret',
    required: false,
    description: 'Secret token configured in DB_MIGRATION_PRECHECK_SECRET (for browser address bar access)',
  })
  @ApiHeader({
    name: 'x-precheck-secret',
    required: false,
    description: 'Secret token configured in DB_MIGRATION_PRECHECK_SECRET',
  })
  @ApiResponse({
    status: 200,
    description: 'Read-only aggregate database stats',
    schema: {
      type: 'object',
      properties: {
        totalUsers: { type: 'number', example: 12 },
        nullEmails: { type: 'number', example: 0 },
        emptyOrWhitespaceEmails: { type: 'number', example: 0 },
        distinctDuplicateEmailsCount: { type: 'number', example: 0 },
        usersAffectedByDuplicatesCount: { type: 'number', example: 0 },
        safeToMigrate: { type: 'boolean', example: true },
      },
    },
  })
  @ApiResponse({ status: 401, description: 'Unauthorized - invalid or missing secret token' })
  @ApiResponse({ status: 404, description: 'Not Found - precheck is disabled on this environment' })
  async getDatabasePrecheck(
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<Response<PrecheckResult>> {
    // 1. Feature Flag Validation
    const isEnabled = (process.env.DB_MIGRATION_PRECHECK_ENABLED || '').trim().toLowerCase() === 'true';
    if (!isEnabled) {
      throw new NotFoundException('Cannot GET /api/v1/precheck/db-migration');
    }

    // 2. Secret Token Validation
    const configuredSecret = (process.env.DB_MIGRATION_PRECHECK_SECRET || '').trim();
    if (!configuredSecret) {
      throw new UnauthorizedException('Precheck secret is not configured on the server.');
    }

    // Extract token from query parameter or headers (for easy browser invocation)
    const querySecret = (req.query.secret as string) || (req.query.token as string);
    const headerSecret =
      (req.headers['x-precheck-secret'] as string) ||
      (req.headers['x-migration-precheck-secret'] as string);
    
    let bearerSecret: string | undefined;
    const authHeader = req.headers['authorization'];
    if (authHeader && authHeader.startsWith('Bearer ')) {
      bearerSecret = authHeader.substring(7).trim();
    }

    const providedToken = querySecret || headerSecret || bearerSecret;

    if (!providedToken || providedToken !== configuredSecret) {
      throw new UnauthorizedException('Unauthorized: Missing or invalid precheck secret.');
    }

    // 3. Execute Read-Only Aggregation Queries
    const stats = await this.precheckService.performDatabasePrecheck();

    // Prevent browser caching
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    return res.status(200).json(stats);
  }
}
