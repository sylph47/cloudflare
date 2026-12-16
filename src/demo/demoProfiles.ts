/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { UserProfile, UserRole } from "../types";
import { demoPlayers, demoAlexJohnson } from "./demoPlayers";

export const demoOrganizerProfile: UserProfile = {
  id: "demo-organizer-main",
  name: "Marcus Aurelius (Apex Organizers)",
  username: "apex_organizer",
  email: "organizer.master@demo.com",
  role: UserRole.ORGANIZER,
  avatarUrl: "https://api.dicebear.com/7.x/adventurer/svg?seed=Marcus",
  wins: 0,
  losses: 0,
  tournamentsPlayedCount: 0,
  country: "GRC",
  bio: "Senior Tournament Director with 10+ years running professional esports and local sports leagues.",
  orgName: "Apex Organizers",
  orgEmail: "apex.events@demo.com",
  orgPhone: "+1 (555) 789-1024",
  orgLogoUrl: "https://api.dicebear.com/7.x/identicon/svg?seed=Apex",
  orgWebsite: "https://apex-events-demo.gg",
  joinedDate: "2024-06-01T12:00:00Z",
  currentRole: "Tournament Director",
  platformRoles: ["ORGANIZER"],
  brandingLogoUrl: "https://api.dicebear.com/7.x/identicon/svg?seed=Apex",
  isMock: true
};

export const demoAchievements = [
  {
    id: "ach-1",
    title: "Undefeated King",
    description: "Won a tournament without losing a single match.",
    icon: "Trophy",
    unlockedAt: "2025-03-15T22:00:00Z",
    rarity: "Legendary"
  },
  {
    id: "ach-2",
    title: "Check-in Master",
    description: "Successfully checked in to 10 consecutive tournaments early.",
    icon: "Clock",
    unlockedAt: "2025-04-01T18:30:00Z",
    rarity: "Common"
  },
  {
    id: "ach-3",
    title: "Team Catalyst",
    description: "Formed a team and reached the grand finals in playoffs.",
    icon: "Users",
    unlockedAt: "2025-05-12T20:15:00Z",
    rarity: "Rare"
  },
  {
    id: "ach-4",
    title: "High-scorer",
    description: "Registered over 150 points in a single round robin group stage.",
    icon: "Sparkles",
    unlockedAt: "2025-06-18T15:45:00Z",
    rarity: "Epic"
  }
];

export const demoAllProfiles = [
  ...demoPlayers,
  demoOrganizerProfile
];
