import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, IsInt, IsBoolean, IsEnum, IsArray, ValidateNested, IsDateString, Min, IsObject, Validate } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { TournamentStatus, TournamentVisibility, TournamentFormat, TournamentType, StageConfigStatus } from '@prisma/client';
import { CreateRuleSetDto } from '../../rules/dto/create-rule-set.dto';
import { StageOptionsDto, StageOptionsValidator } from './stage-options.dto';

export class CreateTournamentSettingsDto {
  @ApiPropertyOptional({ description: 'Maximum number of participants (null or unset for unlimited)', example: 8 })
  @IsInt()
  @Min(2)
  @IsOptional()
  maxParticipants?: number | null;

  @ApiPropertyOptional({ description: 'Minimum number of participants', default: 2, example: 2 })
  @IsInt()
  @Min(2)
  @IsOptional()
  minParticipants?: number;

  @ApiPropertyOptional({ description: 'Allow teams', default: false })
  @IsBoolean()
  @IsOptional()
  allowTeams?: boolean;

  @ApiPropertyOptional({ description: 'Allow solo players', default: true })
  @IsBoolean()
  @IsOptional()
  allowSoloPlayers?: boolean;

  @ApiPropertyOptional({ description: 'Check-in required', default: false })
  @IsBoolean()
  @IsOptional()
  checkInRequired?: boolean;

  @ApiPropertyOptional({ description: 'Allow late registration', default: false })
  @IsBoolean()
  @IsOptional()
  allowLateRegistration?: boolean;

  @ApiPropertyOptional({ description: 'Registration start date' })
  @IsDateString()
  @IsOptional()
  registrationStart?: string;

  @ApiPropertyOptional({ description: 'Registration end date' })
  @IsDateString()
  @IsOptional()
  registrationEnd?: string;

  @ApiPropertyOptional({ description: 'Tournament start date' })
  @IsDateString()
  @IsOptional()
  tournamentStart?: string;

  @ApiPropertyOptional({ description: 'Tournament end date' })
  @IsDateString()
  @IsOptional()
  tournamentEnd?: string;

  @ApiPropertyOptional({ description: 'Timezone', default: 'UTC' })
  @IsString()
  @IsOptional()
  timezone?: string;
}

export class CreateTournamentStageDto {
  @ApiPropertyOptional({ description: 'Stage ID' })
  @IsString()
  @IsOptional()
  id?: string;

  @ApiProperty({ description: 'Stage name' })
  @IsString()
  name: string;

  @ApiProperty({ description: 'Stage order (1-indexed)' })
  @IsInt()
  @Min(1)
  order: number;

  @ApiProperty({ description: 'Stage format', enum: TournamentFormat })
  @IsEnum(TournamentFormat)
  format: TournamentFormat;

  @ApiPropertyOptional({ description: 'Stage status', enum: TournamentStatus, default: TournamentStatus.DRAFT })
  @IsEnum(TournamentStatus)
  @IsOptional()
  status?: TournamentStatus;

  @ApiPropertyOptional({ description: 'Stage configuration status', enum: StageConfigStatus })
  @IsEnum(StageConfigStatus)
  @IsOptional()
  configStatus?: StageConfigStatus;

  @ApiPropertyOptional({ description: 'Participant source' })
  @IsString()
  @IsOptional()
  participantSource?: string;

  @ApiPropertyOptional({ description: 'Qualification rule' })
  @IsString()
  @IsOptional()
  qualificationRule?: string;

  @ApiPropertyOptional({ description: 'Qualification count' })
  @IsInt()
  @Min(1)
  @IsOptional()
  qualificationCount?: number;

  @ApiPropertyOptional({ description: 'Qualifiers per group' })
  @IsInt()
  @Min(1)
  @IsOptional()
  qualifiersPerGroup?: number;

  @ApiPropertyOptional({ description: 'Seeding option between stages' })
  @IsString()
  @IsOptional()
  seedingOption?: string;

  @ApiPropertyOptional({ description: 'Stage options', type: () => StageOptionsDto })
  @Transform(({ obj, key }) => (obj && key in obj ? obj[key] : undefined), { toClassOnly: true })
  @IsOptional()
  @IsObject({ message: 'options must be an object' })
  @Validate(StageOptionsValidator)
  options?: StageOptionsDto;

  @ApiPropertyOptional({ description: 'Stage options (normalized alias)', type: () => StageOptionsDto })
  @Transform(({ obj, key }) => (obj && key in obj ? obj[key] : undefined), { toClassOnly: true })
  @IsOptional()
  @IsObject({ message: 'stageOptions must be an object' })
  @Validate(StageOptionsValidator)
  stageOptions?: StageOptionsDto;

