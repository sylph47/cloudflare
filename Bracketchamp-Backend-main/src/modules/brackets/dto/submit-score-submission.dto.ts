import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MatchOutcomeType } from '@prisma/client';
import { IsArray, IsEnum, IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';

export class SubmitScoreSubmissionDto {
  @ApiPropertyOptional({
    description: 'The score of player/team one',
    example: 2,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  playerOneScore?: number;

  @ApiPropertyOptional({
    description: 'The score of player/team two',
    example: 1,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  playerTwoScore?: number;

  @ApiPropertyOptional({
    description: 'Alias for playerOneScore',
    example: 2,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  scoreA?: number;

  @ApiPropertyOptional({
    description: 'Alias for playerTwoScore',
    example: 1,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  scoreB?: number;

  @ApiPropertyOptional({
    description: 'The declared winner indicator (A, B, or draw)',
    example: 'A',
    enum: ['A', 'B', 'draw'],
  })
  @IsOptional()
  @IsString()
  @IsIn(['A', 'B', 'draw'])
  winnerAOrB?: 'A' | 'B' | 'draw';

  @ApiPropertyOptional({
    description: 'Optional match screenshot proof URL',
    example: 'https://example.com/evidence.jpg',
  })
  @IsOptional()
  @IsString()
  screenshotUrl?: string;

  @ApiPropertyOptional({
    description: 'Legacy screenshot URL or evidence alias',
  })
  @IsOptional()
  @IsString()
  screenshot?: string;

  @ApiPropertyOptional({
    description: 'Optional participant notes or match remarks',
  })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({
    description: 'Winner registration ID or player profile ID if provided directly',
  })
  @IsOptional()
  @IsString()
  winnerId?: string;

  @ApiPropertyOptional({
    description: 'Alternative matchId parameter in body',
  })
  @IsOptional()
  @IsString()
  matchId?: string;

  @ApiPropertyOptional({
    description: 'Tournament ID for legacy match reconciliation',
  })
  @IsOptional()
  @IsString()
  tournamentId?: string;

  @ApiPropertyOptional({
    description: 'Original legacy match ID passed from frontend',
  })
  @IsOptional()
  @IsString()
  originalMatchId?: string;

  @ApiPropertyOptional({
    description: 'Round number for legacy match reconciliation',
  })
  @IsOptional()
  @IsInt()
  round?: number;

  @ApiPropertyOptional({
    description: 'Match number for legacy match reconciliation',
  })
  @IsOptional()
  @IsInt()
  matchNumber?: number;

  @ApiPropertyOptional({
    description: 'Bracket side for legacy match reconciliation',
  })
  @IsOptional()
  @IsString()
  bracketSide?: string;

  @ApiPropertyOptional({
    description: 'Group ID for legacy match reconciliation',
  })
  @IsOptional()
  @IsString()
  groupId?: string;

  @ApiPropertyOptional({
    description: 'Player One registration ID for legacy match reconciliation',
  })
  @IsOptional()
  @IsString()
  playerOneRegistrationId?: string;

  @ApiPropertyOptional({
    description: 'Player Two registration ID for legacy match reconciliation',
  })
  @IsOptional()
  @IsString()
  playerTwoRegistrationId?: string;

  @ApiPropertyOptional({
    description: 'Optional match screenshots array',
  })
  @IsOptional()
  @IsArray()
  screenshots?: any[];

  @ApiPropertyOptional({
    description: 'Structured scoring details (sets, rounds, placement, cricket)',
  })
  @IsOptional()
  structuredResult?: any;

  @ApiPropertyOptional({
    description: 'Explicit match outcome classification (NORMAL, DRAW, TIE, NO_RESULT, FORFEIT, WALKOVER)',
    enum: MatchOutcomeType,
  })
  @IsOptional()
  @IsEnum(MatchOutcomeType)
  outcomeType?: MatchOutcomeType;
}
