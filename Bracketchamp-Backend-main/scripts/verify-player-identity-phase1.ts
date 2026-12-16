import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import {
  AccountLinkingService,
  HttpFetchLike,
} from '../src/modules/profiles/account-linking.service';
import { ConnectedAccountsController } from '../src/modules/profiles/connected-accounts.controller';
import { GamesPlayedService } from '../src/modules/profiles/games-played.service';
import { PlayerIdentityService } from '../src/modules/profiles/player-identity.service';
import { ProfilesService } from '../src/modules/profiles/profiles.service';

// Ensure test env has clean deterministic OAuth config
process.env.APP_URL = 'https://api.bractrac.test';
process.env.BACKEND_PUBLIC_URL = 'https://api.bractrac.test';
process.env.FRONTEND_URL = 'https://bractrac.test';
process.env.MOBILE_OAUTH_REDIRECT_SCHEMES = 'bractrac://,bracketchamp://';
process.env.DISCORD_CLIENT_ID = 'discord_client_123';
process.env.DISCORD_CLIENT_SECRET = 'discord_secret_super_private';
process.env.TWITCH_CLIENT_ID = 'twitch_client_123';
process.env.TWITCH_CLIENT_SECRET = 'twitch_secret_super_private';
process.env.GOOGLE_OAUTH_CLIENT_ID = 'google_client_123.apps.googleusercontent.com';
process.env.GOOGLE_OAUTH_CLIENT_SECRET = 'google_secret_super_private';
process.env.STEAM_WEB_API_KEY = 'steam_web_api_secret_key';

interface InMemoryStore {
  users: any[];
  playerProfiles: any[];
  connectedAccounts: any[];
  oauthLinkSessions: any[];
  playerPlayedGames: any[];
  teams: any[];
  teamMembers: any[];
  tournaments: any[];
  registrations: any[];
  bracketMatches: any[];
  swissStandings: any[];
  roundRobinStandings: any[];
  games: any[];
}

function createInMemoryPrisma(store: InMemoryStore): any {
  let idSeq = 100;
  const nextId = (prefix: string) => `${prefix}-${idSeq++}`;

  return {
    user: {
      findUnique: async ({ where, include }: any) => {
        const user = store.users.find((u) => u.id === where.id) || null;
        if (!user) return null;
        const copy = { ...user };
        if (include?.playerProfile) {
          copy.playerProfile =
            store.playerProfiles.find((p) => p.userId === user.id) || null;
        }
        return copy;
      },
    },
    playerProfile: {
      findUnique: async ({ where }: any) => {
        if (where.id) return store.playerProfiles.find((p) => p.id === where.id) || null;
        if (where.userId)
          return store.playerProfiles.find((p) => p.userId === where.userId) || null;
        return null;
      },
      findFirst: async ({ where }: any) => {
        const matchList = (where?.OR as any[]) || [];
        for (const p of store.playerProfiles) {
          const user = store.users.find((u) => u.id === p.userId) || null;
          for (const cond of matchList) {
            if (cond.id && p.id === cond.id) return { ...p, user };
            if (cond.userId && p.userId === cond.userId) return { ...p, user };
            if (
              cond.user?.username?.equals &&
              user?.username?.toLowerCase() === cond.user.username.equals.toLowerCase()
            ) {
              return { ...p, user };
            }
            if (
              cond.user?.bcid?.equals &&
              user?.bcid?.toLowerCase() === cond.user.bcid.equals.toLowerCase()
            ) {
              return { ...p, user };
            }
          }
        }
        return null;
      },
      upsert: async ({ where, create, update }: any) => {
        const existing = store.playerProfiles.find((p) => p.userId === where.userId);
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return { ...existing };
        }
        const now = new Date();
        const created = {
          id: nextId('pp'),
          visibility: 'PUBLIC',
          isVerified: false,
          favoriteGames: [],
          preferredPlatforms: [],
          country: null,
          state: null,
          city: null,
          bio: null,
          createdAt: now,
          updatedAt: now,
          ...create,
        };
        store.playerProfiles.push(created);
        return { ...created };
      },
    },
    oAuthLinkSession: {
      create: async ({ data }: any) => {
        const row = {
          id: nextId('oauth'),
          consumedAt: null,
          createdAt: new Date(),
          ...data,
        };
        store.oauthLinkSessions.push(row);
        return { ...row };
      },
      findFirst: async ({ where }: any) => {
        return (
          store.oauthLinkSessions.find((s) => {
            if (where.launchTicketHash !== undefined && s.launchTicketHash !== where.launchTicketHash)
              return false;
            if (where.stateHash !== undefined && s.stateHash !== where.stateHash)
              return false;
            if (where.provider !== undefined && s.provider !== where.provider)
              return false;
            if (where.consumedAt === null && s.consumedAt !== null) return false;
            if (where.expiresAt?.gt && !(s.expiresAt > where.expiresAt.gt)) return false;
            return true;
          }) || null
        );
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const s of store.oauthLinkSessions) {
          if (where.id !== undefined && s.id !== where.id) continue;
          if (where.launchTicketHash !== undefined && s.launchTicketHash !== where.launchTicketHash)
            continue;
          if (where.stateHash !== undefined && s.stateHash !== where.stateHash) continue;
          if (where.consumedAt === null && s.consumedAt !== null) continue;
          if (where.expiresAt?.gt && !(s.expiresAt > where.expiresAt.gt)) continue;
          Object.assign(s, data);
          count++;
        }
        return { count };
      },
      deleteMany: async ({ where }: any) => {
        const before = store.oauthLinkSessions.length;
        store.oauthLinkSessions = store.oauthLinkSessions.filter((s) => {
          if (where?.expiresAt?.lt && s.expiresAt < where.expiresAt.lt) return false;
          return true;
        });
        return { count: before - store.oauthLinkSessions.length };
      },
    },
    connectedAccount: {
      findMany: async ({ where }: any) => {
        return store.connectedAccounts
          .filter((a) => !where?.playerProfileId || a.playerProfileId === where.playerProfileId)
          .map((a) => ({ ...a }));
      },
      findUnique: async ({ where }: any) => {
        if (where.provider_externalUserId) {
          const { provider, externalUserId } = where.provider_externalUserId;
          return (
            store.connectedAccounts.find(
              (a) => a.provider === provider && a.externalUserId === externalUserId,
            ) || null
          );
        }
        if (where.playerProfileId_provider) {
          const { playerProfileId, provider } = where.playerProfileId_provider;
          return (
            store.connectedAccounts.find(
              (a) => a.playerProfileId === playerProfileId && a.provider === provider,
            ) || null
          );
        }
        return null;
      },
      upsert: async ({ where, create, update }: any) => {
        const { playerProfileId, provider } = where.playerProfileId_provider;
        const idx = store.connectedAccounts.findIndex(
          (a) => a.playerProfileId === playerProfileId && a.provider === provider,
        );
        if (idx >= 0) {
          store.connectedAccounts[idx] = {
            ...store.connectedAccounts[idx],
            ...update,
            updatedAt: new Date(),
          };
          return { ...store.connectedAccounts[idx] };
        }
        const now = new Date();
        const created = {
          id: nextId('ca'),
          createdAt: now,
          updatedAt: now,
          ...create,
        };
        store.connectedAccounts.push(created);
        return { ...created };
      },
      delete: async ({ where }: any) => {
        const { playerProfileId, provider } = where.playerProfileId_provider;
        const idx = store.connectedAccounts.findIndex(
          (a) => a.playerProfileId === playerProfileId && a.provider === provider,
        );
        if (idx === -1) throw new Error('Not found');
        const [removed] = store.connectedAccounts.splice(idx, 1);
        return removed;
      },
    },
    playerPlayedGame: {
      findMany: async ({ where }: any) => {
        return store.playerPlayedGames
          .filter((r) => !where?.playerProfileId || r.playerProfileId === where.playerProfileId)
          .map((r) => ({ ...r }));
      },
      upsert: async ({ where, create, update }: any) => {
        const { playerProfileId, gameId } = where.playerProfileId_gameId;
        const idx = store.playerPlayedGames.findIndex(
          (r) => r.playerProfileId === playerProfileId && r.gameId === gameId,
        );
        if (idx >= 0) {
          store.playerPlayedGames[idx] = {
            ...store.playerPlayedGames[idx],
            ...update,
            updatedAt: new Date(),
          };
          return { ...store.playerPlayedGames[idx] };
        }
        const now = new Date();
        const created = {
          id: nextId('ppg'),
          createdAt: now,
          updatedAt: now,
          ...create,
        };
        store.playerPlayedGames.push(created);
        return { ...created };
      },
      delete: async ({ where }: any) => {
        const { playerProfileId, gameId } = where.playerProfileId_gameId;
        const idx = store.playerPlayedGames.findIndex(
          (r) => r.playerProfileId === playerProfileId && r.gameId === gameId,
        );
        if (idx >= 0) {
          return store.playerPlayedGames.splice(idx, 1)[0];
        }
        return null;
      },
    },
    teamMember: {
      findMany: async ({ where }: any) => {
        return store.teamMembers.filter((m) => {
          if (where.playerProfileId && m.playerProfileId !== where.playerProfileId) return false;
          if (where.teamId?.in && !where.teamId.in.includes(m.teamId)) return false;
          if (where.status && m.status !== where.status) return false;
          return true;
        });
      },
    },
    team: {
      findMany: async ({ where }: any) => {
        return store.teams
          .filter((t) => {
            if (where.id?.in && !where.id.in.includes(t.id)) return false;
            if (where.status?.not && t.status === where.status.not) return false;
            if (where.ownerPlayerProfileId && t.ownerPlayerProfileId !== where.ownerPlayerProfileId)
              return false;
            if (where.OR) {
              const matchesOr = where.OR.some((cond: any) => {
                if (cond.ownerPlayerProfileId && t.ownerPlayerProfileId === cond.ownerPlayerProfileId)
                  return true;
                if (cond.members?.some) {
                  const target = cond.members.some;
                  return store.teamMembers.some(
                    (m) =>
                      m.teamId === t.id &&
                      m.playerProfileId === target.playerProfileId &&
                      m.status === target.status,
                  );
                }
                return false;
              });
              if (!matchesOr) return false;
            }
            return true;
          })
          .map((t) => {
            const members = store.teamMembers
              .filter((m) => m.teamId === t.id && m.status === 'ACCEPTED')
              .map((m) => {
                const pp = store.playerProfiles.find((p) => p.id === m.playerProfileId);
                const u = pp ? store.users.find((us) => us.id === pp.userId) : null;
                return {
                  ...m,
                  playerProfile: pp ? { ...pp, user: u } : null,
                };
              });
            return { ...t, members };
          });
      },
    },
    registration: {
      findMany: async ({ where }: any) => {
        return store.registrations
          .filter((r) => {
            if (where.tournamentId && r.tournamentId !== where.tournamentId) return false;
            if (where.status && r.status !== where.status) return false;
            if (where.OR) {
              const ok = where.OR.some((cond: any) => {
                if (
                  cond.participantType === 'PLAYER' &&
                  r.participantType === 'PLAYER' &&
                  r.playerProfileId === cond.playerProfileId
                ) {
                  return true;
                }
                if (
                  cond.participantType === 'TEAM' &&
                  r.participantType === 'TEAM' &&
                  cond.teamId?.in?.includes(r.teamId)
                ) {
                  return true;
                }
                return false;
              });
              if (!ok) return false;
            }
            return true;
          })
          .map((r) => ({
            ...r,
            tournament: store.tournaments.find((t) => t.id === r.tournamentId) || null,
          }));
      },
    },
    bracketMatch: {
      findMany: async ({ where }: any) => {
        return store.bracketMatches.filter((m) => {
          if (where.OR) {
            return where.OR.some((cond: any) => {
              if (
                cond.playerOneRegistrationId?.in &&
                cond.playerOneRegistrationId.in.includes(m.playerOneRegistrationId)
              ) {
                return true;
              }
              if (
                cond.playerTwoRegistrationId?.in &&
                cond.playerTwoRegistrationId.in.includes(m.playerTwoRegistrationId)
              ) {
                return true;
              }
              return false;
            });
          }
          return true;
        });
      },
    },
    swissStanding: {
      findMany: async ({ where }: any) => {
        return store.swissStandings.filter(
          (s) => !where.registrationId?.in || where.registrationId.in.includes(s.registrationId),
        );
      },
    },
    roundRobinStanding: {
      findMany: async ({ where }: any) => {
        return store.roundRobinStandings.filter(
          (s) => !where.registrationId?.in || where.registrationId.in.includes(s.registrationId),
        );
      },
    },
  };
}

