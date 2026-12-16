import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AuthGuard } from '../auth/auth.guard';
import { OptionalAuthGuard } from '../auth/optional-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { User, TournamentStatus, TournamentVisibility } from '@prisma/client';
import { TournamentsService } from './tournaments.service';
import { CreateTournamentDto } from './dto/create-tournament.dto';
import { UpdateTournamentDto, ConfigureStageDto, AdvanceStageDto } from './dto/update-tournament.dto';

@ApiTags('Tournaments')
@Controller('tournaments')
export class TournamentsController {
  constructor(private readonly tournamentsService: TournamentsService) {}

  @Post()
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a new tournament' })
  @ApiResponse({ status: 201, description: 'Tournament created successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Only users with Organizer profiles can create tournaments' })
  async create(@CurrentUser() user: User, @Body() dto: CreateTournamentDto) {
    return this.tournamentsService.create(user.id, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Retrieve tournaments' })
  @ApiQuery({ name: 'organizerProfileId', required: false, description: 'Filter by organizer profile ID' })
  @ApiQuery({ name: 'status', required: false, enum: TournamentStatus, description: 'Filter by tournament status' })
  @ApiQuery({ name: 'visibility', required: false, enum: TournamentVisibility, description: 'Filter by visibility status' })
  @ApiQuery({ name: 'gameTitle', required: false, description: 'Filter by game title (case-insensitive substring search)' })
  @ApiResponse({ status: 200, description: 'Tournaments list retrieved successfully' })
  async findAll(
    @Query('organizerProfileId') organizerProfileId?: string,
    @Query('status') status?: TournamentStatus,
    @Query('visibility') visibility?: TournamentVisibility,
    @Query('gameTitle') gameTitle?: string,
  ) {
    return this.tournamentsService.findAll({ organizerProfileId, status, visibility, gameTitle });
  }

  @Get(':id')
  @UseGuards(OptionalAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get a single tournament by ID' })
  @ApiResponse({ status: 200, description: 'Tournament details retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Tournament not found' })
  async findOne(@Param('id') id: string, @CurrentUser() user?: User) {
    return this.tournamentsService.findOne(id, user?.id);
  }

  @Put(':id')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update an existing tournament' })
  @ApiResponse({ status: 200, description: 'Tournament updated successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'You do not have permission to modify this tournament' })
  @ApiResponse({ status: 404, description: 'Tournament not found' })
  async update(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Body() dto: UpdateTournamentDto,
  ) {
    return this.tournamentsService.update(id, user.id, dto);
  }

  @Delete(':id')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a tournament' })
  @ApiResponse({ status: 200, description: 'Tournament deleted successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'You do not have permission to delete this tournament' })
  @ApiResponse({ status: 404, description: 'Tournament not found' })
  async delete(@Param('id') id: string, @CurrentUser() user: User) {
    return this.tournamentsService.delete(id, user.id);
  }

  @Put(':id/stages/:stageId/config')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Independently configure a tournament stage before its matches are generated' })
  @ApiResponse({ status: 200, description: 'Stage configured successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request - Invalid stage configuration or rules' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'You do not have permission to configure this stage' })
  @ApiResponse({ status: 404, description: 'Tournament or stage not found' })
  @ApiResponse({ status: 409, description: 'Stage already has generated matches or has started' })
  async configureStage(
    @Param('id') id: string,
    @Param('stageId') stageId: string,
    @CurrentUser() user: User,
    @Body() dto: ConfigureStageDto,
  ) {
    return this.tournamentsService.configureStage(id, stageId, user.id, dto);
  }

  @Post(':id/groups/generate')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Automatically generate groups and assign participants for GROUP_STAGE_PLAYOFFS' })
  @ApiQuery({ name: 'forceRegenerate', type: Boolean, required: false, description: 'Force regeneration of groups' })
  @ApiQuery({ name: 'stageId', type: String, required: false, description: 'Target stage ID (required when multiple group stages exist)' })
  @ApiResponse({ status: 201, description: 'Groups successfully generated' })
  @ApiResponse({ status: 400, description: 'Bad Request - Validation or constraint failure' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the organizer can generate groups' })
  @ApiResponse({ status: 404, description: 'Tournament or stage not found' })
  @ApiResponse({ status: 409, description: 'Conflict - Groups already exist' })
  async generateGroups(
    @Param('id') tournamentId: string,
    @CurrentUser() user: User,
    @Query('forceRegenerate') forceRegenerate?: string,
    @Query('stageId') stageId?: string,
  ) {
    const isForced = forceRegenerate === 'true' || (forceRegenerate as any) === true;
    return this.tournamentsService.generateGroups(tournamentId, user.id, isForced, stageId);
  }

  @Post(':id/stages/:stageId/groups/generate')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Automatically generate groups and assign participants for a specific stage' })
  @ApiQuery({ name: 'forceRegenerate', type: Boolean, required: false, description: 'Force regeneration of groups' })
  @ApiResponse({ status: 201, description: 'Groups successfully generated for stage' })
  async generateGroupsForStage(
    @Param('id') tournamentId: string,
    @Param('stageId') stageId: string,
    @CurrentUser() user: User,
    @Query('forceRegenerate') forceRegenerate?: string,
  ) {
    const isForced = forceRegenerate === 'true' || (forceRegenerate as any) === true;
    return this.tournamentsService.generateGroups(tournamentId, user.id, isForced, stageId);
  }

  @Get(':id/groups')
  @ApiOperation({ summary: 'Retrieve groups and assigned participants for a tournament or stage' })
  @ApiQuery({ name: 'stageId', type: String, required: false, description: 'Filter by stage ID (required when multiple group stages exist)' })
  @ApiResponse({ status: 200, description: 'Groups list retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Tournament or stage not found' })
  async getGroups(
    @Param('id') tournamentId: string,
    @Query('stageId') stageId?: string,
  ) {
    return this.tournamentsService.getGroups(tournamentId, stageId);
  }

  @Get(':id/stages/:stageId/groups')
  @ApiOperation({ summary: 'Retrieve groups and assigned participants for a specific stage' })
  @ApiResponse({ status: 200, description: 'Stage groups list retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Tournament or stage not found' })
  async getGroupsForStage(
    @Param('id') tournamentId: string,
    @Param('stageId') stageId: string,
  ) {
    return this.tournamentsService.getGroups(tournamentId, stageId);
  }

  @Post(':id/groups/fixtures/generate')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Generate Round Robin fixtures independently for every generated group' })
  @ApiQuery({ name: 'forceRegenerate', type: Boolean, required: false, description: 'Force regeneration of fixtures' })
  @ApiQuery({ name: 'stageId', type: String, required: false, description: 'Target stage ID (required when multiple group stages exist)' })
  @ApiResponse({ status: 201, description: 'Group fixtures successfully generated' })
  @ApiResponse({ status: 400, description: 'Bad Request - Validation or constraint failure' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the organizer can generate fixtures' })
  @ApiResponse({ status: 404, description: 'Tournament or stage not found' })
  @ApiResponse({ status: 409, description: 'Conflict - Fixtures already exist' })
  async generateGroupFixtures(
    @Param('id') tournamentId: string,
    @CurrentUser() user: User,
    @Query('forceRegenerate') forceRegenerate?: string,
    @Query('stageId') stageId?: string,
  ) {
    const isForced = forceRegenerate === 'true' || (forceRegenerate as any) === true;
    return this.tournamentsService.generateGroupFixtures(tournamentId, user.id, isForced, stageId);
  }

  @Post(':id/stages/:stageId/groups/fixtures/generate')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Generate Round Robin fixtures independently for a specific group stage' })
  @ApiQuery({ name: 'forceRegenerate', type: Boolean, required: false, description: 'Force regeneration of fixtures' })
  @ApiResponse({ status: 201, description: 'Stage group fixtures successfully generated' })
  async generateGroupFixturesForStage(
    @Param('id') tournamentId: string,
    @Param('stageId') stageId: string,
    @CurrentUser() user: User,
    @Query('forceRegenerate') forceRegenerate?: string,
  ) {
    const isForced = forceRegenerate === 'true' || (forceRegenerate as any) === true;
    return this.tournamentsService.generateGroupFixtures(tournamentId, user.id, isForced, stageId);
  }

  @Get(':id/groups/standings')
  @ApiOperation({ summary: 'Retrieve standings for each group' })
  @ApiQuery({ name: 'stageId', type: String, required: false, description: 'Filter by stage ID (required when multiple group stages exist)' })
  @ApiResponse({ status: 200, description: 'Group standings retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Tournament or stage not found' })
  async getGroupStandings(
    @Param('id') tournamentId: string,
    @Query('stageId') stageId?: string,
  ) {
    return this.tournamentsService.getGroupStandings(tournamentId, stageId);
  }

  @Get(':id/stages/:stageId/groups/standings')
  @ApiOperation({ summary: 'Retrieve standings for each group in a specific stage' })
  @ApiResponse({ status: 200, description: 'Stage group standings retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Tournament or stage not found' })
  async getGroupStandingsForStage(
    @Param('id') tournamentId: string,
    @Param('stageId') stageId: string,
  ) {
    return this.tournamentsService.getGroupStandings(tournamentId, stageId);
  }

  @Get(':id/groups/fixtures')
  @ApiOperation({ summary: 'Retrieve scheduled matches for each group' })
  @ApiQuery({ name: 'stageId', type: String, required: false, description: 'Filter by stage ID (required when multiple group stages exist)' })
  @ApiResponse({ status: 200, description: 'Group matches retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Tournament or stage not found' })
  async getGroupFixtures(
    @Param('id') tournamentId: string,
    @Query('stageId') stageId?: string,
  ) {
    return this.tournamentsService.getGroupFixtures(tournamentId, stageId);
  }

  @Get(':id/stages/:stageId/groups/fixtures')
  @ApiOperation({ summary: 'Retrieve scheduled matches for each group in a specific stage' })
  @ApiResponse({ status: 200, description: 'Stage group matches retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Tournament or stage not found' })
  async getGroupFixturesForStage(
    @Param('id') tournamentId: string,
    @Param('stageId') stageId: string,
  ) {
    return this.tournamentsService.getGroupFixtures(tournamentId, stageId);
  }

  @Post(':id/playoffs/generate')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Generate playoff bracket from group stage qualifiers' })
  @ApiQuery({ name: 'forceRegenerate', type: Boolean, required: false, description: 'Force regeneration of playoff bracket' })
  @ApiQuery({ name: 'stageId', type: String, required: false, description: 'Group source stageId or target playoff stageId' })
  @ApiResponse({ status: 201, description: 'Playoff bracket successfully generated' })
  @ApiResponse({ status: 400, description: 'Bad Request - Validation or constraint failure' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the organizer can generate playoffs' })
  @ApiResponse({ status: 404, description: 'Tournament or stage not found' })
  @ApiResponse({ status: 409, description: 'Conflict - Playoff bracket already exists' })
  async generatePlayoffs(
    @Param('id') tournamentId: string,
    @CurrentUser() user: User,
    @Query('forceRegenerate') forceRegenerate?: string,
    @Query('stageId') stageId?: string,
  ) {
    const isForced = forceRegenerate === 'true' || (forceRegenerate as any) === true;
    return this.tournamentsService.generatePlayoffs(tournamentId, user.id, isForced, stageId);
  }

  @Post(':id/stages/:stageId/playoffs/generate')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Generate playoff bracket for a specific stage' })
  @ApiQuery({ name: 'forceRegenerate', type: Boolean, required: false, description: 'Force regeneration of playoff bracket' })
  @ApiResponse({ status: 201, description: 'Stage playoff bracket successfully generated' })
  async generatePlayoffsForStage(
    @Param('id') tournamentId: string,
    @Param('stageId') stageId: string,
    @CurrentUser() user: User,
    @Query('forceRegenerate') forceRegenerate?: string,
  ) {
    const isForced = forceRegenerate === 'true' || (forceRegenerate as any) === true;
    return this.tournamentsService.generatePlayoffs(tournamentId, user.id, isForced, stageId);
  }

  @Post(':id/group-stage/start')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Generate groups, fixtures, and transition tournament to GROUP_STAGE' })
  @ApiQuery({ name: 'stageId', type: String, required: false, description: 'Target stage ID (required when multiple group stages exist)' })
  @ApiResponse({ status: 201, description: 'Group stage started successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request - Validation or constraint failure' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the organizer can start the group stage' })
  @ApiResponse({ status: 404, description: 'Tournament or stage not found' })
  async startGroupStage(
    @Param('id') tournamentId: string,
    @CurrentUser() user: User,
    @Query('stageId') stageId?: string,
  ) {
    return this.tournamentsService.startGroupStage(tournamentId, user.id, stageId);
  }

  @Post(':id/stages/:stageId/group-stage/start')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Generate groups, fixtures, and start a specific group stage' })
  @ApiResponse({ status: 201, description: 'Stage group stage started successfully' })
  async startGroupStageForStage(
    @Param('id') tournamentId: string,
    @Param('stageId') stageId: string,
    @CurrentUser() user: User,
  ) {
    return this.tournamentsService.startGroupStage(tournamentId, user.id, stageId);
  }

  @Post(':id/playoffs/start')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Validate group stage, generate playoff bracket, and transition tournament to PLAYOFFS' })
  @ApiQuery({ name: 'stageId', type: String, required: false, description: 'Group source stageId or target playoff stageId' })
  @ApiResponse({ status: 201, description: 'Playoffs started successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request - Validation or constraint failure' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the organizer can start the playoffs' })
  @ApiResponse({ status: 404, description: 'Tournament or stage not found' })
  async startPlayoffs(
    @Param('id') tournamentId: string,
    @CurrentUser() user: User,
    @Query('stageId') stageId?: string,
  ) {
    return this.tournamentsService.startPlayoffs(tournamentId, user.id, stageId);
  }

  @Post(':id/stages/:stageId/playoffs/start')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Validate group stage and start playoffs for a specific stage' })
  @ApiResponse({ status: 201, description: 'Stage playoffs started successfully' })
  async startPlayoffsForStage(
    @Param('id') tournamentId: string,
    @Param('stageId') stageId: string,
    @CurrentUser() user: User,
  ) {
    return this.tournamentsService.startPlayoffs(tournamentId, user.id, stageId);
  }

  @Post(':id/groups/finalize')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Finalize a group stage after all group fixtures are completed' })
  @ApiQuery({ name: 'stageId', type: String, required: false, description: 'Target group stage ID' })
  @ApiResponse({ status: 200, description: 'Group stage finalized successfully' })
  async finalizeGroupStage(
    @Param('id') tournamentId: string,
    @CurrentUser() user: User,
    @Query('stageId') stageId?: string,
  ) {
    return this.tournamentsService.finalizeGroupStage(tournamentId, user.id, stageId);
  }

  @Post(':id/stages/:stageId/groups/finalize')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Finalize a specific group stage after all group fixtures are completed' })
  @ApiResponse({ status: 200, description: 'Group stage finalized successfully' })
  async finalizeGroupStageForStage(
    @Param('id') tournamentId: string,
    @Param('stageId') stageId: string,
    @CurrentUser() user: User,
  ) {
    return this.tournamentsService.finalizeGroupStage(tournamentId, user.id, stageId);
  }

  @Post(':id/advance')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Advance qualified participants from a completed group, Swiss, or Round Robin stage into the next configured stage' })
  @ApiQuery({ name: 'sourceStageId', type: String, required: false, description: 'Source group, Swiss, or Round Robin stage ID' })
  @ApiQuery({ name: 'targetStageId', type: String, required: false, description: 'Target next stage ID' })
  @ApiResponse({ status: 201, description: 'Qualified participants persisted to target stage' })
  async advanceStage(
    @Param('id') tournamentId: string,
    @CurrentUser() user: User,
    @Body() dto?: AdvanceStageDto,
    @Query('sourceStageId') sourceStageId?: string,
    @Query('targetStageId') targetStageId?: string,
  ) {
    return this.tournamentsService.advanceStage(tournamentId, user.id, {
      sourceStageId: dto?.sourceStageId ?? sourceStageId,
      targetStageId: dto?.targetStageId ?? targetStageId,
    });
  }

  @Post(':id/stages/:stageId/advance')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Advance qualified participants from a specific completed group, Swiss, or Round Robin stage into the next stage' })
  @ApiQuery({ name: 'targetStageId', type: String, required: false, description: 'Target next stage ID' })
  @ApiResponse({ status: 201, description: 'Qualified participants persisted to target stage' })
  async advanceFromSpecificStage(
    @Param('id') tournamentId: string,
    @Param('stageId') stageId: string,
    @CurrentUser() user: User,
    @Body() dto?: AdvanceStageDto,
    @Query('targetStageId') targetStageId?: string,
  ) {
    return this.tournamentsService.advanceStage(tournamentId, user.id, {
      sourceStageId: dto?.sourceStageId ?? stageId,
      targetStageId: dto?.targetStageId ?? targetStageId,
    });
  }
}
