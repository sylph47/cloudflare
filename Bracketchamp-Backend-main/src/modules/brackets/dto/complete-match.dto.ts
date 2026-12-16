import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MatchOutcomeType } from '@prisma/client';
import { IsArray, IsEnum, IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';

export class CompleteMatchDto {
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
    description: 'The declared winner indicator (A, B, or draw)',
    example: 'A',
  })
  @IsOptional()
  @IsString()
  @IsIn(['A', 'B', 'draw'])
  winnerAOrB?: 'A' | 'B' | 'draw';

  @ApiPropertyOptional({
    description: 'Winner registration ID or player profile ID if provided directly',
  })
  @IsOptional()
  @IsString()
  winnerId?: string;

  @ApiPropertyOptional({
    description: 'Optional match notes or remarks',
  })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({
    description: 'Optional match screenshot proof URL/Base64',
  })
  @IsOptional()
  @IsString()
  screenshot?: string;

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

  @ApiPropertyOptional({
    description: 'Alternative score field A',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  scoreA?: number;

  @ApiPropertyOptional({
    description: 'Alternative score field B',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  scoreB?: number;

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
    description: 'Stage ID for stage-scoped match reconciliation',
  })
  @IsOptional()
  @IsString()
  stageId?: string;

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
}

