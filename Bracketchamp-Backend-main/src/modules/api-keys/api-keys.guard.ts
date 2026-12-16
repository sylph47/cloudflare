import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ApiKeysService } from './api-keys.service';
import { Reflector } from '@nestjs/core';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    private readonly apiKeysService: ApiKeysService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    
    // 1. Try to find the API key in headers
    let apiKeyStr = request.headers['x-api-key'] as string;
    if (!apiKeyStr) {
      const authHeader = request.headers['authorization'] as string;
      if (authHeader) {
        if (authHeader.startsWith('Bearer ') || authHeader.startsWith('ApiKey ')) {
          const parts = authHeader.split(' ');
          if (parts.length === 2) {
            apiKeyStr = parts[1];
          }
        }
      }
    }

    if (!apiKeyStr) {
      throw new UnauthorizedException('Missing or invalid API Key. Provide via X-API-Key or Authorization header.');
    }

    // 2. Resolve required permission from metadata or use a default
    const requiredPermission = this.reflector.get<string>('apiKeyPermission', context.getHandler());
    
    // 3. Resolve tournamentId from request params if available
    const tournamentId = request.params.tournamentId || request.params.id || request.query.tournamentId;

    // 4. Validate key
    const permission = requiredPermission || 'tournament.read';
    const keyRecord = await this.apiKeysService.validateKeyAndPermissions(apiKeyStr, permission, tournamentId);

    if (!keyRecord) {
      throw new UnauthorizedException('Invalid API Key or insufficient permissions for this resource.');
    }

    // Attach key details and user creator to request
    request.apiKey = keyRecord;
    if (keyRecord.user) {
      request.user = keyRecord.user;
    }

    return true;
  }
}
export const SetApiKeyPermission = (permission: string) => (target: any, key?: string | symbol, descriptor?: any) => {
  Reflector.createDecorator<string>()(permission);
};
