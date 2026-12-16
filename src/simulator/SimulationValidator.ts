/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Tournament, Participant, Match, Round, Group, TournamentFormat } from "../types";

export interface ValidationReport {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  metadata?: Record<string, any>;
}

/**
 * Validator class offering in-memory architectural checks for simulated tournament structures.
 * These methods act as placeholder structural guards to evaluate completed or partial brackets.
 */
export class SimulationValidator {
  
  /**
   * Verifies that a champion has been correctly declared and matches tournament rules.
   */
  public validateChampion(tournament: Tournament): ValidationReport {
    // TODO: Implement thorough champion path verification
    return {
      isValid: true,
      errors: [],
      warnings: []
    };
  }

  /**
   * Evaluates if the bracket matches expected sizing, round counts, and advancement routes.
   */
  public validateBracket(tournament: Tournament): ValidationReport {
    // TODO: Implement detailed structural power-of-two and flow routing validations
    return {
      isValid: true,
      errors: [],
      warnings: []
    };
  }

  /**
   * Validates group-stage points, standings calculations, and score totals.
   */
  public validateStandings(groups: Group[]): ValidationReport {
    // TODO: Verify team wins, losses, tie-breakers, and qualification criteria
    return {
      isValid: true,
      errors: [],
      warnings: []
    };
  }

