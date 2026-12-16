import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsBoolean, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { NotificationType } from '@prisma/client';

export class UpdateNotificationPreferenceDto {
  @ApiProperty({ enum: NotificationType, description: 'The event type to configure', example: 'REGISTRATION_APPROVED' })
  @IsEnum(NotificationType)
  eventType: NotificationType;

  @ApiProperty({ description: 'Whether the notification is enabled for this event', example: true })
  @IsBoolean()
  enabled: boolean;
}

export class UpdateNotificationPreferencesDto {
  @ApiProperty({ type: [UpdateNotificationPreferenceDto], description: 'List of preferences to update' })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpdateNotificationPreferenceDto)
  preferences: UpdateNotificationPreferenceDto[];
}
