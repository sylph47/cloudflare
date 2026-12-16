import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BracketView } from '../src/components/BracketView';
import { TournamentDetails } from '../src/components/TournamentDetails';
import {
  Tournament,
  TournamentFormat,
  TournamentStatus,
  MatchStatus,
  UserRole,
  UserProfile,
} from '../src/types';

// Minimal DOM globals for SSR renderToStaticMarkup in Node
if (typeof (globalThis as any).localStorage === 'undefined') {
  const store = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, String(v)),
    removeItem: (k: string) => store.delete(k),
    clear: () => store.clear(),
  };
}
if (typeof (globalThis as any).window === 'undefined') {
  (globalThis as any).window = {
    location: { origin: 'https://brac-trac.vercel.app', pathname: '/', search: '', hash: '' },
    addEventListener: () => {},
    removeEventListener: () => {},
  };
}
if (typeof (globalThis as any).document === 'undefined') {
  (globalThis as any).document = {
    addEventListener: () => {},
    removeEventListener: () => {},
  };
}

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ FAILED: ${message}`);
    process.exit(1);
  }
  console.log(`✅ PASSED: ${message}`);
}

const organizerUser: UserProfile = {
  id: 'org-1',
  name: 'Tournament Host',
  email: 'host@bractrac.test',
  role: UserRole.ORGANIZER,
  username: 'host',
};

function makeTournament(
  status: TournamentStatus,
  options?: {
    format?: TournamentFormat;
    anyMatchReported?: boolean;
    championId?: string;
    runnerUpId?: string;
  }
): Tournament {
  const anyMatchReported = options?.anyMatchReported ?? (status !== TournamentStatus.SETUP);
  const format = options?.format ?? TournamentFormat.SINGLE_ELIMINATION;
  const participants = [
    { id: 'p1', name: 'Alpha', seed: 1, registrationApproved: true, checkedIn: true, status: 'APPROVED' as const },
    { id: 'p2', name: 'Bravo', seed: 2, registrationApproved: true, checkedIn: true, status: 'APPROVED' as const },
    { id: 'p3', name: 'Charlie', seed: 3, registrationApproved: true, checkedIn: true, status: 'APPROVED' as const },
    { id: 'p4', name: 'Delta', seed: 4, registrationApproved: true, checkedIn: true, status: 'APPROVED' as const },
  ];

  const sf1Status = anyMatchReported ? MatchStatus.COMPLETED : MatchStatus.SCHEDULED;
  const finalStatus = status === TournamentStatus.COMPLETED ? MatchStatus.COMPLETED : MatchStatus.SCHEDULED;

  return {
    id: `t-${status.toLowerCase()}`,
    name: `BracTrac ${status} Cup`,
    game: 'Valorant',
    format,
    type: 'Solo',
    tournamentType: 'SOLO',
    status,
    lifecycleState:
      status === TournamentStatus.COMPLETED
        ? 'COMPLETED'
        : status === TournamentStatus.LIVE
        ? 'LIVE'
        : 'BRACKET_GENERATED',
    organizerId: organizerUser.id,
    organizerName: organizerUser.name,
    isRegistrationOpen: status === TournamentStatus.SETUP,
    maxParticipants: 8,
    participants,
    championId: options?.championId ?? (status === TournamentStatus.COMPLETED ? 'p1' : undefined),
    runnerUpId: options?.runnerUpId ?? (status === TournamentStatus.COMPLETED ? 'p3' : undefined),
    rounds: [
      {
        roundNumber: 1,
        name: 'Semifinals',
        matches: [
          {
            id: 'm-sf-1',
            roundNumber: 1,
            matchIndex: 0,
            playerAId: 'p1',
            playerAName: 'Alpha',
            playerBId: 'p2',
            playerBName: 'Bravo',
            scoreA: anyMatchReported ? 2 : 0,
            scoreB: anyMatchReported ? 0 : 0,
            winnerAOrB: anyMatchReported ? 'A' : undefined,
            winnerId: anyMatchReported ? 'p1' : undefined,
            status: sf1Status,
          },
          {
            id: 'm-sf-2',
            roundNumber: 1,
            matchIndex: 1,
            playerAId: 'p3',
            playerAName: 'Charlie',
            playerBId: 'p4',
            playerBName: 'Delta',
            scoreA: status === TournamentStatus.COMPLETED ? 2 : 0,
            scoreB: status === TournamentStatus.COMPLETED ? 1 : 0,
            winnerAOrB: status === TournamentStatus.COMPLETED ? 'A' : undefined,
            winnerId: status === TournamentStatus.COMPLETED ? 'p3' : undefined,
            status: status === TournamentStatus.COMPLETED ? MatchStatus.COMPLETED : MatchStatus.SCHEDULED,
          },
        ],
      },
      {
        roundNumber: 2,
        name: 'Grand Final',
        matches: [
          {
            id: 'm-final',
            roundNumber: 2,
            matchIndex: 0,
            playerAId: anyMatchReported ? 'p1' : undefined,
            playerAName: anyMatchReported ? 'Alpha' : 'TBD',
            playerBId: status === TournamentStatus.COMPLETED ? 'p3' : undefined,
            playerBName: status === TournamentStatus.COMPLETED ? 'Charlie' : 'TBD',
            scoreA: status === TournamentStatus.COMPLETED ? 2 : 0,
            scoreB: status === TournamentStatus.COMPLETED ? 1 : 0,
            winnerAOrB: status === TournamentStatus.COMPLETED ? 'A' : undefined,
            winnerId: status === TournamentStatus.COMPLETED ? 'p1' : undefined,
            status: finalStatus,
          },
        ],
      },
    ],
    announcements: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  } as Tournament;
}

function renderDetails(tournament: Tournament) {
  return renderToStaticMarkup(
    <TournamentDetails
      tournament={tournament}
      currentUser={organizerUser}
      isOrganizer={true}
      onBack={() => {}}
      onUpdateTournament={() => {}}
      onDeleteTournament={() => {}}
      onMatchClick={() => {}}
      onGenerateNextSwiss={() => {}}
      onPropagateGroupPlayoffs={() => {}}
      onSystemLog={() => {}}
      teams={[]}
      users={[organizerUser]}
    />
  );
}

function renderBracket(tournament: Tournament) {
  return renderToStaticMarkup(
    <BracketView
      tournament={tournament}
      onMatchClick={() => {}}
      isOrganizer={true}
      onGenerateNextSwiss={() => {}}
      onPropagateGroupPlayoffs={() => {}}
      onGenerateBracket={() => {}}
      onResetBracket={() => {}}
      currentUser={organizerUser}
    />
  );
}

console.log('--- 1. COMPLETED TOURNAMENT TESTS ---');
{
  const completedTournament = makeTournament(TournamentStatus.COMPLETED);
  const detailsHtml = renderDetails(completedTournament);
  const bracketHtml = renderBracket(completedTournament);

  assert(detailsHtml.includes('id="completed-tournament-alert"'), 'TournamentDetails renders completed-tournament-alert');
  assert(detailsHtml.includes('TOURNAMENT COMPLETED'), 'TournamentDetails displays TOURNAMENT COMPLETED banner');
  assert(detailsHtml.includes('>Completed<'), 'TournamentDetails keeps Completed status badge visible');
  assert(
    !detailsHtml.includes('The bracket has been locked because the tournament is now live.'),
    'TournamentDetails does NOT display "The bracket has been locked because the tournament is now live."'
  );
  assert(
    !detailsHtml.includes('id="locked-bracket-alert"'),
    'TournamentDetails does NOT render generic locked-bracket-alert when COMPLETED'
  );
  assert(
    !detailsHtml.includes('id="top-bar-start-btn"'),
    'TournamentDetails keeps Generate/Regenerate Bracket editing button disabled/hidden when COMPLETED'
  );

  assert(bracketHtml.includes('id="bracket-completed-alert"'), 'BracketView renders bracket-completed-alert');
  assert(bracketHtml.includes('TOURNAMENT COMPLETED'), 'BracketView displays TOURNAMENT COMPLETED banner');
  assert(
    !bracketHtml.includes('Bracket Locked') && !bracketHtml.includes('BRACKET LOCKED'),
    'BracketView does NOT display BRACKET LOCKED banner when COMPLETED'
  );
  assert(
    !bracketHtml.includes('Bracket structure is locked because match results have been recorded.'),
    'BracketView does NOT display "Bracket structure is locked because match results have been recorded." when COMPLETED'
  );
  assert(
    !bracketHtml.includes('id="bracket-locked-alert"'),
    'BracketView does NOT render #bracket-locked-alert when COMPLETED'
  );
  assert(bracketHtml.includes('Alpha') && bracketHtml.includes('Charlie'), 'BracketView still renders final bracket participants & results');
  assert(bracketHtml.includes('id="bracket-champion-card"') && bracketHtml.includes('Champion: Alpha'), 'BracketView displays Champion');

  // Verify Swiss / non-bracket COMPLETED format also shows TOURNAMENT COMPLETED without locked messages
  const completedSwiss = makeTournament(TournamentStatus.COMPLETED, { format: TournamentFormat.SWISS });
  const swissHtml = renderBracket(completedSwiss);
  assert(swissHtml.includes('TOURNAMENT COMPLETED'), 'Swiss COMPLETED view shows TOURNAMENT COMPLETED banner');
  assert(!swissHtml.includes('Bracket Locked'), 'Swiss COMPLETED view has no Bracket Locked banner');

  // Verify Multi-Stage COMPLETED tournament where activeStage might be missing/non-completed status still uses authoritative tournament.status
  const completedMultiStage: Tournament = {
    ...makeTournament(TournamentStatus.COMPLETED, { format: TournamentFormat.MULTI_STAGE }),
    currentStageId: 'stage-1',
    stages: [
      {
        id: 'stage-1',
        name: 'Stage 1',
        order: 1,
        format: TournamentFormat.SINGLE_ELIMINATION,
        status: TournamentStatus.LIVE, // stale stage status edge case
        rounds: makeTournament(TournamentStatus.COMPLETED).rounds,
      } as any,
    ],
  };
  const multiStageHtml = renderBracket(completedMultiStage);
  assert(
    multiStageHtml.includes('TOURNAMENT COMPLETED') && !multiStageHtml.includes('Bracket Locked'),
    'Multi-Stage COMPLETED tournament uses authoritative tournament.status === COMPLETED'
  );
}

console.log('--- 2. LIVE TOURNAMENT TESTS ---');
{
  const liveTournament = makeTournament(TournamentStatus.LIVE, { anyMatchReported: true });
  const detailsHtml = renderDetails(liveTournament);
  const bracketHtml = renderBracket(liveTournament);

  assert(
    detailsHtml.includes('id="locked-bracket-alert"') &&
      detailsHtml.includes('The bracket has been locked because the tournament is now live.'),
    'LIVE tournament preserves "The bracket has been locked because the tournament is now live."'
  );
  assert(
    !detailsHtml.includes('id="completed-tournament-alert"') && !detailsHtml.includes('TOURNAMENT COMPLETED'),
    'LIVE tournament does NOT show TOURNAMENT COMPLETED banner'
  );
  assert(detailsHtml.includes('>Live<'), 'LIVE tournament shows Live badge');

  assert(
    bracketHtml.includes('id="bracket-locked-alert"') &&
      bracketHtml.includes('Bracket Locked') &&
      bracketHtml.includes('Bracket structure is locked because match results have been recorded.'),
    'LIVE tournament with match results preserves Bracket Locked banner in BracketView'
  );
  assert(
    !bracketHtml.includes('TOURNAMENT COMPLETED'),
    'LIVE tournament BracketView does NOT show TOURNAMENT COMPLETED'
  );
}

console.log('--- 3. SETUP TOURNAMENT TESTS ---');
{
  const setupUnlocked = makeTournament(TournamentStatus.SETUP, { anyMatchReported: false });
  const detailsUnlocked = renderDetails(setupUnlocked);
  const bracketUnlocked = renderBracket(setupUnlocked);

  assert(detailsUnlocked.includes('>Setup<'), 'SETUP tournament displays Setup badge');
  assert(
    !detailsUnlocked.includes('id="locked-bracket-alert"') && !detailsUnlocked.includes('id="completed-tournament-alert"'),
    'Unlocked SETUP tournament shows neither live-locked nor completed banner'
  );
  assert(
    detailsUnlocked.includes('id="top-bar-start-btn"'),
    'Unlocked SETUP tournament preserves Generate/Regenerate Bracket controls for organizer'
  );
  assert(
    !bracketUnlocked.includes('id="bracket-locked-alert"') && !bracketUnlocked.includes('id="bracket-completed-alert"'),
    'Unlocked SETUP BracketView shows neither locked nor completed banner'
  );

  // SETUP with reported match preserves existing lock behavior
  const setupReported = makeTournament(TournamentStatus.SETUP, { anyMatchReported: true });
  const detailsReported = renderDetails(setupReported);
  const bracketReported = renderBracket(setupReported);
  assert(
    detailsReported.includes('id="locked-bracket-alert"') && !detailsReported.includes('TOURNAMENT COMPLETED'),
    'SETUP tournament with recorded match preserves existing lock alert behavior'
  );
  assert(
    bracketReported.includes('id="bracket-locked-alert"') && !bracketReported.includes('TOURNAMENT COMPLETED'),
    'SETUP BracketView with recorded match preserves existing Bracket Locked alert'
  );
}

console.log('\n🎉 ALL COMPLETED/LIVE/SETUP TOURNAMENT STATUS UI CHECKS PASSED.');