  /**
   * Validates participant seed ranges, active counts, and metadata fields.
   */
  public validateParticipants(participants: Participant[]): ValidationReport {
    const errors: string[] = [];
    const warnings: string[] = [];
    const seenIds = new Set<string>();
    const seenNames = new Set<string>();

    for (let i = 0; i < participants.length; i++) {
      const p = participants[i];
      if (!p.id) {
        errors.push(`Participant at index ${i} is missing an ID.`);
      } else if (seenIds.has(p.id)) {
        errors.push(`Duplicate participant ID detected: ${p.id}`);
      } else {
        seenIds.add(p.id);
      }

      if (seenNames.has(p.name)) {
        warnings.push(`Duplicate participant name warning: ${p.name}`);
      } else {
        seenNames.add(p.name);
      }

      if (p.seed !== undefined && (p.seed < 1 || p.seed > participants.length)) {
        errors.push(`Participant "${p.name}" has invalid seed value ${p.seed}.`);
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings
    };
  }

  /**
   * Audits match scores, statuses, negative values, and completion conditions.
   */
  public validateMatches(rounds: Round[]): ValidationReport {
    // TODO: Double-check that matches have winner IDs if completed and are active when live
    return {
      isValid: true,
      errors: [],
      warnings: []
    };
  }

  /**
   * Combines all validation sequences to perform a holistic structural integrity check.
   */
  public validateIntegrity(tournament: Tournament): ValidationReport {
    const errors: string[] = [];
    const warnings: string[] = [];

    // 1. Verify unique IDs, duplicate participants, and team size bounds
    const participantIds = new Set<string>();
    const playerIds = new Set<string>();
    const teamNames = new Set<string>();

    const participants = tournament.participants || [];
    for (const p of participants) {
      if (!p.id) {
        errors.push("Participant has no ID.");
      } else if (participantIds.has(p.id)) {
        errors.push(`Duplicate participant ID detected: ${p.id}`);
      } else {
        participantIds.add(p.id);
      }

      if (teamNames.has(p.name)) {
        warnings.push(`Duplicate participant name detected: ${p.name}`);
      } else {
        teamNames.add(p.name);
      }

      // Check team sizes if tournament type is Team
      if (tournament.type === 'Team') {
        const minTeamSize = tournament.minTeamSize || 2;
        const rosterSize = p.players?.length || 0;
        if (rosterSize < minTeamSize) {
          errors.push(`Team "${p.name}" has ${rosterSize} players, which is less than the minimum required size of ${minTeamSize}.`);
        }
        if (!p.captainId) {
          errors.push(`Team "${p.name}" is missing a designated captain.`);
        }
      }

      // Check players' UserProfile IDs
      if (p.players) {
        for (const user of p.players) {
          if (!user.id) {
            errors.push(`User inside participant ${p.name} has no ID.`);
          } else if (playerIds.has(user.id)) {
            errors.push(`Duplicate player ID detected: ${user.id} (${user.name})`);
          } else {
            playerIds.add(user.id);
          }
        }
      }
    }

    // 2. Valid tournament settings
    if (!tournament.id) {
      errors.push("Tournament is missing an ID.");
    }
    if (!tournament.name) {
      errors.push("Tournament is missing a name.");
    }
    if (!tournament.game) {
      errors.push("Tournament is missing a game.");
    }
    if (tournament.maxParticipants < 2 || tournament.maxParticipants > 128) {
      warnings.push(`Tournament max participants (${tournament.maxParticipants}) is outside the standard simulator range of 2 to 128.`);
    }

    const report = this.validateParticipants(participants);
    errors.push(...report.errors);
    warnings.push(...report.warnings);

    return {
      isValid: errors.length === 0,
      errors,
      warnings
    };
  }

  /**
   * Verifies the absolute isolation and deep cloning of a cloned tournament vs original.
   */
  public validateCloneIntegrity(original: Tournament, clone: Tournament): ValidationReport {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!original || !clone) {
      errors.push("Original or clone tournament is missing.");
      return { isValid: false, errors, warnings };
    }

    if (original === clone) {
      errors.push("Original and clone reference are identical.");
    }

    // Check participants
    if (original.participants && clone.participants) {
      if (original.participants === clone.participants) {
        errors.push("Participants array reference is identical.");
      }
      const minLength = Math.min(original.participants.length, clone.participants.length);
      for (let i = 0; i < minLength; i++) {
        if (original.participants[i] === clone.participants[i]) {
          errors.push(`Participant at index ${i} has identical object reference.`);
        }
      }
    }

    // Check rounds & matches
    if (original.rounds && clone.rounds) {
      if (original.rounds === clone.rounds) {
        errors.push("Rounds array reference is identical.");
      }
      const minRounds = Math.min(original.rounds.length, clone.rounds.length);
      for (let i = 0; i < minRounds; i++) {
        const origRound = original.rounds[i];
        const cloneRound = clone.rounds[i];
        if (origRound === cloneRound) {
          errors.push(`Round at index ${i} has identical object reference.`);
        }
        if (origRound.matches && cloneRound.matches) {
          if (origRound.matches === cloneRound.matches) {
            errors.push(`Matches array inside round ${i} has identical reference.`);
          }
          const minMatches = Math.min(origRound.matches.length, cloneRound.matches.length);
          for (let j = 0; j < minMatches; j++) {
            if (origRound.matches[j] === cloneRound.matches[j]) {
              errors.push(`Match index ${j} inside round ${i} has identical reference.`);
            }
          }
        }
      }
    }

    // Check groups/standings
    if (original.groups && clone.groups) {
      if (original.groups === clone.groups) {
        errors.push("Groups array reference is identical.");
      }
      const minGroups = Math.min(original.groups.length, clone.groups.length);
      for (let i = 0; i < minGroups; i++) {
        if (original.groups[i] === clone.groups[i]) {
          errors.push(`Group index ${i} has identical reference.`);
        }
      }
    }

    // Check stages
    if (original.stages && clone.stages) {
      if (original.stages === clone.stages) {
        errors.push("Stages array reference is identical.");
      }
      const minStages = Math.min(original.stages.length, clone.stages.length);
      for (let i = 0; i < minStages; i++) {
        if (original.stages[i] === clone.stages[i]) {
          errors.push(`Stage index ${i} has identical reference.`);
        }
      }
    }

    // Check mutation isolation (modifying clone does not modify original)
    const testField = "__isolationTestVal";
    const originalPreValue = (original as any)[testField];
    (clone as any)[testField] = "mutated_value";
    if ((original as any)[testField] !== originalPreValue) {
      errors.push("Modifying clone modified the original tournament (shared reference).");
    }
    delete (clone as any)[testField];

    return {
      isValid: errors.length === 0,
      errors,
      warnings
    };
  }

