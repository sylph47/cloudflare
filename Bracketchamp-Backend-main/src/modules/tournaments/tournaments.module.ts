import { Module } from '@nestjs/common';
import { TournamentsService } from './tournaments.service';
import { TournamentsController } from './tournaments.controller';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';
import { RoundRobinModule } from '../round-robin/round-robin.module';
import { BracketsModule } from '../brackets/brackets.module';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { GamesModule } from '../games/games.module';
import { ProfilesModule } from '../profiles/profiles.module';

@Module({
  imports: [AuthModule, UsersModule, RoundRobinModule, BracketsModule, AuditLogsModule, WebhooksModule, GamesModule, ProfilesModule],
  providers: [TournamentsService],
  controllers: [TournamentsController],
  exports: [TournamentsService],
})
export class TournamentsModule {}
