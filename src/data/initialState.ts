/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BracTracState, BracketChampState, UserRole } from "../types";

export const getDevUser = () => {
  const isDev = !!(
    (typeof process !== "undefined" && (process.env?.NODE_ENV === "development" || process.env?.NODE_ENV === "test")) ||
    ((import.meta as any).env?.DEV)
  );

  if (isDev) {
    return {
      id: "user-developer-kau",
      name: "Kau",
      email: "kau@dev.gg",
      role: UserRole.DEVELOPER,
      passwordHash: "8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92", // "123456"
      avatarUrl: "https://api.dicebear.com/7.x/adventurer/svg?seed=Kau",
      wins: 0,
      losses: 0,
      tournamentsPlayedCount: 0,
      username: "kau",
      country: "GG",
      bio: "Internal Platform Developer",
      joinedDate: new Date().toISOString(),
      currentRole: "Platform Developer",
      platformRoles: ["DEVELOPER", "ORGANIZER"]
    };
  }
  return null;
};

export const getInitialState = (): BracTracState => {
  const devUser = getDevUser();
  return {
    currentUser: null,
    users: devUser ? [devUser as any] : [],
    teams: [],
    tournaments: [],
    systemLogs: [
      "BracTrac fully loaded on client runtime. No active session identified."
    ],
    notifications: [],
    auditLogs: [
      {
        id: "audit-init-1",
        timestamp: new Date(Date.now() - 3600000 * 3).toISOString(),
        user: "organizer@bractrac.com",
        action: "User Registration",
        entity: "User",
        entityId: "user-organizer-1",
        ipPlaceholder: "192.168.1.12",
        devicePlaceholder: "Chrome 125 / macOS"
      },
      {
        id: "audit-init-2",
        timestamp: new Date(Date.now() - 3600000 * 2).toISOString(),
        user: "organizer@bractrac.com",
        action: "Login",
        entity: "User",
        entityId: "user-organizer-1",
        ipPlaceholder: "192.168.1.12",
        devicePlaceholder: "Chrome 125 / macOS"
      },
      {
        id: "audit-init-3",
        timestamp: new Date(Date.now() - 3600000).toISOString(),
        user: "organizer@bractrac.com",
        action: "Tournament Creation",
        entity: "Tournament",
        entityId: "t-1",
        ipPlaceholder: "192.168.1.12",
        devicePlaceholder: "Chrome 125 / macOS"
      }
    ]
  };
};

