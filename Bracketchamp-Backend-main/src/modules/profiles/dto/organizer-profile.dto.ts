import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, IsUrl } from 'class-validator';

export class CreateOrganizerProfileDto {
  @ApiProperty({ description: 'Organization Name' })
  @IsString()
  organizationName: string;

  @ApiPropertyOptional({ description: 'Organization Logo URL' })
  @IsString()
  @IsOptional()
  organizationLogo?: string;

  @ApiPropertyOptional({ description: 'Website URL' })
  @IsString()
  @IsOptional()
  website?: string;

  @ApiPropertyOptional({ description: 'Organization description' })
  @IsString()
  @IsOptional()
  description?: string;
}

export class UpdateOrganizerProfileDto {
  @ApiPropertyOptional({ description: 'Organization Name' })
  @IsString()
  @IsOptional()
  organizationName?: string;

  @ApiPropertyOptional({ description: 'Organization Logo URL' })
  @IsString()
  @IsOptional()
  organizationLogo?: string;

  @ApiPropertyOptional({ description: 'Website URL' })
  @IsString()
  @IsOptional()
  website?: string;

  @ApiPropertyOptional({ description: 'Organization description' })
  @IsString()
  @IsOptional()
  description?: string;
}
