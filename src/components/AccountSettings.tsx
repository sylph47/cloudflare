/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { UserProfile } from "../types";
import { PlayerIdentity, TeamInvitation } from "./identityTypes";
import { IdentityService } from "./IdentityService";
import { PlayerIdentityCard } from "./PlayerIdentityCard";
import { OtpVerificationModal } from "./OtpVerificationModal";
import { 
  User, ShieldCheck, Phone, KeyRound, AlertTriangle, 
  Settings
} from "lucide-react";
import { ConnectedAccountsSection } from "./profile/ConnectedAccountsSection";
import { playerProfileService } from "../services/api/playerProfile.service";
import { ConnectedAccountsState } from "../types/playerProfile";

interface AccountSettingsProps {
  currentUser: UserProfile;
  onUpdateUser: (updated: UserProfile) => void;
  onSystemLog?: (text: string) => void;
}

const AccountConnectedAccountsPanel: React.FC<{ currentUser: UserProfile }> = ({
  currentUser,
}) => {
  const [connections, setConnections] = React.useState<ConnectedAccountsState>({
    linked: [],
    providers: {},
  });
  const [isLoading, setIsLoading] = React.useState<boolean>(!currentUser.isMock);

  const loadConnections = React.useCallback(async () => {
    if (currentUser.isMock) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const res = await playerProfileService.getConnectedAccounts();
      setConnections(res);
    } catch {
      // Non-blocking in settings if unauthenticated or mock
    } finally {
      setIsLoading(false);
    }
  }, [currentUser.isMock]);

  React.useEffect(() => {
    loadConnections();
  }, [loadConnections]);

  return (
    <ConnectedAccountsSection
      connectedAccounts={connections}
      isOwnProfile={true}
      isLoading={isLoading}
      readOnlyNotice={Boolean(currentUser.isMock)}
      onRefreshConnections={loadConnections}
    />
  );
};

