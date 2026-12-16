import { Tournament, Participant, Round, Group, Stage, TournamentFormat, Match, MatchStatus, TournamentStatus, GrandFinalFormat, Placements } from "../types";
import { generateSingleElimination, generateDoubleElimination, propagateAdvancements, propagateDoubleElimination, getGroupStandings } from "./bracketGenerator";

export interface BracketGenerationResult {
  rounds: Round[];
  groups?: Group[];
  playoffRounds?: Round[];
  stages?: Stage[];
  currentStageId?: string;
}

export interface MatchReportResult {
  rounds: Round[];
  groups?: Group[];
  playoffRounds?: Round[];
  championId?: string;
  runnerUpId?: string;
  stages?: Stage[];
  currentStageId?: string;
  placements?: Placements;
  participantPlacements?: Record<string, string>;
}

export interface TournamentEngine {
  generateBracket(participants: Participant[], options?: any): BracketGenerationResult;
  reportMatch(tournament: Tournament, matchId: string, scoreA: number, scoreB: number, options?: any): MatchReportResult;
  getStandings(tournament: Tournament): any[];
  isTournamentComplete(tournament: Tournament): boolean;
}

export class SingleEliminationEngine implements TournamentEngine {
  generateBracket(participants: Participant[], options?: any): BracketGenerationResult {
    const rounds = generateSingleElimination(participants);
    return { rounds };
  }

  reportMatch(tournament: Tournament, matchId: string, scoreA: number, scoreB: number, options?: any): MatchReportResult {
    if (this.isTournamentComplete(tournament) && !options?.allowCompletedEdit) {
      throw new Error("Cannot report score for a completed tournament.");
    }

    if (scoreA < 0 || scoreB < 0) {
      throw new Error("Scores cannot be negative.");
    }

    if (scoreA === scoreB) {
      throw new Error("Ties are not allowed in elimination matches.");
    }

    // 1. Create a deep copy of tournament rounds
    const updatedRounds = JSON.parse(JSON.stringify(tournament.rounds || [])) as Round[];

    // 2. Locate the reported match and update it
    let foundMatch: Match | undefined;
    for (const round of updatedRounds) {
      foundMatch = round.matches.find(m => m.id === matchId);
      if (foundMatch) break;
    }

    if (foundMatch) {
      if (!foundMatch.playerAId || !foundMatch.playerBId) {
        throw new Error("Cannot report score for a match before both participants are determined.");
      }

      foundMatch.scoreA = scoreA;
      foundMatch.scoreB = scoreB;
      if (scoreA > scoreB) {
        foundMatch.winnerId = foundMatch.playerAId;
        foundMatch.winnerAOrB = 'A';
      } else {
        foundMatch.winnerId = foundMatch.playerBId;
        foundMatch.winnerAOrB = 'B';
      }
      foundMatch.status = MatchStatus.COMPLETED;

      if (options) {
        if (options.notes !== undefined) foundMatch.notes = options.notes;
        if (options.screenshot !== undefined) foundMatch.screenshot = options.screenshot;
        if (options.screenshots !== undefined) foundMatch.screenshots = options.screenshots;
        if (options.winnerAOrB !== undefined) foundMatch.winnerAOrB = options.winnerAOrB;
        if (options.structuredResult !== undefined) foundMatch.structuredResult = options.structuredResult;
      }
    }

    // 3. Reset all derived matches first, so any edit/re-propagation is fresh
    const derivedAs = new Set<string>();
    const derivedBs = new Set<string>();
    const allMatches = updatedRounds.flatMap(r => r.matches);
    allMatches.forEach(m => {
      if (m.nextMatchId) {
        if (m.nextMatchSlot === 'A') derivedAs.add(m.nextMatchId);
        if (m.nextMatchSlot === 'B') derivedBs.add(m.nextMatchId);
      }
    });

    allMatches.forEach(m => {
      if (derivedAs.has(m.id)) {
        m.playerAId = undefined;
        m.playerAName = "TBD";
      }
      if (derivedBs.has(m.id)) {
        m.playerBId = undefined;
        m.playerBName = "TBD";
      }
      if (m.status !== MatchStatus.COMPLETED) {
        m.scoreA = undefined;
        m.scoreB = undefined;
        m.winnerId = undefined;
        m.winnerAOrB = undefined;
        m.status = MatchStatus.SCHEDULED;
      }
    });

    // 4. Propagate advancements
    propagateAdvancements(updatedRounds);

    // 5. Check if finals are complete to set champion/runner-up
    let championId: string | undefined;
    let runnerUpId: string | undefined;

    if (updatedRounds.length > 0) {
      const finalRound = updatedRounds[updatedRounds.length - 1];
      const completedFinalMatch = finalRound.matches.find(m => m.status === MatchStatus.COMPLETED);
      if (completedFinalMatch) {
        championId = completedFinalMatch.winnerId || undefined;
        runnerUpId = completedFinalMatch.winnerAOrB === 'A' ? completedFinalMatch.playerBId : completedFinalMatch.playerAId;
      }
    }

    return {
      rounds: updatedRounds,
      championId,
      runnerUpId
    };
  }

  getStandings(tournament: Tournament): any[] {
    const rounds = tournament.rounds || [];
    if (rounds.length === 0) {
      return tournament.participants.map(p => ({
        participantId: p.id,
        name: p.name,
        rank: undefined,
        placementLabel: "TBD",
        wins: 0,
        losses: 0,
        played: 0
      }));
    }

    const totalRounds = rounds.length;

    // Helper to find a participant's last match where they played
    const getEliminationInfo = (pId: string) => {
      // Traverse from last round back to first round
      for (let rIdx = totalRounds - 1; rIdx >= 0; rIdx--) {
        const round = rounds[rIdx];
        const match = round.matches.find(m => m.playerAId === pId || m.playerBId === pId);
        if (match) {
          const isCompleted = match.status === MatchStatus.COMPLETED;
          if (isCompleted) {
            const isWinner = match.winnerId === pId;
            return { roundIndex: rIdx, match, lost: !isWinner, completed: true };
          } else {
            return { roundIndex: rIdx, match, lost: false, completed: false };
          }
        }
      }
      return null;
    };

    // Check if there is a 3rd place match
    const thirdPlaceMatch = rounds.flatMap(r => r.matches).find(m => 
      m.id.includes("3rd") || 
      m.id.includes("third") || 
      (m.roundName && (m.roundName.toLowerCase().includes("third") || m.roundName.toLowerCase().includes("3rd")))
    );

    const unsortedStandings = tournament.participants.map(p => {
      // Count wins, losses, and played
      let wins = 0;
      let losses = 0;
      let played = 0;
      rounds.forEach(r => {
        r.matches.forEach(m => {
          if (m.status === MatchStatus.COMPLETED) {
            if (m.playerAId === p.id || m.playerBId === p.id) played++;
            if (m.winnerId === p.id) {
              wins++;
            } else if (m.playerAId === p.id || m.playerBId === p.id) {
              losses++;
            }
          } else if (m.status === MatchStatus.LIVE) {
            if (m.playerAId === p.id || m.playerBId === p.id) played++;
          }
        });
      });

      // Special case: if champion or runner-up is explicitly set on tournament
      if (tournament.championId === p.id) {
        return {
          participantId: p.id,
          name: p.name,
          rank: 1,
          placementLabel: "1st",
          wins,
          losses,
          played
        };
      }
      if (tournament.runnerUpId === p.id) {
        return {
          participantId: p.id,
          name: p.name,
          rank: 2,
          placementLabel: "2nd",
          wins,
          losses,
          played
        };
      }

      // Check elimination
      const elimInfo = getEliminationInfo(p.id);
      if (!elimInfo) {
        return {
          participantId: p.id,
          name: p.name,
          rank: undefined,
          placementLabel: "TBD",
          wins,
          losses,
          played
        };
      }

      const { roundIndex, match, lost, completed } = elimInfo;

      if (completed) {
        if (lost) {
          // If lost in the final round (which is index totalRounds - 1)
          const isThirdPlace = thirdPlaceMatch && thirdPlaceMatch.id === match.id;
          if (roundIndex === totalRounds - 1 && !isThirdPlace) {
            return {
              participantId: p.id,
              name: p.name,
              rank: 2,
              placementLabel: "2nd",
              wins,
              losses,
              played
            };
          }

          // If lost in Semifinals (index totalRounds - 2)
          if (roundIndex === totalRounds - 2) {
            if (thirdPlaceMatch && thirdPlaceMatch.status === MatchStatus.COMPLETED) {
              const isThirdPlaceWinner = thirdPlaceMatch.winnerId === p.id;
              const isThirdPlaceParticipant = thirdPlaceMatch.playerAId === p.id || thirdPlaceMatch.playerBId === p.id;
              if (isThirdPlaceParticipant) {
                return isThirdPlaceWinner ? {
                  participantId: p.id,
                  name: p.name,
                  rank: 3,
                  placementLabel: "3rd",
                  wins,
                  losses,
                  played
                } : {
                  participantId: p.id,
                  name: p.name,
                  rank: 4,
                  placementLabel: "4th",
                  wins,
                  losses,
                  played
                };
              }
            }
            // Semifinal loser without third-place match, or third place match not complete yet
            return {
              participantId: p.id,
              name: p.name,
              rank: 3,
              placementLabel: "3rd-4th",
              wins,
              losses,
              played
            };
          }

          // Otherwise, rank based on the round they were eliminated in
          const k = totalRounds - 1 - roundIndex;
          const lowRank = Math.pow(2, k) + 1;
          const highRank = Math.pow(2, k + 1);
          return {
            participantId: p.id,
            name: p.name,
            rank: lowRank,
            placementLabel: `${lowRank}th-${highRank}th`,
            wins,
            losses,
            played
          };
        } else {
          // They won their last match, but are not champ/runner-up?
          // This could be the winner of a 3rd place match!
          const isThirdPlace = thirdPlaceMatch && thirdPlaceMatch.id === match.id;
          if (isThirdPlace) {
            return {
              participantId: p.id,
              name: p.name,
              rank: 3,
              placementLabel: "3rd",
              wins,
              losses,
              played
            };
          }
          if (roundIndex === totalRounds - 1 && !isThirdPlace) {
            return {
              participantId: p.id,
              name: p.name,
              rank: 1,
              placementLabel: "1st",
              wins,
              losses,
              played
            };
          }
          // Default TBD
          return {
            participantId: p.id,
            name: p.name,
            rank: undefined,
            placementLabel: "TBD",
            wins,
            losses,
            played
          };
        }
      }

      return {
        participantId: p.id,
        name: p.name,
        rank: undefined,
        placementLabel: "TBD",
        wins,
        losses,
        played
      };
    });

    // Sort by rank ascending (stable, alphabetical by competitor name for ties)
    return [...unsortedStandings].sort((a, b) => {
      if (a.rank === undefined && b.rank === undefined) return a.name.localeCompare(b.name);
      if (a.rank === undefined) return 1;
      if (b.rank === undefined) return -1;
      if (a.rank !== b.rank) return a.rank - b.rank;
      return a.name.localeCompare(b.name);
    });
  }

