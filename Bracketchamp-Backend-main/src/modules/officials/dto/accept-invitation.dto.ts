import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class AcceptInvitationDto {
  @ApiPropertyOptional({
    description: 'Cryptographically secure invitation token received via email/link',
    example: 'd9f82419a71bd670b42f6236bb872658e453be129995570bb129fae150a04918',
  })
  @IsOptional()
  @IsString()
  token?: string;

  @ApiPropertyOptional({
    description: 'Alphanumeric referee invitation code (e.g. from SMS or manual code entry in Android app)',
    example: 'REF-78A4B2',
  })
  @IsOptional()
  @IsString()
  inviteCode?: string;
}
