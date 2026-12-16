/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { TournamentFormat, Round, Match, Participant, MatchStatus, Group, GrandFinalFormat, UserProfile, Tournament } from "../types";
import { doubleElimination4Routing } from "../routing/doubleElimination4";
import { doubleElimination8Routing } from "../routing/doubleElimination8";

/**
 * Calculates next power of 2 for a starting participant count
 */
export function getNextPowerOfTwo(n: number): number {
  if (n <= 2) return 2;
  let power = 2;
  while (power < n) {
    power *= 2;
  }
  return power;
}

/**
 * Generates standard tournament seeding order for size n (power of 2)
 */
export function getSeedingOrder(n: number): number[] {
  let order = [1];
  while (order.length < n) {
    const nextOrder: number[] = [];
    const target = order.length * 2 + 1;
    for (const seed of order) {
      nextOrder.push(seed);
      nextOrder.push(target - seed);
    }
    order = nextOrder;
  }
  return order;
}

/**
 * Generates single elimination rounds with linked match routing
 */
export function generateSingleElimination(participants: Participant[]): Round[] {
  const approved = participants.filter(p => p.registrationApproved);
  if (approved.length === 0) return [];

  const count = approved.length;
  const size = getNextPowerOfTwo(count); // e.g. 4, 8, 16
  const numRounds = Math.log2(size);

  const rounds: Round[] = [];

  // Create empty rounds first
  for (let r = 1; r <= numRounds; r++) {
    const numMatches = size / Math.pow(2, r);
    let roundName = `Round ${r}`;
    if (numRounds - r === 0) roundName = "Finals";
    else if (numRounds - r === 1) roundName = "Semifinals";
    else if (numRounds - r === 2) roundName = "Quarterfinals";

    rounds.push({
      roundNumber: r,
      name: roundName,
      matches: Array.from({ length: numMatches }, (_, idx) => ({
        id: `r${r}-m${idx + 1}`,
        roundNumber: r,
        roundName: roundName,
        matchIndex: idx,
        status: MatchStatus.SCHEDULED,
        date: new Date().toLocaleDateString(),
        referee: "Default Ref",
        notes: ""
      }))
    });
  }

  // Seeding round 1 using standard seeding order
  const round1Matches = rounds[0].matches;
  const seedingOrder = getSeedingOrder(size);
  for (let i = 0; i < round1Matches.length; i++) {
    const m = round1Matches[i];
    const seedA = seedingOrder[i * 2];
    const seedB = seedingOrder[i * 2 + 1];

    const pA = seedA <= count ? approved[seedA - 1] : undefined;
    const pB = seedB <= count ? approved[seedB - 1] : undefined;

    m.playerAId = pA?.id || undefined;
    m.playerAName = pA?.name || "BYE";
    m.playerBId = pB?.id || undefined;
    m.playerBName = pB?.name || "BYE";

    // Auto complete BYEs
    if (m.playerAId && !pB) {
      m.scoreA = 1;
      m.scoreB = 0;
      m.winnerId = m.playerAId;
      m.winnerAOrB = 'A';
      m.status = MatchStatus.COMPLETED;
      m.notes = "Advanced by BYE";
    } else if (!pA && m.playerBId) {
      m.scoreA = 0;
      m.scoreB = 1;
      m.winnerId = m.playerBId;
      m.winnerAOrB = 'B';
      m.status = MatchStatus.COMPLETED;
      m.notes = "Advanced by BYE";
    } else if (!pA && !pB) {
      m.status = MatchStatus.COMPLETED;
      m.notes = "Double BYE";
    } else {
      m.status = MatchStatus.READY;
    }
  }

  // Establish routing between single-elimination rounds
  for (let r = 0; r < numRounds - 1; r++) {
    const currentRound = rounds[r];
    const nextRound = rounds[r + 1];

    for (let i = 0; i < currentRound.matches.length; i++) {
      const match = currentRound.matches[i];
      const nextMatchIdx = Math.floor(i / 2);
      const isSlotA = i % 2 === 0;

      match.nextMatchId = nextRound.matches[nextMatchIdx].id;
      match.nextMatchSlot = isSlotA ? 'A' : 'B';
    }
  }

  // Propagate all BYEs automatic advancements to Round 2 right away!
  propagateAdvancements(rounds);

  return rounds;
}

export function isRealCompetitor(id: string | undefined, name: string | undefined): boolean {
  if (!id || !name) return false;
  const cleanId = id.trim().toUpperCase();
  const cleanName = name.trim().toUpperCase();
  if (cleanId === "" || cleanId === "TBD" || cleanId === "BYE") return false;
  if (cleanName === "" || cleanName === "TBD" || cleanName === "BYE") return false;
  return true;
}

/**
 * Propagates winners of completed matches to their designated next matches
 */
export function propagateAdvancements(rounds: Round[]) {
  // Flatten all matches across all rounds to make nextMatch lookup completely robust across different rounds
  const allMatches: Match[] = [];
  for (const round of rounds) {
    allMatches.push(...round.matches);
  }

  let changed = true;
  let iterations = 0;
  const maxIterations = 100;

  while (changed && iterations < maxIterations) {
    changed = false;
    iterations++;

    for (const match of allMatches) {
      // Auto-completion check for matches with BYEs (including propagated ones)
      if (match.status !== MatchStatus.COMPLETED) {
        let shouldComplete = false;
        let winId: string | undefined = undefined;
        let winSlot: 'A' | 'B' | undefined = undefined;
        let scoreAVal: number | undefined = undefined;
        let scoreBVal: number | undefined = undefined;
        let completionNotes = "";

        if (match.playerAId && (!match.playerBId && match.playerBName === "BYE")) {
          shouldComplete = true;
          winId = match.playerAId;
          winSlot = 'A';
          scoreAVal = 1;
          scoreBVal = 0;
          completionNotes = "Advanced by BYE";
        } else if (match.playerBId && (!match.playerAId && match.playerAName === "BYE")) {
          shouldComplete = true;
          winId = match.playerBId;
          winSlot = 'B';
          scoreAVal = 0;
          scoreBVal = 1;
          completionNotes = "Advanced by BYE";
        } else if ((!match.playerAId && match.playerAName === "BYE") && (!match.playerBId && match.playerBName === "BYE")) {
          shouldComplete = true;
          winId = undefined;
          winSlot = undefined;
          scoreAVal = 0;
          scoreBVal = 0;
          completionNotes = "Double BYE";
        }

        if (shouldComplete) {
          match.status = MatchStatus.COMPLETED;
          match.winnerId = winId;
          match.winnerAOrB = winSlot;
          match.scoreA = scoreAVal;
          match.scoreB = scoreBVal;
          match.notes = completionNotes;
          changed = true;
        }
      }

      // Propagation logic for completed matches
      if (match.status === MatchStatus.COMPLETED && match.nextMatchId) {
        const nextMatch = allMatches.find(m => m.id === match.nextMatchId);
        if (nextMatch) {
          if (match.nextMatchSlot === 'A') {
            const expectedId = match.winnerId || undefined;
            const expectedName = match.winnerId ? (match.winnerAOrB === 'A' ? match.playerAName : match.playerBName) : "BYE";
            if (nextMatch.playerAId !== expectedId || nextMatch.playerAName !== expectedName) {
              nextMatch.playerAId = expectedId;
              nextMatch.playerAName = expectedName;
              changed = true;
            }
          } else {
            const expectedId = match.winnerId || undefined;
            const expectedName = match.winnerId ? (match.winnerAOrB === 'A' ? match.playerAName : match.playerBName) : "BYE";
            if (nextMatch.playerBId !== expectedId || nextMatch.playerBName !== expectedName) {
              nextMatch.playerBId = expectedId;
              nextMatch.playerBName = expectedName;
              changed = true;
            }
          }
        }
      }
    }
  }

  // Resolve statuses of all matches
  for (const match of allMatches) {
    if (match.status !== MatchStatus.COMPLETED && match.status !== MatchStatus.LIVE) {
      // Find all matches that feed into this match
      const feeders = allMatches.filter(m => m.nextMatchId === match.id || m.losersNextMatchId === match.id);
      const feedersComplete = feeders.every(f => f.status === MatchStatus.COMPLETED);
      const hasPlayers = isRealCompetitor(match.playerAId, match.playerAName) && isRealCompetitor(match.playerBId, match.playerBName);

      if (feedersComplete && hasPlayers) {
        if (match.id.startsWith("playoff-")) {
          if ((match as any).scheduledTime || match.time || match.date) {
            match.status = MatchStatus.SCHEDULED;
          } else {
            match.status = MatchStatus.LIVE;
          }
        } else {
          if (match.time || match.resource) {
            match.status = MatchStatus.SCHEDULED;
          } else {
            match.status = MatchStatus.LIVE;
          }
        }
      } else {
        const hasSomeFeeders = feeders.length > 0;
        if (hasSomeFeeders && !feedersComplete) {
          match.status = MatchStatus.PENDING;
        } else {
          match.status = MatchStatus.LOCKED;
        }
      }
    }
  }
}