  isTournamentComplete(tournament: Tournament): boolean {
    if (tournament.status === TournamentStatus.COMPLETED) return true;
    if (tournament.rounds && tournament.rounds.length > 0) {
      return tournament.rounds.every(r => r.matches.every(m => m.status === MatchStatus.COMPLETED));
    }
    return !!tournament.championId;
  }
}

export class DoubleEliminationEngine implements TournamentEngine {
  generateBracket(participants: Participant[], options?: any): BracketGenerationResult {
    const gfFormat = options?.grandFinalFormat || 'single';
    const rounds = generateDoubleElimination(participants, gfFormat);
    return { rounds };
  }

  reportMatch(tournament: Tournament, matchId: string, scoreA: number, scoreB: number, options?: any): MatchReportResult {
    if (this.isTournamentComplete(tournament) && !options?.allowCompletedEdit) {
      throw new Error("Cannot report score for a completed tournament.");
    }

    if (scoreA < 0 || scoreB < 0) {
      throw new Error("Scores cannot be negative.");
    }

    if (scoreA === scoreB) {
      throw new Error("Ties are not allowed in elimination matches.");
    }

    // 1. Create a deep copy of tournament rounds
    const updatedRounds = JSON.parse(JSON.stringify(tournament.rounds || [])) as Round[];

    // 2. Locate and update match
    let foundMatch: Match | undefined;
    for (const round of updatedRounds) {
      foundMatch = round.matches.find(m => m.id === matchId);
      if (foundMatch) break;
    }

    if (foundMatch) {
      if (!foundMatch.playerAId || !foundMatch.playerBId) {
        throw new Error("Cannot report score for a match before both participants are determined.");
      }

      foundMatch.scoreA = scoreA;
      foundMatch.scoreB = scoreB;
      if (scoreA > scoreB) {
        foundMatch.winnerId = foundMatch.playerAId;
        foundMatch.winnerAOrB = 'A';
      } else {
        foundMatch.winnerId = foundMatch.playerBId;
        foundMatch.winnerAOrB = 'B';
      }
      foundMatch.status = MatchStatus.COMPLETED;

      if (options) {
        if (options.notes !== undefined) foundMatch.notes = options.notes;
        if (options.screenshot !== undefined) foundMatch.screenshot = options.screenshot;
        if (options.screenshots !== undefined) foundMatch.screenshots = options.screenshots;
        if (options.winnerAOrB !== undefined) foundMatch.winnerAOrB = options.winnerAOrB;
        if (options.structuredResult !== undefined) foundMatch.structuredResult = options.structuredResult;
      }
    }

    // 3. Reset derived matches
    const derivedAs = new Set<string>();
    const derivedBs = new Set<string>();
    const allMatches = updatedRounds.flatMap(r => r.matches);
    allMatches.forEach(m => {
      if (m.nextMatchId) {
        if (m.nextMatchSlot === 'A') derivedAs.add(m.nextMatchId);
        if (m.nextMatchSlot === 'B') derivedBs.add(m.nextMatchId);
      }
      if (m.losersNextMatchId) {
        if (m.losersNextMatchSlot === 'A') derivedAs.add(m.losersNextMatchId);
        if (m.losersNextMatchSlot === 'B') derivedBs.add(m.losersNextMatchId);
      }
    });

    allMatches.forEach(m => {
      if (m.status !== MatchStatus.COMPLETED) {
        if (derivedAs.has(m.id)) {
          m.playerAId = undefined;
          m.playerAName = "TBD";
        }
        if (derivedBs.has(m.id)) {
          m.playerBId = undefined;
          m.playerBName = "TBD";
        }
        m.scoreA = undefined;
        m.scoreB = undefined;
        m.winnerId = undefined;
        m.winnerAOrB = undefined;
        m.status = MatchStatus.SCHEDULED;
      }
    });

    // 4. Propagate advancements & double elimination
    propagateAdvancements(updatedRounds);
    propagateDoubleElimination(allMatches, tournament.grandFinalFormat);

    // 5. Determine champion / runner-up
    let championId: string | undefined;
    let runnerUpId: string | undefined;

    const gfRound = updatedRounds.find(r => r.name === "Grand Finals");
    const gfMatch1 = gfRound?.matches.find(m => m.id === "GF-M1" || (m.bracketType === 'grand_final' && (m.matchNumber === 1 || !m.isGrandFinalReset)));
    const gfMatch2 = gfRound?.matches.find(m => m.id === "GF-M2" || (m.bracketType === 'grand_final' && (m.matchNumber === 2 || m.isGrandFinalReset)));

    if (gfMatch1 && gfMatch1.status === MatchStatus.COMPLETED) {
      if (gfMatch2 && gfMatch2.status === MatchStatus.COMPLETED) {
        championId = gfMatch2.winnerId || undefined;
        runnerUpId = gfMatch2.winnerAOrB === 'A' ? gfMatch2.playerBId : gfMatch2.playerAId;
      } else {
        championId = gfMatch1.winnerId || undefined;
        runnerUpId = gfMatch1.winnerAOrB === 'A' ? gfMatch1.playerBId : gfMatch1.playerAId;
      }
    }

    return {
      rounds: updatedRounds,
      championId,
      runnerUpId
    };
  }

  getStandings(tournament: Tournament): any[] {
    const rounds = tournament.rounds || [];
    if (rounds.length === 0) {
      return tournament.participants.map(p => ({
        participantId: p.id,
        name: p.name,
        rank: undefined,
        placementLabel: "TBD",
        wins: 0,
        losses: 0,
        played: 0
      }));
    }

    // Sort rounds by roundNumber
    const sortedRounds = [...rounds].sort((a, b) => a.roundNumber - b.roundNumber);

    // Get all matches
    const allMatches = sortedRounds.flatMap(r => r.matches);

    // Find champion and runnerUp
    let champId = tournament.championId;
    let runnerId = tournament.runnerUpId;

    const gfRound = sortedRounds.find(r => r.name === "Grand Finals");
    if (gfRound) {
      const gfMatch1 = gfRound.matches.find(m => m.id === "GF-M1");
      const gfMatch2 = gfRound.matches.find(m => m.id === "GF-M2");
      if (gfMatch1 && gfMatch1.status === MatchStatus.COMPLETED) {
        if (gfMatch2 && gfMatch2.status === MatchStatus.COMPLETED) {
          champId = gfMatch2.winnerId || undefined;
          runnerId = gfMatch2.winnerAOrB === 'A' ? gfMatch2.playerBId : gfMatch2.playerAId;
        } else {
          champId = gfMatch1.winnerId || undefined;
          runnerId = gfMatch1.winnerAOrB === 'A' ? gfMatch1.playerBId : gfMatch1.playerAId;
        }
      }
    }

    // Now let's gather all losers rounds (bracketType === "losers" or has "LB" or "Losers" in round name)
    const losersRounds = sortedRounds.filter(r => 
      r.matches.some(m => m.bracketType === "losers") || 
      r.name.toLowerCase().includes("losers")
    );

    // Sort losers rounds by roundNumber ascending
    const losersRoundsAsc = [...losersRounds].sort((a, b) => a.roundNumber - b.roundNumber);

    // Let's map each participant to their elimination info
    const elimMap = new Map<string, { roundNumber: number, roundName: string, roundIndex: number }>();

    losersRoundsAsc.forEach((lr, lrIdx) => {
      lr.matches.forEach(m => {
        if (m.status === MatchStatus.COMPLETED && m.winnerId) {
          const loserId = m.winnerId === m.playerAId ? m.playerBId : m.playerAId;
          if (loserId) {
            elimMap.set(loserId, {
              roundNumber: lr.roundNumber,
              roundName: lr.name,
              roundIndex: lrIdx
            });
          }
        }
      });
    });

    // Also check if any player lost in Grand Finals
    let gfLoserId: string | undefined;
    if (gfRound) {
      const gfMatch1 = gfRound.matches.find(m => m.id === "GF-M1" || (m.bracketType === 'grand_final' && (m.matchNumber === 1 || !m.isGrandFinalReset)));
      const gfMatch2 = gfRound.matches.find(m => m.id === "GF-M2" || (m.bracketType === 'grand_final' && (m.matchNumber === 2 || m.isGrandFinalReset)));
      if (gfMatch1 && gfMatch1.status === MatchStatus.COMPLETED) {
        if (gfMatch2 && gfMatch2.status === MatchStatus.COMPLETED) {
          gfLoserId = gfMatch2.winnerAOrB === 'A' ? gfMatch2.playerBId : gfMatch2.playerAId;
        } else {
          gfLoserId = gfMatch1.winnerAOrB === 'A' ? gfMatch1.playerBId : gfMatch1.playerAId;
        }
      }
    }

    const unsortedStandings = tournament.participants.map(p => {
      // Calculate wins, losses, and played for stats
      let wins = 0;
      let losses = 0;
      let played = 0;
      allMatches.forEach(m => {
        if (m.status === MatchStatus.COMPLETED) {
          if (m.playerAId === p.id || m.playerBId === p.id) played++;
          if (m.winnerId === p.id) {
            wins++;
          } else if (m.playerAId === p.id || m.playerBId === p.id) {
            losses++;
          }
        } else if (m.status === MatchStatus.LIVE) {
          if (m.playerAId === p.id || m.playerBId === p.id) played++;
        }
      });

      if (champId === p.id) {
        return {
          participantId: p.id,
          name: p.name,
          rank: 1,
          placementLabel: "1st",
          wins,
          losses,
          played
        };
      }

      if (runnerId === p.id || (gfLoserId === p.id && !champId)) {
        return {
          participantId: p.id,
          name: p.name,
          rank: 2,
          placementLabel: "2nd",
          wins,
          losses,
          played
        };
      }

      // Check losers rounds
      const elim = elimMap.get(p.id);
      if (elim) {
        const isLosersFinal = elim.roundName.toLowerCase().includes("final") || elim.roundIndex === losersRoundsAsc.length - 1;
        if (isLosersFinal) {
          return {
            participantId: p.id,
            name: p.name,
            rank: 3,
            placementLabel: "3rd",
            wins,
            losses,
            played
          };
        }

        // Calculate their rank interval mathematically!
        let subsequentEliminatedCount = 2; // 1st (Champ) + 2nd (GF Loser) = 2
        for (let idx = losersRoundsAsc.length - 1; idx > elim.roundIndex; idx--) {
          const lr = losersRoundsAsc[idx];
          subsequentEliminatedCount += lr.matches.length;
        }

        const currentRoundMatchesCount = losersRoundsAsc[elim.roundIndex].matches.length;
        const lowRank = subsequentEliminatedCount + 1;
        const highRank = subsequentEliminatedCount + currentRoundMatchesCount;

        if (lowRank === highRank) {
          return {
            participantId: p.id,
            name: p.name,
            rank: lowRank,
            placementLabel: `${lowRank}th`,
            wins,
            losses,
            played
          };
        } else {
          return {
            participantId: p.id,
            name: p.name,
            rank: lowRank,
            placementLabel: `${lowRank}th-${highRank}th`,
            wins,
            losses,
            played
          };
        }
      }

      return {
        participantId: p.id,
        name: p.name,
        rank: undefined,
        placementLabel: "TBD",
        wins,
        losses,
        played
      };
    });

    // Sort by rank ascending (stable, alphabetical by competitor name for ties)
    return [...unsortedStandings].sort((a, b) => {
      if (a.rank === undefined && b.rank === undefined) return a.name.localeCompare(b.name);
      if (a.rank === undefined) return 1;
      if (b.rank === undefined) return -1;
      if (a.rank !== b.rank) return a.rank - b.rank;
      return a.name.localeCompare(b.name);
    });
  }

