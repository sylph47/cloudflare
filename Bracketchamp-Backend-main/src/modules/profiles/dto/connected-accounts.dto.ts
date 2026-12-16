import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';

export class InitiateConnectionDto {
  @ApiPropertyOptional({
    description: 'Client flow mode: web popup or mobile custom tab / deep link',
    enum: ['web', 'mobile'],
    default: 'web',
  })
  @IsOptional()
  @IsIn(['web', 'mobile'])
  clientType?: 'web' | 'mobile';

  @ApiPropertyOptional({
    description: 'Allowlisted app deep-link redirect URI for mobile custom tab callbacks',
  })
  @IsOptional()
  @IsString()
  redirectUri?: string;

  @ApiPropertyOptional({
    description: 'Allowlisted web origin for popup postMessage completion',
  })
  @IsOptional()
  @IsString()
  webOrigin?: string;
}

export class ConnectionStatusDto {
  @ApiProperty({ enum: ['DISCORD', 'STEAM', 'TWITCH', 'GOOGLE'] })
  provider: string;

  @ApiProperty()
  connected: boolean;

  @ApiPropertyOptional({ nullable: true })
  externalUserId: string | null;

  @ApiPropertyOptional({ nullable: true })
  username: string | null;

  @ApiPropertyOptional({ nullable: true })
  displayName: string | null;

  @ApiPropertyOptional({ nullable: true })
  avatarUrl: string | null;

  @ApiPropertyOptional({ nullable: true })
  verifiedAt: Date | null;

  @ApiProperty()
  configured: boolean;
}
