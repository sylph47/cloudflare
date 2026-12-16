import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional } from 'class-validator';

export class CreateOfficialProfileDto {
  @ApiPropertyOptional({ description: 'Certification credentials' })
  @IsString()
  @IsOptional()
  certification?: string;

  @ApiPropertyOptional({ description: 'Experience description' })
  @IsString()
  @IsOptional()
  experience?: string;

  @ApiPropertyOptional({ description: 'Biography/About credentials' })
  @IsString()
  @IsOptional()
  bio?: string;
}

export class UpdateOfficialProfileDto {
  @ApiPropertyOptional({ description: 'Certification credentials' })
  @IsString()
  @IsOptional()
  certification?: string;

  @ApiPropertyOptional({ description: 'Experience description' })
  @IsString()
  @IsOptional()
  experience?: string;

  @ApiPropertyOptional({ description: 'Biography/About credentials' })
  @IsString()
  @IsOptional()
  bio?: string;
}
