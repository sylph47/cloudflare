import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import appConfig from './config/env.config';
import { envValidationSchema } from './config/env.validation';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './modules/health/health.module';
import { UsersModule } from './modules/users/users.module';
import { AuthModule } from './modules/auth/auth.module';
import { ProfilesModule } from './modules/profiles/profiles.module';
import { TournamentsModule } from './modules/tournaments/tournaments.module';
import { RegistrationsModule } from './modules/registrations/registrations.module';
import { TeamsModule } from './modules/teams/teams.module';
import { RulesModule } from './modules/rules/rules.module';
import { BracketsModule } from './modules/brackets/brackets.module';
import { SwissModule } from './modules/swiss/swiss.module';
import { RoundRobinModule } from './modules/round-robin/round-robin.module';
import { DisputesModule } from './modules/disputes/disputes.module';
import { SchedulingModule } from './modules/scheduling/scheduling.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { AuditLogsModule } from './modules/audit-logs/audit-logs.module';
import { StatisticsModule } from './modules/statistics/statistics.module';
import { ApiKeysModule } from './modules/api-keys/api-keys.module';
import { WebhooksModule } from './modules/webhooks/webhooks.module';
import { CacheModule } from './modules/cache/cache.module';
import { DeepLinkModule } from './modules/deep-link/deep-link.module';
import { PrecheckModule } from './modules/precheck/precheck.module';
import { EmailModule } from './modules/email/email.module';
import { OfficialsModule } from './modules/officials/officials.module';
import { GamesModule } from './modules/games/games.module';
import { UploadsModule } from './modules/uploads/uploads.module';
import { RequestLoggingMiddleware } from './common/middleware/request-logging.middleware';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig],
      validationSchema: envValidationSchema,
      validationOptions: {
        allowUnknown: true,
        abortEarly: false,
      },
    }),
    CacheModule,
    DatabaseModule,
    HealthModule,
    PrecheckModule,
    EmailModule,
    UsersModule,
    AuthModule,
    ProfilesModule,
    UploadsModule,
    TournamentsModule,
    RegistrationsModule,
    TeamsModule,
    RulesModule,
    BracketsModule,
    SwissModule,
    RoundRobinModule,
    DisputesModule,
    SchedulingModule,
    NotificationsModule,
    AuditLogsModule,
    StatisticsModule,
    ApiKeysModule,
    WebhooksModule,
    DeepLinkModule,
    OfficialsModule,
    GamesModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestLoggingMiddleware).forRoutes('*');
  }
}