function createFakeGamesService(store: InMemoryStore): any {
  return {
    findByIdOrAlias: async (raw: string) => {
      const q = raw.trim().toLowerCase();
      return (
        store.games.find(
          (g) =>
            g.id.toLowerCase() === q ||
            g.name.toLowerCase() === q ||
            g.aliases.some((a: string) => a.toLowerCase() === q),
        ) || null
      );
    },
  };
}

function signRs256Jwt(
  payload: Record<string, any>,
  privateKey: crypto.KeyObject,
  kid: string,
): string {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid })).toString(
    'base64url',
  );
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signingInput = `${header}.${body}`;
  const sig = crypto
    .sign('RSA-SHA256', Buffer.from(signingInput, 'utf8'), privateKey)
    .toString('base64url');
  return `${signingInput}.${sig}`;
}

async function runTests() {
  console.log('=== BracTrac Player Identity Phase 1 Verification ===');

  const store: InMemoryStore = {
    users: [
      {
        id: 'user-1',
        email: 'aria@bractrac.test',
        displayName: 'Aria Vance',
        username: 'ariavance',
        bcid: 'BC-1001',
        photoUrl: 'https://cdn.example.com/aria.png',
        status: 'ACTIVE',
        isEmailVerified: true,
      },
      {
        id: 'user-2',
        email: 'kai@bractrac.test',
        displayName: 'Kai Takahashi',
        username: 'kaitaka',
        bcid: 'BC-1002',
        photoUrl: null,
        status: 'ACTIVE',
        isEmailVerified: false,
      },
      {
        id: 'user-3',
        email: 'hidden@bractrac.test',
        displayName: 'Shadow Player',
        username: 'shadowp',
        bcid: 'BC-1003',
        photoUrl: null,
        status: 'ACTIVE',
        isEmailVerified: true,
      },
    ],
    playerProfiles: [
      {
        id: 'pp-1',
        userId: 'user-1',
        displayName: 'AriaV',
        avatar: 'https://cdn.example.com/aria-avatar.png',
        country: 'US',
        state: 'CA',
        city: 'Los Angeles',
        bio: 'Competitive Tactical FPS & Chess player',
        favoriteGames: ['Dota 2', 'Fortnite', 'League of Legends'], // MUST NEVER leak into gamesPlayed!
        preferredPlatforms: ['PC'],
        visibility: 'PUBLIC',
        isVerified: true,
        createdAt: new Date('2026-01-01T00:00:00Z'),
        updatedAt: new Date('2026-12-01T00:00:00Z'),
      },
      // user-2 intentionally has NO initial PlayerProfile (tests auto-provisioning)
      {
        id: 'pp-3',
        userId: 'user-3',
        displayName: 'ShadowP',
        avatar: null,
        country: 'DE',
        state: 'BE',
        city: 'Berlin',
        bio: 'Top secret bio',
        favoriteGames: ['Valorant'],
        preferredPlatforms: ['PC'],
        visibility: 'PRIVATE',
        isVerified: false,
        createdAt: new Date('2026-02-01T00:00:00Z'),
        updatedAt: new Date('2026-02-01T00:00:00Z'),
      },
    ],
    connectedAccounts: [],
    oauthLinkSessions: [],
    playerPlayedGames: [],
    teams: [],
    teamMembers: [],
    tournaments: [],
    registrations: [],
    bracketMatches: [],
    swissStandings: [],
    roundRobinStandings: [],
    games: [
      {
        id: 'valorant',
        name: 'Valorant',
        icon: 'Crosshair',
        category: 'Tactical Shooter',
        platform: 'PC',
        aliases: ['VAL', 'valorant', 'VALORANT'],
      },
      {
        id: 'chess',
        name: 'Chess',
        icon: 'Crown',
        category: 'Strategy',
        platform: 'Cross-Platform',
        aliases: ['Chess.com', 'Lichess', 'Chess Showcase'],
      },
      {
        id: 'rocket-league',
        name: 'Rocket League',
        icon: 'Car',
        category: 'Sports',
        platform: 'Cross-Platform',
        aliases: ['RL'],
      },
    ],
  };

  const prisma = createInMemoryPrisma(store);
  const gamesService = createFakeGamesService(store);
  const gamesPlayedService = new GamesPlayedService(prisma, gamesService);

  // Ephemeral RSA keypair for Google OIDC verification test
  const { publicKey: googlePubKey, privateKey: googlePrivKey } =
    crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const googleJwk = {
    ...(googlePubKey.export({ format: 'jwk' }) as Record<string, any>),
    kid: 'test-google-kid-1',
    alg: 'RS256',
    use: 'sig',
  };

  let steamValidAssertion = true;
  let discordTokenUserId = 'discord-uid-999';

  const mockFetch: HttpFetchLike = async (url: string, init?: RequestInit) => {
    // Discord token + profile
    if (url === 'https://discord.com/api/oauth2/token') {
      return {
        ok: true,
        status: 200,
        json: async () => ({ access_token: 'discord-secret-access-token', token_type: 'Bearer' }),
        text: async () => '',
      };
    }
    if (url === 'https://discord.com/api/users/@me') {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: discordTokenUserId,
          username: 'aria_disc',
          global_name: 'Aria Discord',
          avatar: 'disc_hash_1',
        }),
        text: async () => '',
      };
    }

    // Twitch token + profile
    if (url === 'https://id.twitch.tv/oauth2/token') {
      return {
        ok: true,
        status: 200,
        json: async () => ({ access_token: 'twitch-secret-token' }),
        text: async () => '',
      };
    }
    if (url === 'https://api.twitch.tv/helix/users') {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: [
            {
              id: 'twitch-uid-777',
              login: 'aria_ttv',
              display_name: 'AriaTTV',
              profile_image_url: 'https://static-cdn.jtvnw.net/aria.png',
            },
          ],
        }),
        text: async () => '',
      };
    }

    // Google JWKS + OIDC token
    if (url === 'https://www.googleapis.com/oauth2/v3/certs') {
      return {
        ok: true,
        status: 200,
        json: async () => ({ keys: [googleJwk] }),
        text: async () => '',
      };
    }
    if (url === 'https://oauth2.googleapis.com/token') {
      const bodyStr = String(init?.body || '');
      const params = new URLSearchParams(bodyStr);
      const code = params.get('code') || '';
      const [sub, nonce, badSig] = code.split('|');
      const idToken = signRs256Jwt(
        {
          iss: 'https://accounts.google.com',
          aud: process.env.GOOGLE_OAUTH_CLIENT_ID,
          sub: sub || 'google-sub-555',
          nonce: nonce || '',
          name: 'Aria Google',
          email: 'aria.google@gmail.com',
          picture: 'https://lh3.googleusercontent.com/aria.jpg',
          exp: Math.floor(Date.now() / 1000) + 3600,
        },
        googlePrivKey,
        'test-google-kid-1',
      );
      const tampered = badSig === 'bad' ? `${idToken.slice(0, -4)}AAAA` : idToken;
      return {
        ok: true,
        status: 200,
        json: async () => ({ access_token: 'google-access-secret', id_token: tampered }),
        text: async () => '',
      };
    }

    // Steam OpenID check_authentication + Web API summary
    if (url === 'https://steamcommunity.com/openid/login') {
      return {
        ok: true,
        status: 200,
        json: async () => ({}),
        text: async () =>
          `ns:http://specs.openid.net/auth/2.0\nis_valid:${steamValidAssertion ? 'true' : 'false'}\n`,
      };
    }
    if (url.startsWith('https://api.steampowered.com/ISteamUser/GetPlayerSummaries/')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          response: {
            players: [
              {
                steamid: '76561198012345678',
                personaname: 'AriaSteam',
                avatarfull: 'https://avatars.steamstatic.com/ariasteam_full.jpg',
              },
            ],
          },
        }),
        text: async () => '',
      };
    }

    throw new Error(`Unexpected HTTP fetch in verification test: ${url}`);
  };

  const accountLinkingService = new AccountLinkingService(prisma, undefined, mockFetch);
  const playerIdentityService = new PlayerIdentityService(
    prisma,
    accountLinkingService,
    gamesPlayedService,
  );
  const profilesService = new ProfilesService(prisma, playerIdentityService);

  // -------------------------------------------------------------------------
  // 1. Test Empty Profile + Independent Competitor + No FavoriteGames Leakage
  // -------------------------------------------------------------------------
  const initialMe = await profilesService.getUnifiedPlayerProfile('user-1');
  assert.equal(initialMe.identity.playerId, 'pp-1');
  assert.equal(initialMe.identity.username, 'ariavance');
  assert.equal(initialMe.identity.displayName, 'AriaV');
  assert.equal(initialMe.identity.isVerified, true);
  assert.equal(initialMe.identity.accountStatus, 'ACTIVE');
  assert.deepEqual(initialMe.gamesPlayed, [], 'favoriteGames MUST NEVER populate gamesPlayed');
  assert.equal(initialMe.teams.isIndependentCompetitor, true);
  assert.equal(initialMe.teams.competitorStatus, 'INDEPENDENT_COMPETITOR');
  assert.equal(initialMe.connectedAccounts.linked.length, 0);
  assert.equal(Object.keys(initialMe.connectedAccounts.providers).length, 4);
  assert.equal((initialMe as any).elo, undefined);
  assert.equal((initialMe as any).rank, undefined);
  assert.equal((initialMe as any).badges, undefined);
  console.log('✓ 1. Baseline identity, Independent Competitor, & no favoriteGames leakage');

  // Auto-provision check for user-2
  const autoProvisionedMe = await profilesService.getUnifiedPlayerProfile('user-2');
  assert.ok(autoProvisionedMe.identity.playerId.startsWith('pp-'));
  assert.equal(autoProvisionedMe.identity.username, 'kaitaka');
  assert.equal(autoProvisionedMe.teams.isIndependentCompetitor, true);
  console.log('✓ 2. Auto-provisioning PlayerProfile on /profile/player/me');

  // -------------------------------------------------------------------------
  // 2. Connected Accounts: Genuine Verification Flows & CSRF/Security Guards
  // -------------------------------------------------------------------------

  // 2a. Reject unallowlisted webOrigin and mobile scheme
  await assert.rejects(
    () =>
      accountLinkingService.initiateLink('user-1', 'discord', {
        clientType: 'web',
        webOrigin: 'https://evil-phish.example.com',
      }),
    BadRequestException,
  );
  await assert.rejects(
    () =>
      accountLinkingService.initiateLink('user-1', 'discord', {
        clientType: 'mobile',
        redirectUri: 'https://evil.example.com/steal',
      }),
    BadRequestException,
  );

  // 2b. Discord via mandatory /launch + CSRF cookie mismatch rejection + valid callback
  const discordInit = await accountLinkingService.initiateLink('user-1', 'discord', {
    clientType: 'web',
    webOrigin: 'https://bractrac.test',
  });
  assert.ok(discordInit.launchUrl.includes('/connections/discord/launch?ticket='));
  assert.equal(discordInit.authorizationUrl, discordInit.launchUrl);
  const discordTicket = new URL(discordInit.launchUrl).searchParams.get('ticket')!;
  const discordLaunch = await accountLinkingService.launchLink('discord', discordTicket);
  assert.ok(discordLaunch.authorizationUrl.includes('scope=identify'));
  const discordState = new URL(discordLaunch.authorizationUrl).searchParams.get('state')!;

  // CSRF mismatch (missing cookie) -> rejected without linking
  const csrfFail = await accountLinkingService.handleCallback('discord', {
    code: 'auth-code-1',
    state: discordState,
  });
  assert.equal(csrfFail.success, false);
  assert.equal(csrfFail.errorCode, 'csrf_mismatch');

  // Direct callback against an un-launched session (nonceHash: null) -> MUST fail with csrf_mismatch
  const unlaunchedInit = await accountLinkingService.initiateLink('user-1', 'discord', {
    clientType: 'web',
    webOrigin: 'https://bractrac.test',
  });
  const unlaunchedSession = store.oauthLinkSessions[store.oauthLinkSessions.length - 1];
  const forgedRawState = 'forged-unlaunched-state-token';
  unlaunchedSession.stateHash = crypto.createHash('sha256').update(forgedRawState).digest('hex');
  assert.equal(unlaunchedSession.nonceHash, null);
  const unlaunchedFail = await accountLinkingService.handleCallback('discord', {
    code: 'valid-discord-code',
    state: forgedRawState,
  });
  assert.equal(unlaunchedFail.success, false);
  assert.equal(unlaunchedFail.errorCode, 'csrf_mismatch');

  // Replay attempt with same state after atomic consumption -> rejected
  const replayFail = await accountLinkingService.handleCallback(
    'discord',
    { code: 'auth-code-1', state: discordState },
    `bt_oauth_nonce=${discordLaunch.browserNonce}`,
  );
  assert.equal(replayFail.success, false);
  assert.equal(replayFail.errorCode, 'expired_or_replayed_state');

  // Genuine valid Discord flow
  const discordInit2 = await accountLinkingService.initiateLink('user-1', 'discord', {
    clientType: 'web',
    webOrigin: 'https://bractrac.test',
  });
  const discordLaunch2 = await accountLinkingService.launchLink(
    'discord',
    new URL(discordInit2.launchUrl).searchParams.get('ticket')!,
  );
  const discordState2 = new URL(discordLaunch2.authorizationUrl).searchParams.get('state')!;
  const discordOk = await accountLinkingService.handleCallback(
    'discord',
    { code: 'valid-discord-code', state: discordState2 },
    `bt_oauth_nonce=${discordLaunch2.browserNonce}`,
  );
  assert.equal(discordOk.success, true);
  assert.equal(discordOk.account.externalUserId, 'discord-uid-999');
  assert.equal(discordOk.account.username, 'aria_disc');
  const renderedHtml = accountLinkingService.renderWebCallbackHtml(discordOk);
  assert.ok(!renderedHtml.includes('discord-secret-access-token'));
  assert.ok(!renderedHtml.includes('discord_secret_super_private'));

  const escapedHtml = accountLinkingService.renderWebCallbackHtml({
    success: false,
    provider: 'DISCORD',
    webOrigin: 'https://bractrac.test',
    errorCode: 'invalid_callback',
    errorMessage: `<img src=x onerror='alert(1)'>`,
  });
  assert.ok(escapedHtml.includes('&lt;img src=x onerror=&#39;alert(1)&#39;&gt;'));

  // 2c. Conflict: user-2 cannot link the exact same Discord account already owned by user-1
  // Also verifies mobile deep-link redirect context is preserved on 409 error!
  const conflictInit = await accountLinkingService.initiateLink('user-2', 'discord', {
    clientType: 'mobile',
    redirectUri: 'bractrac://oauth/callback',
  });
  const conflictLaunch = await accountLinkingService.launchLink(
    'discord',
    new URL(conflictInit.launchUrl).searchParams.get('ticket')!,
  );
  const conflictState = new URL(conflictLaunch.authorizationUrl).searchParams.get('state')!;
  const conflictRes = await accountLinkingService.handleCallback(
    'discord',
    { code: 'valid-code', state: conflictState },
    `bt_oauth_nonce=${conflictLaunch.browserNonce}`,
  );
  assert.equal(conflictRes.success, false);
  assert.equal(conflictRes.errorCode, 'account_already_linked');
  assert.equal(conflictRes.redirectMode, 'mobile');
  assert.equal(conflictRes.appRedirectUri, 'bractrac://oauth/callback');

  // 2d. Twitch flow (mobile redirect mode via /launch)
  const twitchInit = await accountLinkingService.initiateLink('user-1', 'twitch', {
    clientType: 'mobile',
    redirectUri: 'bractrac://oauth/callback',
  });
  const twitchLaunch = await accountLinkingService.launchLink(
    'twitch',
    new URL(twitchInit.launchUrl).searchParams.get('ticket')!,
  );
  const twitchState = new URL(twitchLaunch.authorizationUrl).searchParams.get('state')!;
  const twitchOk = await accountLinkingService.handleCallback(
    'twitch',
    { code: 'twitch-code-1', state: twitchState },
    `bt_oauth_nonce=${twitchLaunch.browserNonce}`,
  );
  assert.equal(twitchOk.success, true);
  assert.equal(twitchOk.redirectMode, 'mobile');
  assert.equal(twitchOk.appRedirectUri, 'bractrac://oauth/callback');
  assert.equal(twitchOk.account.username, 'aria_ttv');

  // 2e. Google OIDC (real RS256 JWKS verification + tampered signature rejection via /launch)
  const googleInit = await accountLinkingService.initiateLink('user-1', 'google', {
    clientType: 'web',
  });
  const googleLaunch = await accountLinkingService.launchLink(
    'google',
    new URL(googleInit.launchUrl).searchParams.get('ticket')!,
  );
  const googleAuthUrl = new URL(googleLaunch.authorizationUrl);
  const googleState = googleAuthUrl.searchParams.get('state')!;
  const googleNonce = googleAuthUrl.searchParams.get('nonce')!;
  assert.equal(googleAuthUrl.searchParams.get('scope'), 'openid profile');

  const googleBadSig = await accountLinkingService.handleCallback(
    'google',
    {
      code: `google-sub-555|${googleNonce}|bad`,
      state: googleState,
    },
    `bt_oauth_nonce=${googleLaunch.browserNonce}`,
  );
  assert.equal(googleBadSig.success, false);

  const googleInit2 = await accountLinkingService.initiateLink('user-1', 'google', {
    clientType: 'web',
  });
  const googleLaunch2 = await accountLinkingService.launchLink(
    'google',
    new URL(googleInit2.launchUrl).searchParams.get('ticket')!,
  );
  const googleAuthUrl2 = new URL(googleLaunch2.authorizationUrl);
  const googleOk = await accountLinkingService.handleCallback(
    'google',
    {
      code: `google-sub-555|${googleAuthUrl2.searchParams.get('nonce')!}`,
      state: googleAuthUrl2.searchParams.get('state')!,
    },
    `bt_oauth_nonce=${googleLaunch2.browserNonce}`,
  );
  assert.equal(googleOk.success, true);
  assert.equal(googleOk.account.externalUserId, 'google-sub-555');
  assert.equal(googleOk.account.displayName, 'Aria Google');

  // 2f. Steam OpenID 2.0 (assertion verification + return_to bypass rejection + failed check_authentication guard)
  const steamInitPrefix = await accountLinkingService.initiateLink('user-1', 'steam', {
    clientType: 'web',
  });
  const steamLaunchPrefix = await accountLinkingService.launchLink(
    'steam',
    new URL(steamInitPrefix.launchUrl).searchParams.get('ticket')!,
  );
  const steamPrefixState = new URL(
    new URL(steamLaunchPrefix.authorizationUrl).searchParams.get('openid.return_to')!,
  ).searchParams.get('state')!;
  const steamPrefixBypass = await accountLinkingService.handleCallback(
    'steam',
    {
      'openid.mode': 'id_res',
      'openid.return_to': `https://api.bractrac.test/api/v1/profile/player/connections/steam/callback.attacker.com?state=${encodeURIComponent(steamPrefixState)}`,
      'openid.claimed_id': 'https://steamcommunity.com/openid/id/76561198012345678',
      'openid.identity': 'https://steamcommunity.com/openid/id/76561198012345678',
    },
    `bt_oauth_nonce=${steamLaunchPrefix.browserNonce}`,
  );
  assert.equal(steamPrefixBypass.success, false);
  assert.equal(steamPrefixBypass.errorCode, 'invalid_callback');

  const steamInit = await accountLinkingService.initiateLink('user-1', 'steam', {
    clientType: 'web',
  });
  const steamLaunch = await accountLinkingService.launchLink(
    'steam',
    new URL(steamInit.launchUrl).searchParams.get('ticket')!,
  );
  const steamReturnTo = new URL(steamLaunch.authorizationUrl).searchParams.get('openid.return_to')!;
  steamValidAssertion = false;
  const steamInvalid = await accountLinkingService.handleCallback(
    'steam',
    {
      'openid.mode': 'id_res',
      'openid.op_endpoint': 'https://steamcommunity.com/openid/login',
      'openid.return_to': steamReturnTo,
      'openid.claimed_id': 'https://steamcommunity.com/openid/id/76561198012345678',
      'openid.identity': 'https://steamcommunity.com/openid/id/76561198012345678',
    },
    `bt_oauth_nonce=${steamLaunch.browserNonce}`,
  );
  assert.equal(steamInvalid.success, false);

  steamValidAssertion = true;
  const steamInit2 = await accountLinkingService.initiateLink('user-1', 'steam', {
    clientType: 'web',
  });
  const steamLaunch2 = await accountLinkingService.launchLink(
    'steam',
    new URL(steamInit2.launchUrl).searchParams.get('ticket')!,
  );
  const steamReturnTo2 = new URL(steamLaunch2.authorizationUrl).searchParams.get('openid.return_to')!;
  const steamOk = await accountLinkingService.handleCallback(
    'steam',
    {
      'openid.mode': 'id_res',
      'openid.op_endpoint': 'https://steamcommunity.com/openid/login',
      'openid.return_to': steamReturnTo2,
      'openid.claimed_id': 'https://steamcommunity.com/openid/id/76561198012345678',
      'openid.identity': 'https://steamcommunity.com/openid/id/76561198012345678',
    },
    `bt_oauth_nonce=${steamLaunch2.browserNonce}`,
  );
  assert.equal(steamOk.success, true);
  assert.equal(steamOk.account.externalUserId, '76561198012345678');
  assert.equal(steamOk.account.displayName, 'AriaSteam');

  // Verify 4 linked accounts & zero leaked secrets, then test unlink + 404
  const connectionsListed = await accountLinkingService.listConnectedAccounts('user-1');
  assert.equal(connectionsListed.linked.length, 4);
  const serializedConns = JSON.stringify(connectionsListed);
  assert.ok(!serializedConns.includes('secret'));
  assert.ok(!serializedConns.includes('access_token'));

  const unlinkedTwitch = await accountLinkingService.unlinkProvider('user-1', 'twitch');
  assert.equal(unlinkedTwitch.unlinked, true);
  await assert.rejects(
    () => accountLinkingService.unlinkProvider('user-1', 'twitch'),
    NotFoundException,
  );
  console.log('✓ 3. Discord, Twitch, Google OIDC, Steam OpenID linking, mandatory /launch CSRF, replay/conflict/redirect & unlink verified');

  // -------------------------------------------------------------------------
  // 3. Games Played Derivation, Teams & Tournament History Verification
  // -------------------------------------------------------------------------
  // Teams: disbanded team -> still Independent Competitor
  store.teams.push({
    id: 'team-disbanded',
    name: 'Old Roster',
    tag: 'OLD',
    logo: null,
    status: 'DISBANDED',
    ownerPlayerProfileId: 'pp-1',
    createdAt: new Date('2026-03-01T00:00:00Z'),
  });
  const stillIndependent = await profilesService.getUnifiedPlayerProfile('user-1');
  assert.equal(stillIndependent.teams.isIndependentCompetitor, true);

  // Add active team where pp-1 is an ACCEPTED member
  store.teams.push({
    id: 'team-alpha',
    name: 'Vanguard Five',
    tag: 'VAN',
    logo: 'https://cdn.example.com/van.png',
    status: 'ACTIVE',
    ownerPlayerProfileId: 'pp-3',
    createdAt: new Date('2026-04-01T00:00:00Z'),
  });
  store.teamMembers.push({
    id: 'tm-1',
    teamId: 'team-alpha',
    playerProfileId: 'pp-1',
    role: 'STARTER',
    status: 'ACCEPTED',
    joinedAt: new Date('2026-04-02T00:00:00Z'),
    createdAt: new Date('2026-04-02T00:00:00Z'),
  });

  // Tournaments & registrations:
  // T1: Completed solo Valorant ("VAL") - pp-1 is Champion
  // T2: Live team Valorant ("valorant") via team-alpha - proves deduplication -> 1 "valorant" entry!
  // T3: Registration open, APPROVED, NOT checked in, NO matches - Rocket League ("RL") -> MUST NOT count yet!
  // T4: Pending registration for Chess -> MUST NOT count!
  // T5: Completed Private solo Chess ("Chess.com") -> counts in /player/me, hidden in public lookup!
  store.tournaments.push(
    {
      id: 't-val-1',
      name: 'Valorant Open #1',
      slug: 'val-open-1',
      gameTitle: 'VAL',
      format: 'SINGLE_ELIMINATION',
      type: 'SOLO',
      status: 'COMPLETED',
      visibility: 'PUBLIC',
      championRegistrationId: 'reg-t1-p1',
      settings: { tournamentStart: new Date('2026-05-01T12:00:00Z'), tournamentEnd: new Date('2026-05-02T20:00:00Z') },
      createdAt: new Date('2026-04-20T00:00:00Z'),
      updatedAt: new Date('2026-05-02T20:00:00Z'),
    },
    {
      id: 't-val-2',
      name: 'Valorant Team Cup',
      slug: 'val-team-cup',
      gameTitle: 'valorant',
      format: 'DOUBLE_ELIMINATION',
      type: 'TEAM',
      status: 'LIVE',
      visibility: 'PUBLIC',
      championRegistrationId: null,
      settings: { tournamentStart: new Date('2026-06-01T12:00:00Z'), tournamentEnd: null },
      createdAt: new Date('2026-05-20T00:00:00Z'),
      updatedAt: new Date('2026-06-01T12:00:00Z'),
    },
    {
      id: 't-rl-open',
      name: 'Rocket League Upcoming',
      slug: 'rl-upcoming',
      gameTitle: 'RL',
      format: 'SINGLE_ELIMINATION',
      type: 'SOLO',
      status: 'REGISTRATION_OPEN',
      visibility: 'PUBLIC',
      championRegistrationId: null,
      settings: { tournamentStart: new Date('2026-07-10T12:00:00Z'), tournamentEnd: null },
      createdAt: new Date('2026-06-15T00:00:00Z'),
      updatedAt: new Date('2026-06-15T00:00:00Z'),
    },
    {
      id: 't-chess-pending',
      name: 'Chess Pending Invitational',
      slug: 'chess-pending',
      gameTitle: 'Chess',
      format: 'SWISS',
      type: 'SOLO',
      status: 'LIVE',
      visibility: 'PUBLIC',
      championRegistrationId: null,
      settings: { tournamentStart: new Date('2026-06-05T12:00:00Z'), tournamentEnd: null },
      createdAt: new Date('2026-06-01T00:00:00Z'),
      updatedAt: new Date('2026-06-05T12:00:00Z'),
    },
    {
      id: 't-chess-priv',
      name: 'Private Masters Chess',
      slug: 'priv-masters-chess',
      gameTitle: 'Chess.com',
      format: 'SWISS',
      type: 'SOLO',
      status: 'COMPLETED',
      visibility: 'PRIVATE',
      championRegistrationId: 'reg-other',
      settings: { tournamentStart: new Date('2026-06-10T12:00:00Z'), tournamentEnd: new Date('2026-06-11T18:00:00Z') },
      createdAt: new Date('2026-06-08T00:00:00Z'),
      updatedAt: new Date('2026-06-11T18:00:00Z'),
    },
  );

  store.registrations.push(
    {
      id: 'reg-t1-p1',
      tournamentId: 't-val-1',
      participantType: 'PLAYER',
      playerProfileId: 'pp-1',
      teamId: null,
      status: 'APPROVED',
      checkInStatus: 'CHECKED_IN',
      approvedAt: new Date('2026-04-28T00:00:00Z'),
      createdAt: new Date('2026-04-27T00:00:00Z'),
    },
    {
      id: 'reg-t2-team',
      tournamentId: 't-val-2',
      participantType: 'TEAM',
      playerProfileId: null,
      teamId: 'team-alpha',
      status: 'APPROVED',
      checkInStatus: 'AUTO_CHECKED_IN',
      approvedAt: new Date('2026-05-29T00:00:00Z'),
      createdAt: new Date('2026-05-28T00:00:00Z'),
    },
    {
      id: 'reg-t3-rl',
      tournamentId: 't-rl-open',
      participantType: 'PLAYER',
      playerProfileId: 'pp-1',
      teamId: null,
      status: 'APPROVED',
      checkInStatus: 'NOT_OPEN',
      approvedAt: new Date('2026-06-16T00:00:00Z'),
      createdAt: new Date('2026-06-16T00:00:00Z'),
    },
    {
      id: 'reg-t4-chess-pending',
      tournamentId: 't-chess-pending',
      participantType: 'PLAYER',
      playerProfileId: 'pp-1',
      teamId: null,
      status: 'PENDING',
      checkInStatus: 'NOT_OPEN',
      createdAt: new Date('2026-06-02T00:00:00Z'),
    },
    {
      id: 'reg-t5-chess-priv',
      tournamentId: 't-chess-priv',
      participantType: 'PLAYER',
      playerProfileId: 'pp-1',
      teamId: null,
      status: 'APPROVED',
      checkInStatus: 'CHECKED_IN',
      createdAt: new Date('2026-06-09T00:00:00Z'),
    },
  );

  store.bracketMatches.push(
    {
      id: 'm1',
      bracketId: 'b1',
      stageId: null,
      round: 1,
      status: 'COMPLETED',
      isBye: false,
      nextMatchId: 'm2',
      bracketSide: 'WINNERS',
      playerOneRegistrationId: 'reg-t1-p1',
      playerTwoRegistrationId: 'reg-opp-1',
      winnerRegistrationId: 'reg-t1-p1',
      playerOneScore: 2,
      playerTwoScore: 0,
    },
    {
      id: 'm2',
      bracketId: 'b1',
      stageId: null,
      round: 2,
      status: 'COMPLETED',
      isBye: false,
      nextMatchId: null,
      bracketSide: 'WINNERS',
      playerOneRegistrationId: 'reg-t1-p1',
      playerTwoRegistrationId: 'reg-opp-2',
      winnerRegistrationId: 'reg-t1-p1',
      playerOneScore: 2,
      playerTwoScore: 1,
    },
    {
      id: 'm3',
      bracketId: 'b5',
      stageId: 's5',
      round: 1,
      status: 'COMPLETED',
      isBye: false,
      nextMatchId: null,
      bracketSide: 'WINNERS',
      playerOneRegistrationId: 'reg-t5-chess-priv',
      playerTwoRegistrationId: 'reg-other',
      winnerRegistrationId: null,
      playerOneScore: 1,
      playerTwoScore: 1, // draw
    },
  );

  store.swissStandings.push({
    registrationId: 'reg-t5-chess-priv',
    currentRank: 3,
    stageId: 's5',
  });

  const meWithData = await profilesService.getUnifiedPlayerProfile('user-1');

  // Verify Games Played: ONLY valorant (count 2, canonical) + chess (count 1); NEVER rocket-league or favoriteGames
  assert.equal(meWithData.gamesPlayed.length, 2);
  const valGame = meWithData.gamesPlayed.find((g) => g.gameId === 'valorant');
  const chessGame = meWithData.gamesPlayed.find((g) => g.gameId === 'chess');
  assert.ok(valGame, 'Expected canonical "valorant" entry');
  assert.equal(valGame!.icon, 'Crosshair');
  assert.equal(valGame!.tournamentsCount, 2);
  assert.ok(chessGame, 'Expected canonical "chess" entry');
  assert.equal(chessGame!.icon, 'Crown');
  assert.equal(chessGame!.tournamentsCount, 1);
  assert.equal(meWithData.gamesPlayed.find((g) => g.gameId === 'rocket-league'), undefined);

  // Verify Teams
  assert.equal(meWithData.teams.isIndependentCompetitor, false);
  assert.equal(meWithData.teams.competitorStatus, 'TEAM_ROSTER');
  assert.equal(meWithData.teams.primaryTeam.tag, 'VAN');

  // Verify Tournament History (me includes Private tournament, excludes unstarted RL & pending Chess)
  assert.equal(meWithData.tournamentHistory.length, 3);
  const t1Hist = meWithData.tournamentHistory.find((h) => h.tournamentId === 't-val-1');
  assert.equal(t1Hist.result.outcome, 'CHAMPION');
  assert.equal(t1Hist.result.placement, 1);
  assert.equal(t1Hist.result.wins, 2);
  assert.equal(t1Hist.result.losses, 0);

  const t2Hist = meWithData.tournamentHistory.find((h) => h.tournamentId === 't-val-2');
  assert.equal(t2Hist.participationType, 'TEAM');
  assert.equal(t2Hist.team.tag, 'VAN');
  assert.equal(t2Hist.result.outcome, 'IN_PROGRESS');

  const t5Hist = meWithData.tournamentHistory.find((h) => h.tournamentId === 't-chess-priv');
  assert.equal(t5Hist.result.draws, 1);
  assert.equal(t5Hist.result.placement, 3);

  // Public profile lookup hides PRIVATE tournaments & respects visibility='PRIVATE' at both root & identity levels
  const publicAria = await profilesService.getPlayerProfileByIdOrUsername('ariavance');
  assert.equal(publicAria.tournamentHistory.length, 2);
  assert.equal(
    publicAria.tournamentHistory.some((h: any) => h.tournamentId === 't-chess-priv'),
    false,
  );
  assert.equal(publicAria.connectedAccounts.linked.length, 3); // Discord, Google, Steam (Twitch unlinked)

  const privateShadow = await profilesService.getPlayerProfileByIdOrUsername('shadowp');
  assert.equal(privateShadow.country, null, 'PRIVATE profile must redact root country');
  assert.equal(privateShadow.state, null, 'PRIVATE profile must redact root state');
  assert.equal(privateShadow.city, null, 'PRIVATE profile must redact root city');
  assert.equal(privateShadow.bio, null, 'PRIVATE profile must redact root bio');
  assert.deepEqual(privateShadow.favoriteGames, [], 'PRIVATE profile must redact root favoriteGames');
  assert.deepEqual(privateShadow.preferredPlatforms, [], 'PRIVATE profile must redact root preferredPlatforms');
  assert.equal((privateShadow.user as any)?.bcid, undefined, 'PRIVATE profile must not expose user.bcid');
  assert.equal(privateShadow.identity.country, null);
  assert.equal(privateShadow.identity.bio, null);
  assert.deepEqual(privateShadow.gamesPlayed, []);
  assert.deepEqual(privateShadow.tournamentHistory, []);
  assert.equal(privateShadow.teams.isIndependentCompetitor, true);

  // Additional Tournament History edge cases:
  // - WAITLISTED / REJECTED registrations excluded
  // - BYE matches excluded from win/loss counts
  // - Double Elimination Grand Final Reset runner-up
  // - Group Stage + Playoffs Single-Elimination runner-up (must NOT leak stage-1 group rank!)
  store.tournaments.push(
    {
      id: 't-de-reset',
      name: 'DE Grand Final Reset Cup',
      slug: 'de-reset-cup',
      gameTitle: 'Chess',
      format: 'DOUBLE_ELIMINATION',
      type: 'SOLO',
      status: 'COMPLETED',
      visibility: 'PUBLIC',
      championRegistrationId: 'reg-opp-champ',
      settings: { tournamentStart: new Date('2026-06-18T10:00:00Z'), tournamentEnd: new Date('2026-06-18T18:00:00Z') },
      createdAt: new Date('2026-06-15T00:00:00Z'),
      updatedAt: new Date('2026-06-18T18:00:00Z'),
    },
    {
      id: 't-gsp-playoffs',
      name: 'Group + Playoff Finals Cup',
      slug: 'gsp-playoffs-cup',
      gameTitle: 'Chess',
      format: 'GROUP_STAGE_PLAYOFFS',
      type: 'SOLO',
      status: 'COMPLETED',
      visibility: 'PUBLIC',
      championRegistrationId: 'reg-opp-gsp',
      settings: { tournamentStart: new Date('2026-06-20T10:00:00Z'), tournamentEnd: new Date('2026-06-20T18:00:00Z') },
      createdAt: new Date('2026-06-19T00:00:00Z'),
      updatedAt: new Date('2026-06-20T18:00:00Z'),
    },
    {
      id: 't-excluded-waitlist',
      name: 'Waitlisted Rocket League',
      slug: 'waitlist-rl',
      gameTitle: 'RL',
      format: 'SINGLE_ELIMINATION',
      type: 'SOLO',
      status: 'COMPLETED',
      visibility: 'PUBLIC',
      championRegistrationId: 'reg-other',
      settings: { tournamentStart: new Date('2026-06-22T10:00:00Z') },
      createdAt: new Date('2026-06-21T00:00:00Z'),
      updatedAt: new Date('2026-06-22T18:00:00Z'),
    },
  );
  store.registrations.push(
    {
      id: 'reg-de-p1',
      tournamentId: 't-de-reset',
      participantType: 'PLAYER',
      playerProfileId: 'pp-1',
      teamId: null,
      status: 'APPROVED',
      checkInStatus: 'CHECKED_IN',
      createdAt: new Date('2026-06-16T00:00:00Z'),
    },
    {
      id: 'reg-gsp-p1',
      tournamentId: 't-gsp-playoffs',
      participantType: 'PLAYER',
      playerProfileId: 'pp-1',
      teamId: null,
      status: 'APPROVED',
      checkInStatus: 'CHECKED_IN',
      createdAt: new Date('2026-06-19T12:00:00Z'),
    },
    {
      id: 'reg-waitlist-p1',
      tournamentId: 't-excluded-waitlist',
      participantType: 'PLAYER',
      playerProfileId: 'pp-1',
      teamId: null,
      status: 'WAITLISTED',
      checkInStatus: 'NOT_OPEN',
      createdAt: new Date('2026-06-21T12:00:00Z'),
    },
  );
  store.roundRobinStandings.push({
    registrationId: 'reg-gsp-p1',
    currentRank: 1, // Group winner, then lost playoff final -> overall MUST be RUNNER_UP placement 2!
    stageId: 'stage-group-1',
  });
  store.bracketMatches.push(
    // BYE match in t-de-reset MUST NOT inflate wins count
    {
      id: 'm-de-bye',
      bracketId: 'b-de',
      stageId: null,
      round: 1,
      status: 'BYE',
      isBye: true,
      nextMatchId: 'm-de-gf1',
      bracketSide: 'WINNERS',
      isGrandFinalReset: false,
      playerOneRegistrationId: 'reg-de-p1',
      playerTwoRegistrationId: null,
      winnerRegistrationId: 'reg-de-p1',
      playerOneScore: 0,
      playerTwoScore: 0,
    },
    // pp-1 wins GF1 then loses GF Reset -> RUNNER_UP (placement 2)
    {
      id: 'm-de-gf1',
      bracketId: 'b-de',
      stageId: null,
      round: 3,
      status: 'COMPLETED',
      isBye: false,
      nextMatchId: null,
      bracketSide: 'GRAND_FINAL',
      isGrandFinalReset: false,
      playerOneRegistrationId: 'reg-opp-champ',
      playerTwoRegistrationId: 'reg-de-p1',
      winnerRegistrationId: 'reg-de-p1',
      playerOneScore: 1,
      playerTwoScore: 2,
    },
    {
      id: 'm-de-gf2',
      bracketId: 'b-de',
      stageId: null,
      round: 4,
      status: 'COMPLETED',
      isBye: false,
      nextMatchId: null,
      bracketSide: 'GRAND_FINAL',
      isGrandFinalReset: true,
      playerOneRegistrationId: 'reg-opp-champ',
      playerTwoRegistrationId: 'reg-de-p1',
      winnerRegistrationId: 'reg-opp-champ',
      playerOneScore: 2,
      playerTwoScore: 0,
    },
    // Single-elim Playoff final loss inside GROUP_STAGE_PLAYOFFS
    {
      id: 'm-gsp-final',
      bracketId: 'b-gsp',
      stageId: 'stage-playoffs-2',
      round: 2,
      status: 'COMPLETED',
      isBye: false,
      nextMatchId: null,
      bracketSide: 'WINNERS',
      isGrandFinalReset: false,
      groupId: null,
      swissRoundId: null,
      roundRobinRoundId: null,
      playerOneRegistrationId: 'reg-gsp-p1',
      playerTwoRegistrationId: 'reg-opp-gsp',
      winnerRegistrationId: 'reg-opp-gsp',
      playerOneScore: 1,
      playerTwoScore: 2,
    },
  );

  const meExtended = await profilesService.getUnifiedPlayerProfile('user-1');
  assert.equal(
    meExtended.tournamentHistory.some((h) => h.tournamentId === 't-excluded-waitlist'),
    false,
    'WAITLISTED registration must never appear in tournamentHistory',
  );
  const deHist = meExtended.tournamentHistory.find((h) => h.tournamentId === 't-de-reset');
  assert.equal(deHist.result.outcome, 'RUNNER_UP');
  assert.equal(deHist.result.placement, 2);
  assert.equal(deHist.result.matchesPlayed, 2, 'BYE match must not count as matchesPlayed');
  assert.equal(deHist.result.wins, 1);
  assert.equal(deHist.result.losses, 1);

  const gspHist = meExtended.tournamentHistory.find((h) => h.tournamentId === 't-gsp-playoffs');
  assert.equal(gspHist.result.outcome, 'RUNNER_UP');
  assert.equal(gspHist.result.placement, 2, 'Group stage rank 1 must not override Playoff Final runner-up placement');

  // Check tentative cleanup vs completed preservation:
  // Check in user on Rocket League -> RL added; then withdraw -> RL tentative row deleted;
  // Disband/leave team-alpha -> valorant STILL preserved because t-val-1 completed!
  const rlReg = store.registrations.find((r) => r.id === 'reg-t3-rl')!;
  rlReg.checkInStatus = 'CHECKED_IN';
  const afterCheckInGames = await gamesPlayedService.syncPlayerGamesPlayed('pp-1');
  assert.ok(afterCheckInGames.some((g) => g.gameId === 'rocket-league'));

  rlReg.status = 'WITHDRAWN';
  const afterWithdrawGames = await gamesPlayedService.syncPlayerGamesPlayed('pp-1');
  assert.equal(
    afterWithdrawGames.some((g) => g.gameId === 'rocket-league'),
    false,
    'Withdrawn pre-completion tournament must remove tentative game',
  );

  // Fault tolerance check: throwing syncTournamentParticipants never rejects or throws
  const brokenGamesService = new GamesPlayedService({
    registration: {
      findMany: async () => {
        throw new Error('Simulated DB error');
      },
    },
  } as any);
  await brokenGamesService.syncTournamentParticipants('t-val-1');

  // Leave team-alpha & cancel solo t-val-1 reg edge check: completed hasCompletedTournament keeps valorant
  store.teamMembers.length = 0;
  const afterLeaveTeam = await gamesPlayedService.syncPlayerGamesPlayed('pp-1');
  assert.ok(afterLeaveTeam.some((g) => g.gameId === 'valorant'));
  console.log('✓ 4. GamesPlayed deduplication, tentative cleanup, completed preservation, PRIVACY root redaction, DE Reset & GSP History verified');

  // -------------------------------------------------------------------------
  // 5. Discord PKCE Consistency & Safe Diagnostic Logging Verification
  // -------------------------------------------------------------------------
  const capturedTokenPayloads: URLSearchParams[] = [];
  let tokenErrorMode: 'none' | 'invalid_grant' | 'me_unauthorized' = 'none';
  const diagFetch: HttpFetchLike = async (url: string, init?: RequestInit) => {
    if (url === 'https://discord.com/api/oauth2/token') {
      const params = new URLSearchParams(String(init?.body || ''));
      capturedTokenPayloads.push(params);
      if (tokenErrorMode === 'invalid_grant') {
        return {
          ok: false,
          status: 400,
          json: async () => ({
            error: 'invalid_grant',
            error_description: 'Invalid "code" in request.',
          }),
          text: async () =>
            JSON.stringify({
              error: 'invalid_grant',
              error_description: 'Invalid "code" in request.',
            }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          access_token: 'discord-secret-access-token-xyz',
          refresh_token: 'discord-secret-refresh-token-xyz',
          token_type: 'Bearer',
        }),
        text: async () => '',
      };
    }
    if (url === 'https://discord.com/api/users/@me') {
      if (tokenErrorMode === 'me_unauthorized') {
        return {
          ok: false,
          status: 401,
          json: async () => ({ code: 0, message: '401: Unauthorized' }),
          text: async () => JSON.stringify({ code: 0, message: '401: Unauthorized' }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: 'discord-pkce-uid-1',
          username: 'pkce_user',
          global_name: 'PKCE User',
        }),
        text: async () => '',
      };
    }
    throw new Error(`Unexpected diagFetch URL: ${url}`);
  };

  const diagLinkingService = new AccountLinkingService(prisma, undefined, diagFetch);
  const capturedWarns: string[] = [];
  (diagLinkingService as any).logger = {
    log: () => {},
    warn: (msg: any) => capturedWarns.push(String(msg)),
    error: (msg: any) => capturedWarns.push(String(msg)),
  };

  // Verify PKCE code_challenge matches SHA-256(code_verifier) and redirect_uri matches
  const pkceInit = await diagLinkingService.initiateLink('user-3', 'discord', {
    clientType: 'web',
    webOrigin: 'https://bractrac.test',
  });
  const pkceLaunch = await diagLinkingService.launchLink(
    'discord',
    new URL(pkceInit.launchUrl).searchParams.get('ticket')!,
  );
  const pkceAuthUrl = new URL(pkceLaunch.authorizationUrl);
  const sentChallenge = pkceAuthUrl.searchParams.get('code_challenge')!;
  const sentChallengeMethod = pkceAuthUrl.searchParams.get('code_challenge_method')!;
  const sentRedirectUri = pkceAuthUrl.searchParams.get('redirect_uri')!;
  const sentState = pkceAuthUrl.searchParams.get('state')!;
  assert.equal(sentChallengeMethod, 'S256');
  assert.ok(sentChallenge.length >= 43);

  // Trigger 400 invalid_grant on token exchange and capture safe diagnostic log
  tokenErrorMode = 'invalid_grant';
  const tokenFailRes = await diagLinkingService.handleCallback(
    'discord',
    { code: 'secret-one-time-auth-code-111', state: sentState },
    `bt_oauth_nonce=${pkceLaunch.browserNonce}`,
  );
  assert.equal(tokenFailRes.success, false);
  assert.equal(tokenFailRes.errorCode, 'invalid_callback');
  assert.equal(capturedTokenPayloads.length, 1);

  const tokenParams = capturedTokenPayloads[0];
  assert.equal(tokenParams.get('client_id'), process.env.DISCORD_CLIENT_ID);
  assert.equal(tokenParams.get('client_secret'), process.env.DISCORD_CLIENT_SECRET);
  assert.equal(tokenParams.get('grant_type'), 'authorization_code');
  assert.equal(tokenParams.get('redirect_uri'), sentRedirectUri);
  const sentVerifier = tokenParams.get('code_verifier')!;
  assert.ok(sentVerifier.length >= 43);
  assert.equal(
    crypto.createHash('sha256').update(sentVerifier).digest('base64url'),
    sentChallenge,
    'Token exchange code_verifier must match authorize code_challenge via S256',
  );

  const joinedTokenFailLogs = capturedWarns.join('\n');
  assert.ok(joinedTokenFailLogs.includes('"httpStatus":400'));
  assert.ok(joinedTokenFailLogs.includes('"error":"invalid_grant"'));
  assert.ok(joinedTokenFailLogs.includes('"errorDescription":"Invalid \\"code\\" in request."'));
  assert.ok(joinedTokenFailLogs.includes('stage=provider_verification'));
  assert.ok(!joinedTokenFailLogs.includes('secret-one-time-auth-code-111'));
  assert.ok(!joinedTokenFailLogs.includes(process.env.DISCORD_CLIENT_SECRET!));
  assert.ok(!joinedTokenFailLogs.includes(sentVerifier));
  assert.ok(!joinedTokenFailLogs.includes(sentState));
  assert.ok(!joinedTokenFailLogs.includes(pkceLaunch.browserNonce));

  // Trigger 401 on /users/@me and verify safe diagnostic log without access_token
  capturedWarns.length = 0;
  tokenErrorMode = 'me_unauthorized';
  const meFailInit = await diagLinkingService.initiateLink('user-3', 'discord', {
    clientType: 'mobile',
    redirectUri: 'bractrac://oauth/callback',
  });
  const meFailLaunch = await diagLinkingService.launchLink(
    'discord',
    new URL(meFailInit.launchUrl).searchParams.get('ticket')!,
  );
  const meFailState = new URL(meFailLaunch.authorizationUrl).searchParams.get('state')!;
  const meFailRes = await diagLinkingService.handleCallback(
    'discord',
    { code: 'secret-one-time-auth-code-222', state: meFailState },
    `bt_oauth_nonce=${meFailLaunch.browserNonce}`,
  );
  assert.equal(meFailRes.success, false);
  const joinedMeFailLogs = capturedWarns.join('\n');
  assert.ok(joinedMeFailLogs.includes('"stage":"user_identity"'));
  assert.ok(joinedMeFailLogs.includes('"httpStatus":401'));
  assert.ok(joinedMeFailLogs.includes('"discordCode":0'));
  assert.ok(joinedMeFailLogs.includes('"discordMessage":"401: Unauthorized"'));
  assert.ok(!joinedMeFailLogs.includes('discord-secret-access-token-xyz'));
  assert.ok(!joinedMeFailLogs.includes('discord-secret-refresh-token-xyz'));
  assert.ok(!joinedMeFailLogs.includes('secret-one-time-auth-code-222'));
  assert.ok(!joinedMeFailLogs.includes(process.env.DISCORD_CLIENT_SECRET!));

  // Verify csrf_mismatch emits stage=session_validation log without leaking raw state/cookie
  capturedWarns.length = 0;
  const csrfDiagInit = await diagLinkingService.initiateLink('user-3', 'discord', {
    clientType: 'mobile',
    redirectUri: 'bractrac://oauth/callback',
  });
  const csrfDiagLaunch = await diagLinkingService.launchLink(
    'discord',
    new URL(csrfDiagInit.launchUrl).searchParams.get('ticket')!,
  );
  const csrfDiagState = new URL(csrfDiagLaunch.authorizationUrl).searchParams.get('state')!;
  const csrfDiagRes = await diagLinkingService.handleCallback(
    'discord',
    { code: 'secret-one-time-auth-code-333', state: csrfDiagState },
  );
  assert.equal(csrfDiagRes.success, false);
  assert.equal(csrfDiagRes.errorCode, 'csrf_mismatch');
  const joinedCsrfLogs = capturedWarns.join('\n');
  assert.ok(joinedCsrfLogs.includes('"stage":"session_validation"'));
  assert.ok(joinedCsrfLogs.includes('"errorCode":"csrf_mismatch"'));
  assert.ok(joinedCsrfLogs.includes('"reason":"missing_bt_oauth_nonce_cookie"'));
  assert.ok(!joinedCsrfLogs.includes(csrfDiagState));
  assert.ok(!joinedCsrfLogs.includes('secret-one-time-auth-code-333'));
  console.log('✓ 5. Discord PKCE S256 matching & safe non-secret diagnostic logging verified');

  // -------------------------------------------------------------------------
  // 6. Discord HTTP 429 Rate Limit, Retry-After, User-Agent & Replay Regression Tests
  // -------------------------------------------------------------------------
  let tokenCallCount = 0;
  let meCallCount = 0;
  let rateLimitScenario:
    | 'token_429_retry_after'
    | 'token_429_http_date'
    | 'token_429_reset_after_json'
    | 'me_429_retry_after' = 'token_429_retry_after';
  const capturedUserAgents: string[] = [];

  const rateLimitFetch: HttpFetchLike = async (url: string, init?: RequestInit) => {
    const hdrs = (init?.headers || {}) as Record<string, string>;
    if (hdrs['User-Agent']) {
      capturedUserAgents.push(hdrs['User-Agent']);
    }
    if (url === 'https://discord.com/api/oauth2/token') {
      tokenCallCount += 1;
      if (rateLimitScenario === 'token_429_retry_after') {
        return {
          ok: false,
          status: 429,
          headers: {
            get: (name: string) => {
              const lower = name.toLowerCase();
              if (lower === 'retry-after') return '17';
              if (lower === 'cf-ray') return 'a695e72d4909f549-SIN';
              if (lower === 'x-ratelimit-global') return 'true';
              return null;
            },
          },
          json: async () => ({
            message: 'You are being blocked from accessing our API temporarily due to exceeding global rate limits.',
            global: true,
          }),
          text: async () =>
            'You are being blocked from accessing our API temporarily due to exceeding global rate limits.',
        };
      }
      if (rateLimitScenario === 'token_429_http_date') {
        const futureDate = new Date(Date.now() + 25_000).toUTCString();
        return {
          ok: false,
          status: 429,
          headers: {
            get: (name: string) => (name.toLowerCase() === 'retry-after' ? futureDate : null),
          },
          json: async () => ({}),
          text: async () => 'Too Many Requests',
        };
      }
      if (rateLimitScenario === 'token_429_reset_after_json') {
        return {
          ok: false,
          status: 429,
          headers: {
            get: (name: string) =>
              name.toLowerCase() === 'x-ratelimit-reset-after' ? '8.2' : null,
          },
          json: async () => ({ retry_after: 12 }),
          text: async () => JSON.stringify({ retry_after: 12 }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ access_token: 'discord-temp-access-token', token_type: 'Bearer' }),
        text: async () => '',
      };
    }
    if (url === 'https://discord.com/api/users/@me') {
      meCallCount += 1;
      if (rateLimitScenario === 'me_429_retry_after') {
        return {
          ok: false,
          status: 429,
          headers: {
            get: (name: string) => (name.toLowerCase() === 'retry-after' ? '14' : null),
          },
          json: async () => ({ message: '429: Too Many Requests', retry_after: 14 }),
          text: async () => JSON.stringify({ message: '429: Too Many Requests', retry_after: 14 }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ id: 'discord-ok-1', username: 'user_ok' }),
        text: async () => '',
      };
    }
    throw new Error(`Unexpected rateLimitFetch URL: ${url}`);
  };

  const rlLinkingService = new AccountLinkingService(prisma, undefined, rateLimitFetch);
  const rlWarns: string[] = [];
  (rlLinkingService as any).logger = {
    log: () => {},
    warn: (msg: any) => rlWarns.push(String(msg)),
    error: (msg: any) => rlWarns.push(String(msg)),
  };

  // 6a. Token endpoint HTTP 429 with numeric Retry-After: single call (no retries), rate_limited + retryAfterSeconds, replay blocked, popup NOT auto-closed
  const rlInit1 = await rlLinkingService.initiateLink('user-3', 'discord', {
    clientType: 'web',
    webOrigin: 'https://bractrac.test',
  });
  const rlLaunch1 = await rlLinkingService.launchLink(
    'discord',
    new URL(rlInit1.launchUrl).searchParams.get('ticket')!,
  );
  const rlState1 = new URL(rlLaunch1.authorizationUrl).searchParams.get('state')!;
  const rlRes1 = await rlLinkingService.handleCallback(
    'discord',
    { code: 'rl-code-1', state: rlState1 },
    `bt_oauth_nonce=${rlLaunch1.browserNonce}`,
  );
  assert.equal(tokenCallCount, 1, 'Discord token endpoint must be called once with zero retry loops');
  assert.equal(rlRes1.success, false);
  assert.equal(rlRes1.errorCode, 'rate_limited');
  assert.equal(rlRes1.retryAfterSeconds, 17);
  assert.ok(rlRes1.errorMessage?.includes('17 seconds'));
  assert.ok(capturedUserAgents.length === 1 && capturedUserAgents[0].startsWith('BracTrac/1.0'));
  assert.ok(rlWarns.join('\n').includes('"retryAfterSeconds":17'));
  assert.ok(rlWarns.join('\n').includes('"cfRay":"a695e72d4909f549-SIN"'));

  // Replay with the same state after 429 MUST still be blocked by PostgreSQL consumedAt guard without hitting Discord again
  const rlReplay1 = await rlLinkingService.handleCallback(
    'discord',
    { code: 'rl-code-1', state: rlState1 },
    `bt_oauth_nonce=${rlLaunch1.browserNonce}`,
  );
  assert.equal(rlReplay1.success, false);
  assert.equal(rlReplay1.errorCode, 'expired_or_replayed_state');
  assert.equal(tokenCallCount, 1, 'Replayed state must not call Discord token endpoint again');

  // Web error HTML must carry rate_limited + retryAfterSeconds AND must NOT auto-close popup on error
  const rlHtml = rlLinkingService.renderWebCallbackHtml(rlRes1);
  assert.ok(rlHtml.includes('"error":"rate_limited"'));
  assert.ok(rlHtml.includes('"retryAfterSeconds":17'));
  assert.ok(rlHtml.includes('DISCORD Temporarily Rate-Limited'));
  assert.equal(
    rlHtml.includes('setTimeout(function () {\n        try { window.close(); }'),
    false,
    'Failed OAuth popup must not auto-close silently',
  );

  // Success HTML continues to auto-close after postMessage
  const okHtml = rlLinkingService.renderWebCallbackHtml({
    success: true,
    provider: 'DISCORD',
    webOrigin: 'https://bractrac.test',
    account: { provider: 'DISCORD', connected: true },
  });
  assert.ok(okHtml.includes('window.close();'));

  // 6b. HTTP-date Retry-After parsing & X-RateLimit-Reset-After fractional fallback
  rateLimitScenario = 'token_429_http_date';
  const rlInit2 = await rlLinkingService.initiateLink('user-3', 'discord', {
    clientType: 'mobile',
    redirectUri: 'bractrac://oauth/callback',
  });
  const rlLaunch2 = await rlLinkingService.launchLink(
    'discord',
    new URL(rlInit2.launchUrl).searchParams.get('ticket')!,
  );
  const rlState2 = new URL(rlLaunch2.authorizationUrl).searchParams.get('state')!;
  const rlRes2 = await rlLinkingService.handleCallback(
    'discord',
    { code: 'rl-code-2', state: rlState2 },
    `bt_oauth_nonce=${rlLaunch2.browserNonce}`,
  );
  assert.equal(rlRes2.errorCode, 'rate_limited');
  assert.ok(
    typeof rlRes2.retryAfterSeconds === 'number' &&
      rlRes2.retryAfterSeconds >= 20 &&
      rlRes2.retryAfterSeconds <= 26,
    `Expected HTTP-date Retry-After ~25s, got ${rlRes2.retryAfterSeconds}`,
  );

  // 6c. Controller propagation for Android deep link (rate_limited + retryAfterSeconds) and JSON (429 + Retry-After header)
  const rlController = new ConnectedAccountsController(rlLinkingService);
  let mobileRedirectTarget = '';
  const mockMobileRes: any = {
    clearCookie: () => {},
    setHeader: () => {},
    redirect: (_code: number, target: string) => {
      mobileRedirectTarget = target;
      return target;
    },
  };
  rateLimitScenario = 'token_429_reset_after_json';
  const rlInitMobile = await rlLinkingService.initiateLink('user-3', 'discord', {
    clientType: 'mobile',
    redirectUri: 'bractrac://oauth/callback',
  });
  const rlLaunchMobile = await rlLinkingService.launchLink(
    'discord',
    new URL(rlInitMobile.launchUrl).searchParams.get('ticket')!,
  );
  await rlController.handleCallback(
    'discord',
    {
      code: 'rl-code-mobile',
      state: new URL(rlLaunchMobile.authorizationUrl).searchParams.get('state')!,
    },
    { headers: { cookie: `bt_oauth_nonce=${rlLaunchMobile.browserNonce}` } } as any,
    mockMobileRes,
  );
  const parsedMobileRedirect = new URL(mobileRedirectTarget);
  assert.equal(parsedMobileRedirect.searchParams.get('provider'), 'discord');
  assert.equal(parsedMobileRedirect.searchParams.get('status'), 'error');
  assert.equal(parsedMobileRedirect.searchParams.get('error'), 'rate_limited');
  assert.equal(parsedMobileRedirect.searchParams.get('retryAfterSeconds'), '9');
  assert.ok(parsedMobileRedirect.searchParams.get('message')?.includes('9 seconds'));

  // 6d. /users/@me HTTP 429 returns rate_limited + User-Agent + single call + JSON 429 header
  rateLimitScenario = 'me_429_retry_after';
  const rlInitJson = await rlLinkingService.initiateLink('user-3', 'discord', {
    clientType: 'web',
    webOrigin: 'https://bractrac.test',
  });
  const rlLaunchJson = await rlLinkingService.launchLink(
    'discord',
    new URL(rlInitJson.launchUrl).searchParams.get('ticket')!,
  );
  const jsonRespHeaders: Record<string, string> = {};
  let jsonRespStatus = 0;
  let jsonRespBody: any = null;
  const mockJsonRes: any = {
    clearCookie: () => {},
    setHeader: (k: string, v: string) => {
      jsonRespHeaders[k] = v;
    },
    status: (code: number) => {
      jsonRespStatus = code;
      return mockJsonRes;
    },
    json: (body: any) => {
      jsonRespBody = body;
      return body;
    },
  };
  await rlController.handleCallback(
    'discord',
    {
      code: 'rl-code-me',
      state: new URL(rlLaunchJson.authorizationUrl).searchParams.get('state')!,
    },
    {
      headers: {
        cookie: `bt_oauth_nonce=${rlLaunchJson.browserNonce}`,
        accept: 'application/json',
      },
    } as any,
    mockJsonRes,
  );
  assert.equal(meCallCount, 1, 'Discord /users/@me must be called once with no retry loop');
  assert.equal(jsonRespStatus, 429);
  assert.equal(jsonRespHeaders['Retry-After'], '14');
  assert.equal(jsonRespBody?.errorCode, 'rate_limited');
  assert.equal(jsonRespBody?.retryAfterSeconds, 14);
  assert.ok(capturedUserAgents.every((ua) => ua.startsWith('BracTrac/1.0')));
  console.log('✓ 6. Discord HTTP 429, Retry-After parsing, User-Agent, mobile/Web/JSON propagation & replay protection verified');

  console.log('ALL PLAYER IDENTITY PHASE 1 VERIFICATIONS PASSED.');
}

runTests().catch((err) => {
  console.error('Player Identity Phase 1 verification failed:', err);
  process.exit(1);
});
