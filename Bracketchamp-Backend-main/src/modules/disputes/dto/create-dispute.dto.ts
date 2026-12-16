import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsArray, IsOptional, IsUrl } from 'class-validator';

export class CreateDisputeDto {
  @ApiProperty({ description: 'The reason for challenging the match result' })
  @IsNotEmpty()
  @IsString()
  reason: string;

  @ApiProperty({
    description: 'Evidence URL(s) supporting the dispute',
    type: [String],
    required: false,
    example: ['https://screenshot.url/evidence.png'],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @IsUrl({}, { each: true })
  evidenceUrls?: string[];
}
