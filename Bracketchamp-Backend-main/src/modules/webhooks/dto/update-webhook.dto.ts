import { IsUrl, IsArray, IsEnum, IsOptional, IsBoolean } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { WebhookEvent } from './create-webhook.dto';

export class UpdateWebhookDto {
  @ApiProperty({ description: 'The destination URL for webhook payloads', required: false })
  @IsOptional()
  @IsUrl({}, { message: 'Must be a valid HTTP or HTTPS URL' })
  url?: string;

  @ApiProperty({ description: 'List of events to subscribe to', enum: WebhookEvent, isArray: true, required: false })
  @IsOptional()
  @IsArray()
  @IsEnum(WebhookEvent, { each: true, message: 'Must be a valid webhook event' })
  subscribedEvents?: WebhookEvent[];

  @ApiProperty({ description: 'Whether the webhook is enabled', required: false })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}