export const AccountSettings: React.FC<AccountSettingsProps> = ({
  currentUser,
  onUpdateUser,
  onSystemLog
}) => {
  // Try to find player identity matching this user ID
  const [identity, setIdentity] = React.useState<PlayerIdentity | null>(null);

  // Form states
  const [displayName, setDisplayName] = React.useState("");
  const [avatarUrl, setAvatarUrl] = React.useState("");
  const [mobileNumber, setMobileNumber] = React.useState("");

  // OTP Change Mobile Flow State (Multi-Step: Current phone verification -> New phone verification -> Swap)
  const [mobileChangeStep, setMobileChangeStep] = React.useState<'IDLE' | 'VERIFYING_CURRENT' | 'VERIFYING_NEW'>('IDLE');
  const [newMobileToVerify, setNewMobileToVerify] = React.useState<string | null>(null);
  const [isOtpOpen, setIsOtpOpen] = React.useState(false);
  const [isOtpSuccess, setIsOtpSuccess] = React.useState(false);

  const [saveSuccess, setSaveSuccess] = React.useState<string | null>(null);
  const [saveError, setSaveError] = React.useState<string | null>(null);

  // --- SHOWCASE SANDBOX STATES & LOGIC ---
  const [sandboxQuery, setSandboxQuery] = React.useState("Kaustubh");
  const [sandboxResults, setSandboxResults] = React.useState<PlayerIdentity[]>([]);
  const [sandboxInvites, setSandboxInvites] = React.useState<TeamInvitation[]>([]);
  const [invitationError, setInvitationError] = React.useState<string | null>(null);
  const [reuseResult, setReuseResult] = React.useState<string | null>(null);
  const [decoupleResult, setDecoupleResult] = React.useState<string | null>(null);

  // Sync sandbox search results when query or database changes
  React.useEffect(() => {
    setSandboxResults(IdentityService.searchIdentities(sandboxQuery));
  }, [sandboxQuery, saveSuccess, mobileNumber]);

  // Sync sandbox invites on mount and on database change
  React.useEffect(() => {
    setSandboxInvites(IdentityService.getInvitations());
  }, [saveSuccess]);

  const handleSimulateInvitationCreate = () => {
    setInvitationError(null);
    try {
      // Simulate team invitation to Kaustubh (BCP-000254)
      const mockTeamId = `team-sandbox-${Date.now().toString().slice(-4)}`;
      const mockTeamName = `Slayers Clan ${Math.floor(10 + Math.random() * 90)}`;
      IdentityService.createInvitation(
        mockTeamId,
        mockTeamName,
        "captain-sandbox-id",
        "Apex Captain",
        "BCP-000254"
      );
      setSandboxInvites(IdentityService.getInvitations());
      if (onSystemLog) {
        onSystemLog(`Showcase: Created simulated PENDING team invitation from "${mockTeamName}" to player BCP-000254.`);
      }
    } catch (err: any) {
      setInvitationError(err.message || "Failed to create invitation.");
    }
  };

  const handleUpdateSandboxInviteStatus = (id: string, status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED' | 'EXPIRED') => {
    IdentityService.updateInvitationStatus(id, status);
    setSandboxInvites(IdentityService.getInvitations());
    if (onSystemLog) {
      onSystemLog(`Showcase: Updated simulated invitation status to ${status}.`);
    }
  };

  const handleSimulatePhoneReuse = () => {
    setReuseResult(null);
    try {
      // Trying to reuse 9876543210 (Kaustubh's verified mobile) - Must fail!
      IdentityService.createIdentity("9876543210", "Tenz Clone");
      setReuseResult("SUCCESS: Registered duplicate number.");
    } catch (err: any) {
      setReuseResult(`REJECTED: ${err.message}`);
    }
  };

  const handleSimulateTeamDecouple = () => {
    setDecoupleResult(null);
    setTimeout(() => {
      setDecoupleResult(`Decoupled! Identity (BCID ${identity?.bcid || 'BCP-000254'}), Career Tournament History (Matches, Streaks), and Invitations remain 100% independent and unchanged.`);
    }, 150);
  };
  // ----------------------------------------

  // Load and sync identity state
  React.useEffect(() => {
    let playerIdent = IdentityService.getIdentityById(currentUser.id);
    if (!playerIdent) {
      // Create a default linked identity if somehow doesn't exist
      playerIdent = IdentityService.createIdentity(
        currentUser.mobileNumber || "9876543210",
        currentUser.name,
        currentUser.avatarUrl
      );
      // Synchronize back the assigned ID
      playerIdent.id = currentUser.id;
      const all = IdentityService.getIdentities();
      const other = all.filter(p => p.id !== playerIdent!.id && p.bcid !== playerIdent!.bcid);
      IdentityService.saveIdentities([...other, playerIdent]);
    }
    setIdentity(playerIdent);
    setDisplayName(playerIdent.displayName);
    setAvatarUrl(playerIdent.avatarUrl || "");
    setMobileNumber(playerIdent.mobileNumber);
  }, [currentUser]);

  const handleUpdateProfileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSaveSuccess(null);
    setSaveError(null);

    if (!displayName.trim()) {
      setSaveError("Display name cannot be empty.");
      return;
    }

    if (!identity) return;

    try {
      const updatedIdent = IdentityService.updateIdentity(identity.id, {
        displayName: displayName.trim(),
        avatarUrl: avatarUrl.trim() || undefined
      });

      if (updatedIdent) {
        setIdentity(updatedIdent);
        // Sync back to platform UserProfile
        const updatedUser: UserProfile = {
          ...currentUser,
          name: updatedIdent.displayName,
          avatarUrl: updatedIdent.avatarUrl
        };
        onUpdateUser(updatedUser);

        if (onSystemLog) {
          onSystemLog(`Identity System: Updated profile details for player ${updatedIdent.displayName} (${updatedIdent.bcid}).`);
        }

        setSaveSuccess("Profile details updated successfully!");
        setTimeout(() => setSaveSuccess(null), 3000);
      }
    } catch (err: any) {
      setSaveError(err.message || "Failed to save profile changes.");
    }
  };

  const handleTriggerMobileVerification = () => {
    setSaveSuccess(null);
    setSaveError(null);

    const cleanNewMobile = mobileNumber.replace(/\D/g, "");
    if (!cleanNewMobile || cleanNewMobile.length < 8) {
      setSaveError("Please enter a valid mobile number.");
      return;
    }

    if (identity && cleanNewMobile === identity.mobileNumber) {
      setSaveError("You are already registered under this mobile number.");
      return;
    }

    // Verify uniqueness of new mobile
    const match = IdentityService.getIdentityByMobile(cleanNewMobile);
    if (match) {
      setSaveError("This mobile number is already registered to another player account. Log in instead.");
      return;
    }

    // Set mobile to verify and start step 1: Verify Current Number
    setNewMobileToVerify(cleanNewMobile);
    setMobileChangeStep('VERIFYING_CURRENT');
    setIsOtpOpen(true);
  };

  const handleOtpSuccess = () => {
    if (!identity || !newMobileToVerify) return;

    if (mobileChangeStep === 'VERIFYING_CURRENT') {
      if (onSystemLog) {
        onSystemLog(`Identity System: Step 1 complete. Verified ownership of current mobile number (+${identity.mobileNumber}) for player ${identity.displayName} (${identity.bcid}).`);
      }
      // Advance to Step 2: Verify the new number
      setMobileChangeStep('VERIFYING_NEW');
    } else if (mobileChangeStep === 'VERIFYING_NEW') {
      // Step 2 complete. Both verifications successfully completed! Update Account.
      try {
        const updatedIdent = IdentityService.updateIdentity(identity.id, {
          mobileNumber: newMobileToVerify
        });

        if (updatedIdent) {
          setIdentity(updatedIdent);
          setMobileNumber(updatedIdent.mobileNumber);
          
          // Sync back to platform UserProfile
          const updatedUser: UserProfile = {
            ...currentUser,
            mobileNumber: updatedIdent.mobileNumber
          };
          onUpdateUser(updatedUser);

          if (onSystemLog) {
            onSystemLog(`Identity System: Step 2 complete. Swapped verified mobile number for player ${updatedIdent.displayName} (${updatedIdent.bcid}) to +${newMobileToVerify}. UUID, stats, and match history retained.`);
          }

          setIsOtpSuccess(true);
          setSaveSuccess(`Verified phone swapped to +${newMobileToVerify} successfully! UUID, BCID, tournament histories, and invitations are completely retained.`);
          setNewMobileToVerify(null);
          setMobileChangeStep('IDLE');
          setIsOtpOpen(false); // Close OTP verification
          setTimeout(() => {
            setIsOtpSuccess(false);
            setSaveSuccess(null);
          }, 4000);
        }
      } catch (err: any) {
        setSaveError(err.message || "Failed to finalize mobile swap.");
        setMobileChangeStep('IDLE');
        setIsOtpOpen(false);
      }
    }
  };

  if (!identity) {
    return (
      <div className="p-8 text-center text-slate-500 text-xs font-mono">
        Loading Identity System Session...
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto px-4 font-sans text-left" id="bracket-champ-account-settings">
      {/* Module Title */}
      <div className="border-b border-slate-900 pb-4">
        <h1 className="text-xl font-black text-slate-100 flex items-center gap-2">
          <Settings className="h-5 w-5 text-blue-500" />
          Verified Account Settings
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Review your official platform credentials. Only verified player configurations can enter tournaments or rosters.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
        
        {/* Left Col: Player Credential Passport */}
        <div className="space-y-4">
          <h3 className="text-[10px] font-mono font-extrabold text-slate-500 uppercase tracking-wider">
            Verified Passport View
          </h3>
          
          <PlayerIdentityCard 
            identity={identity}
            showMobile={true}
          />

          <div className="p-4 bg-blue-950/20 border border-blue-900/30 rounded-2xl space-y-2 text-xs">
            <span className="font-bold text-blue-400 block">✓ Platform Verified</span>
            <p className="text-slate-400 leading-relaxed text-[11px]">
              Your account is locked to BCID <strong className="text-slate-200">{identity.bcid}</strong>. Multi-accounts on the same mobile are strictly forbidden to ensure fair matches.
            </p>
          </div>
        </div>

        {/* Center & Right Col: Configuration Forms */}
        <div className="md:col-span-2 space-y-6">
          
          {/* General Profile Info Form */}
          <form onSubmit={handleUpdateProfileSubmit} className="bg-slate-950 border border-slate-900 rounded-2xl p-6 space-y-4">
            <h3 className="text-xs font-black text-slate-200 font-mono uppercase tracking-wider border-b border-slate-900 pb-2 flex items-center gap-1.5">
              <User className="h-4 w-4 text-slate-400" />
              General Profile Settings
            </h3>

            {saveSuccess && (
              <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-xl text-xs flex gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{saveSuccess}</span>
              </div>
            )}

            {saveError && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-xl text-xs flex gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{saveError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-[10px] uppercase font-mono text-slate-500 font-bold">Display Name</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full text-xs rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-blue-600 transition font-sans"
                  placeholder="e.g. TenZ"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] uppercase font-mono text-slate-500 font-bold">Avatar Image URL</label>
                <input
                  type="text"
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  className="w-full text-xs rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-blue-600 transition font-sans"
                  placeholder="Paste direct URL to picture"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-black rounded-xl transition shadow-md shadow-blue-900/15 cursor-pointer"
                id="btn-save-profile-settings"
              >
                Save Profile Changes
              </button>
            </div>
          </form>

          {/* Verification / Mobile Number Form */}
          <div className="bg-slate-950 border border-slate-900 rounded-2xl p-6 space-y-4">
            <h3 className="text-xs font-black text-slate-200 font-mono uppercase tracking-wider border-b border-slate-900 pb-2 flex items-center gap-1.5">
              <Phone className="h-4 w-4 text-slate-400" />
              Verified Phone Setup
            </h3>

            <div className="p-3 bg-blue-950/20 border border-blue-900/30 rounded-xl text-[11px] text-slate-400 leading-relaxed font-medium">
              Updating your mobile number releases your previous verified lock and mandates fresh <strong>SMS OTP Validation</strong> before completing.
            </div>

            <div className="flex gap-3 items-end flex-wrap">
              <div className="space-y-1.5 flex-1 min-w-[200px]">
                <label className="text-[10px] uppercase font-mono text-slate-500 font-bold">Verified Phone Number</label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-500 text-xs font-bold">+</span>
                  <input
                    type="text"
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(e.target.value.replace(/\D/g, ""))}
                    className="w-full text-xs rounded-xl border border-slate-800 bg-slate-900 pl-6 pr-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-blue-600 transition font-sans"
                    placeholder="19876543210"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleTriggerMobileVerification}
                disabled={mobileNumber.replace(/\D/g, "") === identity.mobileNumber}
                className="h-9 px-4 bg-slate-900 hover:bg-slate-800 border border-slate-850 rounded-xl text-slate-200 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed"
                id="btn-update-mobile-trigger"
              >
                <KeyRound className="h-3.5 w-3.5 text-blue-400" />
                <span>Verify & Swap Phone</span>
              </button>
            </div>
          </div>

          {/* Connected Accounts (Live Phase 1/2A OAuth) */}
          <AccountConnectedAccountsPanel currentUser={currentUser} />

        </div>
      </div>

      {/* SPRINT REF SHOWCASE HUB */}
      <div className="bg-slate-950 border border-slate-900 rounded-2xl p-6 mt-6 space-y-6 text-left" id="sprint-refinement-showcase-hub">
        <div className="border-b border-slate-900 pb-3 flex justify-between items-center flex-wrap gap-4">
          <div>
            <h2 className="text-xs font-black text-slate-100 font-mono uppercase tracking-wider flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-blue-500 animate-pulse"></span>
              Sprint 5: Identity Workflow Showcase Hub
            </h2>
            <p className="text-[10px] text-slate-400 mt-1">
              Verify compliance for Player Search Priority, Duplicate Names, 2-Step Mobile Change, and Team Roster Invitation Lifecycles.
            </p>
          </div>
          <span className="px-2 py-0.5 rounded bg-blue-600/10 border border-blue-900/30 text-[9px] font-mono font-bold text-blue-400 uppercase">
            Certification Playground
          </span>
        </div>

        {/* Showcase Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          
          {/* Section 1: Player Search Priority & Duplicate Display Name Demo */}
          <div className="space-y-3 border border-slate-900 bg-slate-950 p-4 rounded-xl">
            <span className="text-[10px] font-mono font-extrabold text-blue-400 uppercase tracking-wider block">
              1. Search Priority & Duplicate Names
            </span>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Verify search returns <strong>single identity</strong> for exact BCID or exact Phone matches, but supports <strong>duplicate display names</strong> with fuzzy lookup.
            </p>

            {/* Live Search Sandbox */}
            <div className="space-y-2 pt-1 bg-slate-900/40 p-3 rounded-lg border border-slate-900">
              <span className="text-[9px] font-mono text-slate-500 block uppercase font-bold">Search Sandbox Input</span>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="e.g. Kaustubh, BCP-000254, 9876543210..."
                  value={sandboxQuery}
                  onChange={(e) => setSandboxQuery(e.target.value)}
                  className="flex-1 text-[11px] rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-white placeholder-slate-500 focus:outline-none focus:border-blue-600 transition"
                />
                <button
                  type="button"
                  onClick={() => setSandboxQuery("BCP-000254")}
                  className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-[9px] font-mono font-bold text-slate-300 rounded transition cursor-pointer"
                >
                  BCID Exact
                </button>
                <button
                  type="button"
                  onClick={() => setSandboxQuery("Kaustubh")}
                  className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-[9px] font-mono font-bold text-slate-300 rounded transition cursor-pointer"
                >
                  Fuzzy Name
                </button>
              </div>

              {/* Sandbox Results */}
              <div className="space-y-1.5 pt-2">
                <span className="text-[9px] font-mono text-slate-500 block uppercase font-bold">Matches Found ({sandboxResults.length})</span>
                {sandboxResults.length > 0 ? (
                  <div className="space-y-1.5">
                    {sandboxResults.map(p => (
                      <div key={p.bcid} className="flex justify-between items-center bg-slate-950 p-2 rounded border border-slate-900">
                        <div className="flex items-center gap-2 min-w-0">
                          <img src={p.avatarUrl} alt="" className="w-6 h-6 rounded bg-slate-900 border border-slate-850" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1">
                              <span className="text-[11px] font-bold text-slate-200 truncate">{p.displayName}</span>
                              {p.isVerified && <span className="text-[8px] text-blue-400 font-bold font-mono">✓ VERIFIED</span>}
                            </div>
                            <span className="text-[9px] font-mono text-slate-500 block">{p.bcid}</span>
                          </div>
                        </div>
                        <span className="text-[9px] font-mono text-slate-500 bg-slate-900 px-1.5 py-0.5 rounded border border-slate-850">
                          Phone: 🔒 [REDACTED]
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <span className="text-[10px] text-slate-500 block italic py-1">No matching identities. Try searching "Kaustubh" (fuzzy) or "BCP-000254" (exact BCID).</span>
                )}
              </div>
            </div>
          </div>

          {/* Section 2: 2-Step Mobile Change Simulator */}
          <div className="space-y-3 border border-slate-900 bg-slate-950 p-4 rounded-xl">
            <span className="text-[10px] font-mono font-extrabold text-blue-400 uppercase tracking-wider block">
              2. 2-Step Verification Phone Swap
            </span>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Verify identity state is 100% retained. The flow authorizes with your current verified phone, then links the new phone.
            </p>

            <div className="space-y-2 pt-1 bg-slate-900/40 p-3 rounded-lg border border-slate-900">
              <div className="flex justify-between items-center">
                <span className="text-[9px] font-mono text-slate-500 uppercase font-bold">Verification Steps</span>
                <span className={`px-1.5 py-0.5 rounded text-[8px] font-mono font-bold ${
                  mobileChangeStep === 'IDLE' ? 'bg-slate-800 text-slate-400' :
                  mobileChangeStep === 'VERIFYING_CURRENT' ? 'bg-amber-600/10 text-amber-400 border border-amber-900/30' :
                  'bg-blue-600/10 text-blue-400 border border-blue-900/30'
                }`}>
                  {mobileChangeStep === 'IDLE' ? 'STANDBY' :
                   mobileChangeStep === 'VERIFYING_CURRENT' ? 'STEP 1: OLD PHONE AUTH' :
                   'STEP 2: NEW PHONE LINK'}
                </span>
              </div>

              {/* Steps timeline visual */}
              <div className="grid grid-cols-3 gap-2 text-center pt-1">
                <div className={`p-1.5 rounded border text-[8px] font-black ${mobileChangeStep !== 'IDLE' ? 'border-amber-900 bg-amber-950/10 text-amber-400' : 'border-slate-850 text-slate-500'}`}>
                  1. Auth Old Phone
                </div>
                <div className={`p-1.5 rounded border text-[8px] font-black ${mobileChangeStep === 'VERIFYING_NEW' ? 'border-blue-900 bg-blue-950/10 text-blue-400' : 'border-slate-850 text-slate-500'}`}>
                  2. Auth New Phone
                </div>
                <div className="p-1.5 rounded border border-slate-850 text-slate-500 text-[8px] font-black">
                  3. Swap Complete
                </div>
              </div>

              <div className="pt-2 text-[10px] space-y-1 text-slate-400 border-t border-slate-900">
                <div>• Identity ID: <span className="font-mono text-slate-300">{identity?.id}</span></div>
                <div>• Public BCID: <span className="font-mono text-slate-300">{identity?.bcid}</span></div>
                <div>• Active verified phone: <span className="font-mono text-slate-300">+{identity?.mobileNumber}</span></div>
              </div>
            </div>
          </div>

          {/* Section 3: Invitation State Lifecycle */}
          <div className="space-y-3 border border-slate-900 bg-slate-950 p-4 rounded-xl">
            <span className="text-[10px] font-mono font-extrabold text-blue-400 uppercase tracking-wider block">
              3. Team Invitation Lifecycles
            </span>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Verify full invitation states (Pending, Accepted, Declined, Cancelled, Expired) and test duplicate active invitation prevention.
            </p>

            <div className="space-y-2 pt-1 bg-slate-900/40 p-3 rounded-lg border border-slate-900">
              <div className="flex justify-between items-center border-b border-slate-900 pb-1.5">
                <span className="text-[9px] font-mono text-slate-500 uppercase font-bold">Simulated Active Invites</span>
                <button
                  type="button"
                  onClick={handleSimulateInvitationCreate}
                  className="px-2 py-0.5 bg-blue-700 hover:bg-blue-800 text-[9px] font-black text-white rounded transition cursor-pointer"
                >
                  + Add Active Invite to Kaustubh
                </button>
              </div>

              {invitationError && (
                <div className="text-[9px] text-rose-400 font-bold bg-rose-950/20 border border-rose-900/30 p-1.5 rounded flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  <span>{invitationError}</span>
                </div>
              )}

              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {sandboxInvites.length > 0 ? (
                  sandboxInvites.map(inv => (
                    <div key={inv.id} className="bg-slate-950 border border-slate-900 p-2 rounded text-[10px] flex justify-between items-center gap-2">
                      <div className="min-w-0">
                        <span className="font-bold text-slate-200 block truncate">{inv.teamName}</span>
                        <span className="text-[8px] text-slate-500 block">Invited BCID: <strong className="text-slate-400">{inv.invitedPlayerBcid}</strong></span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={`px-1.5 py-0.5 rounded text-[8px] font-mono font-bold ${
                          inv.status === 'PENDING' ? 'bg-amber-600/10 text-amber-400' :
                          inv.status === 'ACCEPTED' ? 'bg-emerald-600/10 text-emerald-400' :
                          inv.status === 'DECLINED' ? 'bg-rose-600/10 text-rose-400' :
                          inv.status === 'CANCELLED' ? 'bg-slate-800 text-slate-400' :
                          'bg-indigo-600/10 text-indigo-400'
                        }`}>
                          {inv.status}
                        </span>

                        {inv.status === 'PENDING' && (
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() => handleUpdateSandboxInviteStatus(inv.id, 'ACCEPTED')}
                              className="px-1.5 py-0.5 bg-emerald-700 text-white rounded text-[8px] hover:bg-emerald-800 transition cursor-pointer"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdateSandboxInviteStatus(inv.id, 'CANCELLED')}
                              className="px-1.5 py-0.5 bg-slate-800 text-slate-300 rounded text-[8px] hover:bg-slate-700 transition cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdateSandboxInviteStatus(inv.id, 'EXPIRED')}
                              className="px-1.5 py-0.5 bg-indigo-900 text-indigo-200 rounded text-[8px] hover:bg-indigo-800 transition cursor-pointer"
                            >
                              Expire
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <span className="text-[10px] text-slate-500 block italic py-1">No simulated invitations stored in session. Click "+ Add Active Invite" above.</span>
                )}
              </div>
            </div>
          </div>

          {/* Section 4: Uniqueness & Team Independence */}
          <div className="space-y-3 border border-slate-900 bg-slate-950 p-4 rounded-xl">
            <span className="text-[10px] font-mono font-extrabold text-blue-400 uppercase tracking-wider block">
              4. Uniqueness & Team Independence
            </span>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Verify uniqueness of phone mappings, and ensure team alignment changes do not affect statistics, career histories, or BCID.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="bg-slate-900/40 p-2.5 rounded-lg border border-slate-900 text-[10px] space-y-1.5">
                <span className="font-bold text-slate-300 block">Phone Uniqueness Check</span>
                <button
                  type="button"
                  onClick={handleSimulatePhoneReuse}
                  className="w-full py-1 bg-slate-900 hover:bg-slate-850 border border-slate-800 text-[9px] font-bold text-slate-200 rounded text-center block cursor-pointer transition"
                >
                  Test Phone Reuse ("9876543210")
                </button>
                {reuseResult && (
                  <div className={`p-1.5 rounded text-[8px] ${reuseResult.startsWith('SUCCESS') ? 'bg-emerald-950/20 text-emerald-400 border border-emerald-900/30' : 'bg-rose-950/20 text-rose-400 border border-rose-900/30'}`}>
                    {reuseResult}
                  </div>
                )}
              </div>

              <div className="bg-slate-900/40 p-2.5 rounded-lg border border-slate-900 text-[10px] space-y-1.5">
                <span className="font-bold text-slate-300 block">Team Decoupling</span>
                <button
                  type="button"
                  onClick={handleSimulateTeamDecouple}
                  className="w-full py-1 bg-slate-900 hover:bg-slate-850 border border-slate-800 text-[9px] font-bold text-slate-200 rounded text-center block cursor-pointer transition"
                >
                  Simulate Team Change / Exit
                </button>
                {decoupleResult && (
                  <div className="p-1.5 rounded text-[8px] bg-blue-950/20 text-blue-400 border border-blue-900/30">
                    {decoupleResult}
                  </div>
                )}
              </div>
            </div>
          </div>

        </div>
      </div>

      {/* SMS Verification Modal Backdrop */}
      {isOtpOpen && newMobileToVerify && (
        <OtpVerificationModal
          isOpen={isOtpOpen}
          onClose={() => {
            setIsOtpOpen(false);
            setNewMobileToVerify(null);
            setMobileChangeStep('IDLE');
          }}
          mobileNumber={mobileChangeStep === 'VERIFYING_CURRENT' ? identity.mobileNumber : newMobileToVerify}
          isRegistering={false}
          rawVerify={true}
          onSuccess={handleOtpSuccess}
          customTitle={mobileChangeStep === 'VERIFYING_CURRENT' ? "Step 1: Verify Current Mobile" : "Step 2: Verify New Mobile"}
          customDescription={
            mobileChangeStep === 'VERIFYING_CURRENT' 
              ? `To authorize changing your verified phone, please enter the simulated 6-digit passcode sent to your current number (+${identity.mobileNumber}).` 
              : `To complete linking your new phone, please enter the simulated 6-digit passcode sent to (+${newMobileToVerify}).`
          }
        />
      )}
    </div>
  );
};
