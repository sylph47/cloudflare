import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  normalizeUnifiedPlayerProfile,
  sanitizeUpdatePlayerProfilePayload,
  parseOAuthCallbackMessage,
  mapOAuthErrorMessage,
  resolveShareProfileUrl,
  openOAuthLinkPopup,
} from "../src/services/api/playerProfile.service";
import { uploadService } from "../src/services/api/upload.service";
import { authService } from "../src/services/api/auth.service";
import { apiClient, setAuthTokens, clearAuthTokens } from "../src/api/client";
import { parseAppRouteFromUrl } from "../src/utils/routeParser";
import { PlayerIdentityHeader } from "../src/components/profile/PlayerIdentityHeader";
import { GamesPlayedSection } from "../src/components/profile/GamesPlayedSection";
import { PlayerTeamsSection } from "../src/components/profile/PlayerTeamsSection";
import { ConnectedAccountsSection } from "../src/components/profile/ConnectedAccountsSection";
import { TournamentHistorySection } from "../src/components/profile/TournamentHistorySection";
import { PlayerProfileEditModal } from "../src/components/profile/PlayerProfileEditModal";

async function runVerification() {
  const meRaw = {
    identity: {
      playerId: "pp-uuid-1",
      userId: "user-uuid-1",
      avatar: "https://cdn.example.com/avatar.png",
      displayName: "Kaustubh",
      username: "kaustubh",
      accountStatus: "ACTIVE",
      isVerified: true,
      isEmailVerified: true,
      visibility: "PUBLIC",
      country: "India",
      state: "Karnataka",
      city: "Bengaluru",
      bio: "Competitive tactical shooter player",
      preferredPlatforms: ["PC"],
      slug: "kaustubh",
      canonicalUrl: "http://localhost:3000/players/kaustubh",
      shareUrl: "http://localhost:3000/players/kaustubh",
    },
    connectedAccounts: {
      linked: [
        {
          provider: "DISCORD",
          connected: true,
          externalUserId: "12345",
          username: "kaustubh#0001",
          displayName: "Kaustubh",
          avatarUrl: null,
          verifiedAt: "2026-12-01T10:00:00Z",
          configured: true,
        },
      ],
      providers: {
        DISCORD: {
          provider: "DISCORD",
          connected: true,
          externalUserId: "12345",
          username: "kaustubh#0001",
          displayName: "Kaustubh",
          avatarUrl: null,
          verifiedAt: "2026-12-01T10:00:00Z",
          configured: true,
        },
        STEAM: {
          provider: "STEAM",
          connected: false,
          externalUserId: null,
          username: null,
          displayName: null,
          avatarUrl: null,
          verifiedAt: null,
          configured: true,
        },
      },
    },
    gamesPlayed: [
      { gameId: "valorant", icon: "Swords", tournamentsCount: 3 },
      { gameId: "valorant", icon: "Swords", tournamentsCount: 3 }, // duplicate guard
      { gameId: "chess", icon: "Crown", tournamentsCount: 1 },
    ],
    teams: {
      isIndependentCompetitor: false,
      competitorStatus: "TEAM_ROSTER",
      activeTeams: [
        {
          teamId: "team-1",
          name: "Apex Vanguard",
          tag: "APX",
          logo: null,
          status: "ACTIVE",
          role: "CAPTAIN",
          memberCount: 2,
          roster: [
            { playerId: "pp-uuid-1", displayName: "Kaustubh", username: "kaustubh", avatar: null, role: "CAPTAIN" },
          ],
        },
      ],
    },
    tournamentHistory: [
      {
        tournamentId: "tourney-1",
        name: "Winter Masters 2026",
        slug: "winter-masters-2026",
        gameId: "valorant",
        gameIcon: "Swords",
        format: "DOUBLE_ELIMINATION",
        type: "TEAM",
        tournamentStatus: "COMPLETED",
        participationType: "TEAM",
        team: { teamId: "team-1", name: "Apex Vanguard", tag: "APX", logo: null },
        result: {
          outcome: "CHAMPION",
          placement: 1,
          isChampion: true,
          matchesPlayed: 4,
          wins: 4,
          losses: 0,
          draws: 0,
        },
      },
    ],
  };

  // 1. Verify normalizeUnifiedPlayerProfile for self & public & private redaction
  const normalizedMe = normalizeUnifiedPlayerProfile(meRaw, { isPublicView: false });
  assert.strictEqual(normalizedMe.identity.displayName, "Kaustubh");
  assert.strictEqual(normalizedMe.identity.username, "kaustubh");
  assert.strictEqual(normalizedMe.gamesPlayed.length, 2, "Duplicate gameId should be deduplicated");
  assert.strictEqual(normalizedMe.gamesPlayed[0].gameId, "valorant");
  assert.strictEqual(normalizedMe.teams.isIndependentCompetitor, false);
  assert.strictEqual(normalizedMe.teams.primaryTeam?.tag, "APX");
  assert.strictEqual(normalizedMe.tournamentHistory[0].result.placement, 1);

  const privateRaw = {
    ...meRaw,
    identity: { ...meRaw.identity, visibility: "PRIVATE" },
  };
  const normalizedPrivatePublic = normalizeUnifiedPlayerProfile(privateRaw, {
    isPublicView: true,
  });
  assert.strictEqual(normalizedPrivatePublic.isPrivateRedacted, true);
  assert.strictEqual(normalizedPrivatePublic.identity.bio, null);
  assert.strictEqual(normalizedPrivatePublic.identity.city, null);
  assert.strictEqual(normalizedPrivatePublic.connectedAccounts.linked.length, 0);
  assert.strictEqual(normalizedPrivatePublic.gamesPlayed.length, 0);
  assert.strictEqual(normalizedPrivatePublic.teams.isIndependentCompetitor, true);
  assert.strictEqual(normalizedPrivatePublic.tournamentHistory.length, 0);

  // 2. Verify updateMyProfile payload sanitization strips favoriteGames
  {
    const dirtyInput: any = {
      displayName: "  NewName  ",
      bio: "  Bio text ",
      city: "Delhi",
      state: "DL",
      country: "India",
      visibility: "PRIVATE",
      preferredPlatforms: ["PC", "  "],
      favoriteGames: ["valorant", "cs2"],
    };
    const sanitized = sanitizeUpdatePlayerProfilePayload(dirtyInput);
    assert.strictEqual(sanitized.displayName, "NewName");
    assert.strictEqual(sanitized.bio, "Bio text");
    assert.strictEqual(sanitized.visibility, "PRIVATE");
    assert.deepStrictEqual(sanitized.preferredPlatforms, ["PC"]);
    assert.strictEqual("favoriteGames" in sanitized, false, "favoriteGames must NEVER be sent");
  }

  // 3. Verify OAuth callback postMessage security checks & error mapping
  {
    const expectedOrigin = "https://bractrac.onrender.com";

    const badOrigin = parseOAuthCallbackMessage(
      {
        origin: "https://evil.example.com",
        data: { type: "OAUTH_AUTH_SUCCESS", provider: "DISCORD", account: {} },
      },
      expectedOrigin,
      "DISCORD"
    );
    assert.strictEqual(badOrigin.matched, false);

    const badProvider = parseOAuthCallbackMessage(
      {
        origin: expectedOrigin,
        data: { type: "OAUTH_AUTH_SUCCESS", provider: "STEAM", account: {} },
      },
      expectedOrigin,
      "DISCORD"
    );
    assert.strictEqual(badProvider.matched, false);

    const goodSuccess = parseOAuthCallbackMessage(
      {
        origin: expectedOrigin,
        data: {
          type: "OAUTH_AUTH_SUCCESS",
          provider: "DISCORD",
          account: { username: "kaus#1234" },
        },
      },
      expectedOrigin,
      "DISCORD"
    );
    assert.strictEqual(goodSuccess.matched, true);
    if (goodSuccess.matched) {
      assert.strictEqual(goodSuccess.status, "success");
      assert.strictEqual(goodSuccess.account.username, "kaus#1234");
    }

    const alreadyLinkedErr = parseOAuthCallbackMessage(
      {
        origin: expectedOrigin,
        data: {
          type: "OAUTH_AUTH_ERROR",
          provider: "STEAM",
          error: "account_already_linked",
        },
      },
      expectedOrigin,
      "STEAM"
    );
    assert.strictEqual(alreadyLinkedErr.matched, true);
    if (alreadyLinkedErr.matched && alreadyLinkedErr.status === "error") {
      assert.strictEqual(alreadyLinkedErr.errorCode, "account_already_linked");
      assert.ok(alreadyLinkedErr.message.includes("already linked"));
    }

    assert.ok(mapOAuthErrorMessage("provider_denied", null, "TWITCH").includes("cancelled"));

    const rateLimitedMsg = parseOAuthCallbackMessage(
      {
        origin: expectedOrigin,
        data: {
          type: "OAUTH_AUTH_ERROR",
          provider: "DISCORD",
          error: "rate_limited",
          retryAfterSeconds: 42,
        },
      },
      expectedOrigin,
      "DISCORD"
    );
    assert.strictEqual(rateLimitedMsg.matched, true);
    if (rateLimitedMsg.matched && rateLimitedMsg.status === "error") {
      assert.strictEqual(rateLimitedMsg.errorCode, "rate_limited");
      assert.strictEqual(rateLimitedMsg.retryAfterSeconds, 42);
      assert.ok(rateLimitedMsg.message.includes("42 seconds"));
    }

    assert.ok(
      mapOAuthErrorMessage("rate_limited", null, "DISCORD", 15).includes("15 seconds")
    );
  }

  // 4. Verify share URL resolution & routeParser
  {
    (globalThis as any).window = {
      location: {
        origin: "https://bractrac.pages.dev",
        hostname: "bractrac.pages.dev",
        pathname: "/players/kaustubh",
        search: "",
        hash: "",
      },
    };

    const resolved = resolveShareProfileUrl(
      "kaustubh",
      "http://localhost:3000/players/kaustubh"
    );
    assert.strictEqual(resolved, "https://bractrac.pages.dev/players/kaustubh");

    const route1 = parseAppRouteFromUrl();
    assert.strictEqual(route1.type, "player");
    assert.strictEqual(route1.identifier, "kaustubh");

    (globalThis as any).window.location.pathname = "/player/11111111-2222-3333-4444-555555555555";
    const route2 = parseAppRouteFromUrl();
    assert.strictEqual(route2.type, "player");
    assert.strictEqual(route2.identifier, "11111111-2222-3333-4444-555555555555");

    (globalThis as any).window.location.pathname = "/";
    (globalThis as any).window.location.search = "?player=pro_gamer";
    const route3 = parseAppRouteFromUrl();
    assert.strictEqual(route3.type, "player");
    assert.strictEqual(route3.identifier, "pro_gamer");

    delete (globalThis as any).window;
  }

  // 5. Verify FormData Content-Type stripping in interceptor + uploadUserAvatar 201/404/503/413 behavior
  {
    const handlers = (apiClient.interceptors.request as any).handlers || [];
    const activeHandler = handlers.find((h: any) => typeof h?.fulfilled === "function");
    assert.ok(activeHandler, "Axios request interceptor must be registered");

    const fd = new FormData();
    fd.append("file", new Blob(["avatar-bytes"], { type: "image/png" }), "avatar.png");
    const processedConfig = activeHandler.fulfilled({
      data: fd,
      headers: { "Content-Type": "application/json" },
    });
    assert.strictEqual(
      "Content-Type" in processedConfig.headers,
      false,
      "Request interceptor must delete Content-Type header for FormData uploads so boundary is set automatically"
    );
    assert.ok(processedConfig.headers["X-Request-ID"], "X-Request-ID header must still be attached");

    const originalPost = apiClient.post;
    try {
      // Case A: 201 Created hosted avatar URL (no Content-Type forced on request config)
      let capturedUrl = "";
      let capturedConfigHeaders: any = null;
      (apiClient as any).post = async (url: string, data: any, config: any) => {
        capturedUrl = url;
        capturedConfigHeaders = config?.headers;
        assert.ok(data instanceof FormData, "uploadUserAvatar must post FormData");
        return {
          data: {
            url: "https://api.bractrac.example/api/v1/uploads/avatars/user-1/avatar.png",
            fileId: "avatars/user-1/avatar.png",
            fileName: "avatar.png",
            mimeType: "image/png",
            size: 12,
          },
        };
      };
      const uploadedUrl = await uploadService.uploadUserAvatar(
        "user-1",
        new Blob(["avatar-bytes"], { type: "image/png" }),
        { allowLocalFallback: false }
      );
      assert.strictEqual(capturedUrl, "/uploads/avatar");
      assert.strictEqual(capturedConfigHeaders, undefined, "uploadFile must not hardcode Content-Type without boundary");
      assert.strictEqual(uploadedUrl, "https://api.bractrac.example/api/v1/uploads/avatars/user-1/avatar.png");

      // Case B: 404/503/413 rethrows cleanly when allowLocalFallback: false (never returns data: URI)
      for (const statusCode of [404, 503, 413]) {
        (apiClient as any).post = async () => {
          const err: any = new Error(`Upload failed (${statusCode})`);
          err.statusCode = statusCode;
          throw err;
        };
        let threwStatus: number | undefined;
        try {
          await uploadService.uploadUserAvatar(
            "user-1",
            new Blob(["avatar-bytes"], { type: "image/png" }),
            { allowLocalFallback: false }
          );
        } catch (err: any) {
          threwStatus = err.statusCode;
        }
        assert.strictEqual(threwStatus, statusCode, `uploadUserAvatar must propagate status ${statusCode}`);
      }
    } finally {
      (apiClient as any).post = originalPost;
    }
  }

  // 6. Verify OAuth pre-opened existingPopup lifecycle & message listeners
  {
    const listeners: Record<string, Function[]> = {};
    (globalThis as any).window = {
      location: { origin: "https://bractrac.pages.dev" },
      screenX: 0,
      screenY: 0,
      outerWidth: 1280,
      outerHeight: 800,
      addEventListener: (ev: string, fn: Function) => {
        listeners[ev] = listeners[ev] || [];
        listeners[ev].push(fn);
      },
      removeEventListener: (ev: string, fn: Function) => {
        listeners[ev] = (listeners[ev] || []).filter((f) => f !== fn);
      },
      open: () => null,
    };

    // Case A: existingPopup pre-closed triggers onCancel immediately
    let cancelled = false;
    openOAuthLinkPopup({
      provider: "DISCORD",
      launchUrl: "https://bractrac.onrender.com/api/v1/profile/player/connections/discord/launch",
      existingPopup: { closed: true } as any,
      onSuccess: () => {},
      onError: () => {},
      onCancel: () => {
        cancelled = true;
      },
    });
    assert.strictEqual(cancelled, true);

    // Case B: existingPopup active navigates via location.replace & validates postMessage origin
    let replacedUrl = "";
    let wasClosed = false;
    let linkedAccount: any = null;
    const mockPopup: any = {
      closed: false,
      location: {
        replace: (url: string) => {
          replacedUrl = url;
        },
      },
      close: () => {
        wasClosed = true;
        mockPopup.closed = true;
      },
    };

    const { dispose, blocked } = openOAuthLinkPopup({
      provider: "DISCORD",
      launchUrl: "https://bractrac.onrender.com/api/v1/profile/player/connections/discord/launch?session=abc",
      existingPopup: mockPopup,
      onSuccess: (acc) => {
        linkedAccount = acc;
      },
      onError: (msg) => {
        throw new Error(`Unexpected OAuth error: ${msg}`);
      },
    });

    assert.strictEqual(blocked, false);
    assert.ok(replacedUrl.includes("connections/discord/launch?session=abc"));

    // Simulate malicious message from wrong origin (must be ignored)
    for (const fn of listeners.message || []) {
      fn({
        origin: "https://attacker.example.com",
        data: { type: "OAUTH_AUTH_SUCCESS", provider: "DISCORD", account: { username: "evil" } },
      });
    }
    assert.strictEqual(linkedAccount, null);

    // Simulate genuine backend callback message
    for (const fn of listeners.message || []) {
      fn({
        origin: "https://bractrac.onrender.com",
        data: { type: "OAUTH_AUTH_SUCCESS", provider: "DISCORD", account: { username: "kaustubh#0001" } },
      });
    }
    assert.strictEqual(linkedAccount?.username, "kaustubh#0001");
    assert.strictEqual(wasClosed, true);
    dispose({ closePopup: true });

    // Case C: OAuth rate_limited error payload propagates errorCode + retryAfterSeconds cleanly to onError
    let errPopupClosed = false;
    let capturedErrMsg = "";
    let capturedErrCode: string | undefined;
    let capturedRetryAfter: number | null | undefined;
    const errPopup: any = {
      closed: false,
      location: { replace: () => {} },
      close: () => {
        errPopupClosed = true;
        errPopup.closed = true;
      },
    };
    const errHandle = openOAuthLinkPopup({
      provider: "DISCORD",
      launchUrl: "https://bractrac.onrender.com/api/v1/profile/player/connections/discord/launch?session=rl",
      existingPopup: errPopup,
      onSuccess: () => {
        throw new Error("Expected rate_limited error, got success");
      },
      onError: (msg, code, retryAfter) => {
        capturedErrMsg = msg;
        capturedErrCode = code;
        capturedRetryAfter = retryAfter;
      },
    });
    for (const fn of listeners.message || []) {
      fn({
        origin: "https://bractrac.onrender.com",
        data: {
          type: "OAUTH_AUTH_ERROR",
          provider: "DISCORD",
          error: "rate_limited",
          message: "Discord is temporarily rate-limiting authentication requests. Please wait about 30 seconds and try again.",
          retryAfterSeconds: 30,
        },
      });
    }
    assert.strictEqual(capturedErrCode, "rate_limited");
    assert.strictEqual(capturedRetryAfter, 30);
    assert.ok(capturedErrMsg.includes("30 seconds"));
    assert.strictEqual(errPopupClosed, true);
    errHandle.dispose({ closePopup: true });

    delete (globalThis as any).window;
  }

  // 7. React SSR render checks across all Player Profile UI components
  {
    const headerHtml = renderToStaticMarkup(
      React.createElement(PlayerIdentityHeader, {
        identity: normalizedMe.identity,
        isOwnProfile: true,
        isPrivateRedacted: false,
        onEditClick: () => {},
        onToggleVisibility: () => {},
        onOpenPublicView: () => {},
      })
    );
    assert.ok(headerHtml.includes("Kaustubh"));
    assert.ok(headerHtml.includes("@kaustubh"));
    assert.ok(headerHtml.includes("flex-col lg:flex-row"));

    // GamesPlayedSection: displays emblems + count ONLY, NO game names as visible text
    const gamesHtml = renderToStaticMarkup(
      React.createElement(GamesPlayedSection, { gamesPlayed: normalizedMe.gamesPlayed })
    );
    const gamesVisibleText = gamesHtml.replace(/<[^>]+>/g, " ").toLowerCase();
    assert.ok(gamesHtml.includes('data-game-played-id="valorant"'));
    assert.ok(gamesHtml.includes("3×"));
    assert.strictEqual(gamesVisibleText.includes("valorant"), false, "Game name must NOT be shown as text");
    assert.strictEqual(gamesVisibleText.includes("chess"), false, "Game name must NOT be shown as text");

    // Teams section: active roster & independent competitor state
    const teamRosterHtml = renderToStaticMarkup(
      React.createElement(PlayerTeamsSection, { teams: normalizedMe.teams })
    );
    assert.ok(teamRosterHtml.includes("Apex Vanguard"));
    assert.ok(teamRosterHtml.includes("[APX]"));
    assert.ok(teamRosterHtml.includes("grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"));

    const independentHtml = renderToStaticMarkup(
      React.createElement(PlayerTeamsSection, {
        teams: {
          isIndependentCompetitor: true,
          competitorStatus: "INDEPENDENT_COMPETITOR",
          activeTeams: [],
          primaryTeam: null,
        },
      })
    );
    assert.ok(independentHtml.includes("Independent Competitor"));

    // ConnectedAccountsSection: own shows all 4 providers; public hides unlinked providers
    const ownConnHtml = renderToStaticMarkup(
      React.createElement(ConnectedAccountsSection, {
        connectedAccounts: normalizedMe.connectedAccounts,
        isOwnProfile: true,
      })
    );
    assert.ok(ownConnHtml.includes('data-provider="DISCORD"'));
    assert.ok(ownConnHtml.includes('data-provider="STEAM"'));
    assert.ok(ownConnHtml.includes('data-provider="TWITCH"'));
    assert.ok(ownConnHtml.includes('data-provider="GOOGLE"'));

    const publicConnHtml = renderToStaticMarkup(
      React.createElement(ConnectedAccountsSection, {
        connectedAccounts: normalizedMe.connectedAccounts,
        isOwnProfile: false,
      })
    );
    assert.ok(publicConnHtml.includes('data-provider="DISCORD"'));
    assert.strictEqual(publicConnHtml.includes('data-provider="STEAM"'), false);

    // TournamentHistorySection & PlayerProfileEditModal
    const historyHtml = renderToStaticMarkup(
      React.createElement(TournamentHistorySection, {
        history: normalizedMe.tournamentHistory,
        onSelectTournament: () => {},
      })
    );
    assert.ok(historyHtml.includes("Winter Masters 2026"));
    assert.ok(historyHtml.includes("Champion · #1"));
    assert.ok(historyHtml.includes("4W-0L"));

    const editModalHtml = renderToStaticMarkup(
      React.createElement(PlayerProfileEditModal, {
        isOpen: true,
        identity: normalizedMe.identity,
        onClose: () => {},
        onSave: async () => {},
      })
    );
    assert.ok(editModalHtml.includes("Edit Player Profile"));
    assert.ok(editModalHtml.includes("max-w-2xl"));
    assert.ok(editModalHtml.includes('accept="image/png,image/jpeg,image/webp,image/gif"'));
  }

  // 8. Static regression checks on new profile UI files
  {
    const profileFiles = [
      "src/components/profile/PlayerIdentityHeader.tsx",
      "src/components/profile/PlayerProfileEditModal.tsx",
      "src/components/profile/ConnectedAccountsSection.tsx",
      "src/components/profile/GamesPlayedSection.tsx",
      "src/components/profile/PlayerTeamsSection.tsx",
      "src/components/profile/TournamentHistorySection.tsx",
      "src/components/profile/UnifiedPlayerProfileView.tsx",
      "src/components/profile/GameLogoIcon.tsx",
    ];

    const forbiddenTerms = [
      "Competitor Titles",
      "favoriteGames",
      "eloRating",
      "Diamond",
      "Global Rank",
      "Regional Rank",
      "Achievements",
    ];

    for (const relPath of profileFiles) {
      const content = fs.readFileSync(path.resolve(process.cwd(), relPath), "utf8");
      for (const term of forbiddenTerms) {
        assert.strictEqual(
          content.includes(term),
          false,
          `Forbidden concept "${term}" found in ${relPath}`
        );
      }
    }
  }

  // 9. Verify authService.getCurrentUser hydrates avatarUrl from /profile/me if /auth/me photoUrl is null
  {
    const store = new Map<string, string>();
    (globalThis as any).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      },
      dispatchEvent: () => true,
    };
    (globalThis as any).localStorage = (globalThis as any).window.localStorage;
    setAuthTokens("mock-jwt-token");

    const originalGet = apiClient.get;
    try {
      (apiClient as any).get = async (url: string) => {
        if (url === "/auth/me") {
          return {
            data: {
              id: "user-uuid-1",
              email: "kaustubh@bractrac.test",
              displayName: "Kaustubh",
              username: "kaustubh",
              role: "PLAYER",
              photoUrl: null,
            },
          };
        }
        if (url === "/profile/me") {
          return {
            data: {
              player: {
                id: "pp-uuid-1",
                avatar: "https://cdn.example.com/persisted-avatar.png",
              },
            },
          };
        }
        throw new Error(`Unexpected GET ${url}`);
      };

      const restored = await authService.getCurrentUser();
      assert.ok(restored, "getCurrentUser must resolve user");
      assert.strictEqual(
        restored!.avatarUrl,
        "https://cdn.example.com/persisted-avatar.png",
        "Restored user must carry persisted player profile avatar across sessions"
      );
      assert.strictEqual(restored!.playerProfileId, "pp-uuid-1");
    } finally {
      (apiClient as any).get = originalGet;
      clearAuthTokens();
      delete (globalThis as any).localStorage;
      delete (globalThis as any).window;
    }
  }

  console.log("PASS: Web Player Profile Phase 2A verification checks succeeded.");
}

runVerification().catch((err) => {
  console.error("FAIL:", err);
  process.exit(1);
});

