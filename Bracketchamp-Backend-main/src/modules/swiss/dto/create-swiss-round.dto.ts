import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, Min } from 'class-validator';

export class CreateSwissRoundDto {
  @ApiProperty({ description: 'The round number of the Swiss round to create', example: 1 })
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  roundNumber: number;
}
