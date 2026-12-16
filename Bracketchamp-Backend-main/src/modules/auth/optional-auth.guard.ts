import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { Status } from '@prisma/client';

const STATUS_ACTIVE = (Status && Status.ACTIVE) ? Status.ACTIVE : 'ACTIVE';

@Injectable()
export class OptionalAuthGuard implements CanActivate {
  constructor(
    private readonly authService: AuthService,
    private readonly usersService: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers.authorization;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      try {
        // 1. Try Native JWT verification
        try {
          const payload = await this.authService.verifyNativeToken(token);
          if (payload && payload.sub) {
            const localUser = await this.usersService.findById(payload.sub);
            if (localUser && localUser.status === STATUS_ACTIVE) {
              request.user = localUser;
              return true;
            }
          }
        } catch {
          // Native token verification failed, fall through to Firebase
        }

        // 2. Fall back to Firebase ID token verification
        const decodedToken = await this.authService.verifyIdToken(token);
        request.firebaseUser = decodedToken;

        const localUser = await this.usersService.findByFirebaseUid(decodedToken.uid);
        if (localUser && localUser.status === STATUS_ACTIVE) {
          request.user = localUser;
        }
      } catch (error) {
        // Suppress errors and proceed as unauthenticated
      }
    }

    return true;
  }
}