  isTournamentComplete(tournament: Tournament): boolean {
    if (tournament.status === TournamentStatus.COMPLETED) return true;
    if (tournament.championId) return true;

    // Check if the grand final has determined a winner
    if (tournament.rounds && tournament.rounds.length > 0) {
      const gfRound = tournament.rounds.find(r => r.name === "Grand Finals");
      if (gfRound) {
        const gfMatch1 = gfRound.matches.find(m => m.id === "GF-M1" || (m.bracketType === 'grand_final' && (m.matchNumber === 1 || !m.isGrandFinalReset)));
        const gfMatch2 = gfRound.matches.find(m => m.id === "GF-M2" || (m.bracketType === 'grand_final' && (m.matchNumber === 2 || m.isGrandFinalReset)));
        if (gfMatch1 && gfMatch1.status === MatchStatus.COMPLETED) {
          // Double Elimination format allows exactly ONE Grand Finals match.
          // Completing GF-M1 completes the tournament directly.
          return true;
        }
        return false;
      }
      return tournament.rounds.every(r => r.matches.every(m => m.status === MatchStatus.COMPLETED));
    }
    return false;
  }
}

interface Pair {
  playerAId: string;
  playerBId: string;
}

export interface SwissPlayerStanding {
  participantId: string;
  name: string;
  wins: number;
  losses: number;
  ties: number;
  matchPoints: number;
  buchholz: number;
  medianBuchholz?: number;
  opponentMatchWinPercentage: number;
  scoreDifference?: number;
  byeCount: number;
  initialSeed: number;
  playedAgainst: string[];
  tiebreakReason?: string;
}

export function getSwissRoundCount(numParticipants: number, options?: any): number {
  if (options?.rounds !== undefined) return Number(options.rounds);
  if (options?.roundsCount !== undefined) return Number(options.roundsCount);
  
  if (numParticipants <= 8) return 3;
  if (numParticipants <= 16) return 4;
  if (numParticipants <= 32) return 5;
  return 6;
}

