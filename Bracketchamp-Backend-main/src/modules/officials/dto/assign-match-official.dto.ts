import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsOptional } from 'class-validator';

export class AssignMatchOfficialDto {
  @ApiProperty({ description: 'The UUID of the official to assign to this match (TournamentOfficial ID or User ID)', example: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22' })
  @IsNotEmpty()
  @IsString()
  officialId: string;

  @ApiPropertyOptional({ description: 'The officiating role in this match', example: 'MAIN_REFEREE', default: 'MAIN_REFEREE' })
  @IsOptional()
  @IsString()
  role?: string;
}
