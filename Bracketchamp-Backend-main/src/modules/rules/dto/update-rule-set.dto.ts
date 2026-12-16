import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsBoolean, IsInt, IsNumber, Min, IsOptional } from 'class-validator';
import {
  MatchFormat,
  SeedingMethod,
  ScoreReporting,
  ByePlacement,
  TiebreakMethod,
  RoundRobinType,
  TournamentFormat,
  SwissPairingMethod,
} from '@prisma/client';

export class UpdateRuleSetDto {
  @ApiPropertyOptional({ description: 'The format of the matches', enum: MatchFormat })
  @IsEnum(MatchFormat)
  @IsOptional()
  matchFormat?: MatchFormat;

  @ApiPropertyOptional({ description: 'The seeding method for participants', enum: SeedingMethod })
  @IsEnum(SeedingMethod)
  @IsOptional()
  seedingMethod?: SeedingMethod;

  @ApiPropertyOptional({ description: 'Who can report scores', enum: ScoreReporting })
  @IsEnum(ScoreReporting)
  @IsOptional()
  scoreReporting?: ScoreReporting;

  @ApiPropertyOptional({ description: 'How byes are placed in the bracket', enum: ByePlacement })
  @IsEnum(ByePlacement)
  @IsOptional()
  byePlacement?: ByePlacement;

  @ApiPropertyOptional({ description: 'The tiebreaker method to use', enum: TiebreakMethod })
  @IsEnum(TiebreakMethod)
  @IsOptional()
  tiebreakMethod?: TiebreakMethod;

  @ApiPropertyOptional({ description: 'Whether to allow draws' })
  @IsBoolean()
  @IsOptional()
  allowDraws?: boolean;

  @ApiPropertyOptional({ description: 'Whether to allow rematches' })
  @IsBoolean()
  @IsOptional()
  allowRematches?: boolean;

  @ApiPropertyOptional({ description: 'Whether to allow third place match' })
  @IsBoolean()
  @IsOptional()
  allowThirdPlaceMatch?: boolean;

  @ApiPropertyOptional({ description: 'Whether check-in is required' })
  @IsBoolean()
  @IsOptional()
  checkInRequired?: boolean;

  @ApiPropertyOptional({ description: 'Whether to auto advance on forfeit' })
  @IsBoolean()
  @IsOptional()
  autoAdvanceOnForfeit?: boolean;

  @ApiPropertyOptional({ description: 'The window in minutes to raise a dispute', minimum: 0 })
  @IsInt()
  @Min(0, { message: 'Dispute window cannot be negative' })
  @IsOptional()
  disputeWindowMinutes?: number;

  @ApiPropertyOptional({ description: 'The maximum timeout in minutes allowed for participants', minimum: 0 })
  @IsInt()
  @Min(0, { message: 'Timeout cannot be negative' })
  @IsOptional()
  maxTimeoutMinutes?: number;

  @ApiPropertyOptional({ description: 'Whether screenshot evidence is required for scores' })
  @IsBoolean()
  @IsOptional()
  requireScreenshotEvidence?: boolean;

  @ApiPropertyOptional({ description: 'Whether official/organizer approval is required for scores' })
  @IsBoolean()
  @IsOptional()
  requireOfficialApproval?: boolean;

  @ApiPropertyOptional({ description: 'Whether Grand Final Reset is enabled for Double Elimination' })
  @IsBoolean()
  @IsOptional()
  grandFinalResetEnabled?: boolean;

  @ApiPropertyOptional({ description: 'Number of Swiss rounds', minimum: 1 })
  @IsInt()
  @Min(1, { message: 'swissRounds must be at least 1' })
  @IsOptional()
  swissRounds?: number;

  @ApiPropertyOptional({ description: 'Points awarded for a bye in Swiss' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  swissByePoints?: number;

  @ApiPropertyOptional({ description: 'Points awarded for a win in Swiss' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  swissWinPoints?: number;

  @ApiPropertyOptional({ description: 'Points awarded for a draw in Swiss' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  swissDrawPoints?: number;

  @ApiPropertyOptional({ description: 'Points awarded for a loss in Swiss' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  swissLossPoints?: number;

  @ApiPropertyOptional({ description: 'Swiss pairing method', enum: SwissPairingMethod })
  @IsEnum(SwissPairingMethod)
  @IsOptional()
  swissPairingMethod?: SwissPairingMethod;

  @ApiPropertyOptional({ description: 'The Round Robin type (SINGLE, DOUBLE)', enum: RoundRobinType })
  @IsEnum(RoundRobinType)
  @IsOptional()
  roundRobinType?: RoundRobinType;

  @ApiPropertyOptional({ description: 'Points awarded for a win in Round Robin' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  rrWinPoints?: number;

  @ApiPropertyOptional({ description: 'Points awarded for a draw in Round Robin' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  rrDrawPoints?: number;

  @ApiPropertyOptional({ description: 'Points awarded for a loss in Round Robin' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  rrLossPoints?: number;

  @ApiPropertyOptional({ description: 'Whether home/away matchups are enabled in Round Robin' })
  @IsBoolean()
  @IsOptional()
  rrHomeAway?: boolean;

  @ApiPropertyOptional({ description: 'Number of groups', minimum: 2 })
  @IsInt()
  @Min(2, { message: 'groupCount must be at least 2' })
  @IsOptional()
  groupCount?: number;

  @ApiPropertyOptional({ description: 'Number of qualifiers per group', minimum: 1 })
  @IsInt()
  @Min(1, { message: 'qualifiersPerGroup must be at least 1' })
  @IsOptional()
  qualifiersPerGroup?: number;

  @ApiPropertyOptional({ description: 'Playoff format', enum: TournamentFormat })
  @IsEnum(TournamentFormat)
  @IsOptional()
  playoffFormat?: TournamentFormat;
}
