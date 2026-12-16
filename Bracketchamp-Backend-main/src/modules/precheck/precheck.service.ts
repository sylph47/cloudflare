import { Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

export interface PrecheckResult {
  totalUsers: number;
  nullEmails: number;
  emptyOrWhitespaceEmails: number;
  distinctDuplicateEmailsCount: number;
  usersAffectedByDuplicatesCount: number;
  safeToMigrate: boolean;
}

@Injectable()
export class PrecheckService {
  private readonly logger = new Logger(PrecheckService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Performs read-only aggregation queries on the User table.
   * Returns only numerical counts and a safeToMigrate boolean.
   * Never exposes PII, emails, IDs, or database credentials.
   */
  async performDatabasePrecheck(): Promise<PrecheckResult> {
    try {
      // 1. Basic user counts (total, null, empty/whitespace)
      const basicStats = await this.prisma.$queryRaw<
        Array<{
          total_users: number;
          null_emails: number;
          empty_whitespace_emails: number;
        }>
      >`
        SELECT 
          COUNT(*)::int AS total_users,
          COUNT(CASE WHEN email IS NULL THEN 1 END)::int AS null_emails,
          COUNT(CASE WHEN email IS NOT NULL AND TRIM(email) = '' THEN 1 END)::int AS empty_whitespace_emails
        FROM "User";
      `;

      // 2. Case-insensitive and trimmed duplicate email detection
      const duplicateStats = await this.prisma.$queryRaw<
        Array<{
          distinct_duplicate_emails_count: number;
          users_affected_by_duplicates_count: number;
        }>
      >`
        WITH duplicate_groups AS (
          SELECT LOWER(TRIM(email)) AS normalized_email, COUNT(*)::int AS user_count
          FROM "User"
          WHERE email IS NOT NULL AND TRIM(email) <> ''
          GROUP BY LOWER(TRIM(email))
          HAVING COUNT(*) > 1
        )
        SELECT 
          COUNT(*)::int AS distinct_duplicate_emails_count,
          COALESCE(SUM(user_count), 0)::int AS users_affected_by_duplicates_count
        FROM duplicate_groups;
      `;

      const totalUsers = basicStats[0]?.total_users ?? 0;
      const nullEmails = basicStats[0]?.null_emails ?? 0;
      const emptyOrWhitespaceEmails = basicStats[0]?.empty_whitespace_emails ?? 0;
      const distinctDuplicateEmailsCount = duplicateStats[0]?.distinct_duplicate_emails_count ?? 0;
      const usersAffectedByDuplicatesCount = duplicateStats[0]?.users_affected_by_duplicates_count ?? 0;

      const safeToMigrate =
        nullEmails === 0 &&
        emptyOrWhitespaceEmails === 0 &&
        distinctDuplicateEmailsCount === 0;

      return {
        totalUsers,
        nullEmails,
        emptyOrWhitespaceEmails,
        distinctDuplicateEmailsCount,
        usersAffectedByDuplicatesCount,
        safeToMigrate,
      };
    } catch (error: any) {
      this.logger.error(`Database precheck execution failed: ${error.message}`);
      throw error;
    }
  }
}
