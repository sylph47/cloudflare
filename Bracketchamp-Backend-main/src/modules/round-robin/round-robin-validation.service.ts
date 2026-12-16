import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  TournamentFormat,
  RegistrationStatus,
  StageParticipantSource,
  StageParticipantStatus,
} from '@prisma/client';

@Injectable()
export class RoundRobinValidationService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Resolves and validates the target ROUND_ROBIN stage for a tournament.
   * Rejects invalid/unrelated stageIds, incompatible stage formats, and ambiguous
   * requests when multiple ROUND_ROBIN stages exist without a specified stageId.
   */
  async resolveRoundRobinStage(
    tournamentId: string,
    stageId?: string,
    tx?: any,
  ): Promise<{ tournament: any; stage: any | null }> {
    const client = tx || this.prisma;
    const tournament = await client.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        ruleSet: true,
        settings: true,
        stages: {
          orderBy: { order: 'asc' },
          include: { ruleSet: true },
        },
      },
    });

    if (!tournament) {
      throw new NotFoundException(`Tournament with ID ${tournamentId} not found.`);
    }

    let stages: any[] = Array.isArray(tournament.stages) ? tournament.stages : [];
    if (stages.length === 0 && client.tournamentStage?.findMany) {
      stages =
        (await client.tournamentStage
          .findMany({
            where: { tournamentId },
            orderBy: { order: 'asc' },
            include: { ruleSet: true },
          })
          .catch(() => [])) || [];
    } else if (stages.length === 0 && client.tournamentStage?.findFirst) {
      const firstStage = await client.tournamentStage
        .findFirst({
          where: {
            tournamentId,
            ...(stageId ? { id: stageId } : { format: TournamentFormat.ROUND_ROBIN }),
          },
          include: { ruleSet: true },
        })
        .catch(() => null);
      if (firstStage) {
        stages = [firstStage];
      }
    }

    if (stageId) {
      let stage = stages.find((s: any) => s.id === stageId) || null;
      if (!stage && client.tournamentStage?.findFirst) {
        stage = await client.tournamentStage
          .findFirst({
            where: { id: stageId, tournamentId },
            include: { ruleSet: true },
          })
          .catch(() => null);
      }
      if (!stage) {
        throw new NotFoundException(
          `Stage with ID ${stageId} not found for tournament ${tournamentId}.`,
        );
      }
      if (stage.format !== TournamentFormat.ROUND_ROBIN) {
        throw new BadRequestException(
          `Stage "${stage.name}" has format ${stage.format}, expected ROUND_ROBIN.`,
        );
      }
      return { tournament, stage };
    }

    const rrStages = stages.filter((s: any) => s.format === TournamentFormat.ROUND_ROBIN);
    if (rrStages.length > 1) {
      throw new BadRequestException(
        'Tournament has multiple ROUND_ROBIN stages; stageId is required.',
      );
    }

    const rrStage = rrStages[0] || null;
    if (
      tournament.format !== TournamentFormat.ROUND_ROBIN &&
      rrStage?.format !== TournamentFormat.ROUND_ROBIN
    ) {
      throw new BadRequestException('Tournament format must be ROUND_ROBIN.');
    }

    return { tournament, stage: rrStage };
  }

  /**
   * Resolves the authoritative participant pool for a Round Robin stage.
   * - If the stage has assigned TournamentStageParticipant rows, ONLY those participants are used.
   * - If the stage declares PREVIOUS_STAGE participation without assigned rows, rejects immediately.
   * - Otherwise (first-stage / standalone Round Robin), uses tournament-wide APPROVED registrations.
   */
  async resolveStageParticipantPool(
    client: any,
    tournamentId: string,
    rrStage?: any | null,
  ): Promise<{
    participants: any[];
    usedStageParticipants: boolean;
    stageSeedMap: Map<string, number>;
  }> {
    const stageSeedMap = new Map<string, number>();

    if (rrStage?.id && client?.tournamentStageParticipant?.findMany) {
      const stageParticipantRows =
        (await client.tournamentStageParticipant
          .findMany({
            where: {
              stageId: rrStage.id,
              status: { in: [StageParticipantStatus.ACTIVE, StageParticipantStatus.QUALIFIED] },
            },
            include: {
              registration: {
                include: { playerProfile: true },
              },
            },
            orderBy: [{ seed: 'asc' }, { sourceRank: 'asc' }, { createdAt: 'asc' }],
          })
          .catch(() => [])) || [];

      if (stageParticipantRows.length > 0) {
        const sortedRows = [...stageParticipantRows].sort((a: any, b: any) => {
          const seedA = a.seed ?? Number.MAX_SAFE_INTEGER;
          const seedB = b.seed ?? Number.MAX_SAFE_INTEGER;
          if (seedA !== seedB) return seedA - seedB;
          const rankA = a.sourceRank ?? Number.MAX_SAFE_INTEGER;
          const rankB = b.sourceRank ?? Number.MAX_SAFE_INTEGER;
          return rankA - rankB;
        });

        const missingRegs = sortedRows.some((sp: any) => !sp.registration);
        const regById = new Map<string, any>();
        if (missingRegs && client.registration?.findMany) {
          const regs = await client.registration.findMany({
            where: {
              tournamentId,
              id: { in: sortedRows.map((sp: any) => sp.registrationId) },
            },
            include: { playerProfile: true },
          });
          for (const r of regs || []) {
            regById.set(r.id, r);
          }
        }

        const assignedParticipants = sortedRows
          .map((sp: any) => {
            const reg = sp.registration || regById.get(sp.registrationId);
            if (!reg || reg.status !== RegistrationStatus.APPROVED) return null;
            if (sp.seed !== null && sp.seed !== undefined) {
              stageSeedMap.set(reg.id, sp.seed);
            }
            return {
              ...reg,
              seed: sp.seed ?? reg.seed ?? null,
              stageParticipantSeed: sp.seed ?? null,
              sourceRank: sp.sourceRank ?? null,
            };
          })
          .filter(Boolean);

        return {
          participants: assignedParticipants,
          usedStageParticipants: true,
          stageSeedMap,
        };
      }

      if (rrStage.participantSource === StageParticipantSource.PREVIOUS_STAGE) {
        throw new BadRequestException(
          `Stage "${rrStage.name || rrStage.id}" requires qualified participants from the previous stage. Advance the previous stage first.`,
        );
      }
    } else if (rrStage?.participantSource === StageParticipantSource.PREVIOUS_STAGE) {
      throw new BadRequestException(
        `Stage "${rrStage.name || rrStage.id}" requires qualified participants from the previous stage. Advance the previous stage first.`,
      );
    }

    const approvedRegistrations = await client.registration.findMany({
      where: {
        tournamentId,
        status: 'APPROVED',
      },
      include: {
        playerProfile: true,
      },
    });

    return {
      participants: approvedRegistrations,
      usedStageParticipants: false,
      stageSeedMap,
    };
  }

  /**
   * Validates the tournament structure and ruleset for Round Robin compatibility.
   */
  async validateTournamentConfig(tournamentId: string, tx?: any, stageId?: string): Promise<void> {
    const { tournament, stage: rrStage } = await this.resolveRoundRobinStage(
      tournamentId,
      stageId,
      tx,
    );

    if (rrStage && rrStage.configStatus === 'PENDING_CONFIG') {
      throw new BadRequestException(
        `Stage "${rrStage.name}" has pending configuration and cannot be generated until configured.`,
      );
    }

    const ruleSet = rrStage?.ruleSet ?? tournament.ruleSet;
    if (!ruleSet) {
      throw new BadRequestException('Tournament rule set is missing.');
    }

    // Additional configuration checks for Round Robin-specific rules can go here.
    if (!ruleSet.roundRobinType) {
      throw new BadRequestException('Round Robin type configuration is missing.');
    }
  }

  /**
   * Validates participant counts and check-in status constraints for a Round Robin stage.
   */
  async validateParticipants(
    tournamentId: string,
    tx?: any,
    stageId?: string,
  ): Promise<{
    count: number;
    isOdd: boolean;
    participants: any[];
    usedStageParticipants: boolean;
    stageSeedMap: Map<string, number>;
  }> {
    const client = tx || this.prisma;

    let stage: any | null = null;
    if (stageId && client.tournamentStage?.findFirst) {
      stage = await client.tournamentStage
        .findFirst({
          where: { id: stageId, tournamentId },
          include: { ruleSet: true },
        })
        .catch(() => null);
    } else if (!stageId && client.tournament?.findUnique) {
      const resolved = await this.resolveRoundRobinStage(tournamentId, undefined, client).catch(
        () => null,
      );
      stage = resolved?.stage || null;
    }

    const {
      participants: registrations,
      usedStageParticipants,
      stageSeedMap,
    } = await this.resolveStageParticipantPool(client, tournamentId, stage);

    const count = registrations.length;

    // 1. Minimum and Maximum Participant validation applies to registration-pool stages
    if (!usedStageParticipants) {
      const settings = client.tournamentSettings?.findUnique
        ? await client.tournamentSettings.findUnique({
            where: { tournamentId },
          })
        : null;

      if (settings) {
        if (count < settings.minParticipants) {
          throw new BadRequestException(
            `Tournament has fewer participants (${count}) than the configured minimum (${settings.minParticipants}).`
          );
        }
        if (count > settings.maxParticipants) {
          throw new BadRequestException(
            `Tournament has more participants (${count}) than the configured maximum (${settings.maxParticipants}).`
          );
        }
      }
    }

    if (count < 2) {
      throw new BadRequestException('Round Robin tournaments require at least 2 participants.');
    }

    // 2. Duplicate Registration validation
    const uniqueIds = new Set(registrations.map((r: any) => r.playerProfileId || r.teamId || r.id));
    if (uniqueIds.size !== count) {
      throw new BadRequestException('Duplicate participant registrations detected.');
    }

    const isOdd = count % 2 !== 0;

    return {
      count,
      isOdd,
      participants: registrations,
      usedStageParticipants,
      stageSeedMap,
    };
  }

  /**
   * Validates if a stage is currently active and can accept write operations.
   */
  async validateStageActive(stageId: string, tx?: any): Promise<void> {
    const client = tx || this.prisma;
    const stage = await client.tournamentStage.findUnique({
      where: { id: stageId },
    });

    if (!stage) {
      throw new NotFoundException(`Stage with ID ${stageId} not found.`);
    }

    if (stage.status === 'COMPLETED') {
      throw new BadRequestException('This Round Robin stage is completed and is now read-only.');
    }
  }
}
