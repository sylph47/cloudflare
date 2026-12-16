import {
  Controller,
  Get,
  Post,
  Param,
  Body,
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
import { SwissRoundService } from './swiss-round.service';
import { CreateSwissRoundDto } from './dto/create-swiss-round.dto';

@ApiTags('Swiss Tournaments')
@Controller('tournaments/:id')
export class SwissController {
  constructor(private readonly swissRoundService: SwissRoundService) {}

  @Post('swiss/rounds')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new Swiss round for the tournament' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiQuery({ name: 'stageId', required: false, description: 'The specific Swiss stage UUID' })
  @ApiResponse({ status: 201, description: 'Swiss round successfully created' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 409, description: 'Conflict' })
  async createRound(
    @Param('id') tournamentId: string,
    @Body() dto: CreateSwissRoundDto,
    @CurrentUser() user: User,
    @Query('stageId') stageId?: string,
  ) {
    return this.swissRoundService.createRound(tournamentId, dto.roundNumber, user.id, stageId);
  }

  @Post('stages/:stageId/swiss/rounds')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new Swiss round for a specific stage' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiParam({ name: 'stageId', description: 'The tournament stage UUID' })
  async createRoundForStage(
    @Param('id') tournamentId: string,
    @Param('stageId') stageId: string,
    @Body() dto: CreateSwissRoundDto,
    @CurrentUser() user: User,
  ) {
    return this.swissRoundService.createRound(tournamentId, dto.roundNumber, user.id, stageId);
  }

  @Post('swiss/rounds/generate-round-one')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Generate Round One pairings for the Swiss tournament' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiQuery({ name: 'stageId', required: false, description: 'The specific Swiss stage UUID' })
  @ApiResponse({ status: 201, description: 'Swiss Round One and pairings successfully generated' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 409, description: 'Conflict' })
  async generateRoundOne(
    @Param('id') tournamentId: string,
    @CurrentUser() user: User,
    @Query('stageId') stageId?: string,
  ) {
    return this.swissRoundService.generateRoundOne(tournamentId, user.id, stageId);
  }

  @Post('stages/:stageId/swiss/rounds/generate-round-one')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Generate Round One pairings for a specific Swiss stage' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiParam({ name: 'stageId', description: 'The tournament stage UUID' })
  async generateRoundOneForStage(
    @Param('id') tournamentId: string,
    @Param('stageId') stageId: string,
    @CurrentUser() user: User,
  ) {
    return this.swissRoundService.generateRoundOne(tournamentId, user.id, stageId);
  }

  @Post('swiss/rounds/generate-next')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Generate next Swiss round and pairings' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiQuery({ name: 'stageId', required: false, description: 'The specific Swiss stage UUID' })
  @ApiResponse({ status: 201, description: 'Next Swiss round and pairings successfully generated' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 409, description: 'Conflict' })
  async generateNextRound(
    @Param('id') tournamentId: string,
    @CurrentUser() user: User,
    @Query('stageId') stageId?: string,
  ) {
    return this.swissRoundService.generateNextRound(tournamentId, user.id, stageId);
  }

  @Post('stages/:stageId/swiss/rounds/generate-next')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Generate next Swiss round and pairings for a specific stage' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiParam({ name: 'stageId', description: 'The tournament stage UUID' })
  async generateNextRoundForStage(
    @Param('id') tournamentId: string,
    @Param('stageId') stageId: string,
    @CurrentUser() user: User,
  ) {
    return this.swissRoundService.generateNextRound(tournamentId, user.id, stageId);
  }

  @Get('swiss/rounds')
  @ApiOperation({ summary: 'List all Swiss rounds for the tournament' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiQuery({ name: 'stageId', required: false, description: 'The specific Swiss stage UUID' })
  @ApiResponse({ status: 200, description: 'List of Swiss rounds retrieved' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 404, description: 'Tournament not found' })
  async listRounds(
    @Param('id') tournamentId: string,
    @Query('stageId') stageId?: string,
  ) {
    return this.swissRoundService.listRounds(tournamentId, stageId);
  }

  @Get('stages/:stageId/swiss/rounds')
  @ApiOperation({ summary: 'List all Swiss rounds for a specific stage' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiParam({ name: 'stageId', description: 'The tournament stage UUID' })
  async listRoundsForStage(
    @Param('id') tournamentId: string,
    @Param('stageId') stageId: string,
  ) {
    return this.swissRoundService.listRounds(tournamentId, stageId);
  }

  @Get('swiss/standings')
  @ApiOperation({ summary: 'Retrieve the standings for the Swiss tournament' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiQuery({ name: 'stageId', required: false, description: 'The specific Swiss stage UUID' })
  @ApiResponse({ status: 200, description: 'Standings retrieved' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 404, description: 'Tournament not found' })
  async getStandings(
    @Param('id') tournamentId: string,
    @Query('stageId') stageId?: string,
  ) {
    return this.swissRoundService.getStandings(tournamentId, stageId);
  }

  @Get('stages/:stageId/swiss/standings')
  @ApiOperation({ summary: 'Retrieve the standings for a specific Swiss stage' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiParam({ name: 'stageId', description: 'The tournament stage UUID' })
  async getStandingsForStage(
    @Param('id') tournamentId: string,
    @Param('stageId') stageId: string,
  ) {
    return this.swissRoundService.getStandings(tournamentId, stageId);
  }

  @Post('swiss/finalize')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Finalize the Swiss stage and assign placement/champion' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiQuery({ name: 'stageId', required: false, description: 'The specific Swiss stage UUID' })
  @ApiResponse({ status: 200, description: 'Swiss stage successfully finalized' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async finalizeStage(
    @Param('id') tournamentId: string,
    @CurrentUser() user: User,
    @Query('stageId') stageId?: string,
  ) {
    return this.swissRoundService.finalizeStage(tournamentId, user.id, stageId);
  }

  @Post('stages/:stageId/swiss/finalize')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Finalize a specific Swiss stage' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiParam({ name: 'stageId', description: 'The tournament stage UUID' })
  async finalizeStageForStage(
    @Param('id') tournamentId: string,
    @Param('stageId') stageId: string,
    @CurrentUser() user: User,
  ) {
    return this.swissRoundService.finalizeStage(tournamentId, user.id, stageId);
  }
}
