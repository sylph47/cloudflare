import { Module } from '@nestjs/common';
import { DeepLinkService } from './deep-link.service';
import { DeepLinkController } from './deep-link.controller';
import { WellKnownController } from './well-known.controller';
import { DatabaseModule } from '../../database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [DeepLinkController, WellKnownController],
  providers: [DeepLinkService],
  exports: [DeepLinkService],
})
export class DeepLinkModule {}
