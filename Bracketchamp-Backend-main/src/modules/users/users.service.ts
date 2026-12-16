import { Injectable, Logger, ConflictException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { User, Role, Status } from '@prisma/client';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(private readonly prisma: PrismaService) {}

  async findByFirebaseUid(firebaseUid: string): Promise<User | null> {
    try {
      return await this.prisma.user.findUnique({
        where: { firebaseUid },
      });
    } catch (error: any) {
      this.logger.error(`Failed to find user by firebaseUid: ${error.message}`);
      // If DB is down, return null or propagate error
      throw error;
    }
  }

  async findByUsername(username: string): Promise<User | null> {
    const normalizedUsername = username.trim().toLowerCase();
    return this.prisma.user.findFirst({
      where: {
        username: {
          equals: normalizedUsername,
          mode: 'insensitive',
        },
      },
    });
  }

  async findByIdentifier(identifier: string): Promise<User | null> {
    const normalized = identifier.trim().toLowerCase();
    return this.prisma.user.findFirst({
      where: {
        OR: [
          {
            email: {
              equals: normalized,
              mode: 'insensitive',
            },
          },
          {
            username: {
              equals: normalized,
              mode: 'insensitive',
            },
          },
        ],
      },
    });
  }

  async findByEmail(email: string): Promise<User | null> {
    const normalizedEmail = email.trim().toLowerCase();
    return this.prisma.user.findFirst({
      where: {
        email: {
          equals: normalizedEmail,
          mode: 'insensitive',
        },
      },
    });
  }

  async findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({
      where: { id },
    });
  }

  async createOrSyncUser(data: {
    firebaseUid: string;
    email: string;
    displayName: string;
    photoUrl?: string | null;
    phoneNumber?: string | null;
    role?: Role;
  }): Promise<User> {
    const requestedRole = data.role ? String(data.role).trim().toUpperCase() : undefined;
    if (requestedRole && requestedRole !== 'PLAYER' && requestedRole !== 'ORGANIZER') {
      throw new ForbiddenException('Account sync only permits PLAYER or ORGANIZER roles.');
    }

    // 1. Check if user already exists
    const existingUser = await this.findByFirebaseUid(data.firebaseUid);
    if (existingUser) {
      // Preserve existing role; only promote PLAYER -> ORGANIZER when explicitly requested
      let targetRole = existingUser.role;
      if (existingUser.email && existingUser.email.trim().toLowerCase() === 'abcd@gmail.com') {
        targetRole = Role.PLAYER;
      } else if (existingUser.role === Role.PLAYER && requestedRole === 'ORGANIZER') {
        targetRole = Role.ORGANIZER;
      }

      // Update last login timestamp and profile details
      const updated = await this.prisma.user.update({
        where: { id: existingUser.id },
        data: {
          lastLoginAt: new Date(),
          displayName: data.displayName || existingUser.displayName,
          photoUrl: data.photoUrl || existingUser.photoUrl,
          phoneNumber: data.phoneNumber || existingUser.phoneNumber,
          role: targetRole,
        },
      });

      // Ensure organizer profile exists if role is ORGANIZER
      if (targetRole === Role.ORGANIZER) {
        const orgProfile = await this.prisma.organizerProfile.findUnique({
          where: { userId: updated.id },
        });
        if (!orgProfile) {
          await this.prisma.organizerProfile.create({
            data: {
              userId: updated.id,
              organizationName: updated.displayName || 'Tournament Organizer',
              organizationLogo: updated.photoUrl || null,
              description: 'Tournament Organizer',
            },
          }).catch(() => {});
        }
      }

      return updated;
    }

    // 2. Create new user (no BCID generated, bcid = null; only PLAYER or ORGANIZER)
    const initialRole = (requestedRole || ((Role && Role.PLAYER) ? Role.PLAYER : 'PLAYER')) as Role;
    const syncUsername = (data as any).username ? (data as any).username.trim().toLowerCase() : undefined;
    if (syncUsername) {
      const existingUserByUsername = await this.findByUsername(syncUsername);
      if (existingUserByUsername) {
        throw new ConflictException('A user with this username already exists');
      }
    }

    try {
      const newUser = await this.prisma.user.create({
        data: {
          firebaseUid: data.firebaseUid,
          bcid: null,
          username: syncUsername || `fb_${data.firebaseUid.substring(0, 12).toLowerCase()}`,
          email: data.email,
          displayName: data.displayName || data.email.split('@')[0],
          photoUrl: data.photoUrl || null,
          phoneNumber: data.phoneNumber || null,
          role: initialRole,
          status: (Status && Status.ACTIVE) ? Status.ACTIVE : ('ACTIVE' as Status),
          lastLoginAt: new Date(),
        },
      });

      // If registered as ORGANIZER, auto-provision the initial OrganizerProfile
      if (initialRole === Role.ORGANIZER) {
        await this.prisma.organizerProfile.create({
          data: {
            userId: newUser.id,
            organizationName: newUser.displayName || 'Tournament Organizer',
            organizationLogo: newUser.photoUrl || null,
            description: 'Tournament Organizer',
          },
        }).catch(() => {});
      }

      return newUser;
    } catch (error: any) {
      if (error.code === 'P2002' && error.meta?.target?.includes('email')) {
        throw new ConflictException('A user with this email address already exists');
      }
      if (error.code === 'P2002' && error.meta?.target?.includes('username')) {
        throw new ConflictException('A user with this username already exists');
      }
      this.logger.error(`Failed to create user in database: ${error.message}`);
      throw error;
    }
  }

  async createPasswordUser(data: {
    email: string;
    passwordHash: string;
    username: string;
    displayName?: string;
    photoUrl?: string | null;
    phoneNumber?: string | null;
    role?: Role;
    isEmailVerified?: boolean;
    bcid?: string | null;
    allowSystemRole?: boolean;
  }): Promise<User> {
    const requestedRole = data.role ? String(data.role).trim().toUpperCase() : 'PLAYER';
    if (requestedRole === 'ADMIN') {
      throw new ForbiddenException('ADMIN role cannot be assigned during user registration.');
    }
    if (requestedRole !== 'PLAYER' && requestedRole !== 'ORGANIZER') {
      if (!(data.allowSystemRole && requestedRole === 'OFFICIAL')) {
        throw new ForbiddenException('Self-registration is restricted to PLAYER and ORGANIZER roles.');
      }
    }

    const normalizedEmail = data.email.trim().toLowerCase();

    // Check if user with this email already exists
    const existing = await this.findByEmail(normalizedEmail);
    if (existing) {
      throw new ConflictException('A user with this email address already exists');
    }

    if (!data.username || !data.username.trim()) {
      throw new BadRequestException('Username is required');
    }

    const normalizedUsername = data.username.trim().toLowerCase();
    const existingUsername = await this.findByUsername(normalizedUsername);
    if (existingUsername) {
      throw new ConflictException('A user with this username already exists');
    }

    try {
      return await this.prisma.user.create({
        data: {
          email: normalizedEmail,
          passwordHash: data.passwordHash,
          bcid: data.bcid || null,
          username: normalizedUsername,
          displayName: data.displayName || normalizedEmail.split('@')[0],
          photoUrl: data.photoUrl || null,
          phoneNumber: data.phoneNumber || null,
          role: requestedRole as Role,
          status: (Status && Status.ACTIVE) ? Status.ACTIVE : ('ACTIVE' as Status),
          isEmailVerified: data.isEmailVerified ?? false,
          lastLoginAt: new Date(),
        },
      });
    } catch (error: any) {
      if (error.code === 'P2002' && error.meta?.target?.includes('email')) {
        throw new ConflictException('A user with this email address already exists');
      }
      if (error.code === 'P2002' && error.meta?.target?.includes('username')) {
        throw new ConflictException('A user with this username already exists');
      }
      this.logger.error(`Failed to create password user in database: ${error.message}`);
      throw error;
    }
  }

  async updatePassword(userId: string, passwordHash: string): Promise<User> {
    return this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });
  }

  async markEmailVerified(userId: string): Promise<User> {
    return this.prisma.user.update({
      where: { id: userId },
      data: { isEmailVerified: true },
    });
  }

  async updateLastLogin(userId: string): Promise<User> {
    return this.prisma.user.update({
      where: { id: userId },
      data: { lastLoginAt: new Date() },
    });
  }
}
