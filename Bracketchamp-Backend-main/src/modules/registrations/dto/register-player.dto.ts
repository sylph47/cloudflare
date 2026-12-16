import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional } from 'class-validator';

export class RegisterPlayerDto {
  @ApiPropertyOptional({ description: 'Optional notes or comments from the player' })
  @IsString()
  @IsOptional()
  notes?: string;
}