function shuffleArray<T>(array: T[]): T[] {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function generateRound1Swiss(participants: Participant[], options?: any): Round {
  let list = [...participants];
  if (options?.randomize || options?.seedingMethod === 'Random') {
    list = shuffleArray(list);
  }

  const matches: Match[] = [];
  let byePlayer: Participant | undefined;

  if (list.length % 2 !== 0) {
    // Last player gets BYE
    byePlayer = list.pop();
  }

  const half = list.length / 2;
  const topHalf = list.slice(0, half);
  const bottomHalf = list.slice(half);

  for (let i = 0; i < half; i++) {
    const playerA = topHalf[i];
    const playerB = bottomHalf[i];

    matches.push({
      id: `swiss-r1-m${i + 1}`,
      roundNumber: 1,
      roundName: "Round 1",
      matchIndex: i,
      playerAId: playerA.id,
      playerAName: playerA.name,
      playerBId: playerB.id,
      playerBName: playerB.name,
      status: MatchStatus.LIVE,
      date: new Date().toLocaleDateString(),
      referee: "Default Ref",
      notes: ""
    });
  }

  if (byePlayer) {
    matches.push({
      id: `swiss-r1-m${half + 1}`,
      roundNumber: 1,
      roundName: "Round 1",
      matchIndex: half,
      playerAId: byePlayer.id,
      playerAName: byePlayer.name,
      playerBId: undefined,
      playerBName: "BYE",
      status: MatchStatus.COMPLETED,
      scoreA: 1,
      scoreB: 0,
      winnerId: byePlayer.id,
      winnerAOrB: 'A',
      date: new Date().toLocaleDateString(),
      referee: "Default Ref",
      notes: `${byePlayer.name} wins by BYE`
    });
  }

  return {
    roundNumber: 1,
    name: "Round 1",
    matches
  };
}

function backtrackPairings(
  players: string[],
  history: Map<string, Set<string>>,
  scores: Map<string, number>
): Pair[] | null {
  if (players.length === 0) {
    return [];
  }

  const pA = players[0];
  const remaining = players.slice(1);

  // Find all possible opponents for pA
  const faced = history.get(pA) || new Set<string>();
  const candidates = remaining.filter(pB => !faced.has(pB));

  // Sort candidates by score difference to pA (closest first)
  const scoreA = scores.get(pA) || 0;
  candidates.sort((c1, c2) => {
    const diff1 = Math.abs((scores.get(c1) || 0) - scoreA);
    const diff2 = Math.abs((scores.get(c2) || 0) - scoreA);
    return diff1 - diff2;
  });

  for (const pB of candidates) {
    const nextPlayers = remaining.filter(p => p !== pB);
    const subPairings = backtrackPairings(nextPlayers, history, scores);
    if (subPairings !== null) {
      return [{ playerAId: pA, playerBId: pB }, ...subPairings];
    }
  }

  return null;
}

function findSwissPairings(
  playerIds: string[],
  history: Map<string, Set<string>>,
  scores: Map<string, number>,
  byesCount: Map<string, number>,
  hasOddCount: boolean
): { pairings: Pair[]; byePlayerId?: string } | null {
  const sortedPlayers = [...playerIds].sort((a, b) => (scores.get(b) || 0) - (scores.get(a) || 0));

  if (hasOddCount) {
    const byeCandidates = [...sortedPlayers]
      .filter(pId => (byesCount.get(pId) || 0) === 0)
      .reverse(); // Lowest score first

    for (const byePlayerId of byeCandidates) {
      const remainingPlayers = sortedPlayers.filter(p => p !== byePlayerId);
      const pairings = backtrackPairings(remainingPlayers, history, scores);
      if (pairings) {
        return { pairings, byePlayerId };
      }
    }

    // Fallback if no candidate without a BYE works
    const allByeCandidates = [...sortedPlayers].reverse();
    for (const byePlayerId of allByeCandidates) {
      const remainingPlayers = sortedPlayers.filter(p => p !== byePlayerId);
      const pairings = backtrackPairings(remainingPlayers, history, scores);
      if (pairings) {
        return { pairings, byePlayerId };
      }
    }
    return null;
  } else {
    const pairings = backtrackPairings(sortedPlayers, history, scores);
    if (pairings) {
      return { pairings };
    }
    return null;
  }
}

export function generateSwissPairingsForRound(
  participants: Participant[],
  rounds: Round[],
  nextRoundNumber: number
): Match[] {
  const approved = participants.filter(p => p.registrationApproved);
  const playerIds = approved.map(p => p.id);

  const history = new Map<string, Set<string>>();
  const scores = new Map<string, number>();
  const byesCount = new Map<string, number>();

  playerIds.forEach(pId => {
    history.set(pId, new Set<string>());
    scores.set(pId, 0);
    byesCount.set(pId, 0);
  });

  rounds.forEach(r => {
    r.matches.forEach(m => {
      const pAId = m.playerAId;
      const pBId = m.playerBId;

      if (pAId && pBId) {
        if (history.has(pAId)) history.get(pAId)!.add(pBId);
        if (history.has(pBId)) history.get(pBId)!.add(pAId);
      }

      if (m.status === MatchStatus.COMPLETED) {
        if (pAId && pBId) {
          if (m.winnerId === pAId) {
            scores.set(pAId, (scores.get(pAId) || 0) + 3);
          } else if (m.winnerId === pBId) {
            scores.set(pBId, (scores.get(pBId) || 0) + 3);
          } else {
            scores.set(pAId, (scores.get(pAId) || 0) + 1);
            scores.set(pBId, (scores.get(pBId) || 0) + 1);
          }
        } else if (pAId) {
          scores.set(pAId, (scores.get(pAId) || 0) + 3);
          byesCount.set(pAId, (byesCount.get(pAId) || 0) + 1);
        } else if (pBId) {
          scores.set(pBId, (scores.get(pBId) || 0) + 3);
          byesCount.set(pBId, (byesCount.get(pBId) || 0) + 1);
        }
      }
    });
  });

  const hasOddCount = playerIds.length % 2 !== 0;
  const pairingResult = findSwissPairings(playerIds, history, scores, byesCount, hasOddCount);

  if (!pairingResult) {
    throw new Error(`Unable to generate valid Swiss pairings for Round ${nextRoundNumber} without repeating opponents.`);
  }

  const matches: Match[] = [];
  let matchIndex = 0;

  pairingResult.pairings.forEach(pair => {
    const playerA = approved.find(p => p.id === pair.playerAId)!;
    const playerB = approved.find(p => p.id === pair.playerBId)!;

    matches.push({
      id: `swiss-r${nextRoundNumber}-m${matchIndex + 1}`,
      roundNumber: nextRoundNumber,
      roundName: `Round ${nextRoundNumber}`,
      matchIndex: matchIndex,
      playerAId: playerA.id,
      playerAName: playerA.name,
      playerBId: playerB.id,
      playerBName: playerB.name,
      status: MatchStatus.LIVE,
      date: new Date().toLocaleDateString(),
      referee: "Default Ref",
      notes: ""
    });
    matchIndex++;
  });

  if (pairingResult.byePlayerId) {
    const byePlayer = approved.find(p => p.id === pairingResult.byePlayerId)!;
    matches.push({
      id: `swiss-r${nextRoundNumber}-m${matchIndex + 1}`,
      roundNumber: nextRoundNumber,
      roundName: `Round ${nextRoundNumber}`,
      matchIndex: matchIndex,
      playerAId: byePlayer.id,
      playerAName: byePlayer.name,
      playerBId: undefined,
      playerBName: "BYE",
      status: MatchStatus.COMPLETED,
      scoreA: 1,
      scoreB: 0,
      winnerId: byePlayer.id,
      winnerAOrB: 'A',
      date: new Date().toLocaleDateString(),
      referee: "Default Ref",
      notes: `${byePlayer.name} wins by BYE`
    });
  }

  return matches;
}

export class SwissEngine implements TournamentEngine {
  generateBracket(participants: Participant[], options?: any): BracketGenerationResult {
    const approved = participants.filter(p => p.registrationApproved);
    if (approved.length === 0) {
      return { rounds: [] };
    }

    const round1 = generateRound1Swiss(approved, options);
    const rounds: Round[] = [round1];

    const totalRounds = getSwissRoundCount(approved.length, options);

    for (let r = 2; r <= totalRounds; r++) {
      rounds.push({
        roundNumber: r,
        name: `Round ${r} (Pending)`,
        matches: []
      });
    }

    return { rounds };
  }

  reportMatch(tournament: Tournament, matchId: string, scoreA: number, scoreB: number, options?: any): MatchReportResult {
    if (scoreA < 0 || scoreB < 0) {
      throw new Error("Scores cannot be negative.");
    }

    const updatedRounds = JSON.parse(JSON.stringify(tournament.rounds || [])) as Round[];

    let foundMatch: Match | undefined;
    let foundRound: Round | undefined;
    for (const round of updatedRounds) {
      foundMatch = round.matches.find(m => m.id === matchId);
      if (foundMatch) {
        foundRound = round;
        break;
      }
    }

    if (foundMatch) {
      if ((!foundMatch.playerAId && foundMatch.playerAName !== "BYE") || (!foundMatch.playerBId && foundMatch.playerBName !== "BYE")) {
        throw new Error("Cannot report score for a match before both participants are determined.");
      }

      foundMatch.scoreA = scoreA;
      foundMatch.scoreB = scoreB;
      if (scoreA > scoreB) {
        foundMatch.winnerId = foundMatch.playerAId;
        foundMatch.winnerAOrB = 'A';
      } else if (scoreB > scoreA) {
        foundMatch.winnerId = foundMatch.playerBId;
        foundMatch.winnerAOrB = 'B';
      } else {
        foundMatch.winnerId = undefined;
        foundMatch.winnerAOrB = undefined;
      }
      foundMatch.status = MatchStatus.COMPLETED;

      if (options) {
        if (options.notes !== undefined) foundMatch.notes = options.notes;
        if (options.screenshot !== undefined) foundMatch.screenshot = options.screenshot;
        if (options.screenshots !== undefined) foundMatch.screenshots = options.screenshots;
        if (options.winnerAOrB !== undefined) foundMatch.winnerAOrB = options.winnerAOrB;
        if (options.structuredResult !== undefined) foundMatch.structuredResult = options.structuredResult;
      }
    }

    // Reset subsequent rounds if their pairings are now stale
    if (foundRound) {
      const rNum = foundRound.roundNumber;
      for (let i = 0; i < updatedRounds.length; i++) {
        if (updatedRounds[i].roundNumber > rNum) {
          updatedRounds[i].matches = [];
          updatedRounds[i].name = `Round ${updatedRounds[i].roundNumber} (Pending)`;
        }
      }
    }

    let championId: string | undefined;
    let runnerUpId: string | undefined;

    if (foundRound) {
      const currentRoundIdx = updatedRounds.findIndex(r => r.roundNumber === foundRound!.roundNumber);
      const currentRound = updatedRounds[currentRoundIdx];
      const allCompleted = currentRound.matches.every(m => m.status === MatchStatus.COMPLETED);

      if (allCompleted) {
        const nextRoundIdx = currentRoundIdx + 1;
        if (nextRoundIdx < updatedRounds.length) {
          const nextRound = updatedRounds[nextRoundIdx];
          const nextRoundMatches = generateSwissPairingsForRound(tournament.participants, updatedRounds.slice(0, nextRoundIdx), nextRound.roundNumber);
          nextRound.matches = nextRoundMatches;
          nextRound.name = `Round ${nextRound.roundNumber}`;
        } else {
          // Final round complete -> tournament completed
          const standings = this.getStandings({
            ...tournament,
            rounds: updatedRounds
          });
          if (standings.length > 0) {
            championId = standings[0].participantId;
          }
          if (standings.length > 1) {
            runnerUpId = standings[1].participantId;
          }
        }
      }
    }

    return {
      rounds: updatedRounds,
      championId,
      runnerUpId
    };
  }

  getStandings(tournament: Tournament): any[] {
    const approved = tournament.participants.filter(p => p.registrationApproved);
    const standingsMap = new Map<string, SwissPlayerStanding>();
    
    approved.forEach((p, idx) => {
      standingsMap.set(p.id, {
        participantId: p.id,
        name: p.name,
        wins: 0,
        losses: 0,
        ties: 0,
        matchPoints: 0,
        buchholz: 0,
        opponentMatchWinPercentage: 0,
        byeCount: 0,
        initialSeed: typeof p.seed === 'number' ? p.seed : idx + 1,
        playedAgainst: []
      });
    });

    const rounds = tournament.rounds || [];
    rounds.forEach(round => {
      round.matches.forEach(m => {
        const pAId = m.playerAId;
        const pBId = m.playerBId;

        if (pAId && pBId) {
          const stdA = standingsMap.get(pAId);
          const stdB = standingsMap.get(pBId);
          if (stdA && !stdA.playedAgainst.includes(pBId)) stdA.playedAgainst.push(pBId);
          if (stdB && !stdB.playedAgainst.includes(pAId)) stdB.playedAgainst.push(pAId);
        }

        if (m.status !== MatchStatus.COMPLETED) {
          return;
        }

        if (pAId && pBId) {
          const stdA = standingsMap.get(pAId);
          const stdB = standingsMap.get(pBId);
          if (stdA && stdB) {
            if (m.winnerId === pAId) {
              stdA.wins += 1;
              stdA.matchPoints += 3;
              stdB.losses += 1;
            } else if (m.winnerId === pBId) {
              stdB.wins += 1;
              stdB.matchPoints += 3;
              stdA.losses += 1;
            } else {
              stdA.ties += 1;
              stdA.matchPoints += 1;
              stdB.ties += 1;
              stdB.matchPoints += 1;
            }
          }
        } else if (pAId && !pBId) {
          const stdA = standingsMap.get(pAId);
          if (stdA) {
            stdA.wins += 1;
            stdA.matchPoints += 3;
            stdA.byeCount += 1;
          }
        } else if (!pAId && pBId) {
          const stdB = standingsMap.get(pBId);
          if (stdB) {
            stdB.wins += 1;
            stdB.matchPoints += 3;
            stdB.byeCount += 1;
          }
        }
      });
    });

    standingsMap.forEach((standing, pId) => {
      let buchholzSum = 0;
      standing.playedAgainst.forEach(opponentId => {
        const oppStanding = standingsMap.get(opponentId);
        if (oppStanding) {
          buchholzSum += oppStanding.matchPoints;
        }
      });
      standing.buchholz = buchholzSum;
    });

    // Calculate Median Buchholz
    standingsMap.forEach((standing, pId) => {
      const oppPointsList: number[] = [];
      standing.playedAgainst.forEach(oppId => {
        const oppStanding = standingsMap.get(oppId);
        if (oppStanding) {
          oppPointsList.push(oppStanding.matchPoints);
        }
      });
      oppPointsList.sort((x, y) => x - y);
      let medianVal = 0;
      if (oppPointsList.length >= 3) {
        const midList = oppPointsList.slice(1, -1);
        medianVal = midList.reduce((sum, p) => sum + p, 0);
      } else {
        medianVal = oppPointsList.reduce((sum, p) => sum + p, 0);
      }
      standing.medianBuchholz = medianVal;
    });

    standingsMap.forEach((standing, pId) => {
      let totalOMWP = 0;
      let opponentCount = 0;

      standing.playedAgainst.forEach(opponentId => {
        const oppStanding = standingsMap.get(opponentId);
        if (oppStanding) {
          const matchesPlayed = oppStanding.wins + oppStanding.losses + oppStanding.ties;
          const wp = matchesPlayed > 0 
            ? oppStanding.matchPoints / (matchesPlayed * 3) 
            : 0;
          
          const cappedWp = Math.max(0.333, wp);
          totalOMWP += cappedWp;
          opponentCount += 1;
        }
      });

      standing.opponentMatchWinPercentage = opponentCount > 0 
        ? Number((totalOMWP / opponentCount).toFixed(4)) 
        : 0;
    });

    // Calculate Map/Score Difference
    standingsMap.forEach((standing, pId) => {
      let scoreFor = 0;
      let scoreAgainst = 0;
      rounds.forEach(round => {
        round.matches.forEach(m => {
          if (m.status !== MatchStatus.COMPLETED) return;
          if (m.playerAId === pId) {
            scoreFor += (m.scoreA || 0);
            scoreAgainst += (m.scoreB || 0);
          } else if (m.playerBId === pId) {
            scoreFor += (m.scoreB || 0);
            scoreAgainst += (m.scoreA || 0);
          }
        });
      });
      standing.scoreDifference = scoreFor - scoreAgainst;
    });

    type SwissStep = 'matchPoints' | 'buchholz' | 'medianBuchholz' | 'omw' | 'scoreDifference' | 'h2h' | 'seed';

    const resolveSwissBlock = (
      block: SwissPlayerStanding[],
      step: SwissStep
    ): SwissPlayerStanding[] => {
      if (!block || block.length <= 1) return block || [];

      if (step === 'matchPoints') {
        block.sort((a, b) => b.matchPoints - a.matchPoints);

        const subBlocks: SwissPlayerStanding[][] = [];
        let currentSubBlock: SwissPlayerStanding[] = [];
        block.forEach(item => {
          if (
            currentSubBlock.length === 0 ||
            currentSubBlock[0].matchPoints === item.matchPoints
          ) {
            currentSubBlock.push(item);
          } else {
            subBlocks.push(currentSubBlock);
            currentSubBlock = [item];
          }
        });
        if (currentSubBlock.length > 0) subBlocks.push(currentSubBlock);

        return subBlocks.flatMap(sb => resolveSwissBlock(sb, 'buchholz'));
      }

      if (step === 'buchholz') {
        block.sort((a, b) => b.buchholz - a.buchholz);

        const subBlocks: SwissPlayerStanding[][] = [];
        let currentSubBlock: SwissPlayerStanding[] = [];
        block.forEach(item => {
          if (
            currentSubBlock.length === 0 ||
            currentSubBlock[0].buchholz === item.buchholz
          ) {
            currentSubBlock.push(item);
          } else {
            subBlocks.push(currentSubBlock);
            currentSubBlock = [item];
          }
        });
        if (currentSubBlock.length > 0) subBlocks.push(currentSubBlock);

        if (subBlocks.length > 1) {
          subBlocks.forEach(sb => {
            sb.forEach(item => {
              item.tiebreakReason = 'Buchholz';
            });
          });
        }

        return subBlocks.flatMap(sb => resolveSwissBlock(sb, 'medianBuchholz'));
      }

      if (step === 'medianBuchholz') {
        const getMedian = (x: SwissPlayerStanding) => x.medianBuchholz ?? 0;
        block.sort((a, b) => getMedian(b) - getMedian(a));

        const subBlocks: SwissPlayerStanding[][] = [];
        let currentSubBlock: SwissPlayerStanding[] = [];
        block.forEach(item => {
          if (
            currentSubBlock.length === 0 ||
            getMedian(currentSubBlock[0]) === getMedian(item)
          ) {
            currentSubBlock.push(item);
          } else {
            subBlocks.push(currentSubBlock);
            currentSubBlock = [item];
          }
        });
        if (currentSubBlock.length > 0) subBlocks.push(currentSubBlock);

        if (subBlocks.length > 1) {
          subBlocks.forEach(sb => {
            sb.forEach(item => {
              item.tiebreakReason = 'Median Buchholz';
            });
          });
        }

        return subBlocks.flatMap(sb => resolveSwissBlock(sb, 'omw'));
      }

      if (step === 'omw') {
        block.sort((a, b) => b.opponentMatchWinPercentage - a.opponentMatchWinPercentage);

        const subBlocks: SwissPlayerStanding[][] = [];
        let currentSubBlock: SwissPlayerStanding[] = [];
        block.forEach(item => {
          if (
            currentSubBlock.length === 0 ||
            currentSubBlock[0].opponentMatchWinPercentage === item.opponentMatchWinPercentage
          ) {
            currentSubBlock.push(item);
          } else {
            subBlocks.push(currentSubBlock);
            currentSubBlock = [item];
          }
        });
        if (currentSubBlock.length > 0) subBlocks.push(currentSubBlock);

        if (subBlocks.length > 1) {
          subBlocks.forEach(sb => {
            sb.forEach(item => {
              item.tiebreakReason = 'OMW%';
            });
          });
        }

        return subBlocks.flatMap(sb => resolveSwissBlock(sb, 'scoreDifference'));
      }

      if (step === 'scoreDifference') {
        const getDiff = (x: SwissPlayerStanding) => x.scoreDifference ?? 0;
        block.sort((a, b) => getDiff(b) - getDiff(a));

        const subBlocks: SwissPlayerStanding[][] = [];
        let currentSubBlock: SwissPlayerStanding[] = [];
        block.forEach(item => {
          if (
            currentSubBlock.length === 0 ||
            getDiff(currentSubBlock[0]) === getDiff(item)
          ) {
            currentSubBlock.push(item);
          } else {
            subBlocks.push(currentSubBlock);
            currentSubBlock = [item];
          }
        });
        if (currentSubBlock.length > 0) subBlocks.push(currentSubBlock);

        if (subBlocks.length > 1) {
          subBlocks.forEach(sb => {
            sb.forEach(item => {
              item.tiebreakReason = 'Map Diff';
            });
          });
        }

        return subBlocks.flatMap(sb => resolveSwissBlock(sb, 'h2h'));
      }

      if (step === 'h2h') {
        const blockIds = block.map(item => item.participantId);
        const matches = rounds
          .flatMap(r => r.matches || [])
          .filter(m => m.status === MatchStatus.COMPLETED && m.playerAId && m.playerBId && blockIds.includes(m.playerAId) && blockIds.includes(m.playerBId));
        
        const miniPoints: Record<string, number> = {};
        blockIds.forEach(id => { miniPoints[id] = 0; });

        matches.forEach(m => {
          const pA = m.playerAId!;
          const pB = m.playerBId!;
          if (m.winnerId === pA) {
            miniPoints[pA] += 3;
          } else if (m.winnerId === pB) {
            miniPoints[pB] += 3;
          } else {
            miniPoints[pA] += 1;
            miniPoints[pB] += 1;
          }
        });

        if (matches.length > 0) {
          block.sort((a, b) => {
            const ptsA = miniPoints[a.participantId] || 0;
            const ptsB = miniPoints[b.participantId] || 0;
            return ptsB - ptsA;
          });
        }

        const subBlocks: SwissPlayerStanding[][] = [];
        let currentSubBlock: SwissPlayerStanding[] = [];
        block.forEach(item => {
          const pts = miniPoints[item.participantId] || 0;
          const firstPts = currentSubBlock.length > 0 ? (miniPoints[currentSubBlock[0].participantId] || 0) : null;
          if (currentSubBlock.length === 0 || firstPts === pts) {
            currentSubBlock.push(item);
          } else {
            subBlocks.push(currentSubBlock);
            currentSubBlock = [item];
          }
        });
        if (currentSubBlock.length > 0) subBlocks.push(currentSubBlock);

        if (subBlocks.length > 1 && matches.length > 0) {
          subBlocks.forEach(sb => {
            sb.forEach(item => {
              item.tiebreakReason = 'H2H';
            });
          });
        }

        return subBlocks.flatMap(sb => resolveSwissBlock(sb, 'seed'));
      }

      if (step === 'seed') {
        block.sort((a, b) => a.initialSeed - b.initialSeed);

        if (block.length > 1) {
          block.forEach(item => {
            item.tiebreakReason = 'Seed';
          });
        }
        return block;
      }

      return block;
    };

    const sortedStandings = resolveSwissBlock(Array.from(standingsMap.values()), 'matchPoints');

    return sortedStandings.map((standing, index) => ({
      ...standing,
      rank: index + 1
    }));
  }

  isTournamentComplete(tournament: Tournament): boolean {
    if (tournament.status === TournamentStatus.COMPLETED) return true;
    if (tournament.rounds && tournament.rounds.length > 0) {
      return tournament.rounds.every(r => r.matches.every(m => m.status === MatchStatus.COMPLETED));
    }
    return !!tournament.championId;
  }
}

export class RoundRobinEngine implements TournamentEngine {
  generateBracket(participants: Participant[], options?: any): BracketGenerationResult {
    const isDouble = !!options?.doubleRoundRobin;
    const rounds = generateGroupRoundRobin(participants, isDouble);
    return { rounds };
  }

  reportMatch(tournament: Tournament, matchId: string, scoreA: number, scoreB: number, options?: any): MatchReportResult {
    if (scoreA < 0 || scoreB < 0) {
      throw new Error("Scores cannot be negative.");
    }

    const updatedRounds = JSON.parse(JSON.stringify(tournament.rounds || [])) as Round[];

    let foundMatch: Match | undefined;
    for (const round of updatedRounds) {
      foundMatch = round.matches.find(m => m.id === matchId);
      if (foundMatch) break;
    }

    if (foundMatch) {
      if ((!foundMatch.playerAId && foundMatch.playerAName !== "BYE") || (!foundMatch.playerBId && foundMatch.playerBName !== "BYE")) {
        throw new Error("Cannot report score for a match before both participants are determined.");
      }

      foundMatch.scoreA = scoreA;
      foundMatch.scoreB = scoreB;
      if (scoreA > scoreB) {
        foundMatch.winnerId = foundMatch.playerAId;
        foundMatch.winnerAOrB = 'A';
      } else if (scoreB > scoreA) {
        foundMatch.winnerId = foundMatch.playerBId;
        foundMatch.winnerAOrB = 'B';
      } else {
        foundMatch.winnerId = undefined;
        foundMatch.winnerAOrB = undefined;
      }
      foundMatch.status = MatchStatus.COMPLETED;

      if (options) {
        if (options.notes !== undefined) foundMatch.notes = options.notes;
        if (options.screenshot !== undefined) foundMatch.screenshot = options.screenshot;
        if (options.screenshots !== undefined) foundMatch.screenshots = options.screenshots;
        if (options.winnerAOrB !== undefined) foundMatch.winnerAOrB = options.winnerAOrB;
        if (options.structuredResult !== undefined) foundMatch.structuredResult = options.structuredResult;
      }
    }

    let championId: string | undefined;
    let runnerUpId: string | undefined;

    const isComplete = updatedRounds.every(r => r.matches.every(m => m.status === MatchStatus.COMPLETED));
    if (isComplete) {
      const standings = this.getStandings({
        ...tournament,
        rounds: updatedRounds
      });
      if (standings.length > 0) {
        championId = standings[0].participantId;
      }
      if (standings.length > 1) {
        runnerUpId = standings[1].participantId;
      }
    }

    return {
      rounds: updatedRounds,
      championId,
      runnerUpId
    };
  }

  getStandings(tournament: Tournament): any[] {
    const approved = tournament.participants.filter(p => p.registrationApproved);
    const mockGroup = {
      id: "rr-group",
      name: "Round Robin Group",
      participantIds: approved.map(p => p.id),
      rounds: tournament.rounds || []
    };
    const gStandings = getGroupStandings(mockGroup, tournament.participants);
    gStandings.sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      const diffA = a.scoreFor - a.scoreAgainst;
      const diffB = b.scoreFor - b.scoreAgainst;
      if (diffB !== diffA) return diffB - diffA;
      return b.wins - a.wins;
    });
    return gStandings.map((st, idx) => ({
      participantId: st.id,
      name: st.name,
      played: st.played,
      wins: st.wins,
      draws: st.draws,
      losses: st.losses,
      points: st.points,
      scoreFor: st.scoreFor,
      scoreAgainst: st.scoreAgainst,
      scoreDiff: st.scoreFor - st.scoreAgainst,
      initialSeed: st.initialSeed,
      rank: idx + 1
    }));
  }

  isTournamentComplete(tournament: Tournament): boolean {
    if (tournament.status === TournamentStatus.COMPLETED) return true;
    if (tournament.rounds && tournament.rounds.length > 0) {
      return tournament.rounds.every(r => r.matches.every(m => m.status === MatchStatus.COMPLETED));
    }
    return !!tournament.championId;
  }
}

