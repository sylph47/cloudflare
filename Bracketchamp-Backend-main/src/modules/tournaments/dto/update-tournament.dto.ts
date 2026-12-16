import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, IsInt, IsBoolean, IsEnum, IsArray, ValidateNested, IsDateString, Min, IsObject, Validate } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { TournamentStatus, TournamentVisibility, TournamentFormat, TournamentType, StageConfigStatus } from '@prisma/client';
import { UpdateRuleSetDto } from '../../rules/dto/update-rule-set.dto';
import { StageOptionsDto, StageOptionsValidator } from './stage-options.dto';

export class UpdateTournamentSettingsDto {
  @ApiPropertyOptional({ description: 'Maximum number of participants (null or unset for unlimited)' })
  @IsInt()
  @Min(2)
  @IsOptional()
  maxParticipants?: number | null;

  @ApiPropertyOptional({ description: 'Minimum number of participants' })
  @IsInt()
  @IsOptional()
  minParticipants?: number;

  @ApiPropertyOptional({ description: 'Allow teams' })
  @IsBoolean()
  @IsOptional()
  allowTeams?: boolean;

  @ApiPropertyOptional({ description: 'Allow solo players' })
  @IsBoolean()
  @IsOptional()
  allowSoloPlayers?: boolean;

  @ApiPropertyOptional({ description: 'Check-in required' })
  @IsBoolean()
  @IsOptional()
  checkInRequired?: boolean;

  @ApiPropertyOptional({ description: 'Allow late registration' })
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

  @ApiPropertyOptional({ description: 'Timezone' })
  @IsString()
  @IsOptional()
  timezone?: string;
}

export class UpdateTournamentStageDto {
  @ApiPropertyOptional({ description: 'Stage ID (if updating existing)' })
  @IsString()
  @IsOptional()
  id?: string;

  @ApiPropertyOptional({ description: 'Stage name' })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ description: 'Stage order (1-indexed)' })
  @IsInt()
  @Min(1)
  @IsOptional()
  order?: number;

  @ApiPropertyOptional({ description: 'Stage format', enum: TournamentFormat })
  @IsEnum(TournamentFormat)
  @IsOptional()
  format?: TournamentFormat;

  @ApiPropertyOptional({ description: 'Stage status', enum: TournamentStatus })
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

  @ApiPropertyOptional({ description: 'Stage-specific rule set configuration', type: () => UpdateRuleSetDto })
  @ValidateNested()
  @Type(() => UpdateRuleSetDto)
  @IsOptional()
  ruleSet?: UpdateRuleSetDto;
}

export class ConfigureStageDto {
  @ApiPropertyOptional({ description: 'Stage name' })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ description: 'Stage format', enum: TournamentFormat })
  @IsEnum(TournamentFormat)
  @IsOptional()
  format?: TournamentFormat;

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

  @ApiPropertyOptional({ description: 'Stage-specific rule set configuration', type: () => UpdateRuleSetDto })
  @ValidateNested()
  @Type(() => UpdateRuleSetDto)
  @IsOptional()
  ruleSet?: UpdateRuleSetDto;
}

export class UpdateTournamentBrandingDto {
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

export class UpdateTournamentMetadataDto {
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

export class UpdateTournamentDto {
  @ApiPropertyOptional({ description: 'Tournament name' })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ description: 'Slug for URL routing' })
  @IsString()
  @IsOptional()
  slug?: string;

  @ApiPropertyOptional({ description: 'Tournament description' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ description: 'Game being played' })
  @IsString()
  @IsOptional()
  gameTitle?: string;

  @ApiPropertyOptional({ description: 'Banner image URL' })
  @IsString()
  @IsOptional()
  bannerImage?: string;

  @ApiPropertyOptional({ description: 'Logo image URL' })
  @IsString()
  @IsOptional()
  logoImage?: string;

  @ApiPropertyOptional({ description: 'Tournament status', enum: TournamentStatus })
  @IsEnum(TournamentStatus)
  @IsOptional()
  status?: TournamentStatus;

  @ApiPropertyOptional({ description: 'Visibility', enum: TournamentVisibility })
  @IsEnum(TournamentVisibility)
  @IsOptional()
  visibility?: TournamentVisibility;

  @ApiPropertyOptional({ description: 'Format', enum: TournamentFormat })
  @IsEnum(TournamentFormat)
  @IsOptional()
  format?: TournamentFormat;

  @ApiPropertyOptional({ description: 'Type', enum: TournamentType })
  @IsEnum(TournamentType)
  @IsOptional()
  type?: TournamentType;

  @ApiPropertyOptional({ description: 'Tournament settings config' })
  @ValidateNested()
  @Type(() => UpdateTournamentSettingsDto)
  @IsOptional()
  settings?: UpdateTournamentSettingsDto;

  @ApiPropertyOptional({ description: 'Tournament branding options' })
  @ValidateNested()
  @Type(() => UpdateTournamentBrandingDto)
  @IsOptional()
  branding?: UpdateTournamentBrandingDto;

  @ApiPropertyOptional({ description: 'Tournament metadata options' })
  @ValidateNested()
  @Type(() => UpdateTournamentMetadataDto)
  @IsOptional()
  metadata?: UpdateTournamentMetadataDto;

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

  @ApiPropertyOptional({ description: 'Tournament stages list', type: [UpdateTournamentStageDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpdateTournamentStageDto)
  @IsOptional()
  stages?: UpdateTournamentStageDto[];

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

  @ApiPropertyOptional({ description: 'Tournament rule set configuration', type: () => UpdateRuleSetDto })
  @ValidateNested()
  @Type(() => UpdateRuleSetDto)
  @IsOptional()
  ruleSet?: UpdateRuleSetDto;
}

export class AdvanceStageDto {
  @ApiPropertyOptional({ description: 'Source stage ID to advance qualifiers from' })
  @IsString()
  @IsOptional()
  sourceStageId?: string;

  @ApiPropertyOptional({ description: 'Target stage ID to receive qualified participants' })
  @IsString()
  @IsOptional()
  targetStageId?: string;
}
