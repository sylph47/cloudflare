import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class RejectScoreSubmissionDto {
  @ApiProperty({
    description: 'Reason for rejecting the score submission',
    example: 'Scores do not match screenshot evidence or rules',
  })
  @IsString()
  @IsNotEmpty()
  reason: string;
}