function generateGroupRoundRobin(participants: Participant[], isDouble: boolean): Round[] {
  const approved = participants.filter(p => p.registrationApproved);
  if (approved.length === 0) return [];

  const list = [...approved];
  if (list.length % 2 !== 0) {
    list.push({
      id: "bye-rr",
      name: "BYE",
      registrationApproved: true
    });
  }

  const n = list.length;
  const numRounds = n - 1;
  const matchesPerRound = n / 2;
  const singleRounds: Round[] = [];

  for (let r = 0; r < numRounds; r++) {
    const roundMatches: Match[] = [];

    for (let m = 0; m < matchesPerRound; m++) {
      const home = (r + m) % (n - 1);
      const away = (n - 1 - m + r) % (n - 1);

      // Last element remains fixed, others rotate around it
      const playerA = m === 0 ? list[n - 1] : list[home];
      const playerB = list[away];

      const matchId = `rr-r${r + 1}-m${m + 1}`;

      const isA_Bye = playerA.id === "bye-rr";
      const isB_Bye = playerB.id === "bye-rr";

      const match: Match = {
        id: matchId,
        roundNumber: r + 1,
        roundName: `Round ${r + 1}`,
        matchIndex: m,
        playerAId: isA_Bye ? undefined : playerA.id,
        playerAName: isA_Bye ? "BYE" : playerA.name,
        playerBId: isB_Bye ? undefined : playerB.id,
        playerBName: isB_Bye ? "BYE" : playerB.name,
        status: MatchStatus.SCHEDULED,
        date: new Date().toLocaleDateString(),
        referee: "Default Ref",
        notes: ""
      };

      if (isA_Bye && !isB_Bye) {
        match.scoreA = 0;
        match.scoreB = 1;
        match.winnerId = playerB.id;
        match.winnerAOrB = 'B';
        match.status = MatchStatus.COMPLETED;
        match.notes = `${playerB.name} wins by BYE`;
      } else if (!isA_Bye && isB_Bye) {
        match.scoreA = 1;
        match.scoreB = 0;
        match.winnerId = playerA.id;
        match.winnerAOrB = 'A';
        match.status = MatchStatus.COMPLETED;
        match.notes = `${playerA.name} wins by BYE`;
      } else if (!isA_Bye && !isB_Bye) {
        match.status = MatchStatus.READY;
      }

      roundMatches.push(match);
    }

    singleRounds.push({
      roundNumber: r + 1,
      name: `Round ${r + 1}`,
      matches: roundMatches
    });
  }

  if (!isDouble) {
    return singleRounds;
  }

  // Generate second leg of double round robin
  const doubleRounds: Round[] = [];
  singleRounds.forEach(r => {
    const leg2RoundNumber = r.roundNumber + numRounds;
    const leg2Matches = r.matches.map(m => {
      const isA_Bye = m.playerAId === undefined;
      const isB_Bye = m.playerBId === undefined;

      const match: Match = {
        id: m.id.replace(`r${m.roundNumber}`, `r${leg2RoundNumber}`),
        roundNumber: leg2RoundNumber,
        roundName: `Round ${leg2RoundNumber}`,
        matchIndex: m.matchIndex,
        playerAId: m.playerBId,
        playerAName: m.playerBName,
        playerBId: m.playerAId,
        playerBName: m.playerAName,
        status: m.status,
        date: m.date,
        referee: m.referee,
        notes: m.notes
      };

      if (isA_Bye && !isB_Bye) {
        match.scoreA = 1;
        match.scoreB = 0;
        match.winnerId = m.playerBId;
        match.winnerAOrB = 'A';
        match.status = MatchStatus.COMPLETED;
        match.notes = `${m.playerBName} wins by BYE`;
      } else if (!isA_Bye && isB_Bye) {
        match.scoreA = 0;
        match.scoreB = 1;
        match.winnerId = m.playerAId;
        match.winnerAOrB = 'B';
        match.status = MatchStatus.COMPLETED;
        match.notes = `${m.playerAName} wins by BYE`;
      }

      return match;
    });

    doubleRounds.push({
      roundNumber: leg2RoundNumber,
      name: `Round ${leg2RoundNumber}`,
      matches: leg2Matches
    });
  });

  return [...singleRounds, ...doubleRounds];
}

