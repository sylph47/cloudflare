import { Controller, Get, Post, UseGuards, Req, Body, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiProperty } from '@nestjs/swagger';
import { AuthGuard } from './auth.guard';
import { CurrentUser } from './current-user.decorator';
import { AuthService, RegisterResponse, VerifyOtpResponse, LoginResponse, ResendOtpResponse, ForgotPasswordResponse, ResetPasswordResponse } from './auth.service';
import { UsersService } from '../users/users.service';
import { User, Role } from '@prisma/client';
import { IsString, IsOptional, IsIn } from 'class-validator';
import { Transform } from 'class-transformer';
import { RegisterDto } from './dto/register.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { LoginDto } from './dto/login.dto';
import { ResendOtpDto } from './dto/resend-otp.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { PrismaService } from '../../database/prisma.service';

export class SyncUserDto {
  @ApiProperty({ description: 'Optional custom display name', required: false })
  @IsString()
  @IsOptional()
  displayName?: string;

  @ApiProperty({ description: 'Optional custom profile photo URL', required: false })
  @IsString()
  @IsOptional()
  photoUrl?: string;

  @ApiProperty({ description: 'Optional custom phone number', required: false })
  @IsString()
  @IsOptional()
  phoneNumber?: string;

  @ApiProperty({ description: 'Optional user role (PLAYER or ORGANIZER)', required: false, enum: [Role.PLAYER, Role.ORGANIZER] })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsIn([Role.PLAYER, Role.ORGANIZER], {
    message: 'Only PLAYER or ORGANIZER roles can be selected during account sync.',
  })
  role?: Role;
}

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly usersService: UsersService,
    private readonly prisma: PrismaService,
  ) {}

  @Post('register')
  @ApiOperation({ summary: 'Register a new native user account with email and password' })
  @ApiResponse({ status: 201, description: 'User registered successfully and OTP generated' })
  @ApiResponse({ status: 400, description: 'Invalid input or OTP cooldown active' })
  @ApiResponse({ status: 409, description: 'An account with this email already exists' })
  async register(@Body() registerDto: RegisterDto): Promise<RegisterResponse> {
    return this.authService.register(registerDto);
  }

  @Post('verify-otp')
  @ApiOperation({ summary: 'Verify registration OTP and activate native user account' })
  @ApiResponse({ status: 200, description: 'OTP verified successfully and access token returned' })
  @ApiResponse({ status: 400, description: 'Invalid, expired, or consumed OTP code' })
  async verifyOtp(@Body() verifyOtpDto: VerifyOtpDto): Promise<VerifyOtpResponse> {
    return this.authService.verifyRegistrationOtp(verifyOtpDto);
  }

  @Post('resend-otp')
  @ApiOperation({ summary: 'Resend registration verification OTP' })
  @ApiResponse({ status: 200, description: 'New verification OTP generated and dispatched' })
  @ApiResponse({ status: 400, description: 'User not found, already verified, or cooldown active' })
  async resendOtp(@Body() resendOtpDto: ResendOtpDto): Promise<ResendOtpResponse> {
    return this.authService.resendRegistrationOtp(resendOtpDto);
  }

  @Post('login')
  @ApiOperation({ summary: 'Authenticate native user with email or username and password' })
  @ApiResponse({ status: 200, description: 'User authenticated successfully and access token returned' })
  @ApiResponse({ status: 401, description: 'Invalid credentials or unverified email' })
  async login(@Body() loginDto: LoginDto): Promise<LoginResponse> {
    return this.authService.login(loginDto);
  }

  @Post('forgot-password')
  @ApiOperation({ summary: 'Initiate password reset flow by requesting a reset OTP code' })
  @ApiResponse({ status: 200, description: 'Password reset request processed' })
  @ApiResponse({ status: 400, description: 'Invalid input or OTP cooldown active' })
  async forgotPassword(@Body() forgotPasswordDto: ForgotPasswordDto): Promise<ForgotPasswordResponse> {
    return this.authService.forgotPassword(forgotPasswordDto);
  }

  @Post('reset-password')
  @ApiOperation({ summary: 'Reset user password using a verified OTP' })
  @ApiResponse({ status: 200, description: 'Password reset successfully' })
  @ApiResponse({ status: 400, description: 'Invalid or expired OTP code, or invalid password' })
  async resetPassword(@Body() resetPasswordDto: ResetPasswordDto): Promise<ResetPasswordResponse> {
    return this.authService.resetPassword(resetPasswordDto);
  }

  @Get('me')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get current authenticated user's local profile" })
  @ApiResponse({ status: 200, description: 'Profile retrieved successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getMe(@CurrentUser() user: User): Promise<User> {
    if (!user) {
      throw new UnauthorizedException('User local profile not found.');
    }
    // Reconcile abcd@gmail.com or player accounts: ensure player identity is preserved
    if (user.email && user.email.trim().toLowerCase() === 'abcd@gmail.com') {
      if (user.role !== Role.PLAYER) {
        user = await this.prisma.user.update({
          where: { id: user.id },
          data: { role: Role.PLAYER },
        });
      }
      // Ensure PlayerProfile exists
      await this.prisma.playerProfile.upsert({
        where: { userId: user.id },
        create: {
          userId: user.id,
          displayName: user.displayName || 'abcd',
        },
        update: {},
      });
    }

    return user;
  }

  @Post('sync')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Synchronize Firebase authenticated user to local database' })
  @ApiResponse({ status: 201, description: 'User synchronized successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async syncUser(@Req() req: any, @Body() body: SyncUserDto): Promise<User> {
    const firebaseUser = req.firebaseUser;
    if (!firebaseUser) {
      throw new UnauthorizedException('No Firebase authenticated user found.');
    }

    const normalizedRole = body.role ? String(body.role).trim().toUpperCase() : undefined;
    if (normalizedRole && normalizedRole !== Role.PLAYER && normalizedRole !== Role.ORGANIZER) {
      throw new ForbiddenException('Only PLAYER or ORGANIZER roles can be selected during account sync.');
    }

    return this.usersService.createOrSyncUser({
      firebaseUid: firebaseUser.uid,
      email: firebaseUser.email || '',
      displayName: body.displayName || firebaseUser.name || firebaseUser.email?.split('@')[0] || 'BracTrac User',
      photoUrl: body.photoUrl || firebaseUser.picture || null,
      phoneNumber: body.phoneNumber || firebaseUser.phone_number || null,
      role: normalizedRole as Role | undefined,
    });
  }
}
