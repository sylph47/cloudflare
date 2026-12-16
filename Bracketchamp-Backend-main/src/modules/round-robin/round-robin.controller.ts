import {
  Controller,
  Get,
  Post,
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
import { RoundRobinRoundService } from './round-robin-round.service';
import { RoundRobinStandingsService } from './round-robin-standings.service';

@ApiTags('Round Robin Tournaments')
@Controller('tournaments/:id')
export class RoundRobinController {
  constructor(
    private readonly roundRobinRoundService: RoundRobinRoundService,
    private readonly roundRobinStandingsService: RoundRobinStandingsService,
  ) {}

  @Post('round-robin/initialize')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Initialize Round Robin stage (validates, creates rounds, generates fixtures, and setups standings)' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiQuery({ name: 'stageId', required: false, description: 'The specific Round Robin stage UUID' })
  @ApiResponse({ status: 201, description: 'Round Robin stage successfully initialized' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden (Only organizer)' })
  @ApiResponse({ status: 409, description: 'Conflict' })
  async initializeStage(
    @Param('id') tournamentId: string,
    @CurrentUser() user: User,
    @Query('stageId') stageId?: string,
  ) {
    return this.roundRobinRoundService.initializeStage(tournamentId, user.id, stageId);
  }

  @Post('stages/:stageId/round-robin/initialize')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Initialize a specific Round Robin stage' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiParam({ name: 'stageId', description: 'The tournament stage UUID' })
  async initializeStageForStage(
    @Param('id') tournamentId: string,
    @Param('stageId') stageId: string,
    @CurrentUser() user: User,
  ) {
    return this.roundRobinRoundService.initializeStage(tournamentId, user.id, stageId);
  }

  @Get('round-robin/rounds')
  @ApiOperation({ summary: 'List all Round Robin rounds and their fixtures' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiQuery({ name: 'stageId', required: false, description: 'The specific Round Robin stage UUID' })
  @ApiResponse({ status: 200, description: 'List of Round Robin rounds retrieved' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 404, description: 'Tournament/rounds not found' })
  async listRounds(
    @Param('id') tournamentId: string,
    @Query('stageId') stageId?: string,
  ) {
    return this.roundRobinRoundService.listRounds(tournamentId, stageId);
  }

  @Get('stages/:stageId/round-robin/rounds')
  @ApiOperation({ summary: 'List Round Robin rounds and fixtures for a specific stage' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiParam({ name: 'stageId', description: 'The tournament stage UUID' })
  async listRoundsForStage(
    @Param('id') tournamentId: string,
    @Param('stageId') stageId: string,
  ) {
    return this.roundRobinRoundService.listRounds(tournamentId, stageId);
  }

  @Get('round-robin/standings')
  @ApiOperation({ summary: 'Retrieve the current standings for the Round Robin tournament' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiQuery({ name: 'stageId', required: false, description: 'The specific Round Robin stage UUID' })
  @ApiResponse({ status: 200, description: 'Standings retrieved successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 404, description: 'Tournament/standings not found' })
  async getStandings(
    @Param('id') tournamentId: string,
    @Query('stageId') stageId?: string,
  ) {
    return this.roundRobinStandingsService.getStandings(tournamentId, stageId);
  }

  @Get('stages/:stageId/round-robin/standings')
  @ApiOperation({ summary: 'Retrieve standings for a specific Round Robin stage' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiParam({ name: 'stageId', description: 'The tournament stage UUID' })
  async getStandingsForStage(
    @Param('id') tournamentId: string,
    @Param('stageId') stageId: string,
  ) {
    return this.roundRobinStandingsService.getStandings(tournamentId, stageId);
  }

  @Post('round-robin/finalize')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Finalize the Round Robin stage and assign champion' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiQuery({ name: 'stageId', required: false, description: 'The specific Round Robin stage UUID' })
  @ApiResponse({ status: 200, description: 'Round Robin stage successfully finalized' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden (Only organizer)' })
  async finalizeStage(
    @Param('id') tournamentId: string,
    @CurrentUser() user: User,
    @Query('stageId') stageId?: string,
  ) {
    return this.roundRobinRoundService.finalizeStage(tournamentId, user.id, stageId);
  }

  @Post('stages/:stageId/round-robin/finalize')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Finalize a specific Round Robin stage' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiParam({ name: 'stageId', description: 'The tournament stage UUID' })
  async finalizeStageForStage(
    @Param('id') tournamentId: string,
    @Param('stageId') stageId: string,
    @CurrentUser() user: User,
  ) {
    return this.roundRobinRoundService.finalizeStage(tournamentId, user.id, stageId);
  }
}
