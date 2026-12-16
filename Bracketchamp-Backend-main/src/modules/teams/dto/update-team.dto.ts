import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, Length, Matches, IsEnum } from 'class-validator';
import { TeamStatus } from '@prisma/client';

export class UpdateTeamDto {
  @ApiPropertyOptional({ description: 'The unique name of the team', minLength: 3, maxLength: 50 })
  @IsString()
  @IsOptional()
  @Length(3, 50)
  name?: string;

  @ApiPropertyOptional({ description: 'The unique tag of the team', minLength: 2, maxLength: 6 })
  @IsString()
  @IsOptional()
  @Length(2, 6)
  @Matches(/^[A-Z0-9]+$/, { message: 'Tag must consist of uppercase alphanumeric characters only' })
  tag?: string;

  @ApiPropertyOptional({ description: 'The URL of the team logo' })
  @IsString()
  @IsOptional()
  logo?: string;

  @ApiPropertyOptional({ description: 'A short description of the team' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ description: 'The status of the team', enum: TeamStatus })
  @IsEnum(TeamStatus)
  @IsOptional()
  status?: TeamStatus;
}