/**
 * Generates double elimination rounds: Winners bracket and Losers bracket
 */
export function generateDoubleElimination(participants: Participant[], grandFinalFormat: GrandFinalFormat = 'single'): Round[] {
  const approved = participants.filter(p => p.registrationApproved !== false);
  if (approved.length < 3) return [];

  const N = approved.length;
  // Calculate next power of 2: M (at least 4)
  let M = getNextPowerOfTwo(N);
  if (M < 4) M = 4;
  const W = Math.round(Math.log2(M)); // Number of Winners Bracket rounds

  // 1. Build Winners Bracket rounds
  const wbRounds: Round[] = [];
  for (let r = 1; r <= W; r++) {
    const numMatchesInRound = M / Math.pow(2, r);
    let roundName = `Winners Round ${r}`;
    if (r === W) roundName = "Winners Final";
    else if (r === W - 1) roundName = "Winners Semifinals";
    else if (r === W - 2) roundName = "Winners Quarterfinals";

    const matches: Match[] = [];
    for (let m = 1; m <= numMatchesInRound; m++) {
      const matchId = `WB-R${r}-M${m}`;
      let nextMatchId: string | undefined;
      let nextMatchSlot: 'A' | 'B' | undefined;
      let losersNextMatchId: string | undefined;
      let losersNextMatchSlot: 'A' | 'B' | undefined;

      // Winner advancement route
      if (r < W) {
        nextMatchId = `WB-R${r + 1}-M${Math.ceil(m / 2)}`;
        nextMatchSlot = m % 2 === 1 ? 'A' : 'B';
      } else {
        // Winners Final winner advances to Grand Final as Slot A
        nextMatchId = "GF-M1";
        nextMatchSlot = 'A';
      }

      // Loser drop-down route into Losers Bracket
      if (r === 1) {
        // WB Round 1 losers drop into Losers Round 1
        losersNextMatchId = `LB-R1-M${Math.ceil(m / 2)}`;
        losersNextMatchSlot = m % 2 === 1 ? 'A' : 'B';
      } else {
        // WB Round r > 1 losers drop into Losers Round 2r - 2
        const targetRound = 2 * r - 2;
        const targetRoundMatches = M / Math.pow(2, r);
        if (M === 4 && r === 2) {
          losersNextMatchId = "LB-R2-M1";
          losersNextMatchSlot = 'A';
        } else {
          // Standard cross-pairing to avoid rematches
          const targetM = targetRoundMatches > 1 ? (targetRoundMatches - m + 1) : 1;
          losersNextMatchId = `LB-R${targetRound}-M${targetM}`;
          losersNextMatchSlot = 'B';
        }
      }

      matches.push({
        id: matchId,
        matchId,
        bracketType: "winners",
        roundNumber: r,
        roundName,
        matchIndex: m - 1,
        matchNumber: m,
        status: MatchStatus.SCHEDULED,
        date: new Date().toLocaleDateString(),
        referee: "Default Ref",
        notes: "",
        nextMatchId,
        nextMatchSlot,
        losersNextMatchId,
        losersNextMatchSlot,
      });
    }

    wbRounds.push({
      roundNumber: r,
      name: roundName,
      matches,
      isLosersBracket: false,
    });
  }

  // 2. Build Losers Bracket rounds (total 2W - 2 rounds)
  const totalLosersRounds = 2 * W - 2;
  const lbRounds: Round[] = [];
  for (let r = 1; r <= totalLosersRounds; r++) {
    const k = Math.floor((r + 1) / 2);
    const numMatchesInRound = M / Math.pow(2, k + 1);
    let roundName = `Losers Round ${r}`;
    if (r === totalLosersRounds) roundName = "Losers Final";
    else if (r === totalLosersRounds - 1 && totalLosersRounds > 1) roundName = "Losers Semifinal";

    const matches: Match[] = [];
    for (let m = 1; m <= numMatchesInRound; m++) {
      const matchId = `LB-R${r}-M${m}`;
      let nextMatchId: string | undefined;
      let nextMatchSlot: 'A' | 'B' | undefined;

      if (r < totalLosersRounds) {
        if (r % 2 === 1) {
          // Odd round winner advances to same match number in next round
          if (M === 4 && r === 1) {
            nextMatchId = "LB-R2-M1";
            nextMatchSlot = 'B';
          } else {
            nextMatchId = `LB-R${r + 1}-M${m}`;
            nextMatchSlot = 'A';
          }
        } else {
          // Even round winner pairs up into next round
          nextMatchId = `LB-R${r + 1}-M${Math.ceil(m / 2)}`;
          nextMatchSlot = m % 2 === 1 ? 'A' : 'B';
        }
      } else {
        // Losers Final winner advances to Grand Final as Slot B
        nextMatchId = "GF-M1";
        nextMatchSlot = 'B';
      }

      matches.push({
        id: matchId,
        matchId,
        bracketType: "losers",
        roundNumber: W + r,
        roundName,
        matchIndex: m - 1,
        matchNumber: m,
        status: MatchStatus.SCHEDULED,
        date: new Date().toLocaleDateString(),
        referee: "Default Ref",
        notes: "",
        nextMatchId,
        nextMatchSlot,
      });
    }

    lbRounds.push({
      roundNumber: W + r,
      name: roundName,
      matches,
      isLosersBracket: true,
    });
  }

  // 3. Build Grand Finals round
  const gfMatches: Match[] = [
    {
      id: "GF-M1",
      matchId: "GF-M1",
      bracketType: "grand_final",
      roundNumber: W + totalLosersRounds + 1,
      roundName: "Grand Finals",
      matchIndex: 0,
      matchNumber: 1,
      status: MatchStatus.SCHEDULED,
      date: new Date().toLocaleDateString(),
      referee: "Default Ref",
      notes: "Grand Finals - Match 1",
      slotAFromMatchId: `WB-R${W}-M1`,
      slotBFromMatchId: `LB-R${totalLosersRounds}-M1`,
      placeholderA: "Winners Final Winner",
      placeholderB: "Losers Final Winner",
    }
  ];

  const gfRound: Round = {
    roundNumber: W + totalLosersRounds + 1,
    name: "Grand Finals",
    matches: gfMatches,
    isLosersBracket: false,
  };

  // 4. Seed Participants & BYEs in Winners Round 1
  const round1Matches = wbRounds[0].matches;
  const isExactPowerOfTwo = N === M;
  const seedingOrder = isExactPowerOfTwo ? null : getSeedingOrder(M);

  for (let i = 0; i < round1Matches.length; i++) {
    const m = round1Matches[i];
    let pA: Participant | undefined;
    let pB: Participant | undefined;
    let seedA: number | undefined;
    let seedB: number | undefined;

    if (isExactPowerOfTwo) {
      pA = approved[i * 2];
      pB = approved[i * 2 + 1];
      seedA = i * 2 + 1;
      seedB = i * 2 + 2;
    } else {
      seedA = seedingOrder![i * 2];
      seedB = seedingOrder![i * 2 + 1];
      pA = seedA <= N ? approved[seedA - 1] : undefined;
      pB = seedB <= N ? approved[seedB - 1] : undefined;
    }

    m.playerAId = pA?.id || undefined;
    m.playerAName = pA ? pA.name : "BYE";
    m.placeholderA = pA ? pA.name : `Seed #${seedA}`;
    m.playerBId = pB?.id || undefined;
    m.playerBName = pB ? pB.name : "BYE";
    m.placeholderB = pB ? pB.name : `Seed #${seedB}`;

    // Auto-complete BYE matches
    if (pA && !pB) {
      m.scoreA = 1;
      m.scoreB = 0;
      m.winnerId = pA.id;
      m.winnerAOrB = 'A';
      m.status = MatchStatus.COMPLETED;
      m.notes = "Advanced by BYE";
    } else if (!pA && pB) {
      m.scoreA = 0;
      m.scoreB = 1;
      m.winnerId = pB.id;
      m.winnerAOrB = 'B';
      m.status = MatchStatus.COMPLETED;
      m.notes = "Advanced by BYE";
    } else if (pA && pB) {
      m.status = MatchStatus.LIVE;
    } else {
      m.status = MatchStatus.COMPLETED;
      m.notes = "Double BYE";
    }
  }

  const allGeneratedMatches: Match[] = [
    ...wbRounds.flatMap(r => r.matches),
    ...lbRounds.flatMap(r => r.matches),
    ...gfMatches,
  ];

  // 5. Populate incoming feeder sources & verifiable placeholders for downstream matches
  for (const src of allGeneratedMatches) {
    if (src.nextMatchId) {
      const target = allGeneratedMatches.find(m => m.id === src.nextMatchId);
      if (target) {
        if (src.nextMatchSlot === 'A') {
          target.slotAFromMatchId = src.id;
          target.slotAIsLoserSource = false;
          if (!target.placeholderA || target.placeholderA === "TBD") {
            target.placeholderA = `Winner of ${src.roundName}`;
          }
        } else if (src.nextMatchSlot === 'B') {
          target.slotBFromMatchId = src.id;
          target.slotBIsLoserSource = false;
          if (!target.placeholderB || target.placeholderB === "TBD") {
            target.placeholderB = `Winner of ${src.roundName}`;
          }
        }
      }
    }
    if (src.losersNextMatchId) {
      const target = allGeneratedMatches.find(m => m.id === src.losersNextMatchId);
      if (target) {
        if (src.losersNextMatchSlot === 'A') {
          target.slotAFromMatchId = src.id;
          target.slotAIsLoserSource = true;
          if (!target.placeholderA || target.placeholderA === "TBD") {
            target.placeholderA = `Loser of ${src.roundName}`;
          }
        } else if (src.losersNextMatchSlot === 'B') {
          target.slotBFromMatchId = src.id;
          target.slotBIsLoserSource = true;
          if (!target.placeholderB || target.placeholderB === "TBD") {
            target.placeholderB = `Loser of ${src.roundName}`;
          }
        }
      }
    }
  }

  // 6. Perform initial propagation for BYEs
  propagateDoubleElimination(allGeneratedMatches, grandFinalFormat);

  return [...wbRounds, ...lbRounds, gfRound];
}

