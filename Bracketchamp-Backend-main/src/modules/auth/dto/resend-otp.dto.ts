import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsEnum } from 'class-validator';
import { Transform } from 'class-transformer';
import { OtpType } from '@prisma/client';

export class ResendOtpDto {
  @ApiProperty({
    description: 'User email address',
    example: 'player@bracketchamp.com',
  })
  @IsEmail({}, { message: 'Invalid email address format' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  email: string;

  @ApiPropertyOptional({
    description: 'OTP type (defaults to REGISTRATION)',
    enum: OtpType,
    example: OtpType.REGISTRATION,
  })
  @IsOptional()
  @IsEnum(OtpType, { message: 'Invalid OTP type' })
  type?: OtpType;
}
