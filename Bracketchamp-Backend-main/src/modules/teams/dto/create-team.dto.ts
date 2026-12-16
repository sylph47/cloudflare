import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsNotEmpty, IsOptional, Length, Matches } from 'class-validator';

export class CreateTeamDto {
  @ApiProperty({ description: 'The unique name of the team', minLength: 3, maxLength: 50 })
  @IsString()
  @IsNotEmpty()
  @Length(3, 50)
  name: string;

  @ApiProperty({ description: 'The unique tag or abbreviation of the team (e.g. T1, SEN)', minLength: 2, maxLength: 6 })
  @IsString()
  @IsNotEmpty()
  @Length(2, 6)
  @Matches(/^[A-Z0-9]+$/, { message: 'Tag must consist of uppercase alphanumeric characters only' })
  tag: string;

  @ApiPropertyOptional({ description: 'The URL of the team logo' })
  @IsString()
  @IsOptional()
  logo?: string;

  @ApiPropertyOptional({ description: 'A short description of the team' })
  @IsString()
  @IsOptional()
  description?: string;
}
