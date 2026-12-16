import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, IsInt, Min } from 'class-validator';

export class UpdateRegistrationStatusDto {
  @ApiPropertyOptional({ description: 'Optional notes or reason for status change' })
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiPropertyOptional({ description: 'Optional seeding number for approved registrations' })
  @IsInt()
  @Min(1)
  @IsOptional()
  seed?: number;
}
