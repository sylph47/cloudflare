import { IsString, IsNotEmpty, IsOptional, IsArray, IsEnum, IsDateString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export enum ApiKeyPermission {
  TOURNAMENT_READ = 'tournament.read',
  TOURNAMENT_WRITE = 'tournament.write',
  REGISTRATION_READ = 'registration.read',
  REGISTRATION_WRITE = 'registration.write',
  MATCH_READ = 'match.read',
  MATCH_WRITE = 'match.write',
  DISPUTE_READ = 'dispute.read',
  DISPUTE_WRITE = 'dispute.write',
}

export class CreateApiKeyDto {
  @ApiProperty({ description: 'The ID of the tournament this API key is scoped to (optional)', required: false })
  @IsOptional()
  @IsString()
  tournamentId?: string;

  @ApiProperty({ description: 'Descriptive name for the API key' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ description: 'List of permissions granted to the API key', enum: ApiKeyPermission, isArray: true })
  @IsArray()
  @IsEnum(ApiKeyPermission, { each: true, message: 'Must be a valid API Key permission' })
  permissions: ApiKeyPermission[];

  @ApiProperty({ description: 'Expiration date of the API key (optional)', required: false })
  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}
