import { IsString, IsUrl, IsArray, IsEnum, IsOptional, IsBoolean, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export enum WebhookEvent {
  TOURNAMENT_CREATED = 'tournament.created',
  TOURNAMENT_UPDATED = 'tournament.updated',
  TOURNAMENT_COMPLETED = 'tournament.completed',
  REGISTRATION_APPROVED = 'registration.approved',
  REGISTRATION_REJECTED = 'registration.rejected',
  MATCH_SCHEDULED = 'match.scheduled',
  MATCH_COMPLETED = 'match.completed',
  DISPUTE_SUBMITTED = 'dispute.submitted',
  DISPUTE_RESOLVED = 'dispute.resolved',
}

export class CreateWebhookDto {
  @ApiProperty({ description: 'The ID of the tournament associated with the webhook' })
  @IsString()
  @IsNotEmpty()
  tournamentId: string;

  @ApiProperty({ description: 'The destination URL for webhook payloads' })
  @IsUrl({}, { message: 'Must be a valid HTTP or HTTPS URL' })
  url: string;

  @ApiProperty({ description: 'List of events to subscribe to', enum: WebhookEvent, isArray: true })
  @IsArray()
  @IsEnum(WebhookEvent, { each: true, message: 'Must be a valid webhook event' })
  subscribedEvents: WebhookEvent[];

  @ApiProperty({ description: 'Whether the webhook is enabled', required: false, default: true })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}
