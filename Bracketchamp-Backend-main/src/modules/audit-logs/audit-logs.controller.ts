import {
  Controller,
  Get,
  Query,
  UseGuards,
  ForbiddenException,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { User } from '@prisma/client';
import { AuditLogsService } from './audit-logs.service';
import { GetAuditLogsQueryDto } from './dto/get-audit-logs-query.dto';

@ApiTags('Audit Logs')
@Controller('audit-logs')
@UseGuards(AuthGuard)
@ApiBearerAuth()
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List and filter system audit logs (Organizers & Admins only)' })
  @ApiResponse({ status: 200, description: 'Audit logs retrieved successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only organizers or administrators can access' })
  async getAuditLogs(
    @Query() query: GetAuditLogsQueryDto,
    @CurrentUser() user: User,
  ) {
    if (user.role !== 'ADMIN' && user.role !== 'ORGANIZER') {
      throw new ForbiddenException('Only organizers or administrators can access audit logs.');
    }
    return this.auditLogsService.findAll(query);
  }
}
