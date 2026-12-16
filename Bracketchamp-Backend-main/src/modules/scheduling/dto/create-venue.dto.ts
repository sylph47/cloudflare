import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsOptional } from 'class-validator';

export class CreateVenueDto {
  @ApiProperty({ description: 'The name of the venue', example: 'Main Stage' })
  @IsNotEmpty()
  @IsString()
  name: string;

  @ApiProperty({ description: 'The physical or virtual location of the venue', example: 'Hall A, Booth 12' })
  @IsNotEmpty()
  @IsString()
  location: string;

  @ApiProperty({ description: 'Optional description of the venue', example: 'Equipped with pro PCs', required: false })
  @IsOptional()
  @IsString()
  description?: string;
}
