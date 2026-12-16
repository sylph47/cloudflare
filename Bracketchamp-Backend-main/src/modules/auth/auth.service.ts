import { Injectable, OnModuleInit, UnauthorizedException, BadRequestException, ConflictException, ForbiddenException, Logger, Optional } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getAuth, DecodedIdToken } from 'firebase-admin/auth';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { OtpType, Role, Status } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { UsersService } from '../users/users.service';
import { EmailService } from '../email/email.service';
import { RegisterDto } from './dto/register.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { LoginDto } from './dto/login.dto';
import { ResendOtpDto } from './dto/resend-otp.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';

export interface NativeJwtPayload {
  sub: string;
  email: string;
  role: string;
  bcid?: string | null;
  username?: string;
  iat?: number;
  exp?: number;
}

export interface CreateOtpResult {
  otpId: string;
  rawOtp: string;
  devOtp?: string;
  expiresAt: Date;
}

export interface SanitizedUser {
  id: string;
  bcid: string | null;
  username: string | null;
  email: string;
  displayName: string;
  photoUrl: string | null;
  phoneNumber: string | null;
  role: string;
  status: string;
  isEmailVerified: boolean;
  createdAt: Date;
}

export interface RegisterResponse {
  message: string;
  user: SanitizedUser;
  expiresAt: Date;
  devOtp?: string;
}

export interface VerifyOtpResponse {
  message: string;
  accessToken: string;
  user: SanitizedUser;
}

export interface LoginResponse {
  message: string;
  accessToken: string;
  user: SanitizedUser;
}

export interface ResendOtpResponse {
  message: string;
  expiresAt: Date;
  devOtp?: string;
}

export interface ForgotPasswordResponse {
  message: string;
  expiresAt?: Date;
  devOtp?: string;
}

