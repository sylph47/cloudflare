import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { User } from '@prisma/client';
import { Request, Response } from 'express';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { AccountLinkingService } from './account-linking.service';
import { InitiateConnectionDto } from './dto/connected-accounts.dto';

@ApiTags('Connected Accounts')
@Controller('profile/player/connections')
export class ConnectedAccountsController {
  constructor(private readonly accountLinkingService: AccountLinkingService) {}

  @Get()
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List connected external accounts for the authenticated player' })
  @ApiResponse({ status: 200, description: 'Connected account statuses retrieved successfully' })
  async listConnections(@CurrentUser() user: User) {
    if (!user) {
      throw new UnauthorizedException('Authenticated user not found.');
    }
    return this.accountLinkingService.listConnectedAccounts(user.id);
  }

  @Post(':provider/initiate')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Initiate genuine OAuth/OpenID linking flow for Discord, Steam, Twitch, or Google' })
  @ApiParam({ name: 'provider', enum: ['discord', 'steam', 'twitch', 'google'] })
  @ApiResponse({ status: 200, description: 'Authorization URL and launch URL created' })
  async initiateConnection(
    @CurrentUser() user: User,
    @Param('provider') provider: string,
    @Body() dto: InitiateConnectionDto,
  ) {
    if (!user) {
      throw new UnauthorizedException('Authenticated user not found.');
    }
    return this.accountLinkingService.initiateLink(user.id, provider, dto || {});
  }

  private isRequestHttps(req: Request): boolean {
    const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    return (
      Boolean(req.secure) ||
      forwardedProto === 'https' ||
      this.accountLinkingService.getBackendPublicUrl().startsWith('https://')
    );
  }

  @Get(':provider/launch')
  @ApiOperation({ summary: 'Bind browser CSRF cookie and redirect to external provider authorization page' })
  @ApiParam({ name: 'provider', enum: ['discord', 'steam', 'twitch', 'google'] })
  async launchConnection(
    @Param('provider') provider: string,
    @Query('ticket') ticket: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const { authorizationUrl, browserNonce } =
      await this.accountLinkingService.launchLink(provider, ticket);
    const isHttps = this.isRequestHttps(req);

    res.cookie('bt_oauth_nonce', browserNonce, {
      httpOnly: true,
      secure: isHttps,
      sameSite: isHttps ? 'none' : 'lax',
      path: '/api/v1/profile/player/connections',
      maxAge: 10 * 60 * 1000,
    });

    return res.redirect(302, authorizationUrl);
  }

  @Get(':provider/callback')
  @ApiOperation({ summary: 'Handle OAuth/OpenID verification callback from external provider' })
  @ApiParam({ name: 'provider', enum: ['discord', 'steam', 'twitch', 'google'] })
  async handleCallback(
    @Param('provider') provider: string,
    @Query() query: Record<string, any>,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const result = await this.accountLinkingService.handleCallback(
      provider,
      query,
      req.headers.cookie,
    );

    const isHttps = this.isRequestHttps(req);
    res.clearCookie('bt_oauth_nonce', {
      httpOnly: true,
      secure: isHttps,
      sameSite: isHttps ? 'none' : 'lax',
      path: '/api/v1/profile/player/connections',
    });

    // Mobile Chrome Custom Tab / ASWebAuthenticationSession redirect completion
    if (result.redirectMode === 'mobile' && result.appRedirectUri) {
      const target = new URL(result.appRedirectUri);
      target.searchParams.set('provider', result.provider.toLowerCase());
      target.searchParams.set('status', result.success ? 'success' : 'error');
      if (result.success && result.account?.externalUserId) {
        target.searchParams.set('externalUserId', String(result.account.externalUserId));
        if (result.account.username) {
          target.searchParams.set('username', String(result.account.username));
        }
      } else if (!result.success) {
        target.searchParams.set('error', result.errorCode || 'linking_failed');
        if (result.errorMessage) {
          target.searchParams.set('message', result.errorMessage);
        }
        if (typeof result.retryAfterSeconds === 'number' && result.retryAfterSeconds > 0) {
          target.searchParams.set('retryAfterSeconds', String(result.retryAfterSeconds));
        }
      }
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Referrer-Policy', 'no-referrer');
      return res.redirect(302, target.toString());
    }

    // Explicit JSON clients (e.g. non-browser API callers) can opt into JSON response
    if (req.headers.accept && req.headers.accept.includes('application/json') && !req.headers.accept.includes('text/html')) {
      const statusCode = result.success
        ? HttpStatus.OK
        : result.errorCode === 'rate_limited'
          ? HttpStatus.TOO_MANY_REQUESTS
          : result.errorCode === 'account_already_linked'
            ? HttpStatus.CONFLICT
            : HttpStatus.BAD_REQUEST;
      if (
        !result.success &&
        result.errorCode === 'rate_limited' &&
        typeof result.retryAfterSeconds === 'number' &&
        result.retryAfterSeconds > 0
      ) {
        res.setHeader('Retry-After', String(result.retryAfterSeconds));
      }
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Pragma', 'no-cache');
      return res.status(statusCode).json(result);
    }

    const html = this.accountLinkingService.renderWebCallbackHtml(result);
    return res
      .status(HttpStatus.OK)
      .setHeader('Content-Type', 'text/html; charset=utf-8')
      .setHeader('Cache-Control', 'no-store')
      .setHeader('Pragma', 'no-cache')
      .setHeader('Referrer-Policy', 'no-referrer')
      .send(html);
  }

  @Delete(':provider')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Unlink an external account from the authenticated player profile' })
  @ApiParam({ name: 'provider', enum: ['discord', 'steam', 'twitch', 'google'] })
  @ApiResponse({ status: 200, description: 'External account unlinked successfully' })
  @ApiResponse({ status: 404, description: 'No linked account found for this provider' })
  async unlinkConnection(
    @CurrentUser() user: User,
    @Param('provider') provider: string,
  ) {
    if (!user) {
      throw new UnauthorizedException('Authenticated user not found.');
    }
    return this.accountLinkingService.unlinkProvider(user.id, provider);
  }
}
