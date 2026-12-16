import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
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
  ApiQuery,
  ApiParam,
} from '@nestjs/swagger';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { User, TeamStatus } from '@prisma/client';
import { TeamsService } from './teams.service';
import { CreateTeamDto } from './dto/create-team.dto';
import { UpdateTeamDto } from './dto/update-team.dto';
import { InviteMemberDto } from './dto/invite-member.dto';
import { RemoveMemberDto, PromoteMemberDto, TransferCaptainDto } from './dto/team-actions.dto';

@ApiTags('Teams')
@Controller('teams')
export class TeamsController {
  constructor(private readonly teamsService: TeamsService) {}

  @Post()
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new team' })
  @ApiResponse({ status: 201, description: 'Team successfully created' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - User must have a Player profile' })
  @ApiResponse({ status: 409, description: 'Conflict - Duplicate name or tag' })
  async create(@CurrentUser() user: User, @Body() dto: CreateTeamDto) {
    return this.teamsService.create(user.id, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Retrieve all teams with optional filters' })
  @ApiQuery({ name: 'name', required: false, description: 'Filter by team name (case-insensitive substring search)' })
  @ApiQuery({ name: 'tag', required: false, description: 'Filter by team tag (case-insensitive substring search)' })
  @ApiQuery({ name: 'status', required: false, enum: TeamStatus, description: 'Filter by team status' })
  @ApiResponse({ status: 200, description: 'Teams list retrieved successfully' })
  async findAll(
    @Query('name') name?: string,
    @Query('tag') tag?: string,
    @Query('status') status?: TeamStatus,
  ) {
    return this.teamsService.findAll({ name, tag, status });
  }

  @Get('me')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Retrieve teams the current user belongs to' })
  @ApiResponse({ status: 200, description: 'User teams retrieved successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getMyTeams(@CurrentUser() user: User) {
    return this.teamsService.getMyTeams(user.id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a single team by ID, including its members' })
  @ApiParam({ name: 'id', description: 'The team UUID' })
  @ApiResponse({ status: 200, description: 'Team details retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Team not found' })
  async findOne(@Param('id') id: string) {
    return this.teamsService.findOne(id);
  }

  @Put(':id')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update an existing team' })
  @ApiParam({ name: 'id', description: 'The team UUID' })
  @ApiResponse({ status: 200, description: 'Team updated successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the captain can modify' })
  @ApiResponse({ status: 404, description: 'Team not found' })
  @ApiResponse({ status: 409, description: 'Conflict - Name or tag already taken' })
  async update(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Body() dto: UpdateTeamDto,
  ) {
    return this.teamsService.update(id, user.id, dto);
  }

  @Delete(':id')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a team' })
  @ApiParam({ name: 'id', description: 'The team UUID' })
  @ApiResponse({ status: 200, description: 'Team deleted successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the captain can delete' })
  @ApiResponse({ status: 404, description: 'Team not found' })
  async delete(@Param('id') id: string, @CurrentUser() user: User) {
    return this.teamsService.delete(id, user.id);
  }

  @Post(':id/invite')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Invite a player to the team' })
  @ApiParam({ name: 'id', description: 'The team UUID' })
  @ApiResponse({ status: 200, description: 'Player invited successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the captain can invite' })
  @ApiResponse({ status: 404, description: 'Team or target player not found' })
  @ApiResponse({ status: 409, description: 'Conflict - Already invited or member' })
  async inviteMember(
    @Param('id') teamId: string,
    @CurrentUser() user: User,
    @Body() dto: InviteMemberDto,
  ) {
    return this.teamsService.inviteMember(teamId, user.id, dto);
  }

  @Post(':id/accept')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Accept a team invitation' })
  @ApiParam({ name: 'id', description: 'The team UUID' })
  @ApiResponse({ status: 200, description: 'Invitation accepted successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request - No pending invitation' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async acceptInvitation(@Param('id') teamId: string, @CurrentUser() user: User) {
    return this.teamsService.acceptInvitation(teamId, user.id);
  }

  @Post(':id/decline')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Decline a team invitation' })
  @ApiParam({ name: 'id', description: 'The team UUID' })
  @ApiResponse({ status: 200, description: 'Invitation declined successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request - No pending invitation' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async declineInvitation(@Param('id') teamId: string, @CurrentUser() user: User) {
    return this.teamsService.declineInvitation(teamId, user.id);
  }

  @Post(':id/remove-member')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove a member from the team' })
  @ApiParam({ name: 'id', description: 'The team UUID' })
  @ApiResponse({ status: 200, description: 'Member removed successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the captain can remove' })
  @ApiResponse({ status: 404, description: 'Member not found' })
  async removeMember(
    @Param('id') teamId: string,
    @CurrentUser() user: User,
    @Body() dto: RemoveMemberDto,
  ) {
    return this.teamsService.removeMember(teamId, user.id, dto);
  }

  @Post(':id/leave')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Leave a team (Non-captain members only)' })
  @ApiParam({ name: 'id', description: 'The team UUID' })
  @ApiResponse({ status: 200, description: 'Successfully left the team' })
  @ApiResponse({ status: 400, description: 'Bad Request - Captain cannot leave or roster locked' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Membership not found' })
  async leaveTeam(@Param('id') teamId: string, @CurrentUser() user: User) {
    return this.teamsService.leaveTeam(teamId, user.id);
  }

  @Post(':id/promote')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Promote/Demote a member role' })
  @ApiParam({ name: 'id', description: 'The team UUID' })
  @ApiResponse({ status: 200, description: 'Member role updated successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the captain can promote' })
  @ApiResponse({ status: 404, description: 'Member not found' })
  async promoteMember(
    @Param('id') teamId: string,
    @CurrentUser() user: User,
    @Body() dto: PromoteMemberDto,
  ) {
    return this.teamsService.promoteMember(teamId, user.id, dto);
  }

  @Post(':id/transfer-captain')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Transfer team captaincy/ownership' })
  @ApiParam({ name: 'id', description: 'The team UUID' })
  @ApiResponse({ status: 200, description: 'Captain status transferred successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the captain can transfer' })
  @ApiResponse({ status: 404, description: 'Target member not found' })
  async transferCaptain(
    @Param('id') teamId: string,
    @CurrentUser() user: User,
    @Body() dto: TransferCaptainDto,
  ) {
    return this.teamsService.transferCaptain(teamId, user.id, dto);
  }
}