/**
 * Generates Round Robin matches: Everyone plays everyone else
 */
export function generateRoundRobin(participants: Participant[]): Round[] {
  const approved = participants.filter(p => p.registrationApproved);
  if (approved.length === 0) return [];

  const list = [...approved];
  if (list.length % 2 !== 0) {
    // Add dummy participant for BYE
    list.push({
      id: "bye-rr",
      name: "BYE",
      registrationApproved: true
    });
  }

  const n = list.length;
  const numRounds = n - 1;
  const matchesPerRound = n / 2;
  const rounds: Round[] = [];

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

      // Auto complete BYEs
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

    rounds.push({
      roundNumber: r + 1,
      name: `Round ${r + 1}`,
      matches: roundMatches
    });
  }

  return rounds;
}

/**
 * Generates Swiss rounds and dynamic matchups
 */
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
  opponentMatchWinPercentage: number;
  byeCount: number;
  initialSeed: number;
  playedAgainst: string[];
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
      status: MatchStatus.READY,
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
      status: MatchStatus.READY,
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

export function generateSwiss(participants: Participant[]): Round[] {
  const approved = participants.filter(p => p.registrationApproved);
  if (approved.length === 0) return [];

  const round1 = generateRound1Swiss(approved);
  const rounds: Round[] = [round1];

  const totalRounds = getSwissRoundCount(approved.length);

  for (let r = 2; r <= totalRounds; r++) {
    rounds.push({
      roundNumber: r,
      name: `Round ${r} (Pending)`,
      matches: []
    });
  }

  return rounds;
}

export function generateNextSwissRound(rounds: Round[], participants: Participant[]): Round[] {
  const nextRoundIdx = rounds.findIndex(r => r.matches.length === 0);
  if (nextRoundIdx === -1) return rounds;

  const nextRoundNumber = nextRoundIdx + 1;
  const updatedRounds = [...rounds];
  const nextRound = updatedRounds[nextRoundIdx];

  const nextRoundMatches = generateSwissPairingsForRound(participants, updatedRounds.slice(0, nextRoundIdx), nextRoundNumber);
  updatedRounds[nextRoundIdx] = {
    roundNumber: nextRoundNumber,
    name: `Round ${nextRoundNumber}`,
    matches: nextRoundMatches
  };

  return updatedRounds;
}

/**
 * Generates Group Stage + Playoffs
 */
export function generateGroupStageAndPlayoffs(participants: Participant[], options?: { numGroups?: number; playoffSeedingMode?: string; qualifiersPerGroup?: number }): { groups: Group[]; playoffRounds: Round[] } {
  const approved = participants.filter(p => p.registrationApproved);
  if (approved.length === 0) return { groups: [], playoffRounds: [] };

  const count = approved.length;

  // Let's create groups based on size or options.
  const numGroups = options?.numGroups || (count <= 10 ? 1 : 4);
  const groups: Group[] = [];

  // Initialize group containers
  for (let g = 0; g < numGroups; g++) {
    groups.push({
      id: `group-${g + 1}`,
      name: `Group ${String.fromCharCode(65 + g)}`, // Group A, Group B...
      participantIds: [],
      rounds: []
    });
  }

  // Distribute players evenly in snake form
  approved.forEach((p, idx) => {
    const groupIdx = idx % numGroups;
    groups[groupIdx].participantIds.push(p.id);
  });

  // For each group, generate round robin matches
  groups.forEach(group => {
    const groupParticipants = approved.filter(p => group.participantIds.includes(p.id));
    const rrRounds = generateRoundRobin(groupParticipants);
    
    // Rename round ID and matches with group prefix
    rrRounds.forEach(round => {
      round.name = `${group.name} - ${round.name}`;
      round.matches.forEach(m => {
        m.id = `${group.id}-${m.id}`;
        m.roundName = `${group.name} - ${m.roundName}`;
      });
    });

    group.rounds = rrRounds;
  });

  // Pre-allocate Playoff bracket (Single Elimination of top qualifiers of each group)
  const qualifiersPerGroup = options?.qualifiersPerGroup || 2;
  let rawPlayoffSize = numGroups * qualifiersPerGroup;
  // Ensure playoffSize is a power of 2
  let playoffSize = 2;
  if (rawPlayoffSize <= 2) playoffSize = 2;
  else if (rawPlayoffSize <= 4) playoffSize = 4;
  else if (rawPlayoffSize <= 8) playoffSize = 8;
  else if (rawPlayoffSize <= 16) playoffSize = 16;
  else playoffSize = 32;

  const numPlayoffRounds = Math.log2(playoffSize);
  const playoffRounds: Round[] = [];

  for (let r = 1; r <= numPlayoffRounds; r++) {
    const numMatches = playoffSize / Math.pow(2, r);
    let roundName = `Playoffs - Round ${r}`;
    if (numPlayoffRounds - r === 0) roundName = "Playoffs Final";
    else if (numPlayoffRounds - r === 1) roundName = "Playoffs Semifinals";

    playoffRounds.push({
      roundNumber: r,
      name: roundName,
      matches: Array.from({ length: numMatches }, (_, idx) => {
        let placeholderA = "TBD";
        let placeholderB = "TBD";
        const seedingMode = options?.playoffSeedingMode || (numGroups === 1 ? "standard" : "cross_group");

        if (r === 1) {
          if (seedingMode === "cross_group" || seedingMode === "preserve") {
            if (numGroups === 2) {
              if (idx === 0) {
                placeholderA = "Group A #1";
                placeholderB = "Group B #2";
              } else {
                placeholderA = "Group B #1";
                placeholderB = "Group A #2";
              }
            } else if (numGroups === 4) {
              if (idx === 0) {
                placeholderA = "Group A #1";
                placeholderB = "Group B #2";
              } else if (idx === 1) {
                placeholderA = "Group B #1";
                placeholderB = "Group A #2";
              } else if (idx === 2) {
                placeholderA = "Group C #1";
                placeholderB = "Group D #2";
              } else if (idx === 3) {
                placeholderA = "Group D #1";
                placeholderB = "Group C #2";
              }
            } else {
              placeholderA = `Group A #${idx + 1}`;
              placeholderB = `Group B #${idx + 1}`;
            }
          } else if (seedingMode === "overall_seed" || seedingMode === "standard") {
            if (playoffSize === 8) {
              const pairings = [[1, 8], [4, 5], [2, 7], [3, 6]];
              const [pA, pB] = pairings[idx] || [idx + 1, playoffSize - idx];
              placeholderA = `Seed #${pA}`;
              placeholderB = `Seed #${pB}`;
            } else if (playoffSize === 4) {
              const pairings = [[1, 4], [2, 3]];
              const [pA, pB] = pairings[idx] || [idx + 1, playoffSize - idx];
              placeholderA = `Seed #${pA}`;
              placeholderB = `Seed #${pB}`;
            } else {
              placeholderA = `Seed #${idx + 1}`;
              placeholderB = `Seed #${playoffSize - idx}`;
            }
          } else if (seedingMode === "random") {
            placeholderA = `Qualifier #${idx * 2 + 1}`;
            placeholderB = `Qualifier #${idx * 2 + 2}`;
          } else {
            placeholderA = "Slot A";
            placeholderB = "Slot B";
          }
        } else {
          // Subsequent rounds
          placeholderA = `Winner of M${idx * 2 + 1}`;
          placeholderB = `Winner of M${idx * 2 + 2}`;
        }

        return {
          id: `playoff-r${r}-m${idx + 1}`,
          roundNumber: r,
          roundName: roundName,
          matchIndex: idx,
          status: MatchStatus.LOCKED,
          date: new Date().toLocaleDateString(),
          referee: "Playoff Referee",
          notes: "Awaits group stage completion",
          placeholderA,
          placeholderB
        };
      })
    });
  }

  // Interlink playoff rounds
  for (let r = 0; r < numPlayoffRounds - 1; r++) {
    const curR = playoffRounds[r];
    const nxtR = playoffRounds[r + 1];

    for (let i = 0; i < curR.matches.length; i++) {
      const match = curR.matches[i];
      const nextMatchIdx = Math.floor(i / 2);
      const isSlotA = i % 2 === 0;

      match.nextMatchId = nxtR.matches[nextMatchIdx].id;
      match.nextMatchSlot = isSlotA ? 'A' : 'B';
    }
  }

  return { groups, playoffRounds };
}

