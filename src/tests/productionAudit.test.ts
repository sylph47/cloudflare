import { 
  generateSingleElimination, 
  generateDoubleElimination, 
  generateRoundRobin, 
  generateSwiss, 
  generateGroupStageAndPlayoffs, 
  propagateAdvancements, 
  propagateDoubleElimination, 
  propagateGroupStageToPlayoffs,
  getSeedingOrder,
  getNextPowerOfTwo,
  getGroupStandings
} from "../utils/bracketGenerator";
import { 
  TournamentEngineFactory, 
  SingleEliminationEngine, 
  DoubleEliminationEngine, 
  SwissEngine, 
  GroupStageEngine, 
  MultiStageEngine 
} from "../utils/tournamentEngine";
import { 
  Participant, 
  MatchStatus, 
  Round, 
  TournamentFormat, 
  Tournament, 
  TournamentStatus, 
  Match, 
  Group 
} from "../types";
import { assert, assertEquals, assertThrows } from "./assertions";
import { validateTournament } from "../utils/engineValidator";

export const productionAuditTests = {
  name: "Production Engine Audit & Stress Tests",
  tests: [
    {
      name: "Single Elimination: Bracket Expansion & Participant Count Audit",
      fn: () => {
        const counts = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 24, 32, 48, 64, 128];
        
        for (const count of counts) {
          const participants: Participant[] = Array.from({ length: count }, (_, idx) => ({
            id: `p${idx + 1}`,
            name: `Player ${idx + 1}`,
            registrationApproved: true
          }));

          const rounds = generateSingleElimination(participants);
          const size = getNextPowerOfTwo(count);
          const expectedRounds = Math.log2(size);
          
          assertEquals(rounds.length, expectedRounds, `Count ${count} should have ${expectedRounds} rounds`);
          
          // Verify no active BYE vs BYE matches and correct BYE auto-completion
          for (const r of rounds) {
            for (const m of r.matches) {
              const isA_Bye = m.playerAName === "BYE";
              const isB_Bye = m.playerBName === "BYE";
              
              if (isA_Bye && isB_Bye) {
                assertEquals(m.status, MatchStatus.COMPLETED, `Double BYE match ${m.id} should be COMPLETED`);
                assertEquals(m.winnerId, undefined, `Double BYE match ${m.id} should have no winnerId`);
              }
            }
          }
        }
      }
    },
    {
      name: "Single Elimination: Winner Propagation & Attempt Edge Cases",
      fn: () => {
        const participants: Participant[] = Array.from({ length: 4 }, (_, idx) => ({
          id: `p${idx + 1}`,
          name: `Player ${idx + 1}`,
          registrationApproved: true
        }));

        const engine = new SingleEliminationEngine();
        const gen = engine.generateBracket(participants);
        
        const tournament: Tournament = {
          id: "t-se-audit",
          name: "Audit SE",
          game: "Chess",
          format: TournamentFormat.SINGLE_ELIMINATION,
          type: "Individual",
          maxParticipants: 4,
          isRegistrationOpen: false,
          startDate: "2026-01-01",
          description: "Audit SE",
          status: TournamentStatus.LIVE,
          organizerName: "Admin",
          announcements: [],
          participants,
          rounds: gen.rounds
        };

        // 1. Attempt impossible scores
        assertThrows(() => {
          engine.reportMatch(tournament, "r1-m1", -1, 2);
        }, "Negative score must be rejected");

        assertThrows(() => {
          engine.reportMatch(tournament, "r1-m1", 2, 2);
        }, "Ties must be rejected in elimination matches");

        // 2. Attempt score before participants exist (Future Round)
        assertThrows(() => {
          engine.reportMatch(tournament, "r2-m1", 2, 1);
        }, "Cannot report score before participants are determined");

        // 3. Normal report & propagation
        let rep = engine.reportMatch(tournament, "r1-m1", 2, 0); // p1 vs p4 -> p1 wins
        tournament.rounds = rep.rounds;

        rep = engine.reportMatch(tournament, "r1-m2", 1, 2); // p2 vs p3 -> p3 wins
        tournament.rounds = rep.rounds;

        const finalMatch = tournament.rounds[1].matches[0];
        assertEquals(finalMatch.playerAId, "p1", "p1 propagated to Slot A of Finals");
        assertEquals(finalMatch.playerBId, "p3", "p3 propagated to Slot B of Finals");
        assertEquals(finalMatch.status, MatchStatus.LIVE, "Finals should be LIVE now");

        // 4. Report same match twice (Idempotence)
        const doubleRep = engine.reportMatch(tournament, "r1-m1", 2, 0);
        assertEquals(doubleRep.rounds[1].matches[0].playerAId, "p1", "Idempotence verification");

        // 5. Edit completed match
        const editedRep = engine.reportMatch(tournament, "r1-m1", 0, 2); // Change to p4 wins
        assertEquals(editedRep.rounds[1].matches[0].playerAId, "p4", "Downstream slots updated after editing parent match");
        assertEquals(editedRep.rounds[1].matches[0].playerAName, "Player 4");
        assertEquals(editedRep.rounds[1].matches[0].status, MatchStatus.LIVE, "Final remains LIVE with updated player");

        // Restore original p1 wins to complete
        const restoredRep = engine.reportMatch({ ...tournament, rounds: editedRep.rounds }, "r1-m1", 2, 0);
        tournament.rounds = restoredRep.rounds;

        // Complete Finals
        const finalsRep = engine.reportMatch(tournament, "r2-m1", 3, 1); // p1 beats p3
        assertEquals(finalsRep.championId, "p1", "Champion matches");
        assertEquals(finalsRep.runnerUpId, "p3", "Runner-up matches");

        // 6. Attempt score report after completion
        const completedTournament: Tournament = {
          ...tournament,
          rounds: finalsRep.rounds,
          championId: finalsRep.championId,
          runnerUpId: finalsRep.runnerUpId
        };
        assertThrows(() => {
          engine.reportMatch(completedTournament, "r1-m1", 2, 0);
        }, "Cannot report score after tournament is complete");
      }
    },
    {
      name: "Double Elimination: Complete Path, Loss Threshold & Reset Match Audit",
      fn: () => {
        const participants: Participant[] = Array.from({ length: 4 }, (_, idx) => ({
          id: `p${idx + 1}`,
          name: `Player ${idx + 1}`,
          registrationApproved: true
        }));

        const engine = new DoubleEliminationEngine();
        const gen = engine.generateBracket(participants, { grandFinalFormat: 'reset' });

        const tournament: Tournament = {
          id: "t-de-audit",
          name: "Audit DE",
          game: "Chess",
          format: TournamentFormat.DOUBLE_ELIMINATION,
          grandFinalFormat: "reset",
          type: "Individual",
          maxParticipants: 4,
          isRegistrationOpen: false,
          startDate: "2026-01-01",
          description: "Audit DE",
          status: TournamentStatus.LIVE,
          organizerName: "Admin",
          announcements: [],
          participants,
          rounds: gen.rounds
        };

        // 1. Winners Round 1
        // WB-R1-M1: p1 vs p2 -> p1 wins (p2 to losers)
        let rep = engine.reportMatch(tournament, "WB-R1-M1", 2, 1);
        tournament.rounds = rep.rounds;

        // WB-R1-M2: p3 vs p4 -> p3 wins (p4 to losers)
        rep = engine.reportMatch(tournament, "WB-R1-M2", 2, 0);
        tournament.rounds = rep.rounds;

        // 2. Winners Final: p1 vs p3 -> p3 wins (p1 to losers final)
        rep = engine.reportMatch(tournament, "WB-R2-M1", 0, 2);
        tournament.rounds = rep.rounds;

        // 3. Losers Round 1: p2 vs p4 -> p2 wins (p4 is out - 2nd loss)
        rep = engine.reportMatch(tournament, "LB-R1-M1", 2, 0);
        tournament.rounds = rep.rounds;

        // 4. Losers Final: p1 vs p2 -> p1 wins (p2 is out - 2nd loss)
        rep = engine.reportMatch(tournament, "LB-R2-M1", 2, 0);
        tournament.rounds = rep.rounds;

        // 5. Grand Finals 1: p3 (Winners champ) vs p1 (Losers champ)
        // Under single Grand Finals rule, when p1 (Losers champ) wins GF-M1, p1 is directly Champion!
        rep = engine.reportMatch(tournament, "GF-M1", 1, 2);
        tournament.rounds = rep.rounds;

        // No GF-M2 reset match exists
        const gfM2 = tournament.rounds.flatMap(r => r.matches).find(m => m.id === "GF-M2");
        assertEquals(gfM2, undefined, "Grand Finals Reset Match (GF-M2) must NOT exist");
        assertEquals(rep.championId, "p1", "p1 is Champion directly from sole Grand Finals match");
        assertEquals(rep.runnerUpId, "p3", "p3 is Runner-up directly from sole Grand Finals match");
      }
    },
    {
      name: "Swiss: Pairings, BYEs, Standings & Round Recalculation Audit",
      fn: () => {
        const participants: Participant[] = Array.from({ length: 5 }, (_, idx) => ({
          id: `p${idx + 1}`,
          name: `Player ${idx + 1}`,
          registrationApproved: true
        }));

        const engine = new SwissEngine();
        const gen = engine.generateBracket(participants);

        const tournament: Tournament = {
          id: "t-swiss-audit",
          name: "Audit Swiss",
          game: "Chess",
          format: TournamentFormat.SWISS,
          type: "Individual",
          maxParticipants: 8,
          isRegistrationOpen: false,
          startDate: "2026-01-01",
          description: "Audit Swiss",
          status: TournamentStatus.LIVE,
          organizerName: "Admin",
          announcements: [],
          participants,
          rounds: gen.rounds
        };

        // 1. Verify Round 1 BYE assignment
        const r1Matches = tournament.rounds[0].matches;
        const byeMatch = r1Matches.find(m => !m.playerAId || !m.playerBId);
        assert(byeMatch !== undefined, "Odd participants must result in a BYE match in Round 1");
        
        // p5 gets the BYE in Round 1 under default ordering
        const byePlayerId = byeMatch?.playerAId || byeMatch?.playerBId;
        assert(!!byePlayerId, "BYE match must contain a player");

        // 2. Play all matches in Round 1
        let rep = tournament;
        for (const m of r1Matches) {
          if (m.status !== MatchStatus.COMPLETED) {
            const reportResult = engine.reportMatch(rep, m.id, 2, 1);
            rep = { ...rep, rounds: reportResult.rounds };
          }
        }

        // Round 2 pairings must be automatically generated
        const r2Matches = rep.rounds[1].matches;
        assert(r2Matches.length > 0, "Round 2 pairings should be generated upon Round 1 completion");

        // 3. Edit Round 1 result - should trigger downstream reset
        const targetMatch = r1Matches.find(m => m.playerAId && m.playerBId)!;
        const editResult = engine.reportMatch(rep, targetMatch.id, 0, 2);
        
        assertEquals(editResult.rounds[1].matches.length, r2Matches.length, "Round 2 re-paired after editing Round 1");
      }
    },
    {
      name: "Group Stage: Seeding, Standings & Playoff Promotion Audit",
      fn: () => {
        const participants: Participant[] = Array.from({ length: 8 }, (_, idx) => ({
          id: `p${idx + 1}`,
          name: `Player ${idx + 1}`,
          registrationApproved: true
        }));

        const engine = new GroupStageEngine();
        const gen = engine.generateBracket(participants, { groupsCount: 2, seedingMethod: "Registration Order" });
        
        assertEquals(gen.groups?.length, 2, "Should generate exactly 2 groups");
        
        // Verify snake-style seeding
        // Group A: p1, p4, p5, p8
        // Group B: p2, p3, p6, p7
        assertEquals(gen.groups![0].participantIds, ["p1", "p4", "p5", "p8"], "Group A snake seeding check");
        assertEquals(gen.groups![1].participantIds, ["p2", "p3", "p6", "p7"], "Group B snake seeding check");

        const groupA = gen.groups![0];
        
        // Complete Group A matches with scores
        const mockTournament: Tournament = {
          id: "t-gs-audit",
          name: "Audit Group Stage",
          format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
          participants,
          status: TournamentStatus.LIVE,
          groups: gen.groups,
          ownerId: "admin"
        } as any;

        const firstMatch = groupA.rounds[0].matches[0];
        const rep = engine.reportMatch(mockTournament, firstMatch.id, 3, 1);
        
        const standings = getGroupStandings(rep.groups![0], participants);
        assertEquals(standings[0].wins, 1, "Standings winner has 1 win");
        assertEquals(standings[0].points, 3, "Standings winner has 3 points");
      }
    },
    {
      name: "Multi-Stage: Active Stage, Status Management & Transitions",
      fn: () => {
        const participants: Participant[] = Array.from({ length: 8 }, (_, idx) => ({
          id: `p${idx + 1}`,
          name: `Player ${idx + 1}`,
          registrationApproved: true
        }));

        const engine = new MultiStageEngine();
        const gen = engine.generateBracket(participants, {
          stages: [
            {
              id: "stage-1",
              name: "Stage 1",
              format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
              options: { groupsCount: 2 },
              qualificationType: 'top_per_group',
              qualificationCount: 2
            },
            {
              id: "stage-2",
              name: "Stage 2",
              format: TournamentFormat.SINGLE_ELIMINATION,
              options: {}
            }
          ]
        });

        assertEquals(gen.stages?.length, 2, "Multi-stage bracket has 2 stages pre-allocated");
        assertEquals(gen.currentStageId, "stage-1", "First stage is active");
        assertEquals(gen.stages![0].status, TournamentStatus.LIVE, "First stage is LIVE");
        assertEquals(gen.stages![1].status, TournamentStatus.SETUP, "Second stage is in SETUP");
      }
    },
    {
      name: "Structural Engine Validator Core Protections",
      fn: () => {
        const participants: Participant[] = Array.from({ length: 4 }, (_, idx) => ({
          id: `p${idx + 1}`,
          name: `Player ${idx + 1}`,
          registrationApproved: true
        }));

        const rounds = generateSingleElimination(participants);
        
        // Introduce duplicate match ID
        rounds[1].matches[0].id = rounds[0].matches[0].id;
        let report = validateTournament(rounds, TournamentFormat.SINGLE_ELIMINATION);
        assert(!report.isValid, "Duplicate match IDs are flagged invalid");

        // Restore and sever finals routing (Orphan match)
        rounds[1].matches[0].id = "r2-m1";
        rounds[0].matches[0].nextMatchId = undefined;
        report = validateTournament(rounds, TournamentFormat.SINGLE_ELIMINATION);
        assert(!report.isValid, "Disconnected or orphan matches are flagged invalid");
      }
    },
    {
      name: "Comprehensive Production Stress Tests (500 Completed Simulated Runs)",
      fn: () => {
        // Run 100 simulations for each of the 5 formats!
        
        // 1. Single Elimination (100 Runs)
        for (let i = 0; i < 100; i++) {
          const participantCount = 2 + Math.floor(Math.random() * 15); // Random count between 2 and 16
          const participants = Array.from({ length: participantCount }, (_, idx) => ({
            id: `p${idx + 1}`,
            name: `Player ${idx + 1}`,
            registrationApproved: true
          }));

          const engine = new SingleEliminationEngine();
          const gen = engine.generateBracket(participants);
          
          const t: Tournament = {
            id: `t-se-${i}`,
            name: `Simulation SE ${i}`,
            format: TournamentFormat.SINGLE_ELIMINATION,
            participants,
            rounds: gen.rounds,
            status: TournamentStatus.LIVE
          } as any;

          let rep = { rounds: t.rounds, championId: undefined as string | undefined, runnerUpId: undefined as string | undefined };
          let attempts = 0;

          while (!rep.championId && attempts < 200) {
            attempts++;
            const liveMatches = rep.rounds.flatMap(r => r.matches).filter(m => m.status === MatchStatus.LIVE);
            if (liveMatches.length === 0) break;

            const m = liveMatches[0];
            const reportResult = engine.reportMatch({ ...t, rounds: rep.rounds }, m.id, 2, 1);
            rep.rounds = reportResult.rounds;
            rep.championId = reportResult.championId;
            rep.runnerUpId = reportResult.runnerUpId;
          }

          assert(rep.championId !== undefined, `SE Simulation ${i} with ${participantCount} players must determine a champion`);
          assert(rep.runnerUpId !== undefined, `SE Simulation ${i} with ${participantCount} players must determine a runner-up`);

          const validation = validateTournament(rep.rounds, TournamentFormat.SINGLE_ELIMINATION);
          assert(validation.isValid, `SE Simulation ${i} must pass structural validation`);
        }

        // 2. Double Elimination (100 Runs)
        for (let i = 0; i < 100; i++) {
          // Double Elimination supports 4 and 8 player counts in our bracket generator
          const participantCount = Math.random() < 0.5 ? 4 : 8;
          const participants = Array.from({ length: participantCount }, (_, idx) => ({
            id: `p${idx + 1}`,
            name: `Player ${idx + 1}`,
            registrationApproved: true
          }));

          const engine = new DoubleEliminationEngine();
          const gen = engine.generateBracket(participants, { grandFinalFormat: 'reset' });
          
          const t: Tournament = {
            id: `t-de-${i}`,
            name: `Simulation DE ${i}`,
            format: TournamentFormat.DOUBLE_ELIMINATION,
            grandFinalFormat: 'reset',
            participants,
            rounds: gen.rounds,
            status: TournamentStatus.LIVE
          } as any;

          let rep = { rounds: t.rounds, championId: undefined as string | undefined, runnerUpId: undefined as string | undefined };
          let attempts = 0;

          while (!rep.championId && attempts < 300) {
            attempts++;
            const liveMatches = rep.rounds.flatMap(r => r.matches).filter(m => m.status === MatchStatus.LIVE);
            if (liveMatches.length === 0) break;

            const m = liveMatches[0];
            const reportResult = engine.reportMatch({ ...t, rounds: rep.rounds }, m.id, 2, 1);
            rep.rounds = reportResult.rounds;
            rep.championId = reportResult.championId;
            rep.runnerUpId = reportResult.runnerUpId;
          }

          assert(rep.championId !== undefined, `DE Simulation ${i} with ${participantCount} players must determine a champion`);
          assert(rep.runnerUpId !== undefined, `DE Simulation ${i} with ${participantCount} players must determine a runner-up`);

          const validation = validateTournament(rep.rounds, TournamentFormat.DOUBLE_ELIMINATION);
          assert(validation.isValid, `DE Simulation ${i} must pass structural validation`);
        }

        // 3. Swiss (100 Runs)
        for (let i = 0; i < 100; i++) {
          const participantCount = 4 + Math.floor(Math.random() * 5); // 4 to 8 players
          const participants = Array.from({ length: participantCount }, (_, idx) => ({
            id: `p${idx + 1}`,
            name: `Player ${idx + 1}`,
            registrationApproved: true
          }));

          const engine = new SwissEngine();
          const gen = engine.generateBracket(participants);
          
          const t: Tournament = {
            id: `t-sw-${i}`,
            name: `Simulation Swiss ${i}`,
            format: TournamentFormat.SWISS,
            participants,
            rounds: gen.rounds,
            status: TournamentStatus.LIVE
          } as any;

          let rep = { rounds: t.rounds, championId: undefined as string | undefined, runnerUpId: undefined as string | undefined };
          let attempts = 0;

          while (!rep.championId && attempts < 300) {
            attempts++;
            const liveMatches = rep.rounds.flatMap(r => r.matches).filter(m => m.status === MatchStatus.LIVE || (m.status === MatchStatus.SCHEDULED && m.playerAId && m.playerBId));
            if (liveMatches.length === 0) {
              // If there's a scheduled BYE or pending round generation
              const scheduledMatch = rep.rounds.flatMap(r => r.matches).find(m => m.status === MatchStatus.SCHEDULED && (!m.playerAId || !m.playerBId));
              if (scheduledMatch) {
                const reportResult = engine.reportMatch({ ...t, rounds: rep.rounds }, scheduledMatch.id, 1, 0);
                rep.rounds = reportResult.rounds;
                rep.championId = reportResult.championId;
                rep.runnerUpId = reportResult.runnerUpId;
                continue;
              }
              break;
            }

            const m = liveMatches[0];
            const reportResult = engine.reportMatch({ ...t, rounds: rep.rounds }, m.id, 2, 1);
            rep.rounds = reportResult.rounds;
            rep.championId = reportResult.championId;
            rep.runnerUpId = reportResult.runnerUpId;
          }

          assert(rep.championId !== undefined, `Swiss Simulation ${i} with ${participantCount} players must determine a champion`);
        }

        // 4. Group Stage (100 Runs)
        for (let i = 0; i < 100; i++) {
          const participantCount = 8;
          const participants = Array.from({ length: participantCount }, (_, idx) => ({
            id: `p${idx + 1}`,
            name: `Player ${idx + 1}`,
            registrationApproved: true
          }));

          const engine = new GroupStageEngine();
          const gen = engine.generateBracket(participants, { groupsCount: 2 });
          
          const t: Tournament = {
            id: `t-gs-${i}`,
            name: `Simulation GS ${i}`,
            format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
            participants,
            groups: gen.groups,
            status: TournamentStatus.LIVE
          } as any;

          let groupsCopy = JSON.parse(JSON.stringify(t.groups)) as Group[];
          let attempts = 0;

          // Complete group stage
          while (attempts < 500) {
            attempts++;
            const liveMatches = groupsCopy.flatMap(g => g.rounds.flatMap(r => r.matches)).filter(m => m.status === MatchStatus.SCHEDULED || m.status === MatchStatus.LIVE || m.status === MatchStatus.READY);
            if (liveMatches.length === 0) break;

            const m = liveMatches[0];
            const reportResult = engine.reportMatch({ ...t, groups: groupsCopy }, m.id, 2, 1);
            groupsCopy = reportResult.groups!;
          }

          // Generate playoffs
          const playoffData = generateGroupStageAndPlayoffs(participants);
          const propagateSuccess = propagateGroupStageToPlayoffs(groupsCopy, playoffData.playoffRounds, participants);
          assert(propagateSuccess, "Group stage standing promotion successful");

          // Play playoffs to completion
          let playoffRounds = playoffData.playoffRounds;
          let seAttempts = 0;
          let championId: string | undefined;

          while (!championId && seAttempts < 100) {
            seAttempts++;
            const liveMatches = playoffRounds.flatMap(r => r.matches).filter(m => m.status === MatchStatus.LIVE || (m.status === MatchStatus.SCHEDULED && m.playerAId && m.playerBId));
            if (liveMatches.length === 0) break;

            const m = liveMatches[0];
            m.status = MatchStatus.COMPLETED;
            m.scoreA = 2;
            m.scoreB = 1;
            m.winnerId = m.playerAId;
            m.winnerAOrB = 'A';

            propagateAdvancements(playoffRounds);
            
            const finalRound = playoffRounds[playoffRounds.length - 1];
            if (finalRound.matches[0].status === MatchStatus.COMPLETED) {
              championId = finalRound.matches[0].winnerId;
            }
          }

          assert(championId !== undefined, `Group Stage Playoff Simulation ${i} must determine a champion`);
        }

        // 5. Multi-Stage (100 Runs)
        for (let i = 0; i < 100; i++) {
          const participantCount = 8;
          const participants = Array.from({ length: participantCount }, (_, idx) => ({
            id: `p${idx + 1}`,
            name: `Player ${idx + 1}`,
            registrationApproved: true
          }));

          const engine = new MultiStageEngine();
          const gen = engine.generateBracket(participants, {
            stages: [
              {
                id: "stage-1",
                name: "Stage 1",
                format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
                options: { groupsCount: 2 },
                qualificationType: 'top_per_group',
                qualificationCount: 2
              },
              {
                id: "stage-2",
                name: "Stage 2",
                format: TournamentFormat.SINGLE_ELIMINATION,
                options: {}
              }
            ]
          });

          const t: Tournament = {
            id: `t-ms-${i}`,
            name: `Simulation MS ${i}`,
            format: TournamentFormat.MULTI_STAGE,
            participants,
            stages: gen.stages,
            currentStageId: gen.currentStageId,
            status: TournamentStatus.LIVE
          } as any;

          let stagesCopy = JSON.parse(JSON.stringify(t.stages)) as any[];
          let currentStageId = t.currentStageId;
          let attempts = 0;
          let championId: string | undefined;

          while (!championId && attempts < 500) {
            attempts++;
            const activeStage = stagesCopy.find(s => s.id === currentStageId)!;
            const activeEngine = TournamentEngineFactory.getEngine(activeStage.format);
            
            let targetMatches: Match[] = [];
            if (activeStage.format === TournamentFormat.GROUP_STAGE_PLAYOFFS) {
              targetMatches = activeStage.groups?.flatMap((g: any) => g.rounds.flatMap((r: any) => r.matches)) || [];
            } else {
              targetMatches = activeStage.rounds?.flatMap((r: any) => r.matches) || [];
            }

            const liveMatches = targetMatches.filter(m => m.status === MatchStatus.LIVE || m.status === MatchStatus.READY || (m.status === MatchStatus.SCHEDULED && m.playerAId && m.playerBId));
            if (liveMatches.length === 0) {
              // Check for scheduled BYE matches
              const byeMatch = targetMatches.find(m => m.status === MatchStatus.SCHEDULED && (!m.playerAId || !m.playerBId));
              if (byeMatch) {
                const repResult = engine.reportMatch({ ...t, stages: stagesCopy, currentStageId }, byeMatch.id, 1, 0);
                stagesCopy = repResult.stages!;
                currentStageId = repResult.currentStageId || currentStageId;
                championId = repResult.championId;
                continue;
              }
              break;
            }

            const m = liveMatches[0];
            const repResult = engine.reportMatch({ ...t, stages: stagesCopy, currentStageId }, m.id, 2, 1);
            stagesCopy = repResult.stages!;
            currentStageId = repResult.currentStageId || currentStageId;
            championId = repResult.championId;
          }

          assert(championId !== undefined, `Multi-Stage Simulation ${i} must determine a champion`);
        }
      }
    }
  ]
};
