import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  Req,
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
import { OptionalAuthGuard } from '../auth/optional-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { User } from '@prisma/client';
import { OfficialsService } from './officials.service';
import { AddTournamentOfficialDto } from './dto/add-tournament-official.dto';
import { AssignMatchOfficialDto } from './dto/assign-match-official.dto';
import { InviteOfficialDto } from './dto/invite-official.dto';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';

@ApiTags('Officials')
@Controller()
export class OfficialsController {
  constructor(private readonly officialsService: OfficialsService) {}

  @Get('tournaments/:id/officials')
  @UseGuards(OptionalAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Retrieve match officials assigned to a tournament' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiResponse({ status: 200, description: 'Tournament officials retrieved successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized for private tournaments' })
  @ApiResponse({ status: 403, description: 'Forbidden - Private tournament access denied' })
  @ApiResponse({ status: 404, description: 'Tournament not found' })
  async getTournamentOfficials(
    @Param('id') tournamentId: string,
    @CurrentUser() user?: User,
  ) {
    return this.officialsService.getTournamentOfficials(tournamentId, user);
  }

  @Post('tournaments/:id/officials')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Add an official to a tournament workforce roster' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiResponse({ status: 201, description: 'Official added to tournament successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the organizer or admin can add officials' })
  @ApiResponse({ status: 404, description: 'Tournament or User not found' })
  @ApiResponse({ status: 409, description: 'Conflict - Official already assigned to this tournament' })
  async addTournamentOfficial(
    @Param('id') tournamentId: string,
    @CurrentUser() user: User,
    @Body() dto: AddTournamentOfficialDto,
  ) {
    return this.officialsService.addTournamentOfficial(tournamentId, user, dto);
  }

  @Delete('tournaments/:id/officials/:officialId')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove an official from a tournament workforce roster' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiParam({ name: 'officialId', description: 'The tournament official UUID or official User UUID' })
  @ApiResponse({ status: 200, description: 'Official removed successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the organizer can remove officials' })
  @ApiResponse({ status: 404, description: 'Tournament or Official not found' })
  async removeTournamentOfficial(
    @Param('id') tournamentId: string,
    @Param('officialId') officialId: string,
    @CurrentUser() user: User,
  ) {
    return this.officialsService.removeTournamentOfficial(tournamentId, officialId, user);
  }

  @Post('matches/:id/officials')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Assign an official to a specific match' })
  @ApiParam({ name: 'id', description: 'The match UUID' })
  @ApiResponse({ status: 200, description: 'Official assigned to match successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the tournament organizer can assign officials' })
  @ApiResponse({ status: 404, description: 'Match or Official not found' })
  async assignMatchOfficial(
    @Param('id') matchId: string,
    @CurrentUser() user: User,
    @Body() dto: AssignMatchOfficialDto,
  ) {
    return this.officialsService.assignMatchOfficial(matchId, user, dto);
  }

  @Delete('matches/:id/officials')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Unassign an official from a specific match' })
  @ApiParam({ name: 'id', description: 'The match UUID' })
  @ApiQuery({ name: 'officialId', required: false, description: 'Optional official UUID to unassign' })
  @ApiResponse({ status: 200, description: 'Official unassigned successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the organizer can unassign officials' })
  @ApiResponse({ status: 404, description: 'Match not found' })
  async unassignMatchOfficial(
    @Param('id') matchId: string,
    @CurrentUser() user: User,
    @Query('officialId') officialId?: string,
  ) {
    return this.officialsService.unassignMatchOfficial(matchId, user, officialId);
  }

  @Get('officials')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List available registered officials on the platform' })
  @ApiQuery({ name: 'search', required: false, description: 'Filter officials by name, username, or email' })
  @ApiResponse({ status: 200, description: 'List of officials retrieved' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async listAvailableOfficials(@Query('search') search?: string) {
    return this.officialsService.listAvailableOfficials(search);
  }

  @Get('tournaments/:id/officials/invitations')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Retrieve referee invitations for a tournament (Organizer / Admin only)' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiResponse({ status: 200, description: 'Invitations retrieved successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only organizer can view invitations' })
  async getTournamentInvitations(
    @Param('id') tournamentId: string,
    @CurrentUser() user: User,
  ) {
    return this.officialsService.getTournamentInvitations(tournamentId, user);
  }

  @Post('tournaments/:id/officials/invitations')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Invite a referee to a tournament' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiResponse({ status: 201, description: 'Invitation created successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request - Missing email/phone or invalid data' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only organizer can invite officials' })
  @ApiResponse({ status: 409, description: 'Conflict - Duplicate invitation or already assigned to roster' })
  async createOfficialInvitation(
    @Param('id') tournamentId: string,
    @CurrentUser() user: User,
    @Body() dto: InviteOfficialDto,
    @Req() req?: any,
  ) {
    const host = req?.headers?.['x-forwarded-host'] || req?.headers?.host;
    return this.officialsService.createOfficialInvitation(tournamentId, user, dto, host);
  }

  @Post('tournaments/:id/officials/invitations/:invitationId/resend')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resend / renew a referee invitation' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiParam({ name: 'invitationId', description: 'The invitation UUID' })
  @ApiResponse({ status: 200, description: 'Invitation resent and expiry renewed' })
  @ApiResponse({ status: 400, description: 'Bad Request - Invitation revoked or invalid' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Invitation or Tournament not found' })
  @ApiResponse({ status: 409, description: 'Conflict - Invitation already accepted' })
  async resendOfficialInvitation(
    @Param('id') tournamentId: string,
    @Param('invitationId') invitationId: string,
    @CurrentUser() user: User,
    @Req() req?: any,
  ) {
    const host = req?.headers?.['x-forwarded-host'] || req?.headers?.host;
    return this.officialsService.resendOfficialInvitation(tournamentId, invitationId, user, host);
  }

  @Delete('tournaments/:id/officials/invitations/:invitationId')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke a referee invitation' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiParam({ name: 'invitationId', description: 'The invitation UUID' })
  @ApiResponse({ status: 200, description: 'Invitation revoked successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request - Invitation already accepted' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Invitation not found' })
  async revokeOfficialInvitation(
    @Param('id') tournamentId: string,
    @Param('invitationId') invitationId: string,
    @CurrentUser() user: User,
  ) {
    return this.officialsService.revokeOfficialInvitation(tournamentId, invitationId, user);
  }

  @Get('officials/invitations/validate')
  @UseGuards(OptionalAuthGuard)
  @ApiOperation({ summary: 'Validate an invitation token or code for deep-linking and onboarding display' })
  @ApiQuery({ name: 'token', required: false, description: 'Invitation token hash/raw string' })
  @ApiQuery({ name: 'code', required: false, description: 'Alphanumeric invite code (REF-XXXX)' })
  @ApiResponse({ status: 200, description: 'Invitation validated' })
  @ApiResponse({ status: 404, description: 'Invitation not found' })
  async validateInvitationTokenOrCode(
    @Query('token') token?: string,
    @Query('code') code?: string,
  ) {
    return this.officialsService.validateInvitationTokenOrCode(token || code || '');
  }

  @Post('officials/invitations/accept')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Accept a referee invitation (Authenticated referee - Web / Android)' })
  @ApiResponse({ status: 200, description: 'Invitation accepted and official added to tournament roster' })
  @ApiResponse({ status: 400, description: 'Bad Request - Expired, revoked, or invalid token/code' })
  @ApiResponse({ status: 401, description: 'Unauthorized - Must log in or register first' })
  @ApiResponse({ status: 403, description: 'Forbidden - Email mismatch or unverified account' })
  @ApiResponse({ status: 404, description: 'Invitation not found' })
  @ApiResponse({ status: 409, description: 'Conflict - Already accepted' })
  async acceptOfficialInvitation(
    @CurrentUser() user: User,
    @Body() dto: AcceptInvitationDto,
  ) {
    return this.officialsService.acceptOfficialInvitation(user, dto);
  }

  @Get('officials/me/invitations')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Retrieve authenticated referee's received invitations (Web / Android)" })
  @ApiResponse({ status: 200, description: 'List of received invitations' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getMyOfficialInvitations(@CurrentUser() user: User) {
    return this.officialsService.getMyOfficialInvitations(user);
  }

  @Get('officials/me/tournaments')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Retrieve authenticated referee's assigned tournaments (Web / Android)" })
  @ApiResponse({ status: 200, description: 'List of assigned tournaments' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getMyOfficialTournaments(@CurrentUser() user: User) {
    return this.officialsService.getMyOfficialTournaments(user);
  }

  @Get('officials/me/matches')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Retrieve authenticated referee's assigned matches (Web / Android)" })
  @ApiQuery({ name: 'tournamentId', required: false, description: 'Filter by tournament UUID' })
  @ApiResponse({ status: 200, description: 'List of assigned matches' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getMyOfficialAssignedMatches(
    @CurrentUser() user: User,
    @Query('tournamentId') tournamentId?: string,
  ) {
    return this.officialsService.getMyOfficialAssignedMatches(user, tournamentId);
  }
}
