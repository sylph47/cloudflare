import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsString, MinLength, MaxLength, IsOptional, IsIn, Matches } from 'class-validator';
import { Transform } from 'class-transformer';
import { Role } from '@prisma/client';

export const SELF_SELECTABLE_ROLES = [Role.PLAYER, Role.ORGANIZER] as const;

export class RegisterDto {
  @ApiProperty({
    description: 'User email address',
    example: 'player@bracketchamp.com',
  })
  @IsEmail({}, { message: 'Invalid email address format' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  email: string;

  @ApiProperty({
    description: 'Unique username handle (3-30 alphanumeric characters or underscores)',
    example: 'progamer_99',
  })
  @IsString({ message: 'Username must be a string' })
  @MinLength(3, { message: 'Username must be at least 3 characters long' })
  @MaxLength(30, { message: 'Username must not exceed 30 characters' })
  @Matches(/^[a-zA-Z0-9_]+$/, {
    message: 'Username may only contain letters, numbers, and underscores',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  username: string;

  @ApiProperty({
    description: 'Account password (minimum 8 characters)',
    minLength: 8,
    maxLength: 128,
    example: 'SecurePass123!',
  })
  @IsString({ message: 'Password must be a string' })
  @MinLength(8, { message: 'Password must be at least 8 characters long' })
  @MaxLength(128, { message: 'Password must not exceed 128 characters' })
  password: string;

  @ApiPropertyOptional({
    description: 'Custom display name',
    example: 'ProGamer',
  })
  @IsString()
  @IsOptional()
  @MaxLength(50, { message: 'Display name must not exceed 50 characters' })
  displayName?: string;

  @ApiPropertyOptional({
    description: 'Optional contact phone number',
    example: '+1234567890',
  })
  @IsString()
  @IsOptional()
  phoneNumber?: string;

  @ApiPropertyOptional({
    description: 'User role (PLAYER or ORGANIZER)',
    enum: [Role.PLAYER, Role.ORGANIZER],
    example: Role.PLAYER,
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsIn([Role.PLAYER, Role.ORGANIZER], {
    message: 'Self-registration is restricted to PLAYER and ORGANIZER roles.',
  })
  role?: Role;
}
