import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MinLength, ValidateIf } from 'class-validator';
import { Transform } from 'class-transformer';

export class LoginDto {
  @ApiPropertyOptional({
    description: 'User login identifier (email address or username)',
    example: 'player@bracketchamp.com',
  })
  @ValidateIf((o: LoginDto) => !o.email && !o.username)
  @IsString({ message: 'Identifier must be a string' })
  @MinLength(1, { message: 'Login identifier (email or username) is required' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  identifier?: string;

  @ApiPropertyOptional({
    description: 'User email address or username (legacy / backward compatibility field)',
    example: 'player@bracketchamp.com',
  })
  @IsOptional()
  @IsString({ message: 'Email must be a string' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  email?: string;

  @ApiPropertyOptional({
    description: 'User username or email (client compatibility field)',
    example: 'pro_gamer',
  })
  @IsOptional()
  @IsString({ message: 'Username must be a string' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  username?: string;

  @ApiProperty({
    description: 'Account password',
    example: 'SecurePass123!',
  })
  @IsString({ message: 'Password must be a string' })
  @MinLength(1, { message: 'Password is required' })
  password: string;

  getEffectiveIdentifier(): string {
    const raw = this.identifier || this.email || this.username || '';
    return raw.trim();
  }
}

