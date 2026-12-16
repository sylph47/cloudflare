import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class RejectDisputeDto {
  @ApiProperty({ description: 'Organizer notes detailing the rejection reason' })
  @IsNotEmpty()
  @IsString()
  resolutionNotes: string;
}