  @ApiPropertyOptional({ description: 'Stage-specific rule set configuration', type: () => CreateRuleSetDto })
  @ValidateNested()
  @Type(() => CreateRuleSetDto)
  @IsOptional()
  ruleSet?: CreateRuleSetDto;
}

export class CreateTournamentBrandingDto {
  @ApiPropertyOptional({ description: 'Primary hex color code' })
  @IsString()
  @IsOptional()
  primaryColor?: string;

  @ApiPropertyOptional({ description: 'Secondary hex color code' })
  @IsString()
  @IsOptional()
  secondaryColor?: string;

  @ApiPropertyOptional({ description: 'Accent hex color code' })
  @IsString()
  @IsOptional()
  accentColor?: string;

  @ApiPropertyOptional({ description: 'Visual theme name' })
  @IsString()
  @IsOptional()
  theme?: string;
}

export class CreateTournamentMetadataDto {
  @ApiPropertyOptional({ description: 'Tournament rules' })
  @IsString()
  @IsOptional()
  rules?: string;

  @ApiPropertyOptional({ description: 'Prize pool details' })
  @IsString()
  @IsOptional()
  prizePool?: string;

  @ApiPropertyOptional({ description: 'Venue location or details' })
  @IsString()
  @IsOptional()
  venue?: string;

  @ApiPropertyOptional({ description: 'Live stream URL' })
  @IsString()
  @IsOptional()
  streamUrl?: string;

  @ApiPropertyOptional({ description: 'Discord community link' })
  @IsString()
  @IsOptional()
  discordUrl?: string;

  @ApiPropertyOptional({ description: 'Official website' })
  @IsString()
  @IsOptional()
  website?: string;
}

export class CreateTournamentDto {
  @ApiProperty({ description: 'Tournament name' })
  @IsString()
  name: string;

  @ApiPropertyOptional({ description: 'Slug for URL routing (auto-generated if not provided)' })
  @IsString()
  @IsOptional()
  slug?: string;

  @ApiPropertyOptional({ description: 'Tournament description' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({ description: 'Game being played' })
  @IsString()
  gameTitle: string;

  @ApiPropertyOptional({ description: 'Banner image URL' })
  @IsString()
  @IsOptional()
  bannerImage?: string;

  @ApiPropertyOptional({ description: 'Logo image URL' })
  @IsString()
  @IsOptional()
  logoImage?: string;

  @ApiPropertyOptional({ description: 'Tournament status', enum: TournamentStatus, default: TournamentStatus.DRAFT })
  @IsEnum(TournamentStatus)
  @IsOptional()
  status?: TournamentStatus;

  @ApiPropertyOptional({ description: 'Visibility', enum: TournamentVisibility, default: TournamentVisibility.PUBLIC })
  @IsEnum(TournamentVisibility)
  @IsOptional()
  visibility?: TournamentVisibility;

  @ApiPropertyOptional({ description: 'Format', enum: TournamentFormat, default: TournamentFormat.SINGLE_ELIMINATION })
  @IsEnum(TournamentFormat)
  @IsOptional()
  format?: TournamentFormat;

  @ApiPropertyOptional({ description: 'Type', enum: TournamentType, default: TournamentType.SOLO })
  @IsEnum(TournamentType)
  @IsOptional()
  type?: TournamentType;

  @ApiProperty({ description: 'Tournament settings config' })
  @ValidateNested()
  @Type(() => CreateTournamentSettingsDto)
  settings: CreateTournamentSettingsDto;

  @ApiPropertyOptional({ description: 'Tournament branding options' })
  @ValidateNested()
  @Type(() => CreateTournamentBrandingDto)
  @IsOptional()
  branding?: CreateTournamentBrandingDto;

  @ApiPropertyOptional({ description: 'Tournament metadata options' })
  @ValidateNested()
  @Type(() => CreateTournamentMetadataDto)
  @IsOptional()
  metadata?: CreateTournamentMetadataDto;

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

  @ApiPropertyOptional({ description: 'Tournament stages list', type: [CreateTournamentStageDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateTournamentStageDto)
  @IsOptional()
  stages?: CreateTournamentStageDto[];

  @ApiPropertyOptional({
    description: 'Single-stage options (used when stages[] is omitted)',
    type: () => StageOptionsDto,
  })
  @Transform(({ obj, key }) => (obj && key in obj ? obj[key] : undefined), {
    toClassOnly: true,
  })
  @IsOptional()
  @IsObject({ message: 'stageOptions must be an object' })
  @Validate(StageOptionsValidator)
  stageOptions?: StageOptionsDto;

  @ApiPropertyOptional({ description: 'Tournament rule set configuration', type: () => CreateRuleSetDto })
  @ValidateNested()
  @Type(() => CreateRuleSetDto)
  @IsOptional()
  ruleSet?: CreateRuleSetDto;
}
