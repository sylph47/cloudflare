/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Team } from "../types";
import { demoPlayers, demoAlexJohnson } from "./demoPlayers";

// Helper to find a demo player
const findDemoPlayer = (id: string) => {
  return demoPlayers.find(p => p.id === id) || demoAlexJohnson;
};

export const demoTeams: Team[] = [
  {
    id: "demo-team-apex",
    name: "Apex Gaming",
    teamName: "Apex Gaming",
    tag: "APX",
    captainId: "demo-player-alex",
    players: [
      findDemoPlayer("demo-player-alex"),
      findDemoPlayer("demo-player-sarah"),
      findDemoPlayer("demo-player-emma")
    ],
    substitutePlayers: [],
    teamSize: 3,
    substituteLimit: 1,
    logo: "https://api.dicebear.com/7.x/identicon/svg?seed=ApexGaming",
    banner: "https://api.dicebear.com/7.x/shapes/svg?seed=ApexGaming",
    checkedIn: true,
    registrationApproved: true,
    createdAt: "2025-01-20T10:00:00Z",
    updatedAt: "2025-01-20T10:00:00Z",
    memberNames: ["Alex Johnson", "Sarah Smith", "Emma Davis"],
    founderId: "demo-player-alex",
    founderName: "Alex Johnson",
    isMock: true
  },
  {
    id: "demo-team-vortex",
    name: "Vortex Esports",
    teamName: "Vortex Esports",
    tag: "VTX",
    captainId: "demo-player-david",
    players: [
      findDemoPlayer("demo-player-david"),
      findDemoPlayer("demo-player-sophia"),
      findDemoPlayer("demo-player-robert")
    ],
    substitutePlayers: [],
    teamSize: 3,
    substituteLimit: 1,
    logo: "https://api.dicebear.com/7.x/identicon/svg?seed=Vortex",
    banner: "https://api.dicebear.com/7.x/shapes/svg?seed=Vortex",
    checkedIn: true,
    registrationApproved: true,
    createdAt: "2025-02-15T12:00:00Z",
    updatedAt: "2025-02-15T12:00:00Z",
    memberNames: ["David Miller", "Sophia Anderson", "Robert Taylor"],
    founderId: "demo-player-david",
    founderName: "David Miller",
    isMock: true
  },
  {
    id: "demo-team-valkyries",
    name: "Valkyries",
    teamName: "Valkyries",
    tag: "VALK",
    captainId: "demo-player-olivia",
    players: [
      findDemoPlayer("demo-player-olivia"),
      findDemoPlayer("demo-player-sarah"),
      findDemoPlayer("demo-player-james")
    ],
    substitutePlayers: [],
    teamSize: 3,
    logo: "https://api.dicebear.com/7.x/identicon/svg?seed=Valk",
    banner: "https://api.dicebear.com/7.x/shapes/svg?seed=Valk",
    checkedIn: true,
    registrationApproved: true,
    createdAt: "2025-03-10T14:00:00Z",
    updatedAt: "2025-03-10T14:00:00Z",
    memberNames: ["Olivia Martinez", "Sarah Smith", "James Wilson"],
    founderId: "demo-player-olivia",
    founderName: "Olivia Martinez",
    isMock: true
  },
  {
    id: "demo-team-spectres",
    name: "Spectres Clan",
    teamName: "Spectres Clan",
    tag: "SPC",
    captainId: "demo-player-james",
    players: [
      findDemoPlayer("demo-player-james"),
      findDemoPlayer("demo-player-alex"),
      findDemoPlayer("demo-player-robert")
    ],
    substitutePlayers: [],
    teamSize: 3,
    logo: "https://api.dicebear.com/7.x/identicon/svg?seed=Spec",
    banner: "https://api.dicebear.com/7.x/shapes/svg?seed=Spec",
    checkedIn: false,
    registrationApproved: true,
    createdAt: "2025-04-05T09:00:00Z",
    updatedAt: "2025-04-05T09:00:00Z",
    memberNames: ["James Wilson", "Alex Johnson", "Robert Taylor"],
    founderId: "demo-player-james",
    founderName: "James Wilson",
    isMock: true
  }
];
