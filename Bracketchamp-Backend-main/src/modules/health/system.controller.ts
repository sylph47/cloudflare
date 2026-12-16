import { Controller, Get, VERSION_NEUTRAL } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

@ApiTags('System')
@Controller({
  path: 'system',
  version: [VERSION_NEUTRAL, '1'],
})
export class SystemController {
  @Get('info')
  @ApiOperation({ summary: 'Get system information' })
  @ApiResponse({
    status: 200,
    description: 'System information details',
    schema: {
      type: 'object',
      properties: {
        appName: { type: 'string', example: 'BracTrac Backend' },
        version: { type: 'string', example: '0.0.1' },
        uptime: { type: 'number', example: 120.5 },
        nodeVersion: { type: 'string', example: 'v18.16.0' },
        platform: { type: 'string', example: 'linux' },
        arch: { type: 'string', example: 'x64' },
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
  async getSystemInfo() {
    const memory = process.memoryUsage();
    const toMB = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(2)} MB`;

    return {
      appName: 'BracTrac Backend',
      version: '0.0.1',
      uptime: process.uptime(),
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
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