  /**
   * Structural validation suite for generated tournament brackets.
   * Performs deep topological and participant sanity checks.
   */
  public validateBracketStructure(tournament: Tournament): ValidationReport {
    const errors: string[] = [];
    const warnings: string[] = [];

    const format = tournament.format;
    const isSingleElim = format === TournamentFormat.SINGLE_ELIMINATION;
    const isDoubleElim = format === TournamentFormat.DOUBLE_ELIMINATION;
    const isSwiss = format === TournamentFormat.SWISS;

    const rounds = tournament.rounds || [];

    // Collect all matches from anywhere in the tournament hierarchy
    const allMatches: Match[] = [];
    if (format === TournamentFormat.MULTI_STAGE) {
      const stages = tournament.stages || [];
      stages.forEach(s => {
        const sRounds = s.rounds || [];
        sRounds.forEach(r => allMatches.push(...(r.matches || [])));
        const sGroups = s.groups || [];
        sGroups.forEach(g => {
          const gRounds = g.rounds || [];
          gRounds.forEach(r => allMatches.push(...(r.matches || [])));
        });
      });
    } else {
      rounds.forEach(r => allMatches.push(...(r.matches || [])));

      const groups = tournament.groups || [];
      groups.forEach(g => {
        const gRounds = g.rounds || [];
        gRounds.forEach(r => allMatches.push(...(r.matches || [])));
      });
    }

    const N = tournament.participants?.length || 0;

    // 1. No duplicate match IDs
    const matchIds = new Set<string>();
    for (const m of allMatches) {
      if (matchIds.has(m.id)) {
        errors.push(`Duplicate match ID detected: ${m.id}`);
      } else {
        matchIds.add(m.id);
      }
    }

    // 2. Exactly one Final (Single & Double Elimination)
    if (allMatches.length > 0) {
      if (isSingleElim) {
        const finals = allMatches.filter(m => !m.nextMatchId);
        if (finals.length !== 1) {
          errors.push(`Single Elimination bracket must have exactly one Final match, but found ${finals.length}.`);
        }
      } else if (isDoubleElim) {
        const finals = allMatches.filter(m => !m.nextMatchId);
        if (finals.length === 0) {
          errors.push(`Double Elimination bracket must have at least one Final match (no nextMatchId).`);
        } else if (finals.length > 2) {
          errors.push(`Double Elimination bracket has too many terminal matches: ${finals.length}. Expected 1 or 2.`);
        }
      }
    }

    // 3. No orphan matches (Single & Double Elimination)
    if ((isSingleElim || isDoubleElim) && allMatches.length > 0) {
      for (const m of allMatches) {
        // Round numbers in brackets: roundNumber > 1 means it's not a round 1 entry match.
        // Wait, for Double Elimination, losers bracket matches might start at Round 1 as well,
        // but Losers Round 1 matches are fed by Winners losers, so they have a routing from winners.
        // We check any match in Winners or Losers with roundNumber > 1.
        if (m.roundNumber > 1 && m.id !== "GF-M2") {
          const hasFeeder = allMatches.some(x => x.nextMatchId === m.id || x.losersNextMatchId === m.id);
          if (!hasFeeder) {
            errors.push(`Orphan match detected: match ${m.id} in round ${m.roundNumber} has no incoming matches feeding into it.`);
          }
        }
      }
    }

    // 4. No duplicate participants in the same round
    const checkRoundDuplicateParticipants = (roundName: string, matches: Match[]) => {
      const seenParticipantsInRound = new Set<string>();
      for (const m of matches) {
        if (m.playerAId && m.playerAId !== "BYE" && m.playerAId !== "TBD" && m.playerAId !== "bye-rr") {
          if (seenParticipantsInRound.has(m.playerAId)) {
            errors.push(`Duplicate participant ID in same round ("${roundName}"): ${m.playerAId}`);
          } else {
            seenParticipantsInRound.add(m.playerAId);
          }
        }
        if (m.playerBId && m.playerBId !== "BYE" && m.playerBId !== "TBD" && m.playerBId !== "bye-rr") {
          if (seenParticipantsInRound.has(m.playerBId)) {
            errors.push(`Duplicate participant ID in same round ("${roundName}"): ${m.playerBId}`);
          } else {
            seenParticipantsInRound.add(m.playerBId);
          }
        }
      }
    };

    if (tournament.rounds) {
      tournament.rounds.forEach(r => {
        checkRoundDuplicateParticipants(r.name || `Round ${r.roundNumber}`, r.matches || []);
      });
    }
    if (tournament.groups) {
      tournament.groups.forEach(g => {
        if (g.rounds) {
          g.rounds.forEach(r => {
            checkRoundDuplicateParticipants(`${g.name} - ${r.name}`, r.matches || []);
          });
        }
      });
    }
    if (tournament.stages) {
      tournament.stages.forEach(s => {
        if (s.rounds) {
          s.rounds.forEach(r => {
            checkRoundDuplicateParticipants(`${s.name} - ${r.name}`, r.matches || []);
          });
        }
        if (s.groups) {
          s.groups.forEach(g => {
            if (g.rounds) {
              g.rounds.forEach(r => {
                checkRoundDuplicateParticipants(`${s.name} - ${g.name} - ${r.name}`, r.matches || []);
              });
            }
          });
        }
      });
    }

    // 5. Correct round count
    if (N >= 2) {
      if (isSingleElim) {
        const expectedRounds = Math.ceil(Math.log2(N));
        if (rounds.length !== expectedRounds) {
          errors.push(`Single Elimination tournament with ${N} participants must have exactly ${expectedRounds} rounds, but found ${rounds.length}.`);
        }
      } else if (isDoubleElim) {
        if (rounds.length > 0) {
          const minExpectedRounds = Math.ceil(Math.log2(N)) * 2 - 1;
          if (rounds.length < minExpectedRounds) {
            errors.push(`Double Elimination tournament with ${N} participants has too few rounds: ${rounds.length}. Expected at least ${minExpectedRounds}.`);
          }
        }
      } else if (isSwiss) {
        let expectedRounds = Math.ceil(Math.log2(N));
        if (N <= 8) expectedRounds = 3;
        else if (N <= 16) expectedRounds = 4;
        else if (N <= 32) expectedRounds = 5;
        else expectedRounds = 6;

        if (rounds.length < expectedRounds) {
          errors.push(`Swiss tournament with ${N} participants has too few rounds: ${rounds.length}. Expected at least ${expectedRounds}.`);
        }
      }
    }

    // 6. Correct participant count
    if (tournament.participants.length !== tournament.maxParticipants) {
      errors.push(`Tournament participant count (${tournament.participants.length}) does not match maximum participants (${tournament.maxParticipants}).`);
    }

    // 7. Correct BYE count
    if (N >= 2) {
      if (isSingleElim) {
        const nextPowerOfTwo = Math.pow(2, Math.ceil(Math.log2(N)));
        const expectedByes = nextPowerOfTwo - N;
        const round1Matches = rounds.find(r => r.roundNumber === 1)?.matches || [];
        let actualByes = 0;
        for (const m of round1Matches) {
          const isA_Bye = m.playerAName === "BYE" || (!m.playerAId && m.playerAName === "BYE");
          const isB_Bye = m.playerBName === "BYE" || (!m.playerBId && m.playerBName === "BYE");
          if (isA_Bye || isB_Bye) {
            actualByes++;
          }
        }
        if (actualByes !== expectedByes) {
          errors.push(`Expected exactly ${expectedByes} BYE matches in Single Elimination Round 1, but found ${actualByes}.`);
        }
      } else if (isSwiss) {
        const expectedByesPerRound = N % 2 === 1 ? 1 : 0;
        const round1Matches = rounds.find(r => r.roundNumber === 1)?.matches || [];
        let actualByes = 0;
        for (const m of round1Matches) {
          const isA_Bye = m.playerAName === "BYE" || (!m.playerAId && m.playerAName === "BYE");
          const isB_Bye = m.playerBName === "BYE" || (!m.playerBId && m.playerBName === "BYE");
          if (isA_Bye || isB_Bye) {
            actualByes++;
          }
        }
        if (actualByes !== expectedByesPerRound) {
          errors.push(`Expected exactly ${expectedByesPerRound} BYE matches in Swiss Round 1, but found ${actualByes}.`);
        }
      }
    }

    // 8. No unhandled BYE vs BYE
    for (const m of allMatches) {
      const isA_Bye = m.playerAName === "BYE" || (!m.playerAId && m.playerAName === "BYE");
      const isB_Bye = m.playerBName === "BYE" || (!m.playerBId && m.playerBName === "BYE");
      if (isA_Bye && isB_Bye && !m.notes?.toLowerCase().includes("double bye")) {
        errors.push(`Match ${m.id} is invalid: detected a BYE vs BYE match.`);
      }
    }

    // 9. Every non-final match has a valid downstream destination (Single & Double Elimination)
    if ((isSingleElim || isDoubleElim) && allMatches.length > 0) {
      const matchMap = new Map<string, Match>();
      allMatches.forEach(m => matchMap.set(m.id, m));

      const finalMatchIds = new Set(allMatches.filter(m => !m.nextMatchId).map(m => m.id));

      for (const m of allMatches) {
        if (!finalMatchIds.has(m.id)) {
          if (!m.nextMatchId) {
            errors.push(`Non-final match ${m.id} inside round ${m.roundNumber} ("${m.roundName}") is missing a downstream nextMatchId.`);
          } else if (!matchMap.has(m.nextMatchId)) {
            errors.push(`Non-final match ${m.id} has invalid nextMatchId "${m.nextMatchId}" (match not found).`);
          }
        }
        if (m.losersNextMatchId && !matchMap.has(m.losersNextMatchId)) {
          errors.push(`Match ${m.id} has invalid losersNextMatchId "${m.losersNextMatchId}" (match not found).`);
        }
      }
    }

    // 10. Every Final has no downstream destination (Single & Double Elimination)
    if ((isSingleElim || isDoubleElim) && allMatches.length > 0) {
      const finalMatchIds = new Set(allMatches.filter(m => !m.nextMatchId).map(m => m.id));
      for (const finalId of finalMatchIds) {
        const finalMatch = allMatches.find(m => m.id === finalId);
        if (finalMatch) {
          if (finalMatch.nextMatchId) {
            errors.push(`Final match ${finalId} has a non-empty nextMatchId: "${finalMatch.nextMatchId}".`);
          }
          if (finalMatch.losersNextMatchId) {
            errors.push(`Final match ${finalId} has a non-empty losersNextMatchId: "${finalMatch.losersNextMatchId}".`);
          }
        }
      }
    }

    // 11. No circular routing
    if ((isSingleElim || isDoubleElim) && allMatches.length > 0) {
      const visited = new Set<string>();
      const recStack = new Set<string>();

      const hasCycle = (matchId: string): boolean => {
        if (recStack.has(matchId)) {
          return true;
        }
        if (visited.has(matchId)) {
          return false;
        }

        visited.add(matchId);
        recStack.add(matchId);

        const m = allMatches.find(x => x.id === matchId);
        if (m) {
          if (m.nextMatchId && hasCycle(m.nextMatchId)) {
            return true;
          }
          if (m.losersNextMatchId && hasCycle(m.losersNextMatchId)) {
            return true;
          }
        }

        recStack.delete(matchId);
        return false;
      };

      for (const m of allMatches) {
        if (!visited.has(m.id)) {
          if (hasCycle(m.id)) {
            errors.push(`Circular routing detected starting at match: ${m.id}`);
            break;
          }
        }
      }
    }

    // 12. No disconnected routing (Single & Double Elimination)
    if ((isSingleElim || isDoubleElim) && allMatches.length > 0) {
      const finalMatchIds = new Set(allMatches.filter(m => !m.nextMatchId).map(m => m.id));
      const matchMap = new Map<string, Match>();
      allMatches.forEach(m => matchMap.set(m.id, m));

      for (const m of allMatches) {
        let currentId = m.id;
        const pathSeen = new Set<string>([currentId]);
        let isConnected = false;

        while (currentId) {
          if (finalMatchIds.has(currentId)) {
            isConnected = true;
            break;
          }
          const currMatch = matchMap.get(currentId);
          if (!currMatch || !currMatch.nextMatchId) {
            break;
          }
          currentId = currMatch.nextMatchId;
          if (pathSeen.has(currentId)) {
            break;
          }
          pathSeen.add(currentId);
        }

        if (!isConnected) {
          errors.push(`Disconnected routing detected: match ${m.id} does not resolve to any terminal Final match.`);
        }
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings
    };
  }
}