export class GroupStageEngine implements TournamentEngine {
  generateBracket(participants: Participant[], options?: any): BracketGenerationResult {
    const approved = participants.filter(p => p.registrationApproved);
    if (approved.length === 0) return { rounds: [], groups: [], playoffRounds: [] };

    let numGroups = 2;
    if (options?.groupsCount) {
      numGroups = Number(options.groupsCount);
    } else if (options?.groups) {
      numGroups = Number(options.groups);
    } else if (approved.length >= 32) {
      numGroups = 8;
    } else if (approved.length >= 16) {
      numGroups = 4;
    } else {
      numGroups = 2;
    }

    if (![2, 4, 8].includes(numGroups)) {
      if (numGroups >= 6) numGroups = 8;
      else if (numGroups >= 3) numGroups = 4;
      else numGroups = 2;
    }

    const hasSeeds = approved.some(p => typeof p.seed === 'number' && p.seed > 0);
    let sortedParticipants = [...approved];

    if (hasSeeds) {
      sortedParticipants.sort((a, b) => {
        const seedA = typeof a.seed === 'number' ? a.seed : 999;
        const seedB = typeof b.seed === 'number' ? b.seed : 999;
        return seedA - seedB;
      });
    } else if (options?.seedingMethod === 'Registration Order') {
      // keep registration order
    } else {
      // fair randomization
      for (let i = sortedParticipants.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [sortedParticipants[i], sortedParticipants[j]] = [sortedParticipants[j], sortedParticipants[i]];
      }
    }

    const groups: Group[] = Array.from({ length: numGroups }, (_, g) => ({
      id: `group-${g + 1}`,
      name: `Group ${String.fromCharCode(65 + g)}`,
      participantIds: [],
      rounds: []
    }));

    // Snake-style seeding across groups
    sortedParticipants.forEach((p, idx) => {
      const round = Math.floor(idx / numGroups);
      const groupIdx = round % 2 === 0 
        ? idx % numGroups 
        : (numGroups - 1) - (idx % numGroups);
      groups[groupIdx].participantIds.push(p.id);
    });

    const doubleRoundRobin = !!(options?.doubleRoundRobin || options?.doubleRound || options?.isDoubleRoundRobin);

    groups.forEach(group => {
      const groupParticipants = approved.filter(p => group.participantIds.includes(p.id));
      const rrRounds = generateGroupRoundRobin(groupParticipants, doubleRoundRobin);
      
      rrRounds.forEach(round => {
        round.name = `${group.name} - ${round.name}`;
        round.matches.forEach(m => {
          m.id = `${group.id}-${m.id}`;
          m.roundName = `${group.name} - ${m.roundName}`;
        });
      });

      group.rounds = rrRounds;
    });

    return {
      rounds: [],
      groups,
      playoffRounds: []
    };
  }

