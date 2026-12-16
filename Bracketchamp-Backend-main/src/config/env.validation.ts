import * as Joi from 'joi';

export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),
  PORT: Joi.number().default(3000),
  DATABASE_URL: Joi.string().default('postgresql://postgres:postgres@localhost:5432/bractrac?schema=public').description('PostgreSQL Connection URL'),
  DB_MIGRATION_PRECHECK_ENABLED: Joi.string().allow('').optional(),
  DB_MIGRATION_PRECHECK_SECRET: Joi.string().allow('').optional(),
  SKIP_EMAIL_VERIFICATION: Joi.string()
    .valid('true', 'false')
    .default('false')
    .optional()
    .description('Testing only: auto-verify user email on registration and skip OTP delivery'),
  JWT_SECRET: Joi.string()
    .when('NODE_ENV', {
      is: 'production',
      then: Joi.required(),
      otherwise: Joi.optional().default('dev_jwt_secret_change_in_production_key_32'),
    })
    .description('Secret key for signing native JWT access tokens'),
  JWT_EXPIRES_IN: Joi.string().default('7d').description('Access token expiration time (e.g. 7d, 24h)'),
  REDIS_HOST: Joi.string().default('localhost'),
  REDIS_PORT: Joi.number().default(6379),
  REDIS_PASSWORD: Joi.string().allow('').optional(),
  RESEND_API_KEY: Joi.string().allow('').optional().description('Resend API key for sending production emails'),
  RESEND_FROM_EMAIL: Joi.string().default('onboarding@resend.dev').description('Sender address for Resend emails'),
  CACHE_ENABLED: Joi.string().valid('true', 'false').default('true'),
  CACHE_PREFIX: Joi.string().allow('').optional(),
  CACHE_TTL_TOURNAMENT: Joi.number().optional(),
  CACHE_TTL_TOURNAMENT_LIST: Joi.number().optional(),
  CACHE_TTL_BRACKET: Joi.number().optional(),
  CACHE_TTL_STANDINGS: Joi.number().optional(),
  CACHE_TTL_STATISTICS: Joi.number().optional(),
  CACHE_TTL_LEADERBOARD: Joi.number().optional(),
  CACHE_TTL_PUBLIC_API: Joi.number().optional(),
  APP_URL: Joi.string().allow('').optional(),
  BACKEND_PUBLIC_URL: Joi.string().allow('').optional(),
  APP_BASE_URL: Joi.string().allow('').optional(),
  FRONTEND_URL: Joi.string().allow('').optional(),
  CORS_ALLOWED_ORIGINS: Joi.string().allow('').optional(),
  MOBILE_OAUTH_REDIRECT_SCHEMES: Joi.string().allow('').optional(),
  DISCORD_CLIENT_ID: Joi.string().allow('').optional(),
  DISCORD_CLIENT_SECRET: Joi.string().allow('').optional(),
  DISCORD_REDIRECT_URI: Joi.string().allow('').optional(),
  TWITCH_CLIENT_ID: Joi.string().allow('').optional(),
  TWITCH_CLIENT_SECRET: Joi.string().allow('').optional(),
  TWITCH_REDIRECT_URI: Joi.string().allow('').optional(),
  GOOGLE_OAUTH_CLIENT_ID: Joi.string().allow('').optional(),
  GOOGLE_OAUTH_CLIENT_SECRET: Joi.string().allow('').optional(),
  GOOGLE_OAUTH_REDIRECT_URI: Joi.string().allow('').optional(),
  STEAM_OPENID_REALM: Joi.string().allow('').optional(),
  STEAM_OPENID_RETURN_TO: Joi.string().allow('').optional(),
  STEAM_WEB_API_KEY: Joi.string().allow('').optional(),
  UPLOAD_STORAGE_DRIVER: Joi.string().valid('firebase', 'local', '').allow('').optional(),
  UPLOADS_DIR: Joi.string().allow('').optional(),
  FIREBASE_PROJECT_ID: Joi.string().allow('').optional(),
  FIREBASE_CLIENT_EMAIL: Joi.string().allow('').optional(),
  FIREBASE_PRIVATE_KEY: Joi.string().allow('').optional(),
  FIREBASE_STORAGE_BUCKET: Joi.string().allow('').optional(),
  AVATAR_MAX_BYTES: Joi.number().integer().min(1024).max(10 * 1024 * 1024).optional(),
});
