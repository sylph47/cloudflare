import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsUUID, IsDateString, IsEnum } from 'class-validator';
import { ScheduleStatus } from '@prisma/client';

export class UpdateScheduleDto {
  @ApiProperty({ description: 'The UUID of the assigned venue', example: '123e4567-e89b-12d3-a456-426614174000', required: false })
  @IsOptional()
  @IsUUID()
  venueId?: string;

  @ApiProperty({ description: 'The scheduled start time in ISO 8601 format', example: '2026-07-20T10:00:00Z', required: false })
  @IsOptional()
  @IsDateString()
  scheduledStart?: string;

  @ApiProperty({ description: 'The scheduled end time in ISO 8601 format', example: '2026-07-20T12:00:00Z', required: false })
  @IsOptional()
  @IsDateString()
  scheduledEnd?: string;

  @ApiProperty({ description: 'The updated status of the schedule', enum: ScheduleStatus, required: false })
  @IsOptional()
  @IsEnum(ScheduleStatus)
  status?: ScheduleStatus;
}
