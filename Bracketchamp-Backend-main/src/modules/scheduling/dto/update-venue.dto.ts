import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class UpdateVenueDto {
  @ApiProperty({ description: 'The name of the venue', example: 'Main Stage', required: false })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({ description: 'The physical or virtual location of the venue', example: 'Hall A, Booth 12', required: false })
  @IsOptional()
  @IsString()
  location?: string;

  @ApiProperty({ description: 'Optional description of the venue', example: 'Equipped with pro PCs', required: false })
  @IsOptional()
  @IsString()
  description?: string;
}
