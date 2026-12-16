import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';
import { OptionalAuthGuard } from '../auth/optional-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { User } from '@prisma/client';
import { StatisticsService } from './statistics.service';

@ApiTags('Statistics')
@Controller('statistics')
export class StatisticsController {
  constructor(private readonly statisticsService: StatisticsService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Retrieve high-level system analytics overview' })
  @ApiResponse({ status: 200, description: 'System overview retrieved successfully' })
  async getOverview() {
    return this.statisticsService.getOverview();
  }

  @Get(['officials', 'officials/:officialId'])
  @ApiOperation({ summary: 'Retrieve officials statistics' })
  @ApiResponse({ status: 200, description: 'Officials statistics retrieved successfully' })
  async getOfficialStats(@Param('officialId') officialId?: string) {
    return this.statisticsService.getOfficialStats(officialId);
  }

  @Get(['tournament/:id', 'tournaments/:id'])
  @UseGuards(OptionalAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Retrieve centralized statistics for a tournament' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiResponse({ status: 200, description: 'Tournament statistics retrieved successfully' })
  @ApiResponse({ status: 403, description: 'Forbidden - Private tournament without authorization' })
  @ApiResponse({ status: 404, description: 'Tournament not found' })
  async getTournamentStats(
    @Param('id') id: string,
    @CurrentUser() user?: User,
  ) {
    return this.statisticsService.getTournamentStats(id, user);
  }

  @Get(['tournament/:id/leaderboard', 'tournaments/:id/leaderboard'])
  @UseGuards(OptionalAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Retrieve the standings leaderboard for a tournament' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiQuery({ name: 'stageId', required: false, description: 'Optionally scope leaderboard to a specific stage' })
  @ApiResponse({ status: 200, description: 'Tournament leaderboard retrieved successfully' })
  @ApiResponse({ status: 403, description: 'Forbidden - Private tournament without authorization' })
  @ApiResponse({ status: 404, description: 'Tournament not found' })
  async getTournamentLeaderboard(
    @Param('id') id: string,
    @Query('stageId') stageId?: string,
    @CurrentUser() user?: User,
  ) {
    return this.statisticsService.getTournamentLeaderboard(id, user, stageId);
  }

  @Get(['tournament/:id/top-performers', 'tournaments/:id/top-performers'])
  @UseGuards(OptionalAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Retrieve category-based top performers for a tournament' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiResponse({ status: 200, description: 'Tournament top performers retrieved successfully' })
  @ApiResponse({ status: 403, description: 'Forbidden - Private tournament without authorization' })
  @ApiResponse({ status: 404, description: 'Tournament not found' })
  async getTournamentTopPerformers(
    @Param('id') id: string,
    @CurrentUser() user?: User,
  ) {
    return this.statisticsService.getTournamentTopPerformers(id, user);
  }

  @Get('top-performers')
  @UseGuards(OptionalAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Retrieve global top performers across public tournaments' })
  @ApiResponse({ status: 200, description: 'Global top performers retrieved successfully' })
  async getGlobalTopPerformers(@CurrentUser() user?: User) {
    return this.statisticsService.getGlobalTopPerformers(user);
  }

  @Get(['player/:playerProfileId', 'players/:playerProfileId'])
  @UseGuards(OptionalAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Retrieve detailed statistics for a specific player profile' })
  @ApiParam({ name: 'playerProfileId', description: 'The player profile UUID' })
  @ApiQuery({ name: 'tournamentId', required: false, description: 'Optionally filter statistics by tournament' })
  @ApiResponse({ status: 200, description: 'Player statistics retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Player profile not found' })
  async getPlayerStats(
    @Param('playerProfileId') playerProfileId: string,
    @Query('tournamentId') tournamentId?: string,
    @CurrentUser() user?: User,
  ) {
    return this.statisticsService.getPlayerStats(playerProfileId, tournamentId, user);
  }

  @Get(['team/:teamId', 'teams/:teamId'])
  @UseGuards(OptionalAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Retrieve detailed statistics for a specific team' })
  @ApiParam({ name: 'teamId', description: 'The team UUID' })
  @ApiQuery({ name: 'tournamentId', required: false, description: 'Optionally filter statistics by tournament' })
  @ApiResponse({ status: 200, description: 'Team statistics retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Team not found' })
  async getTeamStats(
    @Param('teamId') teamId: string,
    @Query('tournamentId') tournamentId?: string,
    @CurrentUser() user?: User,
  ) {
    return this.statisticsService.getTeamStats(teamId, tournamentId, user);
  }
}
