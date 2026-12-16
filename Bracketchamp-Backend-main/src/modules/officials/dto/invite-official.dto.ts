import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsOptional, IsEmail, MinLength, MaxLength } from 'class-validator';

export class InviteOfficialDto {
  @ApiProperty({
    description: 'Full name or display name of the referee to invite',
    example: 'Sarah Connor',
  })
  @IsNotEmpty()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({
    description: 'Email address of the invited referee',
    example: 'sarah.connor@referees.org',
  })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({
    description: 'Phone number of the invited referee (E.164 or national format)',
    example: '+15551234567',
  })
  @IsOptional()
  @IsString()
  phoneNumber?: string;

  @ApiPropertyOptional({
    description: 'Role for this official in the tournament',
    example: 'REFEREE',
    default: 'REFEREE',
  })
  @IsOptional()
  @IsString()
  role?: string;

  @ApiPropertyOptional({
    description: 'Optional invitation note or message from organizer',
    example: 'Looking forward to having you officiate our summer championship',
  })
  @IsOptional()
  @IsString()
  notes?: string;
}
