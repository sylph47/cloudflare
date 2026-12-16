import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsString, Matches, IsOptional, IsEnum } from 'class-validator';
import { Transform } from 'class-transformer';
import { OtpType } from '@prisma/client';

export class VerifyOtpDto {
  @ApiProperty({
    description: 'User email address',
    example: 'player@bracketchamp.com',
  })
  @IsEmail({}, { message: 'Invalid email address format' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  email: string;

  @ApiProperty({
    description: 'Six-digit verification code',
    example: '123456',
  })
  @IsString({ message: 'OTP must be a string' })
  @Matches(/^\d{6}$/, { message: 'OTP must be exactly 6 numeric digits' })
  otp: string;

  @ApiPropertyOptional({
    description: 'OTP type (defaults to REGISTRATION)',
    enum: OtpType,
    example: OtpType.REGISTRATION,
  })
  @IsOptional()
  @IsEnum(OtpType, { message: 'Invalid OTP type' })
  type?: OtpType;
}
