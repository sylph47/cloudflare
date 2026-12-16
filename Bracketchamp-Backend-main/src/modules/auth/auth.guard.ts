import { CanActivate, ExecutionContext, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { Status } from '@prisma/client';

const STATUS_ACTIVE = (Status && Status.ACTIVE) ? Status.ACTIVE : 'ACTIVE';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(UsersService) private readonly usersService: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing or invalid Authorization header. Expected Bearer <Token>.');
    }

    const token = authHeader.split(' ')[1];

    // 1. Try Native JWT verification
    try {
      const payload = await this.authService.verifyNativeToken(token);
      if (payload && payload.sub) {
        const localUser = await this.usersService.findById(payload.sub);
        if (!localUser) {
          throw new UnauthorizedException('Invalid or expired authentication token.');
        }

        if (localUser.status !== STATUS_ACTIVE) {
          throw new UnauthorizedException('Your account has been suspended or deactivated. Please contact support.');
        }

        request.user = localUser;
        return true;
      }
    } catch (nativeError) {
      if (
        nativeError instanceof UnauthorizedException &&
        nativeError.message.includes('suspended or deactivated')
      ) {
        throw nativeError;
      }
    }

    // 2. Fall back to Firebase ID token verification
    try {
      const decodedToken = await this.authService.verifyIdToken(token);
      request.firebaseUser = decodedToken;

      const localUser = await this.usersService.findByFirebaseUid(decodedToken.uid);
      request.user = localUser;

      const isSyncEndpoint = typeof request.url === 'string' && request.url.includes('/auth/sync');
      if (!localUser && !isSyncEndpoint) {
        throw new UnauthorizedException(
          'User profile has not been synchronized with the database. Please call /auth/sync first.',
        );
      }

      if (localUser && localUser.status !== STATUS_ACTIVE) {
        throw new UnauthorizedException('Your account has been suspended or deactivated. Please contact support.');
      }

      return true;
    } catch (firebaseError) {
      if (firebaseError instanceof UnauthorizedException) {
        if (
          firebaseError.message.includes('/auth/sync') ||
          firebaseError.message.includes('suspended or deactivated')
        ) {
          throw firebaseError;
        }
      }
      throw new UnauthorizedException('Invalid or expired authentication token.');
    }
  }
}
