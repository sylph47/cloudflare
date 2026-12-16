import { registerAs } from '@nestjs/config';

export default registerAs('app', () => ({
  env: process.env.NODE_ENV || 'development',
  port: 3000,
  database: {
    url: process.env.DATABASE_URL,
  },
  precheck: {
    enabled: process.env.DB_MIGRATION_PRECHECK_ENABLED === 'true',
    secret: process.env.DB_MIGRATION_PRECHECK_SECRET,
  },
  auth: {
    skipEmailVerification: process.env.SKIP_EMAIL_VERIFICATION === 'true',
  },
  jwt: {
    secret: process.env.JWT_SECRET || (process.env.NODE_ENV !== 'production' ? 'dev_jwt_secret_change_in_production_key_32' : undefined),
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    password: process.env.REDIS_PASSWORD || undefined,
  },
  resend: {
    apiKey: process.env.RESEND_API_KEY,
    fromEmail: process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev',
  },
  cache: {
    enabled: process.env.CACHE_ENABLED !== 'false',
    prefix: process.env.CACHE_PREFIX || process.env.NODE_ENV || 'development',
    ttl: {
      tournament: parseInt(process.env.CACHE_TTL_TOURNAMENT || '300', 10), // 5 min
      tournamentList: parseInt(process.env.CACHE_TTL_TOURNAMENT_LIST || '60', 10), // 1 min
      bracket: parseInt(process.env.CACHE_TTL_BRACKET || '300', 10), // 5 min
      standings: parseInt(process.env.CACHE_TTL_STANDINGS || '300', 10), // 5 min
      statistics: parseInt(process.env.CACHE_TTL_STATISTICS || '600', 10), // 10 min
      leaderboard: parseInt(process.env.CACHE_TTL_LEADERBOARD || '600', 10), // 10 min
      publicApi: parseInt(process.env.CACHE_TTL_PUBLIC_API || '60', 10), // 1 min
    },
  },
  urls: {
    backendPublicUrl: process.env.BACKEND_PUBLIC_URL || process.env.APP_URL || '',
    frontendUrl: process.env.FRONTEND_URL || process.env.APP_BASE_URL || 'http://localhost:3000',
    corsAllowedOrigins: (process.env.CORS_ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    mobileOAuthRedirectSchemes: (process.env.MOBILE_OAUTH_REDIRECT_SCHEMES || 'bractrac://,bracketchamp://')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  },
  oauth: {
    discord: {
      clientId: process.env.DISCORD_CLIENT_ID || '',
      clientSecret: process.env.DISCORD_CLIENT_SECRET || '',
      redirectUri: process.env.DISCORD_REDIRECT_URI || '',
    },
    twitch: {
      clientId: process.env.TWITCH_CLIENT_ID || '',
      clientSecret: process.env.TWITCH_CLIENT_SECRET || '',
      redirectUri: process.env.TWITCH_REDIRECT_URI || '',
    },
    google: {
      clientId: process.env.GOOGLE_OAUTH_CLIENT_ID || '',
      clientSecret: process.env.GOOGLE_OAUTH_CLIENT_SECRET || '',
      redirectUri: process.env.GOOGLE_OAUTH_REDIRECT_URI || '',
    },
    steam: {
      realm: process.env.STEAM_OPENID_REALM || '',
      returnTo: process.env.STEAM_OPENID_RETURN_TO || '',
      webApiKey: process.env.STEAM_WEB_API_KEY || '',
    },
  },
  uploads: {
    driver: process.env.UPLOAD_STORAGE_DRIVER || '',
    dir: process.env.UPLOADS_DIR || '',
    firebaseStorageBucket: process.env.FIREBASE_STORAGE_BUCKET || '',
    maxAvatarBytes: parseInt(process.env.AVATAR_MAX_BYTES || String(5 * 1024 * 1024), 10),
  },
}));
