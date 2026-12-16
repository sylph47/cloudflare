import { Module } from '@nestjs/common';
import { PrecheckController } from './precheck.controller';
import { PrecheckService } from './precheck.service';
import { DatabaseModule } from '../../database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [PrecheckController],
  providers: [PrecheckService],
  exports: [PrecheckService],
})
export class PrecheckModule {}