  reportMatch(tournament: Tournament, matchId: string, scoreA: number, scoreB: number, options?: any): MatchReportResult {
    if (scoreA < 0 || scoreB < 0) {
      throw new Error("Scores cannot be negative.");
    }

    const updatedGroups = JSON.parse(JSON.stringify(tournament.groups || [])) as Group[];

    let found = false;
    for (const group of updatedGroups) {
      for (const round of group.rounds) {
        const match = round.matches.find(m => m.id === matchId);
        if (match) {
          if ((!match.playerAId && match.playerAName !== "BYE") || (!match.playerBId && match.playerBName !== "BYE")) {
            throw new Error("Cannot report score for a match before both participants are determined.");
          }

          match.scoreA = scoreA;
          match.scoreB = scoreB;
          match.status = MatchStatus.COMPLETED;
          if (scoreA > scoreB) {
            match.winnerId = match.playerAId;
            match.winnerAOrB = 'A';
          } else if (scoreB > scoreA) {
            match.winnerId = match.playerBId;
            match.winnerAOrB = 'B';
          } else {
            match.winnerId = undefined;
            match.winnerAOrB = undefined;
          }

          if (options) {
            if (options.notes !== undefined) match.notes = options.notes;
            if (options.screenshot !== undefined) match.screenshot = options.screenshot;
            if (options.screenshots !== undefined) match.screenshots = options.screenshots;
            if (options.winnerAOrB !== undefined) match.winnerAOrB = options.winnerAOrB;
            if (options.structuredResult !== undefined) match.structuredResult = options.structuredResult;
          }

          found = true;
          break;
        }
      }
      if (found) break;
    }

    const tempTournament = { ...tournament, groups: updatedGroups };
    const complete = this.isTournamentComplete(tempTournament);
    let qualifiedParticipantIds: string[] | undefined = undefined;

    if (complete) {
      qualifiedParticipantIds = [];
      updatedGroups.forEach(g => {
        const standings = getGroupStandings(g, tournament.participants);
        const top2 = standings.slice(0, 2).map(st => st.id);
        qualifiedParticipantIds?.push(...top2);
      });
    }

    return {
      rounds: tournament.rounds || [],
      groups: updatedGroups,
      playoffRounds: tournament.playoffRounds || [],
      championId: undefined,
      runnerUpId: undefined
    } as any;
  }

  getStandings(tournament: Tournament): any[] {
    const standings: any[] = [];
    const groups = tournament.groups || [];
    groups.forEach(g => {
      const gStandings = getGroupStandings(g, tournament.participants);
      gStandings.forEach((st, idx) => {
        standings.push({
          participantId: st.id,
          name: st.name,
          played: st.played,
          wins: st.wins,
          draws: st.draws,
          losses: st.losses,
          points: st.points,
          scoreFor: st.scoreFor,
          scoreAgainst: st.scoreAgainst,
          scoreDiff: st.scoreDiff,
          initialSeed: st.initialSeed,
          rank: idx + 1,
          groupId: g.id,
          groupName: g.name
        });
      });
    });
    return standings;
  }

  getQualifiedParticipants(tournament: Tournament): string[] {
    const qualifiedParticipantIds: string[] = [];
    const groups = tournament.groups || [];
    groups.forEach(g => {
      const standings = getGroupStandings(g, tournament.participants);
      const top2 = standings.slice(0, 2).map(st => st.id);
      qualifiedParticipantIds.push(...top2);
    });
    return qualifiedParticipantIds;
  }

  isTournamentComplete(tournament: Tournament): boolean {
    const groups = tournament.groups || [];
    if (groups.length === 0) return false;
    return groups.every(g => 
      g.rounds.every(r => 
        r.matches.every(m => m.status === MatchStatus.COMPLETED)
      )
    );
  }
}

export class MultiStageEngine implements TournamentEngine {
  generateBracket(participants: Participant[], options?: any): BracketGenerationResult {
    const approved = participants.filter(p => p.registrationApproved);
    if (approved.length === 0) {
      return { rounds: [] };
    }

    const stagesConfig: any[] = options?.stages || [
      {
        id: "stage-1",
        name: "Stage 1 - Group Stage",
        format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
        options: { groupsCount: 4 },
        qualificationType: 'top_per_group',
        qualificationRule: 'top_2',
        qualificationCount: 2,
        seedingOption: 'cross_group',
        participantSource: 'registration_pool'
      },
      {
        id: "stage-2",
        name: "Stage 2 - Single Elimination",
        format: TournamentFormat.SINGLE_ELIMINATION,
        options: {},
        qualificationRule: 'top_4',
        qualificationCount: 4,
        seedingOption: 'preserve',
        participantSource: 'previous_stage'
      }
    ];

    const activeStageConfig = stagesConfig[0];
    
    // Seed participants for the first stage based on source
    let stage1Participants = [...approved];
    if (activeStageConfig.participantSource === 'manual') {
      stage1Participants = approved.slice(0, activeStageConfig.qualificationCount || approved.length);
    }

    const engine = TournamentEngineFactory.getEngine(activeStageConfig.format);
    const genResult = engine.generateBracket(stage1Participants, activeStageConfig.options);

    const initialStages: Stage[] = stagesConfig.map((sc, index) => {
      const isFirst = index === 0;
      return {
        id: sc.id || `stage-${index}-${Date.now()}`,
        name: sc.name || `Stage ${index + 1}`,
        format: sc.format,
        status: isFirst ? TournamentStatus.LIVE : TournamentStatus.SETUP,
        options: sc.options || {},
        rounds: isFirst ? (genResult.rounds || []) : [],
        groups: isFirst ? genResult.groups : undefined,
        playoffRounds: isFirst ? genResult.playoffRounds : undefined,
        qualificationType: sc.qualificationType || (sc.format === TournamentFormat.GROUP_STAGE_PLAYOFFS ? 'top_per_group' : 'top_overall'),
        qualificationRule: sc.qualificationRule || 'top_4',
        qualificationCount: sc.qualificationCount || 4,
        seedingOption: sc.seedingOption || 'preserve',
        participantSource: sc.participantSource || (isFirst ? 'registration_pool' : 'previous_stage'),
        qualifiedParticipantIds: []
      };
    });

    return {
      stages: initialStages,
      currentStageId: initialStages[0].id,
      rounds: genResult.rounds || [],
      groups: genResult.groups,
      playoffRounds: genResult.playoffRounds
    };
  }