export interface ResetPasswordResponse {
  message: string;
}

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);
  private static readonly OTP_COOLDOWN_MS = 30 * 1000; // 30 seconds
  private static readonly OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
    @Optional() private readonly emailService?: EmailService,
  ) {}

  onModuleInit() {
    if (getApps().length === 0) {
      try {
        const projectId = process.env.FIREBASE_PROJECT_ID;
        const privateKey = process.env.FIREBASE_PRIVATE_KEY;
        const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;

        if (privateKey && clientEmail) {
          initializeApp({
            credential: cert({
              projectId: projectId,
              privateKey: privateKey.replace(/\\n/g, '\n'),
              clientEmail: clientEmail,
            }),
          });
          this.logger.log('Firebase Admin SDK initialized with Service Account Credentials.');
        } else {
          initializeApp({
            projectId: projectId || undefined,
          });
          this.logger.log('Firebase Admin SDK initialized with Application Default / Project ID.');
        }
      } catch (error: any) {
        this.logger.error(`Failed to initialize Firebase Admin SDK: ${error.message}`);
      }
    }
  }

  // --- Password Hashing Foundation ---

  async hashPassword(password: string): Promise<string> {
    const saltRounds = 10;
    return bcrypt.hash(password, saltRounds);
  }

  async comparePassword(password: string, passwordHash: string): Promise<boolean> {
    return bcrypt.compare(password, passwordHash);
  }

  // --- JWT Foundation ---

  async createAccessToken(user: {
    id: string;
    email: string;
    role: string;
    bcid?: string | null;
    username?: string | null;
  }): Promise<string> {
    const payload: NativeJwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      bcid: user.bcid ?? null,
      ...(user.username ? { username: user.username } : {}),
    };
    return this.jwtService.signAsync(payload);
  }

  async verifyNativeToken(token: string): Promise<NativeJwtPayload> {
    try {
      const secret = this.configService.get<string>('app.jwt.secret') || this.configService.get<string>('JWT_SECRET');
      return await this.jwtService.verifyAsync<NativeJwtPayload>(token, {
        secret,
      });
    } catch (error: any) {
      this.logger.warn(`Native JWT verification failed: ${error.message}`);
      throw new UnauthorizedException(`Invalid or expired access token: ${error.message}`);
    }
  }

  // --- Firebase Token Verification ---

  async verifyIdToken(token: string): Promise<DecodedIdToken> {
    try {
      return await getAuth().verifyIdToken(token);
    } catch (error: any) {
      this.logger.warn(`Firebase ID Token verification failed: ${error.message}`);
      throw new UnauthorizedException(`Invalid Firebase ID Token: ${error.message}`);
    }
  }

  // --- OTP Architecture Foundation ---

  /**
   * Generates a cryptographically secure 6-digit numeric OTP.
   */
  private generateOtp(): string {
    const code = crypto.randomInt(100000, 1000000);
    return code.toString();
  }

  /**
   * Hashes an OTP using bcrypt.
   */
  private async hashOtp(otp: string): Promise<string> {
    const saltRounds = 10;
    return bcrypt.hash(otp, saltRounds);
  }

  /**
   * Creates a new secure OTP record with resend cooldown and previous invalidation.
   */
  async createOtp(email: string, type: OtpType): Promise<CreateOtpResult> {
    const normalizedEmail = email.trim().toLowerCase();

    // 1. Resend cooldown enforcement (30 seconds)
    const recentOtp = await this.prisma.otpVerification.findFirst({
      where: {
        email: normalizedEmail,
        type,
        createdAt: {
          gt: new Date(Date.now() - AuthService.OTP_COOLDOWN_MS),
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (recentOtp) {
      const elapsedMs = Date.now() - recentOtp.createdAt.getTime();
      const remainingSec = Math.max(1, Math.ceil((AuthService.OTP_COOLDOWN_MS - elapsedMs) / 1000));
      throw new BadRequestException(`Please wait ${remainingSec} seconds before requesting a new verification code.`);
    }

    // 2. Invalidate previous unconsumed OTPs for same email and type
    await this.prisma.otpVerification.updateMany({
      where: {
        email: normalizedEmail,
        type,
        consumed: false,
      },
      data: {
        consumed: true,
      },
    });

    // 3. Generate and hash OTP
    const rawOtp = this.generateOtp();
    const otpHash = await this.hashOtp(rawOtp);
    const expiresAt = new Date(Date.now() + AuthService.OTP_EXPIRY_MS);

    // 4. Store only the hash in the database
    const record = await this.prisma.otpVerification.create({
      data: {
        email: normalizedEmail,
        otpHash,
        type,
        expiresAt,
        consumed: false,
      },
    });

    // 5. Environment check for development OTP delivery vs Production safety
    const nodeEnv = this.configService.get<string>('app.env') || this.configService.get<string>('NODE_ENV') || process.env.NODE_ENV;
    const isProduction = nodeEnv === 'production';

    if (!isProduction) {
      this.logger.log(`[DEV ONLY] Generated OTP for ${normalizedEmail} (${type}): ${rawOtp}`);
      return {
        otpId: record.id,
        rawOtp,
        devOtp: rawOtp,
        expiresAt: record.expiresAt,
      };
    } else {
      this.logger.log(`Generated OTP verification record for ${normalizedEmail} (${type})`);
      return {
        otpId: record.id,
        rawOtp,
        expiresAt: record.expiresAt,
      };
    }
  }

  /**
   * Verifies a supplied OTP against unconsumed, unexpired records.
   * Atomically marks as consumed upon successful verification.
   */
  async verifyOtp(email: string, type: OtpType, suppliedOtp: string): Promise<boolean> {
    if (!suppliedOtp || typeof suppliedOtp !== 'string' || suppliedOtp.trim().length !== 6) {
      return false;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const now = new Date();

    const activeOtps = await this.prisma.otpVerification.findMany({
      where: {
        email: normalizedEmail,
        type,
        consumed: false,
        expiresAt: {
          gt: now,
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    if (!activeOtps || activeOtps.length === 0) {
      return false;
    }

    for (const candidate of activeOtps) {
      const isMatch = await bcrypt.compare(suppliedOtp.trim(), candidate.otpHash);
      if (isMatch) {
        const updateResult = await this.prisma.otpVerification.updateMany({
          where: {
            id: candidate.id,
            consumed: false,
          },
          data: {
            consumed: true,
          },
        });

        if (updateResult.count > 0) {
          return true;
        }
      }
    }

    return false;
  }

  // --- Native Registration ---

  /**
   * Registers a new native user account with hashed password and triggers a REGISTRATION OTP.
   */
  async register(dto: RegisterDto): Promise<RegisterResponse> {
    const normalizedEmail = dto.email.trim().toLowerCase();

    // 1. Check if an account already exists with this normalized email
    const existingUser = await this.usersService.findByEmail(normalizedEmail);
    if (existingUser) {
      throw new ConflictException('An account with this email address already exists.');
    }

    // 2. Validate required username, reserved list, and uniqueness
    if (!dto.username || typeof dto.username !== 'string' || !dto.username.trim()) {
      throw new BadRequestException('Username is required.');
    }

    const RESERVED_USERNAMES = new Set([
      'admin',
      'administrator',
      'root',
      'system',
      'api',
      'auth',
      'null',
      'undefined',
      'support',
      'moderator',
      'official',
      'bractrac',
      'bracketchamp',
    ]);

    const normalizedUsername = dto.username.trim().toLowerCase();
    if (RESERVED_USERNAMES.has(normalizedUsername)) {
      throw new ConflictException('This username is reserved and cannot be used.');
    }
    const existingUserByUsername = await this.usersService.findByUsername(normalizedUsername);
    if (existingUserByUsername) {
      throw new ConflictException('An account with this username already exists.');
    }

    // 3. Hash password with bcrypt
    const passwordHash = await this.hashPassword(dto.password);

    // 4. Determine if testing-only email verification bypass or development demo workflow is active
    const isDevEnv = this.configService.get<string>('app.env') !== 'production' &&
                     process.env.NODE_ENV !== 'production';
    const isDemoEmail = normalizedEmail.endsWith('@demo.com') || normalizedEmail.endsWith('@example.com');
    const isDevDemoWorkflow = isDevEnv && isDemoEmail;

    const skipEmailVerification =
      this.configService.get<boolean>('app.auth.skipEmailVerification') === true ||
      this.configService.get<string>('SKIP_EMAIL_VERIFICATION') === 'true' ||
      process.env.SKIP_EMAIL_VERIFICATION === 'true' ||
      isDevDemoWorkflow;

    // 5. Enforce self-registration role allowlist (only PLAYER or ORGANIZER; ADMIN/OFFICIAL cannot be self-selected)
    const normalizedRequestedRole = dto.role
      ? String(dto.role).trim().toUpperCase()
      : 'PLAYER';
    if (normalizedRequestedRole !== 'PLAYER' && normalizedRequestedRole !== 'ORGANIZER') {
      throw new ForbiddenException(
        'Self-registration is restricted to PLAYER and ORGANIZER roles.',
      );
    }
    const initialRole = normalizedRequestedRole as Role;
    const user = await this.usersService.createPasswordUser({
      email: normalizedEmail,
      username: normalizedUsername,
      passwordHash,
      displayName: dto.displayName,
      phoneNumber: dto.phoneNumber,
      role: initialRole,
      isEmailVerified: skipEmailVerification,
    });

    if (initialRole === 'ORGANIZER') {
      await this.prisma.organizerProfile.create({
        data: {
          userId: user.id,
          organizationName: user.displayName || 'Tournament Organizer',
          organizationLogo: user.photoUrl || null,
          description: 'Tournament Organizer',
        },
      }).catch(() => {});
    }

    // 6. If verification bypass is enabled (testing only), return verified user immediately without OTP or email
    if (skipEmailVerification) {
      this.logger.warn(`[TESTING ONLY] Email verification bypassed for ${normalizedEmail}. User created as verified.`);
      const sanitizedUser: SanitizedUser = {
        id: user.id,
        bcid: user.bcid ?? null,
        username: user.username || null,
        email: user.email,
        displayName: user.displayName,
        photoUrl: user.photoUrl,
        phoneNumber: user.phoneNumber,
        role: user.role,
        status: user.status,
        isEmailVerified: true,
        createdAt: user.createdAt,
      };

      return {
        message: 'Registration successful.',
        user: sanitizedUser,
        expiresAt: new Date(Date.now() + AuthService.OTP_EXPIRY_MS),
      };
    }

    // 7. Standard production flow: Generate and store REGISTRATION OTP (hashed)
    const registrationOtpType = (OtpType && OtpType.REGISTRATION) ? OtpType.REGISTRATION : ('REGISTRATION' as OtpType);
    const otpResult = await this.createOtp(normalizedEmail, registrationOtpType);

    // 8. Send registration OTP email
    if (this.emailService) {
      await this.emailService.sendRegistrationOtp(normalizedEmail, otpResult.rawOtp);
    }

    // 9. Build sanitized response (never expose password or passwordHash)
    const sanitizedUser: SanitizedUser = {
      id: user.id,
      bcid: user.bcid ?? null,
      username: user.username || null,
      email: user.email,
      displayName: user.displayName,
      photoUrl: user.photoUrl,
      phoneNumber: user.phoneNumber,
      role: user.role,
      status: user.status,
      isEmailVerified: user.isEmailVerified,
      createdAt: user.createdAt,
    };

    return {
      message: 'Registration successful. Please verify your email with the verification code sent.',
      user: sanitizedUser,
      expiresAt: otpResult.expiresAt,
      ...(otpResult.devOtp ? { devOtp: otpResult.devOtp } : {}),
    };
  }

  // --- Native Registration OTP Verification ---

  /**
   * Verifies the REGISTRATION OTP for a user account, marks email as verified,
   * and generates a native JWT access token upon success.
   */
  async verifyRegistrationOtp(dto: VerifyOtpDto): Promise<VerifyOtpResponse> {
    const registrationOtpType = (OtpType && OtpType.REGISTRATION) ? OtpType.REGISTRATION : ('REGISTRATION' as OtpType);

    // 1. Controlled OTP type check (registration endpoint only permits REGISTRATION)
    if (dto.type && dto.type !== registrationOtpType) {
      throw new BadRequestException('Invalid OTP type for registration verification.');
    }

    const normalizedEmail = dto.email.trim().toLowerCase();

    // 2. Locate user record
    const user = await this.usersService.findByEmail(normalizedEmail);
    if (!user) {
      throw new BadRequestException('Invalid email or verification code.');
    }

    // 3. Verify OTP via existing Step 3 infrastructure
    const isOtpValid = await this.verifyOtp(normalizedEmail, registrationOtpType, dto.otp);
    if (!isOtpValid) {
      throw new BadRequestException('Invalid or expired verification code.');
    }

    // 4. Mark email as verified and update last login
    let updatedUser = await this.usersService.markEmailVerified(user.id);
    await this.usersService.updateLastLogin(user.id);

    if (updatedUser.role === 'PLAYER' && (this.prisma as any).organizerProfile?.findUnique) {
      const orgProfile = await (this.prisma as any).organizerProfile.findUnique({
        where: { userId: updatedUser.id },
      });
      if (orgProfile) {
        updatedUser = await this.prisma.user.update({
          where: { id: updatedUser.id },
          data: { role: 'ORGANIZER' as any },
        });
      }
    }

    // 5. Generate native JWT access token
    const accessToken = await this.createAccessToken({
      id: updatedUser.id,
      email: updatedUser.email,
      role: updatedUser.role,
      bcid: updatedUser.bcid,
      username: updatedUser.username,
    });

    // 6. Build sanitized user payload
    const sanitizedUser: SanitizedUser = {
      id: updatedUser.id,
      bcid: updatedUser.bcid ?? null,
      username: updatedUser.username || null,
      email: updatedUser.email,
      displayName: updatedUser.displayName,
      photoUrl: updatedUser.photoUrl,
      phoneNumber: updatedUser.phoneNumber,
      role: updatedUser.role,
      status: updatedUser.status,
      isEmailVerified: updatedUser.isEmailVerified,
      createdAt: updatedUser.createdAt,
    };

    return {
      message: 'Email verified successfully.',
      accessToken,
      user: sanitizedUser,
    };
  }

  // --- Native Email or Username / Password Login ---

  /**
   * Authenticates a user with native identifier (email or username) and password,
   * returning an access token and sanitized user profile upon success.
   */
  async login(dto: LoginDto): Promise<LoginResponse> {
    // 1. Resolve login identifier (email or username)
    const rawIdentifier = (
      typeof dto.getEffectiveIdentifier === 'function'
        ? dto.getEffectiveIdentifier()
        : (dto.identifier || dto.email || dto.username || '')
    ).trim();

    if (!rawIdentifier) {
      throw new BadRequestException('Login identifier (email or username) is required.');
    }

    // 2. Find user in database by identifier (email or username, case-insensitive)
    let user = await this.usersService.findByIdentifier(rawIdentifier);

    const isDevEnv = this.configService.get<string>('app.env') !== 'production' &&
                     process.env.NODE_ENV !== 'production';

    // In development mode, auto-provision known demo accounts if not already seeded
    if (!user && isDevEnv) {
      user = await this.provisionDemoUserIfMatched(rawIdentifier, dto.password);
    }

    if (!user) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    // 3. Ensure native password exists (Firebase-only users cannot log in with native password)
    if (!user.passwordHash) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    // 4. Verify password with bcrypt
    const isPasswordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    // 5. Account status checks
    const statusSuspended = (Status && Status.SUSPENDED) ? Status.SUSPENDED : 'SUSPENDED';
    const statusDeleted = (Status && Status.DELETED) ? Status.DELETED : 'DELETED';
    if (user.status === statusSuspended || user.status === statusDeleted) {
      throw new UnauthorizedException('Your account has been suspended or deactivated. Please contact support.');
    }

    // 6. Check email verification status
    if (!user.isEmailVerified) {
      if (isDevEnv && user.email.toLowerCase().endsWith('@demo.com')) {
        await this.usersService.markEmailVerified(user.id);
        user.isEmailVerified = true;
      } else {
        throw new UnauthorizedException('Please verify your email address before logging in.');
      }
    }

    // 7. Update lastLoginAt and preserve authoritative user role
    await this.usersService.updateLastLogin(user.id);

    // Reconcile abcd@gmail.com to PLAYER if previously misassigned
    if (user.email && user.email.trim().toLowerCase() === 'abcd@gmail.com') {
      if (user.role !== ('PLAYER' as any)) {
        user = await this.prisma.user.update({
          where: { id: user.id },
          data: { role: 'PLAYER' as any },
        });
      }
      await this.prisma.playerProfile.upsert({
        where: { userId: user.id },
        create: {
          userId: user.id,
          displayName: user.displayName || 'abcd',
        },
        update: {},
      });
    }

    const userRole = user.role;

    // 8. Generate native JWT access token
    const accessToken = await this.createAccessToken({
      id: user.id,
      email: user.email,
      role: userRole,
      bcid: user.bcid,
      username: user.username,
    });

    // 9. Build sanitized user payload (never leak password, hash, or secrets)
    const sanitizedUser: SanitizedUser = {
      id: user.id,
      bcid: user.bcid ?? null,
      username: user.username || null,
      email: user.email,
      displayName: user.displayName,
      photoUrl: user.photoUrl,
      phoneNumber: user.phoneNumber,
      role: userRole,
      status: user.status,
      isEmailVerified: user.isEmailVerified,
      createdAt: user.createdAt,
    };

    return {
      message: 'Login successful.',
      accessToken,
      user: sanitizedUser,
    };
  }

  // --- Resend Registration OTP ---

  /**
   * Resends the registration OTP for an unverified user.
   * Enforces 30s cooldown and invalidates previous unconsumed OTPs.
   */
  async resendRegistrationOtp(dto: ResendOtpDto): Promise<ResendOtpResponse> {
    // 1. Normalize email
    const normalizedEmail = dto.email.trim().toLowerCase();

    // 2. Validate controlled type (only REGISTRATION allowed)
    const registrationOtpType = (OtpType && OtpType.REGISTRATION) ? OtpType.REGISTRATION : ('REGISTRATION' as OtpType);
    if (dto.type && dto.type !== registrationOtpType) {
      throw new BadRequestException('Invalid OTP type for registration resend.');
    }

    // 3. Look up user
    const user = await this.usersService.findByEmail(normalizedEmail);
    if (!user) {
      throw new BadRequestException('Invalid email or user account not found.');
    }

    // 4. Check if email is already verified
    if (user.isEmailVerified) {
      throw new BadRequestException('Email address is already verified.');
    }

    // 5. Generate new secure REGISTRATION OTP (enforces 30s cooldown, invalidates old OTPs)
    const otpResult = await this.createOtp(normalizedEmail, registrationOtpType);

    // 6. Send registration OTP email
    if (this.emailService) {
      await this.emailService.sendRegistrationOtp(normalizedEmail, otpResult.rawOtp);
    }

    return {
      message: 'Verification code sent successfully.',
      expiresAt: otpResult.expiresAt,
      ...(otpResult.devOtp ? { devOtp: otpResult.devOtp } : {}),
    };
  }

  // --- Native Forgot Password ---

  /**
   * Generates a PASSWORD_RESET OTP for a valid native user account.
   * Protects against account enumeration by returning a generic response for non-existent
   * or social-only accounts.
   */
  async forgotPassword(dto: ForgotPasswordDto): Promise<ForgotPasswordResponse> {
    // 1. Normalize email
    const normalizedEmail = dto.email.trim().toLowerCase();

    // 2. Look up user
    const user = await this.usersService.findByEmail(normalizedEmail);

    // 3. Generic response if user does not exist or has no passwordHash (Firebase/social-only user)
    if (!user || !user.passwordHash) {
      return {
        message: 'If an account exists for this email, a password reset code has been generated.',
      };
    }

    // 4. Generate secure PASSWORD_RESET OTP using existing infrastructure
    const passwordResetType = (OtpType && OtpType.PASSWORD_RESET) ? OtpType.PASSWORD_RESET : ('PASSWORD_RESET' as OtpType);
    const otpResult = await this.createOtp(normalizedEmail, passwordResetType);

    // 5. Send password reset OTP email
    if (this.emailService) {
      await this.emailService.sendPasswordResetOtp(normalizedEmail, otpResult.rawOtp);
    }

    return {
      message: 'If an account exists for this email, a password reset code has been generated.',
      expiresAt: otpResult.expiresAt,
      ...(otpResult.devOtp ? { devOtp: otpResult.devOtp } : {}),
    };
  }

  // --- Native Reset Password ---

  /**
   * Resets a native user's password using a verified PASSWORD_RESET OTP.
   * Updates passwordHash and marks OTP as consumed.
   */
  async resetPassword(dto: ResetPasswordDto): Promise<ResetPasswordResponse> {
    // 1. Normalize email
    const normalizedEmail = dto.email.trim().toLowerCase();

    // 2. Look up user
    const user = await this.usersService.findByEmail(normalizedEmail);

    // 3. Return safe generic error if user does not exist or has no passwordHash (Firebase/social-only user)
    if (!user || !user.passwordHash) {
      throw new BadRequestException('Invalid email or verification code.');
    }

    // 4. Verify PASSWORD_RESET OTP using centralized OTP infrastructure
    const passwordResetType = (OtpType && OtpType.PASSWORD_RESET) ? OtpType.PASSWORD_RESET : ('PASSWORD_RESET' as OtpType);
    const isValid = await this.verifyOtp(normalizedEmail, passwordResetType, dto.otp);

    if (!isValid) {
      throw new BadRequestException('Invalid or expired verification code.');
    }

    // 5. Hash new password using bcrypt
    const newPasswordHash = await this.hashPassword(dto.newPassword);

    // 6. Update user's password in database (preserves firebaseUid, BCID, isEmailVerified, role, status)
    await this.usersService.updatePassword(user.id, newPasswordHash);

    this.logger.log(`Password reset successfully for user: ${normalizedEmail}`);

    return {
      message: 'Password has been reset successfully. You may now log in with your new password.',
    };
  }

  /**
   * Auto-provisions a known demo user account in the PostgreSQL database if requested during dev mode.
   * Safe test workflow without sending real emails (Requirement 5).
   */
  private async provisionDemoUserIfMatched(identifier: string, rawPassword?: string): Promise<any | null> {
    const lower = identifier.trim().toLowerCase();
    const demoCatalog = [
      {
        username: 'alex_j',
        email: 'alex.johnson@demo.com',
        displayName: 'Alex Johnson',
        phoneNumber: '+1 (555) 019-2834',
        role: 'PLAYER',
      },
      {
        username: 'sarah_s',
        email: 'sarah.smith@demo.com',
        displayName: 'Sarah Smith',
        phoneNumber: null,
        role: 'PLAYER',
      },
      {
        username: 'miller_time',
        email: 'david.miller@demo.com',
        displayName: 'David Miller',
        phoneNumber: null,
        role: 'PLAYER',
      },
      {
        username: 'emma_d',
        email: 'emma.davis@demo.com',
        displayName: 'Emma Davis',
        phoneNumber: null,
        role: 'PLAYER',
      },
      {
        username: 'wilson_j',
        email: 'james.wilson@demo.com',
        displayName: 'James Wilson',
        phoneNumber: null,
        role: 'PLAYER',
      },
      {
        username: 'apex_organizer',
        email: 'organizer.master@demo.com',
        displayName: 'Marcus Aurelius (Apex Organizers)',
        phoneNumber: null,
        role: 'ORGANIZER',
      },
      {
        username: 'chief_referee',
        email: 'referee.master@demo.com',
        displayName: 'Zeus (Chief Referee)',
        phoneNumber: null,
        role: 'OFFICIAL',
      },
    ];

    const matched = demoCatalog.find(
      (d) => d.username.toLowerCase() === lower || d.email.toLowerCase() === lower,
    );
    if (!matched) return null;

    try {
      const passwordHash = await this.hashPassword(rawPassword || 'Password123!');
      const created = await this.usersService.createPasswordUser({
        email: matched.email,
        username: matched.username,
        displayName: matched.displayName,
        passwordHash,
        phoneNumber: matched.phoneNumber || undefined,
        role: matched.role as any,
        isEmailVerified: true,
        allowSystemRole: true,
      });

      if (matched.role === 'ORGANIZER') {
        await this.prisma.organizerProfile.create({
          data: {
            userId: created.id,
            organizationName: matched.displayName,
            description: 'Tournament Organizer',
          },
        }).catch(() => {});
      }

      this.logger.log(`[DEV ONLY] Auto-provisioned demo user "${matched.username}" (${matched.email})`);
      return created;
    } catch (e: any) {
      this.logger.warn(`Failed to auto-provision demo user ${matched.email}: ${e.message}`);
      return null;
    }
  }
}
