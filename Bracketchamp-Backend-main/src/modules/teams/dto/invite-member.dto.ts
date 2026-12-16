import { ApiProperty } from '@nestjs/swagger';
import { IsUUID, IsNotEmpty } from 'class-validator';

export class InviteMemberDto {
  @ApiProperty({ description: 'The UUID of the Player Profile to invite' })
  @IsUUID()
  @IsNotEmpty()
  playerProfileId: string;
}
