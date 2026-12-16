import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { ProfilesModule } from '../profiles/profiles.module';
import { SwissController } from './swiss.controller';
import { SwissRoundService } from './swiss-round.service';
import { SwissPairingService } from './swiss-pairing.service';
import { SwissStandingsService } from './swiss-standings.service';
import { SwissTieBreakerService } from './swiss-tiebreaker.service';

@Module({
  imports: [DatabaseModule, ProfilesModule],
  controllers: [SwissController],
  providers: [
    SwissRoundService,
    SwissPairingService,
    SwissStandingsService,
    SwissTieBreakerService,
  ],
  exports: [
    SwissRoundService,
    SwissPairingService,
    SwissStandingsService,
    SwissTieBreakerService,
  ],
})
export class SwissModule {}
