import { Module } from '@nestjs/common';
import { BracketsService } from './brackets.service';
import { MatchCompletionService } from './match-completion.service';
import { BracketsController } from './brackets.controller';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';
import { SwissModule } from '../swiss/swiss.module';
import { RoundRobinModule } from '../round-robin/round-robin.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import { GamesModule } from '../games/games.module';
import { ProfilesModule } from '../profiles/profiles.module';

@Module({
  imports: [AuthModule, UsersModule, SwissModule, RoundRobinModule, NotificationsModule, AuditLogsModule, GamesModule, ProfilesModule],
  providers: [BracketsService, MatchCompletionService],
  controllers: [BracketsController],
  exports: [BracketsService, MatchCompletionService],
})
export class BracketsModule {}
