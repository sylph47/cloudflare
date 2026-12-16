import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsUUID, IsString, IsOptional } from 'class-validator';

export class RegisterTeamDto {
  @ApiProperty({ description: 'The UUID of the team (placeholder for future Team module)' })
  @IsUUID()
  teamId: string;

  @ApiPropertyOptional({ description: 'Optional notes or comments from the team' })
  @IsString()
  @IsOptional()
  notes?: string;
}