  reportMatch(tournament: Tournament, matchId: string, scoreA: number, scoreB: number, options?: any): MatchReportResult {
    const updatedStages = JSON.parse(JSON.stringify(tournament.stages || [])) as Stage[];
    const activeStageIndex = updatedStages.findIndex(s => s.id === tournament.currentStageId);
    if (activeStageIndex === -1) {
      throw new Error("Active stage not found in Multi-Stage tournament.");
    }

    const activeStage = updatedStages[activeStageIndex];
    const dummyTournament: Tournament = {
      ...tournament,
      format: activeStage.format,
      rounds: activeStage.rounds || [],
      groups: activeStage.groups,
      playoffRounds: activeStage.playoffRounds,
      championId: activeStage.championId,
      runnerUpId: activeStage.runnerUpId
    };

    const engine = TournamentEngineFactory.getEngine(activeStage.format);
    const reportResult = engine.reportMatch(dummyTournament, matchId, scoreA, scoreB, options);

    // Update current active stage state
    activeStage.rounds = reportResult.rounds || [];
    activeStage.groups = reportResult.groups;
    activeStage.playoffRounds = reportResult.playoffRounds;
    activeStage.championId = reportResult.championId;
    activeStage.runnerUpId = reportResult.runnerUpId;

    const isStageComplete = engine.isTournamentComplete({
      ...dummyTournament,
      rounds: activeStage.rounds,
      groups: activeStage.groups,
      playoffRounds: activeStage.playoffRounds,
      championId: activeStage.championId,
      runnerUpId: activeStage.runnerUpId
    });

    let nextStageId = tournament.currentStageId;
    let championId = tournament.championId;
    let runnerUpId = tournament.runnerUpId;
    let placements = tournament.placements;
    let participantPlacements = tournament.participantPlacements;

    if (isStageComplete) {
      activeStage.status = TournamentStatus.COMPLETED;
      const hasNextStage = activeStageIndex < updatedStages.length - 1;

      if (hasNextStage) {
        const nextStage = updatedStages[activeStageIndex + 1];
        
        // 1. Determine qualified participants based on activeStage qualification rule
        const stageStandings = engine.getStandings({
          ...dummyTournament,
          rounds: activeStage.rounds,
          groups: activeStage.groups,
          playoffRounds: activeStage.playoffRounds
        });

        const totalStandings = stageStandings.length;
        let limit = activeStage.qualificationCount || 4;
        const rule = activeStage.qualificationRule || 'top_4';

        if (rule === 'top_2') {
          limit = 2;
        } else if (rule === 'top_4') {
          limit = 4;
        } else if (rule === 'top_8') {
          limit = 8;
        } else if (rule === 'top_50%') {
          limit = Math.max(1, Math.ceil(totalStandings * 0.5));
        } else if (rule === 'custom_number') {
          limit = activeStage.qualificationCount || 4;
        }

        let qualifiedIds: string[] = [];
        if (activeStage.qualificationType === 'top_per_group' && activeStage.format === TournamentFormat.GROUP_STAGE_PLAYOFFS) {
          const groupedByGroup: Record<string, any[]> = {};
          stageStandings.forEach(st => {
            const gId = st.groupId || "default";
            if (!groupedByGroup[gId]) {
              groupedByGroup[gId] = [];
            }
            groupedByGroup[gId].push(st);
          });
          
          Object.values(groupedByGroup).forEach(groupSt => {
            groupSt.sort((a, b) => (a.rank || 0) - (b.rank || 0));
            groupSt.slice(0, limit).forEach(st => {
              qualifiedIds.push(st.participantId);
            });
          });
        } else {
          // Default to top_overall
          qualifiedIds = stageStandings.slice(0, limit).map(st => st.participantId);
        }

        activeStage.qualifiedParticipantIds = qualifiedIds;

        // 2. Map participant objects for next stage based on its source
        let nextParticipants: Participant[] = [];
        const source = nextStage.participantSource || 'previous_stage';

        if (source === 'registration_pool') {
          nextParticipants = tournament.participants.filter(p => p.registrationApproved);
        } else if (source === 'manual') {
          nextParticipants = qualifiedIds.map((id, idx) => {
            const originalParticipant = tournament.participants.find(p => p.id === id);
            return originalParticipant ? { ...originalParticipant, registrationApproved: true } : { id, name: `Participant ${idx + 1}`, registrationApproved: true };
          });
        } else {
          // previous_stage
          nextParticipants = qualifiedIds.map((id, idx) => {
            const originalParticipant = tournament.participants.find(p => p.id === id);
            return originalParticipant ? { ...originalParticipant, registrationApproved: true } : { id, name: `Qualified ${idx + 1}`, registrationApproved: true };
          });
        }

        // 3. Seeding options
        const seedingOpt = nextStage.seedingOption || 'preserve';
        if (seedingOpt === 'reseed') {
          nextParticipants.forEach((p, idx) => {
            p.seed = idx + 1;
          });
        } else if (seedingOpt === 'random') {
          const shuffled = [...nextParticipants];
          for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
          }
          shuffled.forEach((p, idx) => {
            p.seed = idx + 1;
          });
          nextParticipants.length = 0;
          nextParticipants.push(...shuffled);
        } else if (seedingOpt === 'cross_group' && activeStage.format === TournamentFormat.GROUP_STAGE_PLAYOFFS) {
          const groupedWinners: string[] = [];
          const groupedRunnersUp: string[] = [];
          const groups = activeStage.groups || [];
          groups.forEach(g => {
            const standings = getGroupStandings(g, tournament.participants);
            if (standings[0]) groupedWinners.push(standings[0].id);
            if (standings[1]) groupedRunnersUp.push(standings[1].id);
          });

          const crossSeededIds: string[] = [...groupedWinners];
          const offsetRunnersUp = [...groupedRunnersUp];
          if (offsetRunnersUp.length >= 2) {
            const last = offsetRunnersUp.pop()!;
            offsetRunnersUp.unshift(last);
          }
          crossSeededIds.push(...offsetRunnersUp);

          const finalCrossParticipants: Participant[] = [];
          crossSeededIds.forEach((id, idx) => {
            const p = nextParticipants.find(part => part.id === id);
            if (p) {
              p.seed = idx + 1;
              finalCrossParticipants.push(p);
            }
          });
          nextParticipants.forEach(p => {
            if (!finalCrossParticipants.includes(p)) {
              p.seed = finalCrossParticipants.length + 1;
              finalCrossParticipants.push(p);
            }
          });

          nextParticipants.length = 0;
          nextParticipants.push(...finalCrossParticipants);
        } else {
          // preserve
          nextParticipants.forEach((p, idx) => {
            if (p.seed === undefined) p.seed = idx + 1;
          });
        }

        // 4. Generate next stage
        const nextEngine = TournamentEngineFactory.getEngine(nextStage.format);
        const nextGenResult = nextEngine.generateBracket(nextParticipants, nextStage.options);

        nextStage.status = TournamentStatus.LIVE;
        nextStage.rounds = nextGenResult.rounds || [];
        nextStage.groups = nextGenResult.groups;
        nextStage.playoffRounds = nextGenResult.playoffRounds;

        nextStageId = nextStage.id;
      } else {
        // Final stage completed
        championId = activeStage.championId;
        runnerUpId = activeStage.runnerUpId;

        const finalStandings = engine.getStandings({
          ...dummyTournament,
          rounds: activeStage.rounds,
          groups: activeStage.groups,
          playoffRounds: activeStage.playoffRounds
        });

        placements = {
          first: championId || finalStandings[0]?.participantId || "",
          second: runnerUpId || finalStandings[1]?.participantId || "",
          third: finalStandings[2]?.participantId || "",
          fourth: finalStandings[3]?.participantId || undefined
        };

        participantPlacements = {};
        if (placements.first) participantPlacements[placements.first] = "1st Place";
        if (placements.second) participantPlacements[placements.second] = "2nd Place";
        if (placements.third) participantPlacements[placements.third] = "3rd Place";
        if (placements.fourth) participantPlacements[placements.fourth] = "4th Place";
      }
    }

    // Determine the rounds/groups/playoffs to copy to root of result so view shows them
    const finalActiveStage = updatedStages.find(s => s.id === nextStageId)!;

    return {
      stages: updatedStages,
      currentStageId: nextStageId,
      rounds: finalActiveStage.rounds || [],
      groups: finalActiveStage.groups,
      playoffRounds: finalActiveStage.playoffRounds,
      championId,
      runnerUpId,
      placements,
      participantPlacements
    } as any;
  }

  getStandings(tournament: Tournament): any[] {
    const activeStage = tournament.stages?.find(s => s.id === tournament.currentStageId);
    if (!activeStage) return [];

    const engine = TournamentEngineFactory.getEngine(activeStage.format);
    const dummyTournament: Tournament = {
      ...tournament,
      format: activeStage.format,
      rounds: activeStage.rounds || [],
      groups: activeStage.groups,
      playoffRounds: activeStage.playoffRounds
    };
    return engine.getStandings(dummyTournament);
  }

  isTournamentComplete(tournament: Tournament): boolean {
    const stages = tournament.stages || [];
    if (stages.length === 0) return false;
    return stages.every(s => {
      const engine = TournamentEngineFactory.getEngine(s.format);
      const dummyTournament: Tournament = {
        ...tournament,
        format: s.format,
        rounds: s.rounds || [],
        groups: s.groups,
        playoffRounds: s.playoffRounds,
        championId: s.championId,
        runnerUpId: s.runnerUpId
      };
      return engine.isTournamentComplete(dummyTournament);
    });
  }
}

export class TournamentEngineFactory {
  private static registry = new Map<TournamentFormat, TournamentEngine>();

  static {
    TournamentEngineFactory.registerEngine(TournamentFormat.SINGLE_ELIMINATION, new SingleEliminationEngine());
    TournamentEngineFactory.registerEngine(TournamentFormat.DOUBLE_ELIMINATION, new DoubleEliminationEngine());
    TournamentEngineFactory.registerEngine(TournamentFormat.SWISS, new SwissEngine());
    TournamentEngineFactory.registerEngine(TournamentFormat.ROUND_ROBIN, new RoundRobinEngine());
    TournamentEngineFactory.registerEngine(TournamentFormat.GROUP_STAGE_PLAYOFFS, new GroupStageEngine());
    TournamentEngineFactory.registerEngine(TournamentFormat.MULTI_STAGE, new MultiStageEngine());
  }

  static registerEngine(format: TournamentFormat, engine: TournamentEngine) {
    this.registry.set(format, engine);
  }

  static getEngine(format: TournamentFormat): TournamentEngine {
    let resolvedFormat = format;
    if (format === TournamentFormat.BATTLE_ROYALE || (format as any) === "Battle Royale" || format === TournamentFormat.CUSTOM_STAGE || (format as any) === "Custom Stage") {
      resolvedFormat = TournamentFormat.SINGLE_ELIMINATION;
    }
    const engine = this.registry.get(resolvedFormat);
    if (!engine) {
      throw new Error(`No tournament engine registered for format: ${format}`);
    }
    return engine;
  }
}

export function getFinalPlacements(tournament: Tournament): any[] {
  try {
    const engine = TournamentEngineFactory.getEngine(tournament.format);
    return engine.getStandings(tournament);
  } catch (err) {
    console.error("Failed to fetch final placements:", err);
    return [];
  }
}

export function generateFinalStandings(tournament: Tournament): Tournament {
  try {
    const standings = getFinalPlacements(tournament);

    let championId = tournament.championId;
    let runnerUpId = tournament.runnerUpId;

    if (standings.length > 0 && !championId) {
      championId = standings[0].participantId;
    }
    if (standings.length > 1 && !runnerUpId) {
      runnerUpId = standings[1].participantId;
    }

    const participantPlacements: Record<string, string> = { ...tournament.participantPlacements };
    
    const placements: Placements = {
      first: championId || (standings[0]?.participantId || ""),
      second: runnerUpId || (standings[1]?.participantId || ""),
      third: tournament.placements?.third || (standings[2]?.participantId || ""),
      fourth: tournament.placements?.fourth || (standings[3]?.participantId || ""),
      fifthSixth: tournament.placements?.fifthSixth || standings.slice(4, 6).map(s => s.participantId),
      seventhEighth: tournament.placements?.seventhEighth || standings.slice(6, 8).map(s => s.participantId),
      ninthTwelfth: tournament.placements?.ninthTwelfth || standings.slice(8, 12).map(s => s.participantId)
    };

    standings.forEach((st, index) => {
      let label = st.placementLabel || `${index + 1}th`;
      if (index === 0) label = "1st";
      if (index === 1) label = "2nd";
      if (index === 2) label = "3rd";
      if (index === 3) label = "4th";
      participantPlacements[st.participantId] = label;
    });

    return {
      ...tournament,
      championId,
      runnerUpId,
      placements,
      participantPlacements
    };
  } catch (err) {
    console.error("Failed to generate final standings dynamically:", err);
    return tournament;
  }
}