export const loadState = (): BracTracState => {
  try {
    const saved = localStorage.getItem("bracket_champ_state");
    if (saved) {
      const parsed = JSON.parse(saved);
      // Verify parsed integrity
      if (parsed && typeof parsed === "object") {
        let currentUser = parsed.currentUser !== undefined ? parsed.currentUser : null;
        
        // Safety validation for the currentUser session object to prevent corrupted state crashes
        if (currentUser && (typeof currentUser !== "object" || !currentUser.id || !currentUser.email)) {
          console.warn("Corrupted or invalid currentUser session detected in storage. Safely logging out.");
          currentUser = null;
        }

        if (currentUser && currentUser.email?.toLowerCase() === "kau@dev.gg") {
          currentUser.role = UserRole.DEVELOPER;
          currentUser.platformRoles = [UserRole.DEVELOPER, UserRole.ORGANIZER];
        }

        const loadedTournaments = Array.isArray(parsed.tournaments) ? parsed.tournaments : [];
        const migratedTournaments = loadedTournaments.map((t: any) => {
          const ownerId = t.ownerId || "user-organizer-1";
          const ownerName = t.ownerName || t.organizerName || "Organizer";
          const staff = Array.isArray(t.staff) ? t.staff : [
            {
              userId: ownerId,
              userName: ownerName,
              role: "OWNER",
              assignedAt: t.startDate || new Date().toISOString()
            }
          ];
          return {
            ...t,
            tournamentType: t.tournamentType || (t.type === "Team" ? "TEAM" : "INDIVIDUAL"),
            ownerId,
            ownerName,
            staff,
            season: t.season || "Season 2026",
            participantPlacements: t.participantPlacements || undefined
          };
        });

        const loadedTeams = Array.isArray(parsed.teams) ? parsed.teams : [];
        const migratedTeams = loadedTeams.map((team: any) => ({
          ...team,
          teamName: team.teamName || team.name || "Unnamed Team",
          name: team.name || team.teamName || "Unnamed Team",
          players: Array.isArray(team.players) ? team.players : [],
          substitutePlayers: Array.isArray(team.substitutePlayers) ? team.substitutePlayers : [],
          registrationApproved: team.registrationApproved !== undefined ? team.registrationApproved : true,
          createdAt: team.createdAt || new Date().toISOString(),
          updatedAt: team.updatedAt || new Date().toISOString(),
          memberNames: Array.isArray(team.memberNames) ? team.memberNames : [],
          founderId: team.founderId || team.captainId,
          founderName: team.founderName || (Array.isArray(team.memberNames) && team.memberNames[0]) || "Founder"
        }));

        // Return parsed state with sanitized fields
        const loadedNotifs = Array.isArray(parsed.notifications) ? parsed.notifications : [];
        const sanitizedNotifs = loadedNotifs.map((n: any, index: number) => {
          if (!n || typeof n !== "object") {
            return {
              id: `notif-fallback-${index}-${Math.random().toString(36).substr(2, 4)}`,
              userId: "all",
              title: "System Notification",
              message: "",
              category: "System",
              isRead: false,
              createdAt: new Date().toISOString(),
              isArchived: false,
              roleTarget: "all"
            };
          }
          
          const id = typeof n.id === "string" ? n.id : (typeof n._id === "string" ? n._id : `notif-fallback-${index}-${Math.random().toString(36).substr(2, 4)}`);
          
          const rawUserId = n.userId ?? n.recipientId ?? "all";
          const userId = typeof rawUserId === "string" ? rawUserId : "all";
          
          const title = typeof n.title === "string" ? n.title : (typeof n.type === "string" ? n.type : "System Notification");
          
          const message = typeof n.message === "string" ? n.message : (typeof n.body === "string" ? n.body : "");
          
          let rawCategory = n.category ?? n.type;
          let category = "System";
          if (typeof rawCategory === "string") {
            const lowerCat = rawCategory.toLowerCase();
            if (lowerCat.includes("tournament")) {
              category = "Tournament";
            } else if (lowerCat.includes("team")) {
              category = "Team";
            } else if (lowerCat.includes("match")) {
              category = "Match";
            } else if (lowerCat.includes("organizer")) {
              category = "Organizer";
            } else if (lowerCat.includes("system")) {
              category = "System";
            }
          }

          const isRead = n.isRead !== undefined ? !!n.isRead : (n.read !== undefined ? !!n.read : false);
          
          let createdAt = new Date().toISOString();
          const rawTime = n.createdAt ?? n.timestamp;
          if (rawTime) {
            if (typeof rawTime === "string") {
              createdAt = !isNaN(new Date(rawTime).getTime()) ? rawTime : new Date().toISOString();
            } else if (typeof rawTime === "number" || rawTime instanceof Date) {
              const d = new Date(rawTime);
              createdAt = !isNaN(d.getTime()) ? d.toISOString() : new Date().toISOString();
            }
          }

          const isArchived = n.isArchived !== undefined ? !!n.isArchived : (n.archived !== undefined ? !!n.archived : false);
          
          const meta = n.metadata && typeof n.metadata === "object" ? n.metadata : {};
          const tournamentId = typeof n.tournamentId === "string" ? n.tournamentId : (typeof meta.tournamentId === "string" ? meta.tournamentId : undefined);
          const teamId = typeof n.teamId === "string" ? n.teamId : (typeof meta.teamId === "string" ? meta.teamId : undefined);
          const matchId = typeof n.matchId === "string" ? n.matchId : (typeof meta.matchId === "string" ? meta.matchId : undefined);

          const roleTarget = typeof n.roleTarget === "string" ? n.roleTarget : (typeof n.role === "string" ? n.role : "all");

          return {
            ...n,
            id,
            userId,
            title,
            message,
            category,
            isRead,
            createdAt,
            isArchived,
            tournamentId,
            teamId,
            matchId,
            roleTarget
          };
        });

        const loadedUsers = Array.isArray(parsed.users) ? parsed.users : [];
        const devUser = getDevUser();
        if (devUser && !loadedUsers.some((u: any) => u.email.toLowerCase() === "kau@dev.gg")) {
          loadedUsers.push(devUser as any);
        }

        return {
          currentUser,
          users: loadedUsers,
          teams: migratedTeams,
          tournaments: migratedTournaments,
          systemLogs: Array.isArray(parsed.systemLogs) ? parsed.systemLogs : ["BracTrac session loaded."],
          notifications: sanitizedNotifs,
          auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : getInitialState().auditLogs
        };
      }
    }
  } catch (e) {
    console.error("Failed to load state from localStorage, falling back to empty initialized defaults.", e);
  }
  return getInitialState();
};

export const saveState = (state: BracTracState): boolean => {
  try {
    localStorage.setItem("bracket_champ_state", JSON.stringify(state));
    return true;
  } catch (e) {
    console.error("Failed to save state to localStorage.", e);
    return false;
  }
};
