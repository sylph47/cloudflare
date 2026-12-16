import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    try {
      await this.$connect();
      this.logger.log('Prisma connected to PostgreSQL successfully.');
    } catch (error: any) {
      this.logger.error(`Prisma failed to connect to PostgreSQL during startup: ${error.message}`);
      // Do not rethrow, to prevent application bootstrap failure in environments without a live DB
    }
  }

  async onModuleDestroy() {
    try {
      await this.$disconnect();
    } catch (error: any) {
      this.logger.error(`Prisma failed to disconnect: ${error.message}`);
    }
  }
}
