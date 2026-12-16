import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ConnectedAccountProvider } from '@prisma/client';
import * as crypto from 'crypto';
import { PrismaService } from '../../database/prisma.service';
import { InitiateConnectionDto } from './dto/connected-accounts.dto';

export const SUPPORTED_PROVIDERS: ConnectedAccountProvider[] = [
  'DISCORD',
  'STEAM',
  'TWITCH',
  'GOOGLE',
];

export interface VerifiedExternalIdentity {
  provider: ConnectedAccountProvider;
  externalUserId: string;
  externalUsername: string | null;
  externalDisplayName: string | null;
  externalAvatarUrl: string | null;
}

export interface HttpFetchHeadersLike {
  get?(name: string): string | null | undefined;
  [key: string]: any;
}

export interface HttpFetchLike {
  (url: string, init?: RequestInit): Promise<{
    ok: boolean;
    status: number;
    headers?: HttpFetchHeadersLike;
    json(): Promise<any>;
    text(): Promise<string>;
  }>;
}

class ExternalProviderRateLimitException extends HttpException {
  constructor(
    message: string,
    public readonly retryAfterSeconds: number | null,
  ) {
    super(message, HttpStatus.TOO_MANY_REQUESTS);
  }
}

interface JwkCacheEntry {
  keys: any[];
  expiresAt: number;
}

