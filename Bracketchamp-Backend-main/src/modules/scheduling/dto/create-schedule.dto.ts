import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsUUID, IsDateString, IsOptional, IsEnum } from 'class-validator';
import { ScheduleStatus } from '@prisma/client';

export class CreateScheduleDto {
  @ApiProperty({ description: 'The UUID of the assigned venue', example: '123e4567-e89b-12d3-a456-426614174000' })
  @IsNotEmpty()
  @IsUUID()
  venueId: string;

  @ApiProperty({ description: 'The scheduled start time in ISO 8601 format', example: '2026-07-20T10:00:00Z' })
  @IsNotEmpty()
  @IsDateString()
  scheduledStart: string;

  @ApiProperty({ description: 'The scheduled end time in ISO 8601 format', example: '2026-07-20T12:00:00Z' })
  @IsNotEmpty()
  @IsDateString()
  scheduledEnd: string;

  @ApiProperty({ description: 'The initial status of the schedule', enum: ScheduleStatus, required: false, default: ScheduleStatus.SCHEDULED })
  @IsOptional()
  @IsEnum(ScheduleStatus)
  status?: ScheduleStatus;
}
