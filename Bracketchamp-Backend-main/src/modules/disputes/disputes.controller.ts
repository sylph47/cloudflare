import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { User } from '@prisma/client';
import { DisputesService } from './disputes.service';
import { CreateDisputeDto } from './dto/create-dispute.dto';
import { ResolveDisputeDto } from './dto/resolve-dispute.dto';
import { RejectDisputeDto } from './dto/reject-dispute.dto';

@ApiTags('Disputes')
@Controller()
@UseGuards(AuthGuard)
@ApiBearerAuth()
export class DisputesController {
  constructor(private readonly disputesService: DisputesService) {}

  @Post('matches/:matchId/disputes')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Submit a new dispute for a completed match' })
  @ApiParam({ name: 'matchId', description: 'The match UUID' })
  @ApiResponse({ status: 201, description: 'Dispute submitted successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request - Validation or state constraint failed' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only match participants can dispute' })
  @ApiResponse({ status: 404, description: 'Match not found' })
  async submitDispute(
    @Param('matchId') matchId: string,
    @CurrentUser() user: User,
    @Body() dto: CreateDisputeDto,
  ) {
    return this.disputesService.submitDispute(matchId, user, dto);
  }

  @Get('disputes')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List and filter match disputes' })
  @ApiQuery({ name: 'matchId', required: false, description: 'Filter disputes by match UUID' })
  @ApiQuery({ name: 'tournamentId', required: false, description: 'Filter disputes by tournament UUID' })
  @ApiResponse({ status: 200, description: 'Disputes retrieved successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getDisputes(
    @Query('matchId') matchId?: string,
    @Query('tournamentId') tournamentId?: string,
  ) {
    return this.disputesService.getDisputes(matchId, tournamentId);
  }

  @Get('disputes/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Retrieve details of a single match dispute' })
  @ApiParam({ name: 'id', description: 'The dispute UUID' })
  @ApiResponse({ status: 200, description: 'Dispute details retrieved' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Dispute not found' })
  async getDisputeById(@Param('id') id: string) {
    return this.disputesService.getDisputeById(id);
  }

  @Post('disputes/:id/under-review')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Transition match dispute status to UNDER_REVIEW' })
  @ApiParam({ name: 'id', description: 'The dispute UUID' })
  @ApiResponse({ status: 200, description: 'Dispute status transitioned to UNDER_REVIEW' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only organizers/admins' })
  @ApiResponse({ status: 404, description: 'Dispute not found' })
  async putUnderReview(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ) {
    return this.disputesService.putUnderReview(id, user);
  }

  @Patch('disputes/:id/under-review')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Transition match dispute status to UNDER_REVIEW (PATCH version)' })
  @ApiParam({ name: 'id', description: 'The dispute UUID' })
  @ApiResponse({ status: 200, description: 'Dispute status transitioned to UNDER_REVIEW' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only organizers/admins' })
  @ApiResponse({ status: 404, description: 'Dispute not found' })
  async putUnderReviewPatch(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ) {
    return this.disputesService.putUnderReview(id, user);
  }

  @Post('disputes/:id/resolve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resolve an active match dispute' })
  @ApiParam({ name: 'id', description: 'The dispute UUID' })
  @ApiResponse({ status: 200, description: 'Dispute resolved successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only organizers/admins' })
  @ApiResponse({ status: 404, description: 'Dispute not found' })
  async resolveDispute(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Body() dto: ResolveDisputeDto,
  ) {
    return this.disputesService.resolveDispute(id, user, dto);
  }

  @Patch('disputes/:id/resolve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resolve an active match dispute (PATCH version)' })
  @ApiParam({ name: 'id', description: 'The dispute UUID' })
  @ApiResponse({ status: 200, description: 'Dispute resolved successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only organizers/admins' })
  @ApiResponse({ status: 404, description: 'Dispute not found' })
  async resolveDisputePatch(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Body() dto: ResolveDisputeDto,
  ) {
    return this.disputesService.resolveDispute(id, user, dto);
  }

  @Post('disputes/:id/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject an active match dispute' })
  @ApiParam({ name: 'id', description: 'The dispute UUID' })
  @ApiResponse({ status: 200, description: 'Dispute rejected successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only organizers/admins' })
  @ApiResponse({ status: 404, description: 'Dispute not found' })
  async rejectDispute(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Body() dto: RejectDisputeDto,
  ) {
    return this.disputesService.rejectDispute(id, user, dto);
  }

  @Patch('disputes/:id/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject an active match dispute (PATCH version)' })
  @ApiParam({ name: 'id', description: 'The dispute UUID' })
  @ApiResponse({ status: 200, description: 'Dispute rejected successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only organizers/admins' })
  @ApiResponse({ status: 404, description: 'Dispute not found' })
  async rejectDisputePatch(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Body() dto: RejectDisputeDto,
  ) {
    return this.disputesService.rejectDispute(id, user, dto);
  }
}