export interface GroupStanding {
  id: string;
  name: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  points: number;
  scoreFor: number;
  scoreAgainst: number;
  scoreDiff: number;
  initialSeed: number;
  playedAgainst: string[];
  headToHeadPoints: Record<string, number>;
  buchholz?: number;
  sonnebornBerger?: number;
  tiebreakReason?: string;
}

/**
 * Determines current standings of a Group Round Robin
 * Returns array of GroupStanding
 */
export function getGroupStandings(group: Group, participants: Participant[], tournament?: Tournament): GroupStanding[] {
  if (!group) {
    return [];
  }

  // If group has authoritative persisted standings (from backend or normalized group), return them
  if (Array.isArray((group as any).standings) && (group as any).standings.length > 0) {
    const existing = (group as any).standings;
    const hasData = existing.some((s: any) => (s.played || s.gamesPlayed || 0) > 0 || (s.points || 0) > 0 || (s.wins || 0) > 0);
    if (hasData) {
      return existing.map((s: any, idx: number) => {
        const p = participants ? participants.find(part => part.id === s.id || part.id === s.registrationId || (part as any).registrationId === s.id) : undefined;
        return {
          id: s.id || s.registrationId,
          name: s.name || p?.name || (p as any)?.displayName || `Player ${idx + 1}`,
          played: s.played ?? s.gamesPlayed ?? (s.wins + s.losses + (s.draws || 0)),
          wins: s.wins ?? 0,
          losses: s.losses ?? 0,
          draws: s.draws ?? 0,
          points: s.points ?? 0,
          scoreFor: s.scoreFor ?? s.pointsFor ?? 0,
          scoreAgainst: s.scoreAgainst ?? s.pointsAgainst ?? 0,
          scoreDiff: s.scoreDiff ?? s.scoreDifference ?? 0,
          initialSeed: s.initialSeed ?? p?.seed ?? (idx + 1),
          currentRank: s.currentRank ?? (idx + 1),
          playedAgainst: s.playedAgainst || [],
          headToHeadPoints: s.headToHeadPoints || {},
          opponentsDefeated: s.opponentsDefeated || [],
          opponentsDrawn: s.opponentsDrawn || [],
          sonnebornBerger: s.sonnebornBerger ?? 0,
          buchholz: s.buchholz ?? 0,
        };
      }).sort((a: any, b: any) => {
        if (a.currentRank && b.currentRank) return a.currentRank - b.currentRank;
        if (b.points !== a.points) return b.points - a.points;
        if (b.scoreDiff !== a.scoreDiff) return b.scoreDiff - a.scoreDiff;
        return b.wins - a.wins;
      });
    }
  }

  const standings: Record<string, GroupStanding & {
    opponentsDefeated: string[];
    opponentsDrawn: string[];
    sonnebornBerger: number;
    buchholz: number;
  }> = {};

  // Read scoring system rules
  const scoringSystem = tournament?.scoringSystem || {
    ptsWin: tournament?.scoringPreset === 'Casual' ? 1 : 3,
    ptsDraw: tournament?.scoringPreset === 'Sports' ? 1 : 0,
    ptsLoss: 0,
  };

  const ptsWin = scoringSystem.ptsWin !== undefined ? scoringSystem.ptsWin : 3;
  const ptsDraw = scoringSystem.ptsDraw !== undefined ? scoringSystem.ptsDraw : 0;
  const ptsLoss = scoringSystem.ptsLoss !== undefined ? scoringSystem.ptsLoss : 0;

  const ensureStandingExists = (pid: string) => {
    if (!pid || standings[pid]) return;
    const p = participants ? participants.find(part => part.id === pid || (part as any).registrationId === pid || (part as any).userId === pid) : undefined;
    const pIdx = participants ? participants.findIndex(part => part.id === pid || (part as any).registrationId === pid || (part as any).userId === pid) : -1;
    let participantName = p?.name || (p as any)?.displayName;
    if (!participantName && group.rounds) {
      for (const r of group.rounds) {
        for (const m of r.matches || []) {
          if (m.playerAId === pid && m.playerAName && m.playerAName !== "BYE") {
            participantName = m.playerAName;
            break;
          }
          if (m.playerBId === pid && m.playerBName && m.playerBName !== "BYE") {
            participantName = m.playerBName;
            break;
          }
        }
        if (participantName) break;
      }
    }
    standings[pid] = {
      id: pid,
      name: participantName || "Unknown",
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      points: 0,
      scoreFor: 0,
      scoreAgainst: 0,
      scoreDiff: 0,
      initialSeed: p?.seed !== undefined ? p.seed : (pIdx !== -1 ? pIdx + 1 : 999),
      playedAgainst: [],
      headToHeadPoints: {},
      opponentsDefeated: [],
      opponentsDrawn: [],
      sonnebornBerger: 0,
      buchholz: 0
    };
  };

  if (group.participantIds && Array.isArray(group.participantIds)) {
    group.participantIds.forEach(pid => {
      ensureStandingExists(pid);
    });
  }

  const groupRounds = group.rounds || [];
  groupRounds.forEach(r => {
    if (!r || !r.matches) return;
    r.matches.forEach(m => {
      if (!m) return;
      if (m.status === MatchStatus.COMPLETED) {
        const pAId = m.playerAId;
        const pBId = m.playerBId;

        if (pAId && pBId) {
          ensureStandingExists(pAId);
          ensureStandingExists(pBId);
          const stdA = standings[pAId];
          const stdB = standings[pBId];

          if (stdA && stdB) {
            const sA = typeof m.scoreA === 'number' ? m.scoreA : 0;
            const sB = typeof m.scoreB === 'number' ? m.scoreB : 0;

            stdA.played += 1;
            stdB.played += 1;

            stdA.scoreFor += sA;
            stdA.scoreAgainst += sB;
            stdB.scoreFor += sB;
            stdB.scoreAgainst += sA;

            if (!stdA.playedAgainst.includes(pBId)) stdA.playedAgainst.push(pBId);
            if (!stdB.playedAgainst.includes(pAId)) stdB.playedAgainst.push(pAId);

            if (m.winnerId === pAId) {
              stdA.wins += 1;
              stdA.points += ptsWin;
              stdB.losses += 1;
              stdB.points += ptsLoss;
              stdA.headToHeadPoints[pBId] = (stdA.headToHeadPoints[pBId] || 0) + ptsWin;
              stdB.headToHeadPoints[pAId] = (stdB.headToHeadPoints[pAId] || 0) + ptsLoss;
              stdA.opponentsDefeated.push(pBId);
            } else if (m.winnerId === pBId) {
              stdB.wins += 1;
              stdB.points += ptsWin;
              stdA.losses += 1;
              stdA.points += ptsLoss;
              stdB.headToHeadPoints[pAId] = (stdB.headToHeadPoints[pAId] || 0) + ptsWin;
              stdA.headToHeadPoints[pBId] = (stdA.headToHeadPoints[pBId] || 0) + ptsLoss;
              stdB.opponentsDefeated.push(pAId);
            } else {
              // Draw
              stdA.draws += 1;
              stdB.draws += 1;
              stdA.points += ptsDraw;
              stdB.points += ptsDraw;
              stdA.headToHeadPoints[pBId] = (stdA.headToHeadPoints[pBId] || 0) + ptsDraw;
              stdB.headToHeadPoints[pAId] = (stdB.headToHeadPoints[pAId] || 0) + ptsDraw;
              stdA.opponentsDrawn.push(pBId);
              stdB.opponentsDrawn.push(pAId);
            }
          }
        } else if (pAId) {
          // BYE for A
          ensureStandingExists(pAId);
          const stdA = standings[pAId];
          if (stdA) {
            stdA.played += 1;
            stdA.wins += 1;
            stdA.points += ptsWin;
            stdA.scoreFor += 1;
          }
        } else if (pBId) {
          // BYE for B
          ensureStandingExists(pBId);
          const stdB = standings[pBId];
          if (stdB) {
            stdB.played += 1;
            stdB.wins += 1;
            stdB.points += ptsWin;
            stdB.scoreFor += 1;
          }
        }
      }
    });
  });

  // Calculate score difference for everyone
  Object.values(standings).forEach(std => {
    if (std) {
      std.scoreDiff = (std.scoreFor || 0) - (std.scoreAgainst || 0);
    }
  });

  // Second pass: Calculate Sonneborn-Berger and Buchholz scores
  Object.values(standings).forEach(std => {
    if (!std) return;
    // Buchholz: sum of opponent points
    std.buchholz = (std.playedAgainst || []).reduce((sum, oppId) => {
      const opp = standings[oppId];
      return sum + (opp ? (opp.points || 0) : 0);
    }, 0);

    // Sonneborn-Berger: sum of defeated opponent points + 0.5 * drawn opponent points
    const defeatedSum = (std.opponentsDefeated || []).reduce((sum, oppId) => {
      const opp = standings[oppId];
      return sum + (opp ? (opp.points || 0) : 0);
    }, 0);
    const drawnSum = (std.opponentsDrawn || []).reduce((sum, oppId) => {
      const opp = standings[oppId];
      return sum + (opp ? (opp.points || 0) : 0);
    }, 0);
    std.sonnebornBerger = defeatedSum + 0.5 * drawnSum;
  });

  // Determine tiebreaker priority using recursive esports-standard resolution
  const completedMatches = groupRounds.flatMap(r => r?.matches || []).filter(m => m && m.status === MatchStatus.COMPLETED);

  const getMiniStandingsPoints = (teamIds: string[]): Record<string, number> => {
    const miniPoints: Record<string, number> = {};
    teamIds.forEach(id => { miniPoints[id] = 0; });

    completedMatches.forEach(m => {
      const pA = m.playerAId;
      const pB = m.playerBId;
      if (pA && pB && teamIds.includes(pA) && teamIds.includes(pB)) {
        if (m.winnerId === pA) {
          miniPoints[pA] += ptsWin;
        } else if (m.winnerId === pB) {
          miniPoints[pB] += ptsWin;
        } else {
          miniPoints[pA] += ptsDraw;
          miniPoints[pB] += ptsDraw;
        }
      }
    });
    return miniPoints;
  };

  const resolveBlock = (
    block: any[],
    step: 'pts' | 'h2h' | 'mapDiff' | 'scoreDiff' | 'scoreFor' | 'seed'
  ): any[] => {
    if (!block || block.length <= 1) return block || [];

    if (step === 'pts') {
      block.sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        return b.wins - a.wins;
      });

      const subBlocks: any[][] = [];
      let currentSubBlock: any[] = [];
      block.forEach(item => {
        if (
          currentSubBlock.length === 0 ||
          (currentSubBlock[0] && currentSubBlock[0].points === item.points && currentSubBlock[0].wins === item.wins)
        ) {
          currentSubBlock.push(item);
        } else {
          subBlocks.push(currentSubBlock);
          currentSubBlock = [item];
        }
      });
      if (currentSubBlock.length > 0) subBlocks.push(currentSubBlock);

      return subBlocks.flatMap(sb => resolveBlock(sb, 'h2h'));
    }

    if (step === 'h2h') {
      const teamIds = block.map(item => item.id);
      const hasCompletedMatchesBetweenTied = completedMatches.some(m => 
        m.playerAId && m.playerBId && teamIds.includes(m.playerAId) && teamIds.includes(m.playerBId)
      );

      // Requirement: H2H calculation should run only when: tied competitors >= 2, completed matches exist
      if (block.length < 2 || completedMatches.length === 0 || !hasCompletedMatchesBetweenTied) {
        return resolveBlock(block, 'mapDiff');
      }

      const miniPointsMap = getMiniStandingsPoints(teamIds);

      block.sort((a, b) => {
        const pA = miniPointsMap[a.id] || 0;
        const pB = miniPointsMap[b.id] || 0;
        return pB - pA;
      });

      const subBlocks: any[][] = [];
      let currentSubBlock: any[] = [];
      block.forEach(item => {
        const pts = miniPointsMap[item.id] || 0;
        const firstPts = (currentSubBlock.length > 0 && currentSubBlock[0]) ? (miniPointsMap[currentSubBlock[0].id] || 0) : null;
        if (currentSubBlock.length === 0 || firstPts === pts) {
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
            if (!item.tiebreakReason) {
              item.tiebreakReason = 'H2H';
            }
          });
        });
      }

      return subBlocks.flatMap(sb => resolveBlock(sb, 'mapDiff'));
    }

    if (step === 'mapDiff') {
      block.sort((a, b) => b.scoreDiff - a.scoreDiff);

      const subBlocks: any[][] = [];
      let currentSubBlock: any[] = [];
      block.forEach(item => {
        if (currentSubBlock.length === 0 || (currentSubBlock[0] && currentSubBlock[0].scoreDiff === item.scoreDiff)) {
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
            if (!item.tiebreakReason) {
              item.tiebreakReason = 'Map Diff';
            }
          });
        });
      }

      return subBlocks.flatMap(sb => resolveBlock(sb, 'scoreDiff'));
    }

    if (step === 'scoreDiff') {
      block.sort((a, b) => b.scoreDiff - a.scoreDiff);

      const subBlocks: any[][] = [];
      let currentSubBlock: any[] = [];
      block.forEach(item => {
        if (currentSubBlock.length === 0 || (currentSubBlock[0] && currentSubBlock[0].scoreDiff === item.scoreDiff)) {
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
            if (!item.tiebreakReason) {
              item.tiebreakReason = 'Score Diff';
            }
          });
        });
      }

      return subBlocks.flatMap(sb => resolveBlock(sb, 'scoreFor'));
    }

    if (step === 'scoreFor') {
      block.sort((a, b) => b.scoreFor - a.scoreFor);

      const subBlocks: any[][] = [];
      let currentSubBlock: any[] = [];
      block.forEach(item => {
        if (currentSubBlock.length === 0 || (currentSubBlock[0] && currentSubBlock[0].scoreFor === item.scoreFor)) {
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
            if (!item.tiebreakReason) {
              item.tiebreakReason = 'Score Diff';
            }
          });
        });
      }

      return subBlocks.flatMap(sb => resolveBlock(sb, 'seed'));
    }

    if (step === 'seed') {
      block.sort((a, b) => {
        const seedA = typeof a.initialSeed === 'number' ? a.initialSeed : 999;
        const seedB = typeof b.initialSeed === 'number' ? b.initialSeed : 999;
        return seedA - seedB;
      });

      if (block.length > 1) {
        block.forEach(item => {
          if (!item.tiebreakReason) {
            item.tiebreakReason = 'Seed';
          }
        });
      }
      return block;
    }

    return block;
  };

  return resolveBlock(Object.values(standings), 'pts');
}

