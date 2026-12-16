import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsOptional } from 'class-validator';

export class AddTournamentOfficialDto {
  @ApiProperty({ description: 'The UUID of the official user to add to the tournament workforce', example: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11' })
  @IsNotEmpty()
  @IsString()
  userId: string;

  @ApiPropertyOptional({ description: 'The assigned tournament role for this official', example: 'REFEREE', default: 'REFEREE' })
  @IsOptional()
  @IsString()
  role?: string;

  @ApiPropertyOptional({ description: 'Initial availability status', example: 'Available', default: 'Available' })
  @IsOptional()
  @IsString()
  status?: string;
}
