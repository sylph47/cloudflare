import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { ProfilesModule } from '../profiles/profiles.module';
import { RoundRobinController } from './round-robin.controller';
import { RoundRobinRoundService } from './round-robin-round.service';
import { RoundRobinFixtureService } from './round-robin-fixture.service';
import { RoundRobinStandingsService } from './round-robin-standings.service';
import { RoundRobinValidationService } from './round-robin-validation.service';
import { RoundRobinTieBreakerService } from './round-robin-tiebreaker.service';

@Module({
  imports: [DatabaseModule, ProfilesModule],
  controllers: [RoundRobinController],
  providers: [
    RoundRobinRoundService,
    RoundRobinFixtureService,
    RoundRobinStandingsService,
    RoundRobinValidationService,
    RoundRobinTieBreakerService,
  ],
  exports: [
    RoundRobinRoundService,
    RoundRobinFixtureService,
    RoundRobinStandingsService,
    RoundRobinValidationService,
    RoundRobinTieBreakerService,
  ],
})
export class RoundRobinModule {}
