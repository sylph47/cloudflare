import { Module } from '@nestjs/common';
import { OfficialsService } from './officials.service';
import { OfficialsController } from './officials.controller';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [AuthModule, UsersModule],
  providers: [OfficialsService],
  controllers: [OfficialsController],
  exports: [OfficialsService],
})
export class OfficialsModule {}
