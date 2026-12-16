import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class ResolveDisputeDto {
  @ApiProperty({ description: 'Organizer notes detailing the resolution' })
  @IsNotEmpty()
  @IsString()
  resolutionNotes: string;
}
