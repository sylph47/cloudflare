import {
  Controller,
  Get,
  Post,
  Patch,
  Put,
  Delete,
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
import { BracketsService } from './brackets.service';
import { MatchCompletionService } from './match-completion.service';
import { CompleteMatchDto } from './dto/complete-match.dto';
import { ScoreMatchDto } from './dto/score-match.dto';
import { SubmitScoreSubmissionDto } from './dto/submit-score-submission.dto';
import { RejectScoreSubmissionDto } from './dto/reject-score-submission.dto';

@ApiTags('Brackets')
@Controller()
export class BracketsController {
  constructor(
    private readonly bracketsService: BracketsService,
    private readonly matchCompletionService: MatchCompletionService,
  ) {}

  @Post('tournaments/:id/bracket/generate')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Generate a bracket for a tournament (or specific stage)' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiResponse({ status: 201, description: 'Bracket successfully generated' })
  @ApiResponse({ status: 400, description: 'Bad Request - Validation or constraint failure' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the organizer can generate' })
  @ApiResponse({ status: 404, description: 'Tournament not found' })
  @ApiResponse({ status: 409, description: 'Conflict - Bracket already exists' })
  async generate(
    @Param('id') tournamentId: string,
    @CurrentUser() user: User,
    @Query('stageId') stageId?: string,
  ) {
    return this.bracketsService.generate(tournamentId, user.id, undefined, stageId);
  }

  @Post('tournaments/:id/stages/:stageId/bracket/generate')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Generate a bracket for a specific configured tournament stage' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiParam({ name: 'stageId', description: 'The tournament stage UUID' })
  @ApiResponse({ status: 201, description: 'Stage bracket successfully generated' })
  async generateForStage(
    @Param('id') tournamentId: string,
    @Param('stageId') stageId: string,
    @CurrentUser() user: User,
  ) {
    return this.bracketsService.generate(tournamentId, user.id, undefined, stageId);
  }

  @Get('tournaments/:id/bracket')
  @ApiOperation({ summary: 'Retrieve the bracket for a tournament or specific stage' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiQuery({ name: 'stageId', required: false, description: 'The specific stage UUID' })
  @ApiResponse({ status: 200, description: 'Bracket details and matches retrieved' })
  @ApiResponse({ status: 400, description: 'Bad Request - Multiple stage brackets exist without stageId' })
  @ApiResponse({ status: 404, description: 'Tournament, stage, or bracket not found' })
  async findByTournament(
    @Param('id') tournamentId: string,
    @Query('stageId') stageId?: string,
  ) {
    return this.bracketsService.findByTournamentId(tournamentId, stageId);
  }

  @Get('tournaments/:id/stages/:stageId/bracket')
  @ApiOperation({ summary: 'Retrieve the bracket for a specific tournament stage' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiParam({ name: 'stageId', description: 'The tournament stage UUID' })
  @ApiResponse({ status: 200, description: 'Stage bracket details and matches retrieved' })
  @ApiResponse({ status: 404, description: 'Tournament, stage, or bracket not found' })
  async findByStage(
    @Param('id') tournamentId: string,
    @Param('stageId') stageId: string,
  ) {
    return this.bracketsService.findByTournamentId(tournamentId, stageId);
  }

  @Get('tournaments/:id/brackets')
  @ApiOperation({ summary: 'Retrieve all stage brackets for a tournament' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiResponse({ status: 200, description: 'All stage brackets retrieved' })
  @ApiResponse({ status: 404, description: 'Tournament not found' })
  async findAllByTournament(@Param('id') tournamentId: string) {
    return this.bracketsService.findAllByTournamentId(tournamentId);
  }

  @Get('tournaments/:id/bracket/recommendation')
  @ApiOperation({ summary: 'Retrieve authoritative bracket recommendations based strictly on actual participant count' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiResponse({ status: 200, description: 'Bracket recommendation retrieved' })
  @ApiResponse({ status: 404, description: 'Tournament not found' })
  async getRecommendation(@Param('id') tournamentId: string) {
    return this.bracketsService.getBracketRecommendation(tournamentId);
  }

  @Get('brackets/:id')
  @ApiOperation({ summary: 'Retrieve a bracket by direct ID' })
  @ApiParam({ name: 'id', description: 'The bracket UUID' })
  @ApiResponse({ status: 200, description: 'Bracket details and matches retrieved' })
  @ApiResponse({ status: 404, description: 'Bracket not found' })
  async findOne(@Param('id') bracketId: string) {
    return this.bracketsService.findOne(bracketId);
  }

  @Delete('tournaments/:id/bracket')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete the bracket for a tournament or for a specific stage' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiQuery({ name: 'stageId', required: false, description: 'Optional stage UUID to delete only that stage bracket' })
  @ApiResponse({ status: 200, description: 'Bracket deleted successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the organizer can delete' })
  @ApiResponse({ status: 404, description: 'Tournament, stage, or bracket not found' })
  async delete(
    @Param('id') tournamentId: string,
    @CurrentUser() user: User,
    @Query('stageId') stageId?: string,
  ) {
    return this.bracketsService.delete(tournamentId, user.id, stageId);
  }

  @Delete('tournaments/:id/stages/:stageId/bracket')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete the bracket and generated matches/artifacts for a single stage' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiParam({ name: 'stageId', description: 'The tournament stage UUID' })
  @ApiResponse({ status: 200, description: 'Stage bracket deleted successfully' })
  @ApiResponse({ status: 404, description: 'Tournament, stage, or bracket not found' })
  async deleteForStage(
    @Param('id') tournamentId: string,
    @Param('stageId') stageId: string,
    @CurrentUser() user: User,
  ) {
    return this.bracketsService.delete(tournamentId, user.id, stageId);
  }

  @Post('matches/:id/complete')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Complete a bracket match and propagate the winner' })
  @ApiParam({ name: 'id', description: 'The match UUID' })
  @ApiResponse({ status: 200, description: 'Match completed successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request - Validation or constraint failure' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the organizer can report results' })
  @ApiResponse({ status: 404, description: 'Match not found' })
  async complete(
    @Param('id') matchId: string,
    @Body() dto: CompleteMatchDto,
    @CurrentUser() user: User,
  ) {
    return this.matchCompletionService.completeMatch(
      matchId,
      dto.playerOneScore ?? dto.scoreA ?? 0,
      dto.playerTwoScore ?? dto.scoreB ?? 0,
      user.id,
      dto.winnerAOrB,
      dto.winnerId,
      dto.outcomeType,
      dto.structuredResult,
      dto.stageId,
    );
  }

  @Post('matches/:id/score')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Submit match score (direct completion for organizer, pending review for player)' })
  @ApiParam({ name: 'id', description: 'The match UUID' })
  @ApiResponse({ status: 200, description: 'Match completed or score submitted successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request - Validation or constraint failure' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Match not found' })
  async submitScore(
    @Param('id') matchId: string,
    @Body() dto: ScoreMatchDto,
    @CurrentUser() user: User,
  ) {
    return this.matchCompletionService.handleScoreEndpoint(matchId, dto, user);
  }

  @Post('matches/:id/submissions')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Submit player score for match pending organizer approval' })
  @ApiParam({ name: 'id', description: 'The match UUID' })
  @ApiResponse({ status: 201, description: 'Score submitted successfully and pending organizer approval' })
  @ApiResponse({ status: 400, description: 'Bad Request - Validation or constraint failure' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - User is not an authorized participant' })
  @ApiResponse({ status: 404, description: 'Match or tournament not found' })
  @ApiResponse({ status: 409, description: 'Conflict - An active pending submission already exists' })
  async submitScoreSubmission(
    @Param('id') matchId: string,
    @Body() dto: SubmitScoreSubmissionDto,
    @CurrentUser() user: User,
  ) {
    return this.matchCompletionService.submitPlayerScore(matchId, dto, user);
  }

  @Get('matches/:id/submissions')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get all score submissions for a match (Organizer or Admin)' })
  @ApiParam({ name: 'id', description: 'The match UUID' })
  @ApiResponse({ status: 200, description: 'List of score submissions retrieved successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only organizers or admins can review submissions' })
  @ApiResponse({ status: 404, description: 'Match not found' })
  async listSubmissions(
    @Param('id') matchId: string,
    @CurrentUser() user: User,
  ) {
    return this.matchCompletionService.listMatchSubmissions(matchId, user);
  }

  @Post('matches/:id/submissions/:submissionId/approve')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve a pending score submission and finalize match (Organizer or Admin)' })
  @ApiParam({ name: 'id', description: 'The match UUID' })
  @ApiParam({ name: 'submissionId', description: 'The submission UUID' })
  @ApiResponse({ status: 200, description: 'Score submission approved and match completed' })
  @ApiResponse({ status: 400, description: 'Bad Request - Submission already processed or invalid state' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only organizers or admins can approve submissions' })
  @ApiResponse({ status: 404, description: 'Match or submission not found' })
  async approveSubmission(
    @Param('id') matchId: string,
    @Param('submissionId') submissionId: string,
    @CurrentUser() user: User,
  ) {
    return this.matchCompletionService.approveScoreSubmission(matchId, submissionId, user);
  }

  @Post('matches/:id/submissions/:submissionId/reject')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject a pending score submission (Organizer or Admin)' })
  @ApiParam({ name: 'id', description: 'The match UUID' })
  @ApiParam({ name: 'submissionId', description: 'The submission UUID' })
  @ApiResponse({ status: 200, description: 'Score submission rejected' })
  @ApiResponse({ status: 400, description: 'Bad Request - Submission already processed or invalid state' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only organizers or admins can reject submissions' })
  @ApiResponse({ status: 404, description: 'Match or submission not found' })
  async rejectSubmission(
    @Param('id') matchId: string,
    @Param('submissionId') submissionId: string,
    @Body() dto: RejectScoreSubmissionDto,
    @CurrentUser() user: User,
  ) {
    return this.matchCompletionService.rejectScoreSubmission(matchId, submissionId, dto, user);
  }

  @Post('matches/:id/reset')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset or revert a completed bracket match result' })
  @ApiParam({ name: 'id', description: 'The match UUID' })
  @ApiResponse({ status: 200, description: 'Match result reset successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request - Validation or constraint failure' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the organizer can reset results' })
  @ApiResponse({ status: 404, description: 'Match not found' })
  async resetMatch(
    @Param('id') matchId: string,
    @CurrentUser() user: User,
  ) {
    return this.matchCompletionService.revertMatch(matchId, user.id);
  }

  @Post('matches/:id/revert')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revert a completed bracket match result' })
  @ApiParam({ name: 'id', description: 'The match UUID' })
  @ApiResponse({ status: 200, description: 'Match result reverted successfully' })
  async revertMatchAlias(
    @Param('id') matchId: string,
    @CurrentUser() user: User,
  ) {
    return this.matchCompletionService.revertMatch(matchId, user.id);
  }

  @Post('matches/:id/undo')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Undo a completed bracket match result' })
  @ApiParam({ name: 'id', description: 'The match UUID' })
  @ApiResponse({ status: 200, description: 'Match result undone successfully' })
  async undoMatchAlias(
    @Param('id') matchId: string,
    @CurrentUser() user: User,
  ) {
    return this.matchCompletionService.revertMatch(matchId, user.id);
  }

  @Get('matches/:id')
  @ApiOperation({ summary: 'Retrieve a single bracket match by direct ID' })
  @ApiParam({ name: 'id', description: 'The match UUID' })
  @ApiResponse({ status: 200, description: 'Match details retrieved' })
  @ApiResponse({ status: 404, description: 'Match not found' })
  async findMatch(@Param('id') matchId: string) {
    return this.matchCompletionService.findOne(matchId);
  }

  @Get('brackets/:id/matches')
  @ApiOperation({ summary: 'Retrieve all matches for a specific bracket' })
  @ApiParam({ name: 'id', description: 'The bracket UUID' })
  @ApiResponse({ status: 200, description: 'List of matches retrieved' })
  @ApiResponse({ status: 404, description: 'Bracket not found' })
  async findMatchesByBracket(@Param('id') bracketId: string) {
    return this.matchCompletionService.findByBracketId(bracketId);
  }

  @Patch('matches/:id')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update match details, schedule, or notes' })
  @ApiParam({ name: 'id', description: 'The match UUID' })
  @ApiResponse({ status: 200, description: 'Match updated successfully' })
  async updateMatch(
    @Param('id') matchId: string,
    @Body() dto: any,
    @CurrentUser() user: User,
  ) {
    return this.bracketsService.updateMatch(matchId, user.id, dto);
  }

  @Put('matches/:id')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update match details, schedule, or notes (PUT)' })
  @ApiParam({ name: 'id', description: 'The match UUID' })
  @ApiResponse({ status: 200, description: 'Match updated successfully' })
  async updateMatchPut(
    @Param('id') matchId: string,
    @Body() dto: any,
    @CurrentUser() user: User,
  ) {
    return this.bracketsService.updateMatch(matchId, user.id, dto);
  }

  @Post('tournaments/:id/matches/schedule-batch')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Batch update schedules for tournament matches' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiQuery({ name: 'stageId', required: false, description: 'Optional stage UUID to scope schedule lookup' })
  @ApiResponse({ status: 200, description: 'Matches scheduled successfully' })
  async scheduleBatch(
    @Param('id') tournamentId: string,
    @Body() body: any,
    @CurrentUser() user: User,
    @Query('stageId') stageId?: string,
  ) {
    const schedules = Array.isArray(body?.schedules) ? body.schedules : Array.isArray(body) ? body : [];
    return this.bracketsService.scheduleBatch(tournamentId, user.id, schedules, stageId || body?.stageId);
  }
}
