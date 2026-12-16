import { Module } from '@nestjs/common';
import { ProfilesService } from './profiles.service';
import { ProfilesController } from './profiles.controller';
import { ConnectedAccountsController } from './connected-accounts.controller';
import { AccountLinkingService } from './account-linking.service';
import { GamesPlayedService } from './games-played.service';
import { PlayerIdentityService } from './player-identity.service';
import { UsersModule } from '../users/users.module';
import { AuthModule } from '../auth/auth.module';
import { GamesModule } from '../games/games.module';

@Module({
  imports: [UsersModule, AuthModule, GamesModule],
  providers: [
    ProfilesService,
    AccountLinkingService,
    GamesPlayedService,
    PlayerIdentityService,
  ],
  controllers: [ProfilesController, ConnectedAccountsController],
  exports: [
    ProfilesService,
    AccountLinkingService,
    GamesPlayedService,
    PlayerIdentityService,
  ],
})
export class ProfilesModule {}