@Injectable()
export class AccountLinkingService {
  private readonly logger = new Logger(AccountLinkingService.name);
  private static readonly SESSION_TTL_MS = 10 * 60 * 1000; // 10 minutes
  private googleJwksCache: JwkCacheEntry | null = null;
  private readonly fetchImpl: HttpFetchLike;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly configService?: ConfigService,
    @Optional() fetchOverride?: HttpFetchLike,
  ) {
    this.fetchImpl = fetchOverride || (globalThis.fetch.bind(globalThis) as HttpFetchLike);
  }

  parseProvider(providerParam: string): ConnectedAccountProvider {
    const normalized = String(providerParam || '').trim().toUpperCase();
    if (
      normalized === 'DISCORD' ||
      normalized === 'STEAM' ||
      normalized === 'TWITCH' ||
      normalized === 'GOOGLE'
    ) {
      return normalized as ConnectedAccountProvider;
    }
    throw new BadRequestException(
      `Unsupported connection provider "${providerParam}". Supported providers: discord, steam, twitch, google.`,
    );
  }

  private sha256(value: string): string {
    return crypto.createHash('sha256').update(value).digest('hex');
  }

  private constantTimeEqualHex(a: string | null | undefined, b: string | null | undefined): boolean {
    if (!a || !b || a.length !== b.length) return false;
    try {
      return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
    } catch {
      return false;
    }
  }

  private getEnv(key: string, fallback = ''): string {
    const fromConfig = this.configService?.get<string>(key);
    if (fromConfig !== undefined && fromConfig !== null && String(fromConfig).trim() !== '') {
      return String(fromConfig).trim();
    }
    const fromProcess = process.env[key];
    return fromProcess ? String(fromProcess).trim() : fallback;
  }

  getBackendPublicUrl(): string {
    const configured =
      this.getEnv('app.urls.backendPublicUrl') ||
      this.getEnv('BACKEND_PUBLIC_URL') ||
      this.getEnv('APP_URL');
    if (configured) {
      return configured.replace(/\/+$/, '');
    }
    const port = this.getEnv('PORT', '3000');
    return `http://localhost:${port}`;
  }

  private getFrontendBaseUrl(): string {
    const configured =
      this.getEnv('app.urls.frontendUrl') ||
      this.getEnv('FRONTEND_URL') ||
      this.getEnv('APP_BASE_URL');
    if (configured) {
      return configured.replace(/\/+$/, '');
    }
    return 'http://localhost:5173';
  }

  private getAllowedMobileSchemes(): string[] {
    const raw =
      this.configService?.get<string[]>('app.urls.mobileOAuthRedirectSchemes') ||
      (this.getEnv('MOBILE_OAUTH_REDIRECT_SCHEMES', 'bractrac://,bracketchamp://')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean));
    return raw;
  }

  private getProviderCallbackUrl(provider: ConnectedAccountProvider): string {
    const lower = provider.toLowerCase();
    const override =
      provider === 'DISCORD'
        ? this.getEnv('app.oauth.discord.redirectUri') || this.getEnv('DISCORD_REDIRECT_URI')
        : provider === 'TWITCH'
          ? this.getEnv('app.oauth.twitch.redirectUri') || this.getEnv('TWITCH_REDIRECT_URI')
          : provider === 'GOOGLE'
            ? this.getEnv('app.oauth.google.redirectUri') || this.getEnv('GOOGLE_OAUTH_REDIRECT_URI')
            : this.getEnv('app.oauth.steam.returnTo') || this.getEnv('STEAM_OPENID_RETURN_TO');
    if (override) {
      return override.replace(/\/+$/, '');
    }
    return `${this.getBackendPublicUrl()}/api/v1/profile/player/connections/${lower}/callback`;
  }

  isProviderConfigured(provider: ConnectedAccountProvider): boolean {
    if (provider === 'STEAM') {
      const nodeEnv = this.getEnv('NODE_ENV', 'development').toLowerCase();
      if (nodeEnv === 'production') {
        return Boolean(
          this.getEnv('app.urls.backendPublicUrl') ||
            this.getEnv('BACKEND_PUBLIC_URL') ||
            this.getEnv('APP_URL') ||
            this.getEnv('STEAM_OPENID_RETURN_TO'),
        );
      }
      // Steam OpenID 2.0 requires only a valid return_to/realm URL (no client secret needed)
      return Boolean(this.getBackendPublicUrl());
    }
    const { clientId, clientSecret } = this.getOAuthCredentials(provider);
    return Boolean(clientId && clientSecret);
  }

  private getOAuthCredentials(provider: ConnectedAccountProvider): {
    clientId: string;
    clientSecret: string;
  } {
    if (provider === 'DISCORD') {
      return {
        clientId: this.getEnv('app.oauth.discord.clientId') || this.getEnv('DISCORD_CLIENT_ID'),
        clientSecret:
          this.getEnv('app.oauth.discord.clientSecret') || this.getEnv('DISCORD_CLIENT_SECRET'),
      };
    }
    if (provider === 'TWITCH') {
      return {
        clientId: this.getEnv('app.oauth.twitch.clientId') || this.getEnv('TWITCH_CLIENT_ID'),
        clientSecret:
          this.getEnv('app.oauth.twitch.clientSecret') || this.getEnv('TWITCH_CLIENT_SECRET'),
      };
    }
    if (provider === 'GOOGLE') {
      return {
        clientId:
          this.getEnv('app.oauth.google.clientId') || this.getEnv('GOOGLE_OAUTH_CLIENT_ID'),
        clientSecret:
          this.getEnv('app.oauth.google.clientSecret') ||
          this.getEnv('GOOGLE_OAUTH_CLIENT_SECRET'),
      };
    }
    return { clientId: '', clientSecret: '' };
  }

  private resolveSafeWebOrigin(requestedOrigin?: string): string {
    const fallbackOrigin = (() => {
      try {
        return new URL(this.getFrontendBaseUrl()).origin;
      } catch {
        return 'http://localhost:5173';
      }
    })();

    if (!requestedOrigin) {
      return fallbackOrigin;
    }

    try {
      const parsed = new URL(requestedOrigin);
      const allowedOrigins = new Set<string>([fallbackOrigin]);
      try {
        allowedOrigins.add(new URL(this.getBackendPublicUrl()).origin);
      } catch {}

      const configuredCors =
        this.configService?.get<string[]>('app.urls.corsAllowedOrigins') ||
        this.getEnv('CORS_ALLOWED_ORIGINS')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      for (const candidate of configuredCors) {
        try {
          allowedOrigins.add(new URL(candidate).origin);
        } catch {
          // Ignore malformed entry
        }
      }

      const nodeEnv = this.getEnv('NODE_ENV', 'development');
      const isLocalOrigin =
        parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';

      if (allowedOrigins.has(parsed.origin) || (nodeEnv !== 'production' && isLocalOrigin)) {
        return parsed.origin;
      }
    } catch {
      throw new BadRequestException('Invalid webOrigin provided.');
    }

    throw new BadRequestException('Provided webOrigin is not allowlisted.');
  }

  private resolveSafeAppRedirectUri(requestedUri?: string): string | null {
    if (!requestedUri) return null;
    const trimmed = requestedUri.trim();
    if (!trimmed || /[\r\n\0]/.test(trimmed)) {
      throw new BadRequestException('Invalid redirectUri provided.');
    }

    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new BadRequestException('Provided redirectUri is not a valid URI.');
    }

    if (parsed.username || parsed.password) {
      throw new BadRequestException('Provided redirectUri must not contain embedded credentials.');
    }

    const allowedSchemes = this.getAllowedMobileSchemes().map((s) =>
      s.replace(/\/+$/, '').toLowerCase(),
    );
    if (allowedSchemes.includes(parsed.protocol.toLowerCase())) {
      return parsed.toString();
    }

    try {
      const frontendOrigin = new URL(this.getFrontendBaseUrl()).origin;
      const backendOrigin = new URL(this.getBackendPublicUrl()).origin;
      if (parsed.origin === frontendOrigin || parsed.origin === backendOrigin) {
        return parsed.toString();
      }
    } catch {
      // fall through
    }
    throw new BadRequestException('Provided redirectUri is not an allowlisted redirect URI.');
  }

  private async ensurePlayerProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { playerProfile: true },
    });

    if (!user) {
      throw new UnauthorizedException('Authenticated user account not found.');
    }

    if (user.playerProfile) {
      return user.playerProfile;
    }

    return this.prisma.playerProfile.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        displayName: user.displayName || user.username || 'BracTrac Player',
        avatar: user.photoUrl || null,
      },
      update: {},
    });
  }

  async listConnectedAccounts(userId: string) {
    const profile = await this.ensurePlayerProfile(userId);
    const rows = await this.prisma.connectedAccount.findMany({
      where: { playerProfileId: profile.id },
      orderBy: { createdAt: 'asc' },
    });
    return this.formatConnectedAccountsResponse(rows);
  }

  formatConnectedAccountsResponse(rows: any[]) {
    const byProvider = new Map<string, any>();
    for (const row of rows || []) {
      byProvider.set(row.provider, row);
    }

    const providers: Record<string, any> = {};
    const linked: any[] = [];

    for (const provider of SUPPORTED_PROVIDERS) {
      const match = byProvider.get(provider);
      const entry = match
        ? {
            provider,
            connected: true,
            externalUserId: match.externalUserId,
            username: match.externalUsername ?? null,
            displayName: match.externalDisplayName ?? null,
            avatarUrl: match.externalAvatarUrl ?? null,
            verifiedAt: match.verifiedAt ?? match.createdAt ?? null,
            configured: this.isProviderConfigured(provider),
          }
        : {
            provider,
            connected: false,
            externalUserId: null,
            username: null,
            displayName: null,
            avatarUrl: null,
            verifiedAt: null,
            configured: this.isProviderConfigured(provider),
          };
      providers[provider] = entry;
      if (match) {
        linked.push(entry);
      }
    }

    return {
      linked,
      providers,
    };
  }

  private buildPkceChallenge(codeVerifier: string): string {
    return crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  }

  private deriveOidcNonce(stateHash: string): string {
    return crypto.createHash('sha256').update(`oidc-nonce:${stateHash}`).digest('base64url');
  }

  private buildProviderAuthorizationUrl(params: {
    provider: ConnectedAccountProvider;
    rawState: string;
    stateHash: string;
    codeVerifier: string;
  }): string {
    const { provider, rawState, stateHash, codeVerifier } = params;
    const callbackUrl = this.getProviderCallbackUrl(provider);

    if (provider === 'DISCORD') {
      const { clientId } = this.getOAuthCredentials('DISCORD');
      const authParams = new URLSearchParams({
        response_type: 'code',
        client_id: clientId,
        scope: 'identify',
        state: rawState,
        redirect_uri: callbackUrl,
        code_challenge: this.buildPkceChallenge(codeVerifier),
        code_challenge_method: 'S256',
        prompt: 'consent',
      });
      return `https://discord.com/oauth2/authorize?${authParams.toString()}`;
    }

    if (provider === 'TWITCH') {
      const { clientId } = this.getOAuthCredentials('TWITCH');
      const authParams = new URLSearchParams({
        response_type: 'code',
        client_id: clientId,
        redirect_uri: callbackUrl,
        state: rawState,
        force_verify: 'true',
      });
      return `https://id.twitch.tv/oauth2/authorize?${authParams.toString()}`;
    }

    if (provider === 'GOOGLE') {
      const { clientId } = this.getOAuthCredentials('GOOGLE');
      const authParams = new URLSearchParams({
        response_type: 'code',
        client_id: clientId,
        redirect_uri: callbackUrl,
        scope: 'openid profile',
        state: rawState,
        nonce: this.deriveOidcNonce(stateHash),
        code_challenge: this.buildPkceChallenge(codeVerifier),
        code_challenge_method: 'S256',
        prompt: 'select_account',
      });
      return `https://accounts.google.com/o/oauth2/v2/auth?${authParams.toString()}`;
    }

    // STEAM OpenID 2.0
    const realm =
      this.getEnv('app.oauth.steam.realm') ||
      this.getEnv('STEAM_OPENID_REALM') ||
      `${this.getBackendPublicUrl()}/`;
    const returnToUrl = new URL(callbackUrl);
    returnToUrl.searchParams.set('state', rawState);

    const openIdParams = new URLSearchParams({
      'openid.ns': 'http://specs.openid.net/auth/2.0',
      'openid.mode': 'checkid_setup',
      'openid.return_to': returnToUrl.toString(),
      'openid.realm': realm,
      'openid.identity': 'http://specs.openid.net/auth/2.0/identifier_select',
      'openid.claimed_id': 'http://specs.openid.net/auth/2.0/identifier_select',
    });
    return `https://steamcommunity.com/openid/login?${openIdParams.toString()}`;
  }

  async initiateLink(
    userId: string,
    providerParam: string,
    dto: InitiateConnectionDto = {},
  ) {
    const provider = this.parseProvider(providerParam);

    if (!this.isProviderConfigured(provider)) {
      const missingVars =
        provider === 'DISCORD'
          ? 'DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET'
          : provider === 'TWITCH'
            ? 'TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET'
            : provider === 'GOOGLE'
              ? 'GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET'
              : 'APP_URL / BACKEND_PUBLIC_URL';
      throw new ServiceUnavailableException(
        `${provider} account linking is not configured on the server (${missingVars} required).`,
      );
    }

    const profile = await this.ensurePlayerProfile(userId);
    const redirectMode = dto.clientType === 'mobile' ? 'mobile' : 'web';
    const webOrigin = this.resolveSafeWebOrigin(dto.webOrigin);
    const appRedirectUri =
      redirectMode === 'mobile' ? this.resolveSafeAppRedirectUri(dto.redirectUri) : null;

    if (redirectMode === 'mobile' && !appRedirectUri) {
      throw new BadRequestException(
        'redirectUri is required when initiating mobile external account linking.',
      );
    }

    // Opportunistic non-blocking cleanup of stale OAuthLinkSession rows expired > 24h
    const staleCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
    if (typeof (this.prisma.oAuthLinkSession as any).deleteMany === 'function') {
      void (this.prisma.oAuthLinkSession as any)
        .deleteMany({ where: { expiresAt: { lt: staleCutoff } } })
        .catch(() => {});
    }

    const placeholderStateHash = this.sha256(crypto.randomBytes(32).toString('base64url'));
    const rawLaunchTicket = crypto.randomBytes(32).toString('base64url');
    const launchTicketHash = this.sha256(rawLaunchTicket);
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + AccountLinkingService.SESSION_TTL_MS);

    await this.prisma.oAuthLinkSession.create({
      data: {
        playerProfileId: profile.id,
        provider,
        stateHash: placeholderStateHash,
        launchTicketHash,
        nonceHash: null,
        codeVerifier,
        redirectMode,
        appRedirectUri,
        webOrigin,
        expiresAt,
      },
    });

    const launchUrl = `${this.getBackendPublicUrl()}/api/v1/profile/player/connections/${provider.toLowerCase()}/launch?ticket=${encodeURIComponent(
      rawLaunchTicket,
    )}`;

    return {
      provider,
      authorizationUrl: launchUrl,
      launchUrl,
      expiresAt,
    };
  }

  async launchLink(providerParam: string, ticket: string) {
    const provider = this.parseProvider(providerParam);
    if (!ticket || typeof ticket !== 'string' || ticket.trim().length < 16) {
      throw new BadRequestException('Invalid or missing OAuth launch ticket.');
    }

    const ticketHash = this.sha256(ticket.trim());
    const now = new Date();

    const session = await this.prisma.oAuthLinkSession.findFirst({
      where: {
        launchTicketHash: ticketHash,
        provider,
        consumedAt: null,
        expiresAt: { gt: now },
      },
    });

    if (!session) {
      throw new BadRequestException('OAuth launch ticket is invalid, expired, or already used.');
    }

    // Reconstruct rawState? No! We store the launch nonce & issue a fresh single-use state on launch
    // so launchTicket never even exposes rawState before browser binding!
    const rawState = crypto.randomBytes(32).toString('base64url');
    const newStateHash = this.sha256(rawState);
    const browserNonce = crypto.randomBytes(24).toString('base64url');
    const nonceHash = this.sha256(browserNonce);
    const codeVerifier = session.codeVerifier || crypto.randomBytes(32).toString('base64url');

    const updateResult = await this.prisma.oAuthLinkSession.updateMany({
      where: {
        id: session.id,
        launchTicketHash: ticketHash,
        consumedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        launchTicketHash: null,
        stateHash: newStateHash,
        nonceHash,
        codeVerifier,
      },
    });

    if (updateResult.count === 0) {
      throw new BadRequestException('OAuth launch ticket was already consumed.');
    }

    const authorizationUrl = this.buildProviderAuthorizationUrl({
      provider,
      rawState,
      stateHash: newStateHash,
      codeVerifier,
    });

    const isHttps = this.getBackendPublicUrl().startsWith('https://');
    return {
      authorizationUrl,
      browserNonce,
      isHttps,
    };
  }

  private parseCookies(cookieHeader?: string): Record<string, string> {
    const result: Record<string, string> = {};
    if (!cookieHeader || typeof cookieHeader !== 'string') return result;
    const parts = cookieHeader.split(';');
    for (const part of parts) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      const key = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      if (key) {
        try {
          result[key] = decodeURIComponent(val);
        } catch {
          result[key] = val;
        }
      }
    }
    return result;
  }

  private extractStateFromCallback(
    provider: ConnectedAccountProvider,
    query: Record<string, any>,
  ): string | null {
    if (typeof query.state === 'string' && query.state.trim()) {
      return query.state.trim();
    }
    if (provider === 'STEAM' && typeof query['openid.return_to'] === 'string') {
      try {
        const returnToUrl = new URL(query['openid.return_to']);
        const st = returnToUrl.searchParams.get('state');
        if (st && st.trim()) {
          return st.trim();
        }
      } catch {
        return null;
      }
    }
    return null;
  }

  async handleCallback(
    providerParam: string,
    query: Record<string, any>,
    cookieHeader?: string,
  ): Promise<{
    success: boolean;
    provider: ConnectedAccountProvider;
    redirectMode: string;
    webOrigin: string;
    appRedirectUri: string | null;
    account?: any;
    errorCode?: string;
    errorMessage?: string;
    retryAfterSeconds?: number | null;
  }> {
    const provider = this.parseProvider(providerParam);
    const fallbackOrigin = this.resolveSafeWebOrigin();
    let sessionRedirectMode = 'web';
    let sessionWebOrigin = fallbackOrigin;
    let sessionAppRedirectUri: string | null = null;
    let stage: 'session_validation' | 'provider_verification' | 'persistence' =
      'session_validation';

    try {
      const rawState = this.extractStateFromCallback(provider, query);
      if (!rawState) {
        this.logger.warn(
          `External account linking callback rejected: ${JSON.stringify({
            provider,
            stage,
            errorCode: 'missing_state',
            redirectMode: sessionRedirectMode,
            hasCode: typeof query?.code === 'string' && query.code.trim().length > 0,
            hasProviderError: Boolean(query?.error),
          })}`,
        );
        return {
          success: false,
          provider,
          redirectMode: sessionRedirectMode,
          webOrigin: sessionWebOrigin,
          appRedirectUri: sessionAppRedirectUri,
          errorCode: 'missing_state',
          errorMessage: 'Missing OAuth verification state parameter.',
        };
      }

      const incomingStateHash = this.sha256(rawState);
      const now = new Date();

      const candidateSession = await this.prisma.oAuthLinkSession.findFirst({
        where: {
          stateHash: incomingStateHash,
          provider,
        },
      });

      if (!candidateSession) {
        this.logger.warn(
          `External account linking callback rejected: ${JSON.stringify({
            provider,
            stage,
            errorCode: 'invalid_state',
            redirectMode: sessionRedirectMode,
            hasCookieHeader: Boolean(cookieHeader),
          })}`,
        );
        return {
          success: false,
          provider,
          redirectMode: sessionRedirectMode,
          webOrigin: sessionWebOrigin,
          appRedirectUri: sessionAppRedirectUri,
          errorCode: 'invalid_state',
          errorMessage: 'Invalid or unknown OAuth verification state.',
        };
      }

      sessionRedirectMode = candidateSession.redirectMode || 'web';
      sessionWebOrigin = candidateSession.webOrigin || fallbackOrigin;
      sessionAppRedirectUri = candidateSession.appRedirectUri || null;

      if (
        !this.constantTimeEqualHex(candidateSession.stateHash, incomingStateHash) ||
        candidateSession.consumedAt !== null ||
        candidateSession.expiresAt <= now
      ) {
        this.logger.warn(
          `External account linking callback rejected: ${JSON.stringify({
            provider,
            stage,
            errorCode: 'expired_or_replayed_state',
            redirectMode: sessionRedirectMode,
            alreadyConsumed: candidateSession.consumedAt !== null,
            expired: candidateSession.expiresAt <= now,
          })}`,
        );
        return {
          success: false,
          provider,
          redirectMode: sessionRedirectMode,
          webOrigin: sessionWebOrigin,
          appRedirectUri: sessionAppRedirectUri,
          errorCode: 'expired_or_replayed_state',
          errorMessage: 'This linking session has expired or has already been used.',
        };
      }

      // Atomically consume session BEFORE calling provider token/auth endpoints to prevent race replays
      const consumed = await this.prisma.oAuthLinkSession.updateMany({
        where: {
          id: candidateSession.id,
          stateHash: incomingStateHash,
          consumedAt: null,
          expiresAt: { gt: now },
        },
        data: { consumedAt: now },
      });

      if (consumed.count === 0) {
        this.logger.warn(
          `External account linking callback rejected: ${JSON.stringify({
            provider,
            stage,
            errorCode: 'state_already_consumed',
            redirectMode: sessionRedirectMode,
          })}`,
        );
        return {
          success: false,
          provider,
          redirectMode: sessionRedirectMode,
          webOrigin: sessionWebOrigin,
          appRedirectUri: sessionAppRedirectUri,
          errorCode: 'state_already_consumed',
          errorMessage: 'Linking session was already consumed.',
        };
      }

      // Mandatory browser CSRF nonce verification bound via /launch endpoint
      if (!candidateSession.nonceHash) {
        this.logger.warn(
          `External account linking callback rejected: ${JSON.stringify({
            provider,
            stage,
            errorCode: 'csrf_mismatch',
            reason: 'missing_session_nonce',
            redirectMode: sessionRedirectMode,
            hasCookieHeader: Boolean(cookieHeader),
          })}`,
        );
        return {
          success: false,
          provider,
          redirectMode: sessionRedirectMode,
          webOrigin: sessionWebOrigin,
          appRedirectUri: sessionAppRedirectUri,
          errorCode: 'csrf_mismatch',
          errorMessage: 'Browser session verification failed. Please retry linking your account.',
        };
      }

      const cookies = this.parseCookies(cookieHeader);
      const cookieNonce = cookies['bt_oauth_nonce'];
      const cookieHash = cookieNonce ? this.sha256(cookieNonce) : '';
      if (!this.constantTimeEqualHex(candidateSession.nonceHash, cookieHash)) {
        this.logger.warn(
          `External account linking callback rejected: ${JSON.stringify({
            provider,
            stage,
            errorCode: 'csrf_mismatch',
            reason: cookieNonce ? 'cookie_nonce_mismatch' : 'missing_bt_oauth_nonce_cookie',
            redirectMode: sessionRedirectMode,
            hasCookieHeader: Boolean(cookieHeader),
            hasBtOauthNonceCookie: Boolean(cookieNonce),
          })}`,
        );
        return {
          success: false,
          provider,
          redirectMode: sessionRedirectMode,
          webOrigin: sessionWebOrigin,
          appRedirectUri: sessionAppRedirectUri,
          errorCode: 'csrf_mismatch',
          errorMessage: 'Browser session verification failed. Please retry linking your account.',
        };
      }

      // Handle explicit provider cancellation or denial
      if (query.error || (provider === 'STEAM' && query['openid.mode'] === 'cancel')) {
        this.logger.warn(
          `External account linking callback denied by provider: ${JSON.stringify({
            provider,
            stage,
            errorCode: String(query.error || 'access_denied'),
            redirectMode: sessionRedirectMode,
          })}`,
        );
        return {
          success: false,
          provider,
          redirectMode: sessionRedirectMode,
          webOrigin: sessionWebOrigin,
          appRedirectUri: sessionAppRedirectUri,
          errorCode: String(query.error || 'access_denied'),
          errorMessage: String(
            query.error_description || 'Account linking was cancelled or denied at the provider.',
          ),
        };
      }

      // Verify identity directly with provider
      stage = 'provider_verification';
      let verifiedIdentity: VerifiedExternalIdentity;
      if (provider === 'DISCORD') {
        verifiedIdentity = await this.verifyDiscordCallback(
          query,
          candidateSession.codeVerifier || undefined,
        );
      } else if (provider === 'TWITCH') {
        verifiedIdentity = await this.verifyTwitchCallback(query);
      } else if (provider === 'GOOGLE') {
        verifiedIdentity = await this.verifyGoogleCallback(
          query,
          candidateSession.codeVerifier || undefined,
          this.deriveOidcNonce(candidateSession.stateHash),
        );
      } else {
        verifiedIdentity = await this.verifySteamCallback(query);
      }

      stage = 'persistence';
      const saved = await this.persistVerifiedConnection(
        candidateSession.playerProfileId,
        verifiedIdentity,
      );

      this.logger.log(
        `External account linking succeeded: ${JSON.stringify({
          provider,
          stage: 'completed',
          redirectMode: sessionRedirectMode,
          playerProfileId: candidateSession.playerProfileId,
          hasExternalUserId: Boolean(saved?.externalUserId),
        })}`,
      );

      return {
        success: true,
        provider,
        redirectMode: sessionRedirectMode,
        webOrigin: sessionWebOrigin,
        appRedirectUri: sessionAppRedirectUri,
        account: {
          provider: saved.provider,
          connected: true,
          externalUserId: saved.externalUserId,
          username: saved.externalUsername ?? null,
          displayName: saved.externalDisplayName ?? null,
          avatarUrl: saved.externalAvatarUrl ?? null,
          verifiedAt: saved.verifiedAt,
        },
      };
    } catch (error: any) {
      const isRateLimited = error instanceof ExternalProviderRateLimitException;
      const retryAfterSeconds = isRateLimited ? error.retryAfterSeconds : null;
      this.logger.warn(
        `External account linking callback failed for ${provider} [stage=${stage}, redirectMode=${sessionRedirectMode}${isRateLimited ? `, errorCode=rate_limited, retryAfterSeconds=${retryAfterSeconds ?? 'unknown'}` : ''}]: ${error?.message || error}`,
      );
      const errorCode = isRateLimited
        ? 'rate_limited'
        : error instanceof ConflictException
          ? 'account_already_linked'
          : error instanceof BadRequestException
            ? 'invalid_callback'
            : 'verification_failed';
      return {
        success: false,
        provider,
        redirectMode: sessionRedirectMode,
        webOrigin: sessionWebOrigin,
        appRedirectUri: sessionAppRedirectUri,
        errorCode,
        errorMessage: error?.message || 'Failed to verify external account.',
        ...(retryAfterSeconds !== null ? { retryAfterSeconds } : {}),
      };
    }
  }

  async persistVerifiedConnection(
    playerProfileId: string,
    identity: VerifiedExternalIdentity,
  ) {
    // Enforce uniqueness: one external account cannot belong to multiple BracTrac players
    const existingByExternal = await this.prisma.connectedAccount.findUnique({
      where: {
        provider_externalUserId: {
          provider: identity.provider,
          externalUserId: identity.externalUserId,
        },
      },
    });

    if (existingByExternal && existingByExternal.playerProfileId !== playerProfileId) {
      throw new ConflictException(
        `This ${identity.provider} account is already linked to another BracTrac player.`,
      );
    }

    try {
      return await this.prisma.connectedAccount.upsert({
        where: {
          playerProfileId_provider: {
            playerProfileId,
            provider: identity.provider,
          },
        },
        create: {
          playerProfileId,
          provider: identity.provider,
          externalUserId: identity.externalUserId,
          externalUsername: identity.externalUsername,
          externalDisplayName: identity.externalDisplayName,
          externalAvatarUrl: identity.externalAvatarUrl,
          verifiedAt: new Date(),
        },
        update: {
          externalUserId: identity.externalUserId,
          externalUsername: identity.externalUsername,
          externalDisplayName: identity.externalDisplayName,
          externalAvatarUrl: identity.externalAvatarUrl,
          verifiedAt: new Date(),
        },
      });
    } catch (err: any) {
      if (err?.code === 'P2002') {
        throw new ConflictException(
          `This ${identity.provider} account is already linked to another BracTrac player.`,
        );
      }
      throw err;
    }
  }

  private getDiscordUserAgent(): string {
    const publicUrl = this.getBackendPublicUrl().replace(/[\r\n]/g, '').trim();
    return `BracTrac/1.0 (+${publicUrl})`;
  }

  private readResponseHeader(
    res: Awaited<ReturnType<HttpFetchLike>>,
    headerName: string,
  ): string | null {
    const headers = res?.headers;
    if (!headers) return null;
    if (typeof headers.get === 'function') {
      const val = headers.get(headerName);
      return typeof val === 'string' && val.trim() ? val.trim() : null;
    }
    if (typeof headers === 'object') {
      const targetLower = headerName.toLowerCase();
      for (const [k, v] of Object.entries(headers)) {
        if (k.toLowerCase() === targetLower && v !== undefined && v !== null) {
          const str = Array.isArray(v) ? String(v[0] ?? '') : String(v);
          return str.trim() || null;
        }
      }
    }
    return null;
  }

  private parseRetryAfterSeconds(
    res: Awaited<ReturnType<HttpFetchLike>>,
    parsedBody?: Record<string, any> | null,
  ): number | null {
    const parseSecondsCandidate = (raw: unknown): number | null => {
      if (typeof raw === 'number') {
        return Number.isFinite(raw) && raw > 0 ? Math.max(1, Math.ceil(raw)) : null;
      }
      if (typeof raw !== 'string') return null;
      const trimmed = raw.trim();
      if (!trimmed) return null;
      if (/^\d+(\.\d+)?$/.test(trimmed)) {
        const numeric = Number(trimmed);
        return Number.isFinite(numeric) && numeric > 0
          ? Math.max(1, Math.ceil(numeric))
          : null;
      }
      const parsedDateMs = Date.parse(trimmed);
      if (Number.isFinite(parsedDateMs)) {
        const diffSec = Math.ceil((parsedDateMs - Date.now()) / 1000);
        return diffSec > 0 ? diffSec : null;
      }
      return null;
    };

    const retryAfterHeader = this.readResponseHeader(res, 'retry-after');
    const fromRetryAfter = parseSecondsCandidate(retryAfterHeader);
    if (fromRetryAfter !== null) return fromRetryAfter;

    const resetAfterHeader = this.readResponseHeader(res, 'x-ratelimit-reset-after');
    const fromResetAfter = parseSecondsCandidate(resetAfterHeader);
    if (fromResetAfter !== null) return fromResetAfter;

    const fromBody = parseSecondsCandidate(parsedBody?.retry_after);
    if (fromBody !== null) return fromBody;

    return null;
  }

  private async readSafeDiscordErrorDiagnostics(res: Awaited<ReturnType<HttpFetchLike>>) {
    let rawText = '';
    try {
      rawText = await res.text();
    } catch {
      rawText = '';
    }

    let parsed: Record<string, any> | null = null;
    if (rawText && rawText.trim()) {
      try {
        const jsonVal = JSON.parse(rawText);
        if (jsonVal && typeof jsonVal === 'object') {
          parsed = jsonVal;
        }
      } catch {
        parsed = null;
      }
    } else {
      try {
        const jsonVal = await res.json();
        if (jsonVal && typeof jsonVal === 'object') {
          parsed = jsonVal;
        }
      } catch {
        parsed = null;
      }
    }

    let nonJsonHint: string | null = null;
    if (!parsed && rawText && rawText.trim()) {
      const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(rawText);
      const cfCodeMatch = /Error\s+(10\d{2})\b/i.exec(rawText);
      if (cfCodeMatch) {
        nonJsonHint = `cloudflare_error_${cfCodeMatch[1]}`;
      } else if (titleMatch?.[1]) {
        nonJsonHint = titleMatch[1].replace(/\s+/g, ' ').trim().slice(0, 100);
      } else if (/cloudflare/i.test(rawText)) {
        nonJsonHint = 'cloudflare_non_json_response';
      } else {
        nonJsonHint = `non_json_response(len=${rawText.length})`;
      }
    }

    const cfRayHeader = this.readResponseHeader(res, 'cf-ray');
    const retryAfterSeconds = this.parseRetryAfterSeconds(res, parsed);
    const rateLimitScope = this.readResponseHeader(res, 'x-ratelimit-scope');
    const rateLimitGlobalHeader = this.readResponseHeader(res, 'x-ratelimit-global');
    const rateLimitBucket = this.readResponseHeader(res, 'x-ratelimit-bucket');
    const isGlobalRateLimit =
      rateLimitGlobalHeader === 'true' ||
      parsed?.global === true ||
      rateLimitScope === 'global';

    return {
      httpStatus: res.status,
      error: typeof parsed?.error === 'string' ? parsed.error : null,
      errorDescription:
        typeof parsed?.error_description === 'string' ? parsed.error_description : null,
      discordCode:
        parsed?.code !== undefined && parsed?.code !== null ? parsed.code : null,
      discordMessage: typeof parsed?.message === 'string' ? parsed.message : null,
      cfRay: cfRayHeader || null,
      retryAfterSeconds,
      rateLimitScope,
      rateLimitBucket,
      isGlobalRateLimit,
      nonJsonHint,
    };
  }

  private buildDiscordRateLimitMessage(retryAfterSeconds: number | null): string {
    if (typeof retryAfterSeconds === 'number' && retryAfterSeconds > 0) {
      return `Discord is temporarily rate-limiting authentication requests. Please wait about ${retryAfterSeconds} second${retryAfterSeconds === 1 ? '' : 's'} and try again.`;
    }
    return 'Discord is temporarily rate-limiting authentication requests. Please wait a minute and try again.';
  }

  private async verifyDiscordCallback(
    query: Record<string, any>,
    codeVerifier?: string,
  ): Promise<VerifiedExternalIdentity> {
    const code = typeof query.code === 'string' ? query.code.trim() : '';
    if (!code) {
      throw new BadRequestException('Missing Discord authorization code.');
    }

    const { clientId, clientSecret } = this.getOAuthCredentials('DISCORD');
    if (!clientId || !clientSecret) {
      throw new ServiceUnavailableException('Discord OAuth credentials are not configured.');
    }

    const redirectUri = this.getProviderCallbackUrl('DISCORD');
    const userAgent = this.getDiscordUserAgent();
    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      ...(codeVerifier ? { code_verifier: codeVerifier } : {}),
    });

    let tokenRes: Awaited<ReturnType<HttpFetchLike>>;
    try {
      tokenRes = await this.fetchImpl('https://discord.com/api/oauth2/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
          'User-Agent': userAgent,
        },
        body: body.toString(),
      });
    } catch (err: any) {
      this.logger.warn(
        `Discord token exchange network failure: ${JSON.stringify({
          stage: 'token_exchange',
          redirectUri,
          hasClientId: Boolean(clientId),
          hasClientSecret: Boolean(clientSecret),
          hasCodeVerifier: Boolean(codeVerifier),
          errorMessage: err?.message || String(err),
        })}`,
      );
      throw new BadRequestException('Failed to exchange Discord authorization code.');
    }

    if (!tokenRes.ok) {
      const diag = await this.readSafeDiscordErrorDiagnostics(tokenRes);
      this.logger.warn(
        `Discord token exchange failed: ${JSON.stringify({
          stage: 'token_exchange',
          httpStatus: diag.httpStatus,
          error: diag.error,
          errorDescription: diag.errorDescription,
          discordCode: diag.discordCode,
          discordMessage: diag.discordMessage,
          cfRay: diag.cfRay,
          retryAfterSeconds: diag.retryAfterSeconds,
          rateLimitScope: diag.rateLimitScope,
          rateLimitBucket: diag.rateLimitBucket,
          isGlobalRateLimit: diag.isGlobalRateLimit,
          nonJsonHint: diag.nonJsonHint,
          redirectUri,
          hasClientId: Boolean(clientId),
          hasClientSecret: Boolean(clientSecret),
          hasCodeVerifier: Boolean(codeVerifier),
        })}`,
      );
      if (tokenRes.status === 429) {
        throw new ExternalProviderRateLimitException(
          this.buildDiscordRateLimitMessage(diag.retryAfterSeconds),
          diag.retryAfterSeconds,
        );
      }
      throw new BadRequestException('Failed to exchange Discord authorization code.');
    }

    let tokenData: any;
    try {
      tokenData = await tokenRes.json();
    } catch (err: any) {
      this.logger.warn(
        `Discord token response JSON parse failure: ${JSON.stringify({
          stage: 'token_exchange',
          httpStatus: tokenRes.status,
          errorMessage: err?.message || String(err),
        })}`,
      );
      throw new BadRequestException('Failed to exchange Discord authorization code.');
    }

    const accessToken = tokenData?.access_token;
    if (!accessToken) {
      this.logger.warn(
        `Discord token response missing access_token: ${JSON.stringify({
          stage: 'token_exchange',
          httpStatus: tokenRes.status,
          error: typeof tokenData?.error === 'string' ? tokenData.error : null,
          errorDescription:
            typeof tokenData?.error_description === 'string'
              ? tokenData.error_description
              : null,
          hasAccessToken: false,
          tokenType: typeof tokenData?.token_type === 'string' ? tokenData.token_type : null,
        })}`,
      );
      throw new BadRequestException('Discord token response did not contain an access token.');
    }

    let userRes: Awaited<ReturnType<HttpFetchLike>>;
    try {
      userRes = await this.fetchImpl('https://discord.com/api/users/@me', {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
          'User-Agent': userAgent,
        },
      });
    } catch (err: any) {
      this.logger.warn(
        `Discord /users/@me network failure: ${JSON.stringify({
          stage: 'user_identity',
          errorMessage: err?.message || String(err),
        })}`,
      );
      throw new BadRequestException('Failed to fetch verified Discord user identity.');
    }

    if (!userRes.ok) {
      const diag = await this.readSafeDiscordErrorDiagnostics(userRes);
      this.logger.warn(
        `Discord /users/@me request failed: ${JSON.stringify({
          stage: 'user_identity',
          httpStatus: diag.httpStatus,
          discordCode: diag.discordCode,
          discordMessage: diag.discordMessage,
          error: diag.error,
          errorDescription: diag.errorDescription,
          cfRay: diag.cfRay,
          retryAfterSeconds: diag.retryAfterSeconds,
          rateLimitScope: diag.rateLimitScope,
          rateLimitBucket: diag.rateLimitBucket,
          isGlobalRateLimit: diag.isGlobalRateLimit,
          nonJsonHint: diag.nonJsonHint,
        })}`,
      );
      if (userRes.status === 429) {
        throw new ExternalProviderRateLimitException(
          this.buildDiscordRateLimitMessage(diag.retryAfterSeconds),
          diag.retryAfterSeconds,
        );
      }
      throw new BadRequestException('Failed to fetch verified Discord user identity.');
    }

    let discordUser: any;
    try {
      discordUser = await userRes.json();
    } catch (err: any) {
      this.logger.warn(
        `Discord /users/@me JSON parse failure: ${JSON.stringify({
          stage: 'user_identity',
          httpStatus: userRes.status,
          errorMessage: err?.message || String(err),
        })}`,
      );
      throw new BadRequestException('Failed to fetch verified Discord user identity.');
    }

    if (!discordUser?.id) {
      this.logger.warn(
        `Discord /users/@me response missing id: ${JSON.stringify({
          stage: 'user_identity',
          httpStatus: userRes.status,
          hasId: false,
        })}`,
      );
      throw new BadRequestException('Discord identity response missing verified user ID.');
    }

    const avatarUrl = discordUser.avatar
      ? `https://cdn.discordapp.com/avatars/${discordUser.id}/${discordUser.avatar}.png`
      : null;

    return {
      provider: 'DISCORD',
      externalUserId: String(discordUser.id),
      externalUsername: discordUser.username ? String(discordUser.username) : null,
      externalDisplayName: discordUser.global_name
        ? String(discordUser.global_name)
        : discordUser.username
          ? String(discordUser.username)
          : null,
      externalAvatarUrl: avatarUrl,
    };
  }

  private async verifyTwitchCallback(
    query: Record<string, any>,
  ): Promise<VerifiedExternalIdentity> {
    const code = typeof query.code === 'string' ? query.code.trim() : '';
    if (!code) {
      throw new BadRequestException('Missing Twitch authorization code.');
    }

    const { clientId, clientSecret } = this.getOAuthCredentials('TWITCH');
    if (!clientId || !clientSecret) {
      throw new ServiceUnavailableException('Twitch OAuth credentials are not configured.');
    }

    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      grant_type: 'authorization_code',
      redirect_uri: this.getProviderCallbackUrl('TWITCH'),
    });

    const tokenRes = await this.fetchImpl('https://id.twitch.tv/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: body.toString(),
    });

    if (!tokenRes.ok) {
      throw new BadRequestException('Failed to exchange Twitch authorization code.');
    }

    const tokenData = await tokenRes.json();
    const accessToken = tokenData?.access_token;
    if (!accessToken) {
      throw new BadRequestException('Twitch token response did not contain an access token.');
    }

    const userRes = await this.fetchImpl('https://api.twitch.tv/helix/users', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Client-Id': clientId,
        Accept: 'application/json',
      },
    });

    if (!userRes.ok) {
      throw new BadRequestException('Failed to fetch verified Twitch user identity.');
    }

    const usersPayload = await userRes.json();
    const twitchUser = Array.isArray(usersPayload?.data) ? usersPayload.data[0] : null;
    if (!twitchUser?.id) {
      throw new BadRequestException('Twitch identity response missing verified user ID.');
    }

    return {
      provider: 'TWITCH',
      externalUserId: String(twitchUser.id),
      externalUsername: twitchUser.login ? String(twitchUser.login) : null,
      externalDisplayName: twitchUser.display_name
        ? String(twitchUser.display_name)
        : twitchUser.login
          ? String(twitchUser.login)
          : null,
      externalAvatarUrl: twitchUser.profile_image_url
        ? String(twitchUser.profile_image_url)
        : null,
    };
  }

  private async getGoogleJwks(): Promise<any[]> {
    const now = Date.now();
    if (this.googleJwksCache && this.googleJwksCache.expiresAt > now) {
      return this.googleJwksCache.keys;
    }

    const res = await this.fetchImpl('https://www.googleapis.com/oauth2/v3/certs', {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new BadRequestException('Unable to retrieve Google OpenID Connect signing keys.');
    }
    const data = await res.json();
    const keys = Array.isArray(data?.keys) ? data.keys : [];
    this.googleJwksCache = {
      keys,
      expiresAt: now + 60 * 60 * 1000, // 1 hour
    };
    return keys;
  }

  private async verifyGoogleIdToken(
    idToken: string,
    expectedAudience: string,
    expectedNonce?: string,
  ): Promise<{ sub: string; name?: string; picture?: string; email?: string }> {
    const parts = idToken.split('.');
    if (parts.length !== 3) {
      throw new BadRequestException('Malformed Google ID token.');
    }

    const [encodedHeader, encodedPayload, encodedSignature] = parts;
    const header = JSON.parse(Buffer.from(encodedHeader, 'base64url').toString('utf8'));
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));

    if (header.alg !== 'RS256' || !header.kid) {
      throw new BadRequestException('Unsupported Google ID token signature algorithm.');
    }

    let keys = await this.getGoogleJwks();
    let jwk = keys.find((k) => k.kid === header.kid);
    if (!jwk) {
      this.googleJwksCache = null;
      keys = await this.getGoogleJwks();
      jwk = keys.find((k) => k.kid === header.kid);
    }
    if (!jwk) {
      throw new BadRequestException('Google ID token signing key not recognized.');
    }

    const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
    const signingInput = Buffer.from(`${encodedHeader}.${encodedPayload}`, 'utf8');
    const signature = Buffer.from(encodedSignature, 'base64url');
    const isSigValid = crypto.verify('RSA-SHA256', signingInput, publicKey, signature);
    if (!isSigValid) {
      throw new BadRequestException('Invalid Google ID token cryptographic signature.');
    }

    const validIssuers = new Set(['https://accounts.google.com', 'accounts.google.com']);
    if (!validIssuers.has(payload.iss)) {
      throw new BadRequestException('Invalid Google ID token issuer.');
    }

    const audValid = Array.isArray(payload.aud)
      ? payload.aud.includes(expectedAudience)
      : payload.aud === expectedAudience;
    if (!audValid) {
      throw new BadRequestException('Invalid Google ID token audience.');
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec - 30) {
      throw new BadRequestException('Expired Google ID token.');
    }

    if (expectedNonce && !this.constantTimeEqualHex(String(payload.nonce || ''), expectedNonce)) {
      throw new BadRequestException('Google ID token nonce mismatch.');
    }

    if (!payload.sub) {
      throw new BadRequestException('Google ID token missing subject identifier.');
    }

    return {
      sub: String(payload.sub),
      name: payload.name ? String(payload.name) : undefined,
      picture: payload.picture ? String(payload.picture) : undefined,
      email: payload.email ? String(payload.email) : undefined,
    };
  }

  private async verifyGoogleCallback(
    query: Record<string, any>,
    codeVerifier?: string,
    expectedNonce?: string,
  ): Promise<VerifiedExternalIdentity> {
    const code = typeof query.code === 'string' ? query.code.trim() : '';
    if (!code) {
      throw new BadRequestException('Missing Google authorization code.');
    }

    const { clientId, clientSecret } = this.getOAuthCredentials('GOOGLE');
    if (!clientId || !clientSecret) {
      throw new ServiceUnavailableException('Google OAuth credentials are not configured.');
    }

    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      grant_type: 'authorization_code',
      redirect_uri: this.getProviderCallbackUrl('GOOGLE'),
      ...(codeVerifier ? { code_verifier: codeVerifier } : {}),
    });

    const tokenRes = await this.fetchImpl('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: body.toString(),
    });

    if (!tokenRes.ok) {
      throw new BadRequestException('Failed to exchange Google authorization code.');
    }

    const tokenData = await tokenRes.json();
    const idToken = tokenData?.id_token;
    if (!idToken) {
      throw new BadRequestException('Google token response did not include an OpenID id_token.');
    }

    const verifiedClaims = await this.verifyGoogleIdToken(idToken, clientId, expectedNonce);

    let displayName = verifiedClaims.name || null;
    let avatarUrl = verifiedClaims.picture || null;

    if ((!displayName || !avatarUrl) && tokenData?.access_token) {
      try {
        const userinfoRes = await this.fetchImpl(
          'https://openidconnect.googleapis.com/v1/userinfo',
          {
            headers: {
              Authorization: `Bearer ${tokenData.access_token}`,
              Accept: 'application/json',
            },
          },
        );
        if (userinfoRes.ok) {
          const info = await userinfoRes.json();
          if (info?.sub && String(info.sub) === verifiedClaims.sub) {
            displayName = displayName || (info.name ? String(info.name) : null);
            avatarUrl = avatarUrl || (info.picture ? String(info.picture) : null);
          }
        }
      } catch {
        // Non-fatal: verified ID token sub is authoritative
      }
    }

    return {
      provider: 'GOOGLE',
      externalUserId: verifiedClaims.sub,
      externalUsername: verifiedClaims.email ? String(verifiedClaims.email) : null,
      externalDisplayName: displayName,
      externalAvatarUrl: avatarUrl,
    };
  }

  private async verifySteamCallback(
    query: Record<string, any>,
  ): Promise<VerifiedExternalIdentity> {
    if (query['openid.mode'] !== 'id_res') {
      throw new BadRequestException('Invalid Steam OpenID mode in callback.');
    }

    if (
      query['openid.op_endpoint'] &&
      String(query['openid.op_endpoint']).trim() !== 'https://steamcommunity.com/openid/login'
    ) {
      throw new BadRequestException('Invalid Steam OpenID endpoint.');
    }

    const returnTo = String(query['openid.return_to'] || '');
    const expectedBaseCallback = this.getProviderCallbackUrl('STEAM');
    let parsedReturnTo: URL;
    let parsedExpected: URL;
    try {
      parsedReturnTo = new URL(returnTo);
      parsedExpected = new URL(expectedBaseCallback);
    } catch {
      throw new BadRequestException('Steam OpenID return_to URL is invalid.');
    }
    if (
      parsedReturnTo.origin !== parsedExpected.origin ||
      parsedReturnTo.pathname.replace(/\/+$/, '') !==
        parsedExpected.pathname.replace(/\/+$/, '')
    ) {
      throw new BadRequestException('Steam OpenID return_to URL mismatch.');
    }

    const claimedId = String(query['openid.claimed_id'] || '');
    const identity = String(query['openid.identity'] || '');
    const steamIdMatch = /^https?:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/.exec(claimedId);
    if (!steamIdMatch || claimedId !== identity) {
      throw new BadRequestException('Steam OpenID claimed identity is invalid.');
    }
    const steamId64 = steamIdMatch[1];

    // Verify OpenID assertion directly with Steam via check_authentication
    const verifyParams = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (key.startsWith('openid.') && value !== undefined && value !== null) {
        verifyParams.set(key, Array.isArray(value) ? String(value[0]) : String(value));
      }
    }
    verifyParams.set('openid.mode', 'check_authentication');

    const verifyRes = await this.fetchImpl('https://steamcommunity.com/openid/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: verifyParams.toString(),
    });

    if (!verifyRes.ok) {
      throw new BadRequestException('Failed to validate Steam OpenID assertion with Steam.');
    }

    const verifyText = await verifyRes.text();
    const lines = verifyText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const kv: Record<string, string> = {};
    for (const line of lines) {
      const idx = line.indexOf(':');
      if (idx > 0) {
        kv[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
      }
    }

    if (kv['is_valid'] !== 'true') {
      throw new BadRequestException('Steam OpenID assertion rejected as invalid.');
    }

    let displayName: string | null = null;
    let avatarUrl: string | null = null;
    let username: string | null = steamId64;

    const steamWebApiKey =
      this.getEnv('app.oauth.steam.webApiKey') || this.getEnv('STEAM_WEB_API_KEY');
    if (steamWebApiKey) {
      try {
        const summaryRes = await this.fetchImpl(
          `https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v0002/?key=${encodeURIComponent(
            steamWebApiKey,
          )}&steamids=${encodeURIComponent(steamId64)}`,
          { headers: { Accept: 'application/json' } },
        );
        if (summaryRes.ok) {
          const summaryData = await summaryRes.json();
          const playerSummary = summaryData?.response?.players?.[0];
          if (playerSummary) {
            displayName = playerSummary.personaname ? String(playerSummary.personaname) : null;
            username = displayName || steamId64;
            avatarUrl = playerSummary.avatarfull
              ? String(playerSummary.avatarfull)
              : playerSummary.avatar
                ? String(playerSummary.avatar)
                : null;
          }
        }
      } catch {
        // Non-fatal: verified 64-bit SteamID is authoritative
      }
    }

    return {
      provider: 'STEAM',
      externalUserId: steamId64,
      externalUsername: username,
      externalDisplayName: displayName,
      externalAvatarUrl: avatarUrl,
    };
  }

  async unlinkProvider(userId: string, providerParam: string) {
    const provider = this.parseProvider(providerParam);
    const profile = await this.prisma.playerProfile.findUnique({
      where: { userId },
    });

    if (!profile) {
      throw new NotFoundException('Player profile not found.');
    }

    const existing = await this.prisma.connectedAccount.findUnique({
      where: {
        playerProfileId_provider: {
          playerProfileId: profile.id,
          provider,
        },
      },
    });

    if (!existing) {
      throw new NotFoundException(`No linked ${provider} account found for your profile.`);
    }

    await this.prisma.connectedAccount.delete({
      where: {
        playerProfileId_provider: {
          playerProfileId: profile.id,
          provider,
        },
      },
    });

    return {
      unlinked: true,
      provider,
    };
  }

  renderWebCallbackHtml(result: {
    success: boolean;
    provider: ConnectedAccountProvider;
    webOrigin: string;
    account?: any;
    errorCode?: string;
    errorMessage?: string;
    retryAfterSeconds?: number | null;
  }): string {
    const escapeJsonForHtml = (obj: any) =>
      JSON.stringify(obj)
        .replace(/</g, '\\u003c')
        .replace(/>/g, '\\u003e')
        .replace(/&/g, '\\u0026')
        .replace(/\u2028/g, '\\u2028')
        .replace(/\u2029/g, '\\u2029');

    const payload = result.success
      ? {
          type: 'OAUTH_AUTH_SUCCESS',
          provider: result.provider,
          account: result.account,
        }
      : {
          type: 'OAUTH_AUTH_ERROR',
          provider: result.provider,
          error: result.errorCode || 'linking_failed',
          message: result.errorMessage || 'Failed to link external account.',
          ...(typeof result.retryAfterSeconds === 'number' && result.retryAfterSeconds > 0
            ? { retryAfterSeconds: result.retryAfterSeconds }
            : {}),
        };

    const targetOrigin = result.webOrigin || this.getFrontendBaseUrl();
    const heading = result.success
      ? `${result.provider} Connected`
      : result.errorCode === 'rate_limited'
        ? `${result.provider} Temporarily Rate-Limited`
        : `Could Not Connect ${result.provider}`;
    const bodyText = result.success
      ? 'Your account has been verified and linked to BracTrac. You may close this window.'
      : result.errorMessage || 'Account verification failed. You may close this window and try again.';

    const escapeHtml = (value: string) =>
      value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const safeHeading = escapeHtml(heading);
    const safeBody = escapeHtml(bodyText);
    const autoCloseScript = result.success
      ? `setTimeout(function () {
        try { window.close(); } catch (e) {}
      }, 350);`
      : '';

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>BracTrac Account Connection</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #0f172a; color: #f8fafc; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; }
    .card { max-width: 420px; padding: 28px; border-radius: 12px; background: #1e293b; border: 1px solid #334155; text-align: center; }
    h1 { font-size: 1.25rem; margin: 0 0 12px; }
    p { font-size: 0.95rem; color: #cbd5e1; line-height: 1.5; margin: 0 0 20px; }
    button { background: #2563eb; color: #fff; border: 0; border-radius: 8px; padding: 10px 18px; font-weight: 600; cursor: pointer; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${safeHeading}</h1>
    <p>${safeBody}</p>
    <button type="button" onclick="window.close()">Close Window</button>
  </div>
  <script>
    (function () {
      var payload = ${escapeJsonForHtml(payload)};
      var targetOrigin = ${escapeJsonForHtml(targetOrigin)};
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(payload, targetOrigin);
        }
      } catch (e) {}
      ${autoCloseScript}
    })();
  </script>
</body>
</html>`;
  }
}