function bearings(sc: number | undefined): number {
  return typeof sc === 'number' ? sc : 0;
}

/**
 * Propagates top 2 teams from group stage groups into playoffs bracket
 * Group 1 Winner -> Playoff M1 Slot A
 * Group 2 Runner-up -> Playoff M1 Slot B
 * Group 2 Winner -> Playoff M2 Slot A
 * Group 1 Runner-up -> Playoff M2 Slot B
 */
/**
 * Propagates qualified teams from group stage groups into playoffs bracket.
 * Calculates standings, applies configured tiebreakers, selects qualified competitors,
 * resolves placeholder sources, and populates playoff matches based on chosen seeding mode.
 */
export function propagateGroupStageToPlayoffs(
  groups: Group[],
  playoffRounds: Round[],
  participants: Participant[],
  tournament?: Tournament
): boolean {
  if (!groups || groups.length === 0 || !playoffRounds || playoffRounds.length === 0) {
    return false;
  }

  const playMatches = playoffRounds[0]?.matches || [];
  if (playMatches.length === 0) return false;
  const playoffSize = playMatches.length * 2;

  // Check if all group stage matches are completed
  const allGroupStageDone = groups.every(g =>
    g.rounds.every(r =>
      r.matches.every(m => m.status === MatchStatus.COMPLETED)
    )
  );

  if (!allGroupStageDone) {
    // If NOT complete, revert first round of playoff matches to locked, clear names/IDs
    playoffRounds.forEach(r => {
      r.matches.forEach(m => {
        m.playerAId = undefined;
        m.playerAName = undefined;
        m.playerBId = undefined;
        m.playerBName = undefined;
        m.status = MatchStatus.LOCKED;
      });
    });
    return false;
  }

  // Calculate final group standings with configured tiebreakers
  const standingsByGroup = groups.map(g => getGroupStandings(g, participants, tournament));

  // Determine seeding option/mode
  let seedingMode = "cross_group";
  const rawMode = (
    tournament?.playoffSeedingMode ||
    (tournament as any)?.stages?.[0]?.options?.seedingOption ||
    (tournament as any)?.stages?.[1]?.options?.seedingOption ||
    ""
  ).toLowerCase();

  if (rawMode.includes("cross")) {
    seedingMode = "cross_group";
  } else if (rawMode.includes("overall")) {
    seedingMode = "overall_seed";
  } else if (rawMode.includes("random")) {
    seedingMode = "random";
  } else if (rawMode.includes("manual")) {
    seedingMode = "manual";
  } else if (groups.length === 1) {
    seedingMode = "standard";
  } else {
    // Default for multi-group tournament playoffs is always cross_group
    seedingMode = "cross_group";
  }

  if (seedingMode === "manual") {
    // Manual: do not auto-populate names, let organizer assign
    return true;
  }

  if (seedingMode === "random") {
    // Collect qualified competitors evenly from groups
    const qPerGroup = Math.max(1, Math.floor(playoffSize / groups.length));
    const qualifiers: GroupStanding[] = [];
    standingsByGroup.forEach(gStandings => {
      qualifiers.push(...gStandings.slice(0, qPerGroup));
    });

    // Shuffle stably using standard sorting
    const shuffled = [...qualifiers].sort(() => Math.random() - 0.5);

    for (let i = 0; i < playMatches.length; i++) {
      const pA = shuffled[i * 2];
      const pB = shuffled[i * 2 + 1];
      const match = playMatches[i];
      if (match.status === MatchStatus.COMPLETED || match.status === MatchStatus.LIVE) {
        continue;
      }
      if (pA) {
        match.playerAId = pA.id;
        match.playerAName = pA.name;
      }
      if (pB) {
        match.playerBId = pB.id;
        match.playerBName = pB.name;
      }
      if (pA && pB) {
        if ((match as any).scheduledTime || match.time || match.date) {
          match.status = MatchStatus.SCHEDULED;
        } else {
          match.status = MatchStatus.LIVE;
        }
      }
    }
  } else {
    // First, try resolving via the placeholder map
    const normalizedMap = new Map<string, { id: string; name: string }>();

    const addMapping = (placeholderText: string, competitor: { id: string; name: string }) => {
      if (!placeholderText || !competitor) return;
      const norm = placeholderText.toLowerCase().replace(/[\s_#\-]/g, "");
      normalizedMap.set(norm, competitor);
    };

    const qPerGroup = Math.max(1, Math.floor(playoffSize / groups.length));
    const allQualifiers: any[] = [];
    standingsByGroup.forEach((gStandings, gIdx) => {
      gStandings.slice(0, qPerGroup).forEach((standing, rankIdx) => {
        allQualifiers.push({
          ...standing,
          groupRank: rankIdx + 1,
          groupId: groups[gIdx].id,
          groupName: groups[gIdx].name
        });
      });
    });

    allQualifiers.sort((a, b) => {
      if (a.groupRank !== b.groupRank) return a.groupRank - b.groupRank;
      const winRateA = a.played > 0 ? a.wins / a.played : 0;
      const winRateB = b.played > 0 ? b.wins / b.played : 0;
      if (winRateB !== winRateA) return winRateB - winRateA;
      if (b.points !== a.points) return b.points - a.points;
      if (b.scoreDiff !== a.scoreDiff) return b.scoreDiff - a.scoreDiff;
      if (b.scoreFor !== a.scoreFor) return b.scoreFor - a.scoreFor;
      return a.initialSeed - b.initialSeed;
    });

    // Assign playoffSeed and seed based on each group's actual standings (cross-group), NOT a combined ranking!
    let masterList: any[] = [];
    if (groups.length === 1) {
      masterList = standingsByGroup[0] || [];
    } else if (seedingMode === "cross_group") {
      if (groups.length === 2) {
        const gA = standingsByGroup[0] || [];
        const gB = standingsByGroup[1] || [];
        // Seed 1: Group A #1
        if (gA[0]) masterList.push(gA[0]);
        // Seed 2: Group B #1
        if (gB[0]) masterList.push(gB[0]);
        // Seed 3: Group A #2
        if (gA[1]) masterList.push(gA[1]);
        // Seed 4: Group B #2
        if (gB[1]) masterList.push(gB[1]);
        for (let r = 2; r < qPerGroup; r++) {
          if (gA[r]) masterList.push(gA[r]);
          if (gB[r]) masterList.push(gB[r]);
        }
      } else {
        for (let r = 0; r < qPerGroup; r++) {
          for (let g = 0; g < groups.length; g++) {
            if (standingsByGroup[g]?.[r]) {
              masterList.push(standingsByGroup[g][r]);
            }
          }
        }
      }
    } else {
      masterList = allQualifiers;
    }

    masterList.forEach((competitor, idx) => {
      const rank = idx + 1;
      const p = participants.find(part => part.id === competitor.id);
      if (p) {
        p.seed = rank;
        p.playoffSeed = rank;
        (p as any).rank = rank;
      }
      addMapping(`Seed #${rank}`, competitor);
      addMapping(`Seed ${rank}`, competitor);
      addMapping(`Qualifier #${rank}`, competitor);
      addMapping(`Qualifier ${rank}`, competitor);
    });

    // Group-specific mappings
    groups.forEach((g, gIdx) => {
      const gStandings = standingsByGroup[gIdx] || [];
      gStandings.forEach((standing, idx) => {
        const rank = idx + 1;
        addMapping(`${g.name} #${rank}`, standing);
        addMapping(`${g.name} ${rank}`, standing);
        addMapping(`${g.id} #${rank}`, standing);
        addMapping(`${g.id} ${rank}`, standing);
        addMapping(`Group ${gIdx + 1} #${rank}`, standing);
        addMapping(`Group ${gIdx + 1} ${rank}`, standing);

        if (rank === 1) {
          addMapping(`${g.name} Winner`, standing);
          addMapping(`${g.id} Winner`, standing);
          addMapping(`Group ${gIdx + 1} Winner`, standing);
        } else if (rank === 2) {
          addMapping(`${g.name} Runner-up`, standing);
          addMapping(`${g.name} Runnerup`, standing);
          addMapping(`${g.name} Runner`, standing);
          addMapping(`${g.id} Runner-up`, standing);
          addMapping(`${g.id} Runnerup`, standing);
          addMapping(`${g.id} Runner`, standing);
          addMapping(`Group ${gIdx + 1} Runner-up`, standing);
          addMapping(`Group ${gIdx + 1} Runnerup`, standing);
          addMapping(`Group ${gIdx + 1} Runner`, standing);
        }
      });
    });

    // Resolve each match slot, prioritizing placeholder mapping first and falling back specifically for unresolved slots
    playMatches.forEach((match, i) => {
      const isCompletedWithResult = match.status === MatchStatus.COMPLETED &&
        (match.winnerId || (match.scoreA !== undefined && match.scoreA > 0) || (match.scoreB !== undefined && match.scoreB > 0));
      if (isCompletedWithResult) {
        return;
      }
      let resolvedA = false;
      let resolvedB = false;

      // 1. Resolve player A
      if (match.placeholderA) {
        const normA = match.placeholderA.toLowerCase().replace(/[\s_#\-]/g, "");
        const compA = normalizedMap.get(normA);
        if (compA) {
          match.playerAId = compA.id;
          match.playerAName = compA.name;
          resolvedA = true;
        }
      }

      if (!resolvedA) {
        if (groups.length === 1 && seedingMode === "standard") {
          const qualifiers = standingsByGroup[0] ? standingsByGroup[0].slice(0, playoffSize) : [];
          let pAIdx = i + 1;
          if (playoffSize === 8) {
            const arr = [[1, 8], [4, 5], [2, 7], [3, 6]];
            pAIdx = (arr[i] && arr[i][0] !== undefined) ? arr[i][0] : i + 1;
          } else if (playoffSize === 4) {
            const arr = [[1, 4], [2, 3]];
            pAIdx = (arr[i] && arr[i][0] !== undefined) ? arr[i][0] : i + 1;
          }
          const pA = qualifiers[pAIdx - 1];
          if (pA) {
            match.playerAId = pA.id;
            match.playerAName = pA.name;
          }
        } else if (seedingMode === "overall_seed" || (seedingMode === "standard" && groups.length > 1)) {
          const qualifiers = allQualifiers.slice(0, playoffSize);
          let pAIdx = i + 1;
          if (playoffSize === 8) {
            const arr = [[1, 8], [4, 5], [2, 7], [3, 6]];
            pAIdx = (arr[i] && arr[i][0] !== undefined) ? arr[i][0] : i + 1;
          } else if (playoffSize === 4) {
            const arr = [[1, 4], [2, 3]];
            pAIdx = (arr[i] && arr[i][0] !== undefined) ? arr[i][0] : i + 1;
          }
          const pA = qualifiers[pAIdx - 1];
          if (pA) {
            match.playerAId = pA.id;
            match.playerAName = pA.name;
          }
        } else {
          // Cross-group or standard multi-group fallback
          if (groups.length === 2) {
            if (playoffSize === 4) {
              const pair = i === 0 ? standingsByGroup[0]?.[0] : standingsByGroup[1]?.[0];
              if (pair) {
                match.playerAId = pair.id;
                match.playerAName = pair.name;
              }
            } else if (playoffSize === 8) {
              const pairings = [
                standingsByGroup[0]?.[0], // A1
                standingsByGroup[1]?.[0], // B1
                standingsByGroup[0]?.[1], // A2
                standingsByGroup[1]?.[1], // B2
              ];
              const pA = pairings[i];
              if (pA) {
                match.playerAId = pA.id;
                match.playerAName = pA.name;
              }
            }
          } else if (groups.length === 4 && playoffSize === 8) {
            const pairings = [
              standingsByGroup[0]?.[0], // A1
              standingsByGroup[1]?.[0], // B1
              standingsByGroup[2]?.[0], // C1
              standingsByGroup[3]?.[0], // D1
            ];
            const pA = pairings[i];
            if (pA) {
              match.playerAId = pA.id;
              match.playerAName = pA.name;
            }
          } else {
            const gAIdx = i % groups.length;
            const pA = standingsByGroup[gAIdx]?.[0];
            if (pA) {
              match.playerAId = pA.id;
              match.playerAName = pA.name;
            }
          }
        }
      }

      // 2. Resolve player B
      if (match.placeholderB) {
        const normB = match.placeholderB.toLowerCase().replace(/[\s_#\-]/g, "");
        const compB = normalizedMap.get(normB);
        if (compB) {
          match.playerBId = compB.id;
          match.playerBName = compB.name;
          resolvedB = true;
        }
      }

      if (!resolvedB) {
        if (groups.length === 1 && seedingMode === "standard") {
          const qualifiers = standingsByGroup[0] ? standingsByGroup[0].slice(0, playoffSize) : [];
          let pBIdx = playoffSize - i;
          if (playoffSize === 8) {
            const arr = [[1, 8], [4, 5], [2, 7], [3, 6]];
            pBIdx = (arr[i] && arr[i][1] !== undefined) ? arr[i][1] : playoffSize - i;
          } else if (playoffSize === 4) {
            const arr = [[1, 4], [2, 3]];
            pBIdx = (arr[i] && arr[i][1] !== undefined) ? arr[i][1] : playoffSize - i;
          }
          const pB = qualifiers[pBIdx - 1];
          if (pB) {
            match.playerBId = pB.id;
            match.playerBName = pB.name;
          }
        } else if (seedingMode === "overall_seed" || (seedingMode === "standard" && groups.length > 1)) {
          const qualifiers = allQualifiers.slice(0, playoffSize);
          let pBIdx = playoffSize - i;
          if (playoffSize === 8) {
            const arr = [[1, 8], [4, 5], [2, 7], [3, 6]];
            pBIdx = (arr[i] && arr[i][1] !== undefined) ? arr[i][1] : playoffSize - i;
          } else if (playoffSize === 4) {
            const arr = [[1, 4], [2, 3]];
            pBIdx = (arr[i] && arr[i][1] !== undefined) ? arr[i][1] : playoffSize - i;
          }
          const pB = qualifiers[pBIdx - 1];
          if (pB) {
            match.playerBId = pB.id;
            match.playerBName = pB.name;
          }
        } else {
          // Cross-group or standard multi-group fallback
          if (groups.length === 2) {
            if (playoffSize === 4) {
              const pair = i === 0 ? standingsByGroup[1]?.[1] : standingsByGroup[0]?.[1];
              if (pair) {
                match.playerBId = pair.id;
                match.playerBName = pair.name;
              }
            } else if (playoffSize === 8) {
              const pairings = [
                standingsByGroup[1]?.[3], // B4
                standingsByGroup[0]?.[3], // A4
                standingsByGroup[1]?.[2], // B3
                standingsByGroup[0]?.[2], // A3
              ];
              const pB = pairings[i];
              if (pB) {
                match.playerBId = pB.id;
                match.playerBName = pB.name;
              }
            }
          } else if (groups.length === 4 && playoffSize === 8) {
            const pairings = [
              standingsByGroup[1]?.[1], // B2
              standingsByGroup[0]?.[1], // A2
              standingsByGroup[3]?.[1], // D2
              standingsByGroup[2]?.[1], // C2
            ];
            const pB = pairings[i];
            if (pB) {
              match.playerBId = pB.id;
              match.playerBName = pB.name;
            }
          } else {
            const gBIdx = (i + 1) % groups.length;
            const pB = standingsByGroup[gBIdx]?.[1];
            if (pB) {
              match.playerBId = pB.id;
              match.playerBName = pB.name;
            }
          }
        }
      }

      // 3. Mark live/ready status if both players are determined
      if (
        match.playerAId &&
        match.playerAName &&
        match.playerAName !== "TBD" &&
        match.playerAName !== "BYE" &&
        match.playerBId &&
        match.playerBName &&
        match.playerBName !== "TBD" &&
        match.playerBName !== "BYE"
      ) {
        if ((match as any).scheduledTime || match.time || match.date) {
          match.status = MatchStatus.SCHEDULED;
        } else {
          match.status = MatchStatus.LIVE;
        }
      }
    });

    // Direct cross-group seeding enforcement for 2 groups:
    // Semifinal 1: Group A Rank 1 vs Group B Rank 2
    // Semifinal 2: Group B Rank 1 vs Group A Rank 2
    if (groups.length === 2 && playMatches.length >= 2 && seedingMode === "cross_group") {
      const gA = standingsByGroup[0] || [];
      const gB = standingsByGroup[1] || [];
      if (gA.length >= 2 && gB.length >= 2) {
        const m1 = playMatches[0];
        const m1HasResult = m1.status === MatchStatus.COMPLETED &&
          (m1.winnerId || (m1.scoreA ?? 0) > 0 || (m1.scoreB ?? 0) > 0);
        if (!m1HasResult) {
          m1.playerAId = gA[0].id;
          m1.playerAName = gA[0].name;
          m1.playerBId = gB[1].id;
          m1.playerBName = gB[1].name;
          m1.placeholderA = `${groups[0].name} #1`;
          m1.placeholderB = `${groups[1].name} #2`;
          m1.status = MatchStatus.LIVE;
        }

        const m2 = playMatches[1];
        const m2HasResult = m2.status === MatchStatus.COMPLETED &&
          (m2.winnerId || (m2.scoreA ?? 0) > 0 || (m2.scoreB ?? 0) > 0);
        if (!m2HasResult) {
          m2.playerAId = gB[0].id;
          m2.playerAName = gB[0].name;
          m2.playerBId = gA[1].id;
          m2.playerBName = gA[1].name;
          m2.placeholderA = `${groups[1].name} #1`;
          m2.placeholderB = `${groups[0].name} #2`;
          m2.status = MatchStatus.LIVE;
        }
      }
    }
  }

  // Propagate advancements so that any subsequent playoff rounds/byes are updated correctly
  propagateAdvancements(playoffRounds);

  return true;
}

/**
 * Propagates results in a double elimination tournament using topological fixed-point iteration.
 */
export function propagateDoubleElimination(allMatches: Match[], grandFinalFormat?: GrandFinalFormat) {
  // 1. Identify all slots that have feeding sources
  const fedSlots = new Set<string>(); // key: "matchId-slot"
  for (const match of allMatches) {
    if (match.nextMatchId && match.nextMatchSlot) {
      fedSlots.add(`${match.nextMatchId}-${match.nextMatchSlot}`);
    }
    if (match.losersNextMatchId && match.losersNextMatchSlot) {
      fedSlots.add(`${match.losersNextMatchId}-${match.losersNextMatchSlot}`);
    }
  }

  // 2. Clear all uncompleted fed slots to undefined / TBD so we can reconstruct them cleanly
  for (const match of allMatches) {
    if (match.status !== MatchStatus.COMPLETED) {
      if (fedSlots.has(`${match.id}-A`)) {
        match.playerAId = undefined;
        match.playerAName = "TBD";
      }
      if (fedSlots.has(`${match.id}-B`)) {
        match.playerBId = undefined;
        match.playerBName = "TBD";
      }
    }
  }

  // 3. Perform topological propagation with a fixed-point loop
  let changed = true;
  let iterations = 0;
  const maxIterations = 50;

  while (changed && iterations < maxIterations) {
    changed = false;
    iterations++;

    for (const match of allMatches) {
      // Auto-complete check for matches with BYEs (including in Losers Bracket)
      if (match.status !== MatchStatus.COMPLETED) {
        let shouldComplete = false;
        let winId: string | undefined = undefined;
        let winSlot: 'A' | 'B' | undefined = undefined;
        let scoreAVal: number | undefined = undefined;
        let scoreBVal: number | undefined = undefined;
        let completionNotes = "";

        const isRealA = isRealCompetitor(match.playerAId, match.playerAName);
        const isRealB = isRealCompetitor(match.playerBId, match.playerBName);
        const isByeA = !match.playerAId && match.playerAName === "BYE";
        const isByeB = !match.playerBId && match.playerBName === "BYE";

        if (isRealA && isByeB) {
          shouldComplete = true;
          winId = match.playerAId;
          winSlot = 'A';
          scoreAVal = 1;
          scoreBVal = 0;
          completionNotes = "Advanced by BYE";
        } else if (isRealB && isByeA) {
          shouldComplete = true;
          winId = match.playerBId;
          winSlot = 'B';
          scoreAVal = 0;
          scoreBVal = 1;
          completionNotes = "Advanced by BYE";
        } else if (isByeA && isByeB) {
          shouldComplete = true;
          winId = undefined;
          winSlot = undefined;
          scoreAVal = 0;
          scoreBVal = 0;
          completionNotes = "Double BYE";
        }

        if (shouldComplete) {
          match.status = MatchStatus.COMPLETED;
          match.winnerId = winId;
          match.winnerAOrB = winSlot;
          match.scoreA = scoreAVal;
          match.scoreB = scoreBVal;
          match.notes = completionNotes;
          changed = true;
        }
      }

      // Propagate completed match results
      if (match.status === MatchStatus.COMPLETED) {
        const winnerId = match.winnerId;
        const winnerName = match.winnerAOrB === 'A' ? match.playerAName : (match.winnerAOrB === 'B' ? match.playerBName : "BYE");
        const loserId = match.winnerAOrB === 'A' ? match.playerBId : (match.winnerAOrB === 'B' ? match.playerAId : undefined);
        const loserName = match.winnerAOrB === 'A' ? match.playerBName : (match.winnerAOrB === 'B' ? match.playerAName : "BYE");

        // Propagate winner
        if (match.nextMatchId && match.nextMatchSlot) {
          const nextMatch = allMatches.find(m => m.id === match.nextMatchId);
          if (nextMatch) {
            if (match.nextMatchSlot === 'A') {
              if (nextMatch.playerAId !== winnerId || nextMatch.playerAName !== winnerName) {
                nextMatch.playerAId = winnerId || undefined;
                nextMatch.playerAName = winnerName || "TBD";
                changed = true;
              }
            } else {
              if (nextMatch.playerBId !== winnerId || nextMatch.playerBName !== winnerName) {
                nextMatch.playerBId = winnerId || undefined;
                nextMatch.playerBName = winnerName || "TBD";
                changed = true;
              }
            }
          }
        }

        // Propagate loser
        if (match.losersNextMatchId && match.losersNextMatchSlot) {
          const losersNextMatch = allMatches.find(m => m.id === match.losersNextMatchId);
          if (losersNextMatch) {
            if (match.losersNextMatchSlot === 'A') {
              if (losersNextMatch.playerAId !== loserId || losersNextMatch.playerAName !== loserName) {
                losersNextMatch.playerAId = loserId || undefined;
                losersNextMatch.playerAName = loserName || "TBD";
                changed = true;
              }
            } else {
              if (losersNextMatch.playerBId !== loserId || losersNextMatch.playerBName !== loserName) {
                losersNextMatch.playerBId = loserId || undefined;
                losersNextMatch.playerBName = loserName || "TBD";
                changed = true;
              }
            }
          }
        }
      }
    }
  }

  // 4. Update the status of all matches based on player presence and Grand Final logic
  const isGfReset = (m: Match) => m.id === "GF-M2" || (m.bracketType === "grand_final" && (m.matchNumber === 2 || m.isGrandFinalReset));
  const isGf1 = (m: Match) => m.id === "GF-M1" || (m.bracketType === "grand_final" && (m.matchNumber === 1 || !m.isGrandFinalReset));

  for (const match of allMatches) {
    if (isGfReset(match)) {
      // Double Elimination allows exactly ONE Grand Finals match.
      // Reset match is never triggered, scheduled, or required.
      // Historical completed matches are preserved intact.
      if (match.status !== MatchStatus.COMPLETED) {
        match.playerAId = undefined;
        match.playerAName = "TBD";
        match.playerBId = undefined;
        match.playerBName = "TBD";
        match.status = MatchStatus.LOCKED;
        match.scoreA = undefined;
        match.scoreB = undefined;
        match.winnerId = undefined;
        match.winnerAOrB = undefined;
      }
    } else {
      if (match.status !== MatchStatus.COMPLETED && match.status !== MatchStatus.LIVE) {
        // Find all matches that feed into this match
        const feeders = allMatches.filter(m => m.nextMatchId === match.id || m.losersNextMatchId === match.id);
        const feedersComplete = feeders.every(f => f.status === MatchStatus.COMPLETED);
        const hasPlayers = isRealCompetitor(match.playerAId, match.playerAName) && isRealCompetitor(match.playerBId, match.playerBName);

        if (feedersComplete && hasPlayers) {
          if (match.id.startsWith("playoff-")) {
            if ((match as any).scheduledTime || match.time || match.date) {
              match.status = MatchStatus.SCHEDULED;
            } else {
              match.status = MatchStatus.READY;
            }
          } else {
            if (match.time || match.resource) {
              match.status = MatchStatus.SCHEDULED;
            } else {
              match.status = MatchStatus.LIVE;
            }
          }
        } else {
          match.status = MatchStatus.LOCKED;
        }
      }
    }
  }
}

function shuffleArrayHelper<T>(arr: T[]): T[] {
  const list = [...arr];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/**
 * Quick-Fills a participant list for a tournament up to maxParticipants.
 * Preserves all approved competitors, and only generates mock players/teams for the remainder.
 * Appends bots after approved competitors and respects the selected seeding method.
 */
export function quickFillParticipants(
  participants: Participant[],
  maxParticipants: number,
  seedingMode: 'random' | 'manual' | 'registration',
  isTeam: boolean
): Participant[] {
  const approved = participants.filter(p => p.registrationApproved);
  const count = maxParticipants || 8;

  // 1. Sort approved participants according to the seeding method
  let processedApproved = [...approved];
  if (seedingMode === 'random') {
    processedApproved = shuffleArrayHelper(approved);
  } else if (seedingMode === 'registration') {
    processedApproved.sort((a, b) => {
      const idxA = a.registrationIndex !== undefined ? a.registrationIndex : 99999;
      const idxB = b.registrationIndex !== undefined ? b.registrationIndex : 99999;
      return idxA - idxB;
    });
  } else if (seedingMode === 'manual') {
    processedApproved.sort((a, b) => (a.seed || 0) - (b.seed || 0));
  }

  // Slice approved participants to at most count
  const slicedApproved = processedApproved.slice(0, count);

  // 2. Generate required mock competitors (bots)
  const botsNeeded = Math.max(0, count - slicedApproved.length);
  const generatedBots: Participant[] = Array.from({ length: botsNeeded }, (_, i) => {
    const num = slicedApproved.length + i + 1;
    const pName = isTeam ? `Team ${num}` : `Player ${num}`;
    const email = isTeam ? `team${num}@example.com` : `player${num}@example.com`;
    const placeholderPlayers: UserProfile[] = isTeam ? [
      {
        id: `u-placeholder-cap-${num}`,
        name: `Captain ${num}`,
        email: `captain${num}@example.com`,
        role: "PLAYER" as any,
        wins: 0,
        losses: 0,
        tournamentsPlayedCount: 0
      },
      {
        id: `u-placeholder-p1-${num}`,
        name: `Player ${num}A`,
        email: `player${num}a@example.com`,
        role: "PLAYER" as any,
        wins: 0,
        losses: 0,
        tournamentsPlayedCount: 0
      },
      {
        id: `u-placeholder-p2-${num}`,
        name: `Player ${num}B`,
        email: `player${num}b@example.com`,
        role: "PLAYER" as any,
        wins: 0,
        losses: 0,
        tournamentsPlayedCount: 0
      }
    ] : [];

    return {
      id: `p-quick-${Date.now()}-${i}`,
      name: pName,
      email,
      registrationApproved: true,
      seed: num,
      checkedIn: true,
      registrationIndex: slicedApproved.length + i,
      players: placeholderPlayers,
      captainId: isTeam ? `u-placeholder-cap-${num}` : undefined,
      isMock: true
    };
  });

  // 3. Combine approved list and generated bots
  const combined = [...slicedApproved, ...generatedBots];

  // 4. Map seeds sequentially if they are missing, but never overwrite defined seeds
  const processed = combined.map((p, idx) => ({
    ...p,
    seed: p.seed !== undefined ? p.seed : idx + 1,
    isMock: p.isMock !== undefined ? p.isMock : (p.id.startsWith("p-quick-") ? true : false)
  }));

  return processed;
}

