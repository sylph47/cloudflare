import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, IsArray, IsEnum } from 'class-validator';
import { Visibility } from '@prisma/client';

export class CreatePlayerProfileDto {
  @ApiProperty({ description: 'Display name for the player profile' })
  @IsString()
  displayName: string;

  @ApiPropertyOptional({ description: 'Avatar URL' })
  @IsString()
  @IsOptional()
  avatar?: string;

  @ApiPropertyOptional({ description: 'Country' })
  @IsString()
  @IsOptional()
  country?: string;

  @ApiPropertyOptional({ description: 'State/Region' })
  @IsString()
  @IsOptional()
  state?: string;

  @ApiPropertyOptional({ description: 'City' })
  @IsString()
  @IsOptional()
  city?: string;

  @ApiPropertyOptional({ description: 'Biography/About Me' })
  @IsString()
  @IsOptional()
  bio?: string;

  @ApiPropertyOptional({ description: 'Favorite games list', type: [String] })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  favoriteGames?: string[];

  @ApiPropertyOptional({ description: 'Preferred gaming platforms', type: [String] })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  preferredPlatforms?: string[];

  @ApiPropertyOptional({ description: 'Profile visibility status', enum: Visibility })
  @IsEnum(Visibility)
  @IsOptional()
  visibility?: Visibility;
}

export class UpdatePlayerProfileDto {
  @ApiPropertyOptional({ description: 'Display name for the player profile' })
  @IsString()
  @IsOptional()
  displayName?: string;

  @ApiPropertyOptional({ description: 'Avatar URL' })
  @IsString()
  @IsOptional()
  avatar?: string;

  @ApiPropertyOptional({ description: 'Country' })
  @IsString()
  @IsOptional()
  country?: string;

  @ApiPropertyOptional({ description: 'State/Region' })
  @IsString()
  @IsOptional()
  state?: string;

  @ApiPropertyOptional({ description: 'City' })
  @IsString()
  @IsOptional()
  city?: string;

  @ApiPropertyOptional({ description: 'Biography/About Me' })
  @IsString()
  @IsOptional()
  bio?: string;

  @ApiPropertyOptional({ description: 'Favorite games list', type: [String] })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  favoriteGames?: string[];

  @ApiPropertyOptional({ description: 'Preferred gaming platforms', type: [String] })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  preferredPlatforms?: string[];

  @ApiPropertyOptional({ description: 'Profile visibility status', enum: Visibility })
  @IsEnum(Visibility)
  @IsOptional()
  visibility?: Visibility;
}
