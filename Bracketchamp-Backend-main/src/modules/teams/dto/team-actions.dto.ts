import { ApiProperty } from '@nestjs/swagger';
import { IsUUID, IsNotEmpty, IsEnum } from 'class-validator';
import { TeamMemberRole } from '@prisma/client';

export class RemoveMemberDto {
  @ApiProperty({ description: 'The UUID of the Player Profile to remove' })
  @IsUUID()
  @IsNotEmpty()
  playerProfileId: string;
}

export class PromoteMemberDto {
  @ApiProperty({ description: 'The UUID of the Player Profile to promote' })
  @IsUUID()
  @IsNotEmpty()
  playerProfileId: string;

  @ApiProperty({ description: 'The new role of the member (CO_CAPTAIN or PLAYER)', enum: TeamMemberRole })
  @IsEnum(TeamMemberRole)
  @IsNotEmpty()
  role: TeamMemberRole;
}

export class TransferCaptainDto {
  @ApiProperty({ description: 'The UUID of the Player Profile to transfer ownership to' })
  @IsUUID()
  @IsNotEmpty()
  playerProfileId: string;
}
