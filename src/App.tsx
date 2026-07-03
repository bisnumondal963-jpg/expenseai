import React, { useState, useEffect, useRef } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { doc, getDoc, setDoc, updateDoc, writeBatch, getDocs, collection, query, where, onSnapshot, limit, orderBy } from "firebase/firestore";
import { auth, db } from "./lib/firebase";
import { UserProfile, Workspace, Invoice, WorkspaceNotification, UserRole } from "./types";
import { generateInviteCode } from "./utils";
import AuthScreen from "./components/AuthScreen";
import DashboardView from "./components/DashboardView";
import UploadView from "./components/UploadView";
import InvoiceListView from "./components/InvoiceListView";
import ReportsView from "./components/ReportsView";
import WorkspaceSettings from "./components/WorkspaceSettings";
import NotificationCenter from "./components/NotificationCenter";
import SmartInsightsView from "./components/SmartInsightsView";
import { 
  LayoutDashboard, 
  UploadCloud, 
  Database, 
  BarChart3, 
  Settings, 
  LogOut, 
  Building,
  Menu,
  X,
  Bell,
  User,
  ShieldCheck,
  Lightbulb
} from "lucide-react";

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [notifications, setNotifications] = useState<WorkspaceNotification[]>([]);
  const [memberProfiles, setMemberProfiles] = useState<{ [uid: string]: UserProfile }>({});
  const [disconnectReason, setDisconnectReason] = useState<"removed" | "deleted" | null>(null);
  const [workspaceMode, setWorkspaceMode] = useState<"create" | "join">("create");
  const [newWorkspaceName, setNewWorkspaceName] = useState("");
  const [joinInviteCode, setJoinInviteCode] = useState("");
  const [wsError, setWsError] = useState("");
  const [wsLoading, setWsLoading] = useState(false);
  
  // Custom Filter & Currency States
  const [selectedCurrency, setSelectedCurrency] = useState<string>(() => {
    return localStorage.getItem("selectedCurrency") || "";
  });

  const [dateFilter, setDateFilter] = useState<{
    type: string;
    startDate: string;
    endDate: string;
    label: string;
  }>(() => {
    const saved = localStorage.getItem("selectedDateFilter");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return {
      type: "all",
      startDate: "",
      endDate: "",
      label: "All Time",
    };
  });

  const handleCurrencyChange = (curr: string) => {
    setSelectedCurrency(curr);
    localStorage.setItem("selectedCurrency", curr);
  };

  const handleDateFilterChange = (filter: { type: string; startDate: string; endDate: string; label: string }) => {
    setDateFilter(filter);
    localStorage.setItem("selectedDateFilter", JSON.stringify(filter));
  };

  const handleResetFilters = () => {
    setSelectedCurrency("");
    localStorage.removeItem("selectedCurrency");
    
    const defaultFilter = {
      type: "thisMonth",
      startDate: "",
      endDate: "",
      label: "This Month",
    };
    setDateFilter(defaultFilter);
    localStorage.setItem("selectedDateFilter", JSON.stringify(defaultFilter));
    setActiveTab("dashboard");
  };

  // Helper to resolve start/end date from dateFilter.type
  const getResolvedDates = () => {
    const today = new Date();
    let rStart = dateFilter.startDate;
    let rEnd = dateFilter.endDate;

    switch (dateFilter.type) {
      case "today": {
        const d = new Date(today);
        rStart = d.toISOString().split("T")[0];
        rEnd = rStart;
        break;
      }
      case "yesterday": {
        const d = new Date(today);
        d.setDate(d.getDate() - 1);
        rStart = d.toISOString().split("T")[0];
        rEnd = rStart;
        break;
      }
      case "last7": {
        const d = new Date(today);
        d.setDate(d.getDate() - 6);
        rStart = d.toISOString().split("T")[0];
        rEnd = today.toISOString().split("T")[0];
        break;
      }
      case "last30": {
        const d = new Date(today);
        d.setDate(d.getDate() - 29);
        rStart = d.toISOString().split("T")[0];
        rEnd = today.toISOString().split("T")[0];
        break;
      }
      case "thisMonth": {
        const d = new Date(today.getFullYear(), today.getMonth(), 1);
        rStart = d.toISOString().split("T")[0];
        rEnd = today.toISOString().split("T")[0];
        break;
      }
      case "lastMonth": {
        const d1 = new Date(today.getFullYear(), today.getMonth() - 1, 1);
        const d2 = new Date(today.getFullYear(), today.getMonth(), 0);
        rStart = d1.toISOString().split("T")[0];
        rEnd = d2.toISOString().split("T")[0];
        break;
      }
      case "last3": {
        const d = new Date(today.getFullYear(), today.getMonth() - 2, 1);
        rStart = d.toISOString().split("T")[0];
        rEnd = today.toISOString().split("T")[0];
        break;
      }
      case "last6": {
        const d = new Date(today.getFullYear(), today.getMonth() - 5, 1);
        rStart = d.toISOString().split("T")[0];
        rEnd = today.toISOString().split("T")[0];
        break;
      }
      case "thisYear": {
        const d = new Date(today.getFullYear(), 0, 1);
        rStart = d.toISOString().split("T")[0];
        rEnd = today.toISOString().split("T")[0];
        break;
      }
      case "lastYear": {
        const d1 = new Date(today.getFullYear() - 1, 0, 1);
        const d2 = new Date(today.getFullYear() - 1, 11, 31);
        rStart = d1.toISOString().split("T")[0];
        rEnd = d2.toISOString().split("T")[0];
        break;
      }
    }
    return { rStart, rEnd };
  };

  const { rStart, rEnd } = getResolvedDates();

  const filteredInvoices = invoices.filter((inv) => {
    if (!inv.date) return false;
    if (rStart && inv.date < rStart) return false;
    if (rEnd && inv.date > rEnd) return false;
    return true;
  });

  // App state controls
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"dashboard" | "database" | "upload" | "reports" | "insights" | "settings">("dashboard");
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [showNotifSidebar, setShowNotifSidebar] = useState(false);

  const unsubProfileRef = useRef<(() => void) | null>(null);
  const unsubWorkspaceRef = useRef<(() => void) | null>(null);
  const unsubInvoicesRef = useRef<(() => void) | null>(null);
  const unsubNotificationsRef = useRef<(() => void) | null>(null);
  const unsubUsersRef = useRef<(() => void) | null>(null);
  const currentWorkspaceIdRef = useRef<string | null>(null);

  // 1. Manage Auth State
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      
      // Clear previous listeners
      if (unsubProfileRef.current) { unsubProfileRef.current(); unsubProfileRef.current = null; }
      if (unsubWorkspaceRef.current) { unsubWorkspaceRef.current(); unsubWorkspaceRef.current = null; }
      if (unsubInvoicesRef.current) { unsubInvoicesRef.current(); unsubInvoicesRef.current = null; }
      if (unsubNotificationsRef.current) { unsubNotificationsRef.current(); unsubNotificationsRef.current = null; }
      if (unsubUsersRef.current) { unsubUsersRef.current(); unsubUsersRef.current = null; }
      currentWorkspaceIdRef.current = null;

      if (currentUser) {
        // Listen to User Profile real-time
        const userDocRef = doc(db, "users", currentUser.uid);
        unsubProfileRef.current = onSnapshot(userDocRef, (userSnap) => {
          if (userSnap.exists()) {
            const profile = userSnap.data() as UserProfile;
            
            setUserProfile((prev) => {
              // Maintain workspace-derived role if it is already active
              const updatedRole = (prev && prev.id === profile.id) ? prev.role : profile.role;
              return { ...profile, role: updatedRole };
            });

            // Handle workspace subscription
            const wsId = profile.workspaceId;
            if (wsId) {
              if (currentWorkspaceIdRef.current !== wsId) {
                // Clear old workspace sub-listeners
                if (unsubWorkspaceRef.current) { unsubWorkspaceRef.current(); unsubWorkspaceRef.current = null; }
                if (unsubInvoicesRef.current) { unsubInvoicesRef.current(); unsubInvoicesRef.current = null; }
                if (unsubNotificationsRef.current) { unsubNotificationsRef.current(); unsubNotificationsRef.current = null; }
                if (unsubUsersRef.current) { unsubUsersRef.current(); unsubUsersRef.current = null; }
                
                currentWorkspaceIdRef.current = wsId;

                // Set up new workspace listeners
                unsubWorkspaceRef.current = listenToWorkspace(wsId, profile.name, profile.id);
                unsubInvoicesRef.current = listenToInvoices(wsId);
                unsubNotificationsRef.current = listenToNotifications(wsId);
                unsubUsersRef.current = listenToUsers(wsId);
              }
            } else {
              setWorkspace(null);
              setInvoices([]);
              setNotifications([]);
              setMemberProfiles({});
              if (unsubWorkspaceRef.current) { unsubWorkspaceRef.current(); unsubWorkspaceRef.current = null; }
              if (unsubInvoicesRef.current) { unsubInvoicesRef.current(); unsubInvoicesRef.current = null; }
              if (unsubNotificationsRef.current) { unsubNotificationsRef.current(); unsubNotificationsRef.current = null; }
              if (unsubUsersRef.current) { unsubUsersRef.current(); unsubUsersRef.current = null; }
              currentWorkspaceIdRef.current = null;
              setLoading(false);
            }
          } else {
            setUserProfile(null);
            setWorkspace(null);
            setInvoices([]);
            setNotifications([]);
            setMemberProfiles({});
            setLoading(false);
          }
        }, (err) => {
          console.error("Error in real-time profile listener:", err);
          setLoading(false);
        });
      } else {
        setUserProfile(null);
        setWorkspace(null);
        setInvoices([]);
        setNotifications([]);
        setMemberProfiles({});
        setLoading(false);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubProfileRef.current) unsubProfileRef.current();
      if (unsubWorkspaceRef.current) unsubWorkspaceRef.current();
      if (unsubInvoicesRef.current) unsubInvoicesRef.current();
      if (unsubNotificationsRef.current) unsubNotificationsRef.current();
      if (unsubUsersRef.current) unsubUsersRef.current();
    };
  }, []);

  // 2. Real-time Listeners
  const listenToWorkspace = (workspaceId: string, profileName?: string, profileId?: string) => {
    const wsRef = doc(db, "workspaces", workspaceId);
    return onSnapshot(wsRef, async (docSnap) => {
      if (docSnap.exists()) {
        const wsData = docSnap.data() as Workspace;

        // REAL-TIME VALIDATION: Check if user is still an active member of this workspace
        if (profileId) {
          const isOwner = wsData.ownerId === profileId;
          const isMember = wsData.members && wsData.members[profileId] !== undefined;

          if (!isOwner && !isMember) {
            console.log("User is no longer a member of this workspace.");
            setDisconnectReason("removed");
            setWorkspace(null);
            setInvoices([]);
            setNotifications([]);
            setMemberProfiles({});

            // Clear the workspace reference from the user profile in Firestore
            try {
              const { updateDoc } = await import("firebase/firestore");
              await updateDoc(doc(db, "users", profileId), {
                workspaceId: "",
                role: "viewer"
              });
            } catch (err) {
              console.error("Error clearing user workspaceId on membership revocation:", err);
            }
            setLoading(false);
            return;
          }
        }

        setWorkspace(wsData);

        // Compute and update user's actual role from the workspace document
        if (profileId) {
          const workspaceRole = wsData.members?.[profileId];
          const isOwner = wsData.ownerId === profileId;
          
          let activeRole: UserRole = "viewer";
          if (isOwner) {
            activeRole = "admin";
          } else if (workspaceRole) {
            activeRole = workspaceRole;
          }

          setUserProfile((prev) => {
            if (prev) {
              return { ...prev, role: activeRole };
            }
            return null;
          });
        }

        // Sync logged-in user name to workspace.memberNames if missing or different
        if (profileName && profileId) {
          const names = wsData.memberNames || {};
          if (!names[profileId] || names[profileId] !== profileName) {
            try {
              const { updateDoc } = await import("firebase/firestore");
              await updateDoc(wsRef, {
                [`memberNames.${profileId}`]: profileName
              });
            } catch (err) {
              console.warn("Error syncing user name to workspace:", err);
            }
          }
        }
      } else {
        // Workspace document does not exist (deleted)!
        console.log("Workspace does not exist. It has been deleted.");
        setDisconnectReason("deleted");
        setWorkspace(null);
        setInvoices([]);
        setNotifications([]);
        setMemberProfiles({});

        // Clear the workspace reference from the user profile in Firestore
        if (profileId) {
          try {
            const { updateDoc } = await import("firebase/firestore");
            await updateDoc(doc(db, "users", profileId), {
              workspaceId: "",
              role: "viewer"
            });
          } catch (err) {
            console.error("Error clearing user workspaceId on workspace deletion:", err);
          }
        }
        setLoading(false);
      }
    });
  };

  const listenToInvoices = (workspaceId: string) => {
    const q = query(
      collection(db, "invoices"),
      where("workspaceId", "==", workspaceId)
    );

    return onSnapshot(q, (snapshot) => {
      const docsList: Invoice[] = [];
      snapshot.forEach((d) => {
        docsList.push({ id: d.id, ...d.data() } as Invoice);
      });
      setInvoices(docsList);
      setLoading(false);
    });
  };

  const listenToNotifications = (workspaceId: string) => {
    const q = query(
      collection(db, "notifications"),
      where("workspaceId", "==", workspaceId),
      orderBy("createdAt", "desc"),
      limit(15)
    );

    return onSnapshot(q, (snapshot) => {
      const notifsList: WorkspaceNotification[] = [];
      snapshot.forEach((d) => {
        notifsList.push({ id: d.id, ...d.data() } as WorkspaceNotification);
      });
      setNotifications(notifsList);
    }, (err) => {
      // In case indexing isn't complete yet for orderBy, fallback to standard query
      console.warn("Index not ready yet for notifications, querying without order...");
      const fallbackQuery = query(
        collection(db, "notifications"),
        where("workspaceId", "==", workspaceId),
        limit(15)
      );
      onSnapshot(fallbackQuery, (snapshot) => {
        const notifsList: WorkspaceNotification[] = [];
        snapshot.forEach((d) => {
          notifsList.push({ id: d.id, ...d.data() } as WorkspaceNotification);
        });
        setNotifications(notifsList);
      });
    });
  };

  const listenToUsers = (workspaceId: string) => {
    const q = query(
      collection(db, "users"),
      where("workspaceId", "==", workspaceId)
    );

    return onSnapshot(q, (snapshot) => {
      const profilesMap: { [uid: string]: UserProfile } = {};
      snapshot.forEach((d) => {
        profilesMap[d.id] = { id: d.id, ...d.data() } as UserProfile;
      });
      setMemberProfiles(profilesMap);
    });
  };

  const handleRefreshWorkspace = async () => {
    // Real-time listeners automatically update state; manual load is unnecessary.
  };

  const handleCreateOrJoinWorkspaceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !userProfile) return;
    setWsLoading(true);
    setWsError("");

    try {
      if (workspaceMode === "create") {
        if (!newWorkspaceName.trim()) {
          setWsError("Please enter a workspace name.");
          setWsLoading(false);
          return;
        }

        const wsId = "ws-" + Math.random().toString(36).substring(2, 11);
        const code = generateInviteCode();

        const workspaceData = {
          id: wsId,
          name: newWorkspaceName.trim(),
          inviteCode: code,
          ownerId: user.uid,
          members: {
            [user.uid]: "admin"
          },
          memberEmails: {
            [user.uid]: user.email || ""
          },
          memberNames: {
            [user.uid]: userProfile.name || ""
          },
          createdAt: new Date()
        };

        await setDoc(doc(db, "workspaces", wsId), workspaceData);

        // Update user profile document in Firestore
        await updateDoc(doc(db, "users", user.uid), {
          workspaceId: wsId,
          role: "admin"
        });

        setDisconnectReason(null);
        setNewWorkspaceName("");
      } else {
        // Join Mode
        if (!joinInviteCode.trim()) {
          setWsError("Please enter an invite code.");
          setWsLoading(false);
          return;
        }

        const cleanCode = joinInviteCode.toUpperCase().trim();
        const q = query(collection(db, "workspaces"), where("inviteCode", "==", cleanCode));
        const querySnapshot = await getDocs(q);

        if (querySnapshot.empty) {
          setWsError("Invalid invite code. Please check and try again.");
          setWsLoading(false);
          return;
        }

        const wsDoc = querySnapshot.docs[0];
        const targetWorkspaceId = wsDoc.id;
        const wsData = wsDoc.data();

        if (wsData) {
          const updatedMembers = { ...wsData.members, [user.uid]: "viewer" };
          const updatedMemberEmails = { ...wsData.memberEmails, [user.uid]: user.email || "" };
          const updatedMemberNames = { ...wsData.memberNames || {}, [user.uid]: userProfile.name || "" };
          
          await updateDoc(doc(db, "workspaces", targetWorkspaceId), {
            members: updatedMembers,
            memberEmails: updatedMemberEmails,
            memberNames: updatedMemberNames
          });

          // Update User Profile
          await updateDoc(doc(db, "users", user.uid), {
            workspaceId: targetWorkspaceId,
            role: "viewer"
          });

          // Send a notification to workspace members
          const notifyId = "notif-" + Math.random().toString(36).substring(2, 11);
          await setDoc(doc(db, "notifications", notifyId), {
            id: notifyId,
            workspaceId: targetWorkspaceId,
            message: `${userProfile.name} joined the workspace.`,
            type: "upload",
            createdAt: new Date(),
            userEmail: user.email || "",
            userName: userProfile.name || ""
          });

          setDisconnectReason(null);
          setJoinInviteCode("");
        }
      }
    } catch (err: any) {
      console.error(err);
      setWsError(err.message || "An error occurred.");
    } finally {
      setWsLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setActiveTab("dashboard");
    } catch (err) {
      console.error("Logout failed:", err);
    }
  };

  // Rendering Loader
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center font-sans">
        <div className="relative w-16 h-16 mb-4">
          <div className="absolute inset-0 rounded-full border-4 border-slate-100"></div>
          <div className="absolute inset-0 rounded-full border-4 border-emerald-500 border-t-transparent animate-spin"></div>
        </div>
        <span className="text-sm font-bold text-slate-700">Connecting to Expense AI...</span>
      </div>
    );
  }

  // Not logged in -> Show Authentication
  if (!user || !userProfile) {
    return <AuthScreen onAuthSuccess={handleRefreshWorkspace} />;
  }

  // If user profile exists but workspace is missing or disconnected
  if (!userProfile.workspaceId) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center font-sans p-6 animate-fade-in">
        <div className="bg-white p-8 rounded-3xl border border-slate-100 shadow-xl shadow-slate-100/40 max-w-md w-full space-y-6">
          
          {/* Header */}
          <div className="text-center space-y-2">
            <div className="w-14 h-14 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto shadow-sm">
              <Building className="w-7 h-7" />
            </div>
            <h2 className="text-lg font-bold text-slate-800 tracking-tight mt-3">Workspace Setup</h2>
            <p className="text-xs text-slate-400">
              Create a new workspace or join an existing one to manage expenses together.
            </p>
          </div>

          {/* Real-time Alerts */}
          {disconnectReason === "removed" && (
            <div className="bg-amber-50 border border-amber-100 text-amber-900 rounded-2xl p-4 text-xs font-semibold leading-relaxed animate-fade-in flex items-start gap-2.5">
              <span className="text-base select-none">⚠️</span>
              <div>
                You have been removed from this workspace by the Workspace Owner.
              </div>
            </div>
          )}

          {disconnectReason === "deleted" && (
            <div className="bg-emerald-50 border border-emerald-100 text-emerald-900 rounded-2xl p-4 text-xs font-semibold leading-relaxed animate-fade-in flex items-start gap-2.5">
              <span className="text-base select-none">✅</span>
              <div>
                Workspace deleted successfully.
              </div>
            </div>
          )}

          {wsError && (
            <div className="bg-red-50 border border-red-100 text-red-900 rounded-2xl p-4 text-xs font-semibold leading-relaxed animate-fade-in">
              {wsError}
            </div>
          )}

          {/* Mode Toggle Buttons */}
          <div className="flex bg-slate-100 p-1 rounded-2xl">
            <button
              onClick={() => {
                setWorkspaceMode("create");
                setWsError("");
              }}
              className={`flex-1 py-2 text-xs font-bold rounded-xl transition cursor-pointer ${
                workspaceMode === "create"
                  ? "bg-white text-slate-800 shadow-sm"
                  : "text-slate-400 hover:text-slate-700"
              }`}
            >
              Create Workspace
            </button>
            <button
              onClick={() => {
                setWorkspaceMode("join");
                setWsError("");
              }}
              className={`flex-1 py-2 text-xs font-bold rounded-xl transition cursor-pointer ${
                workspaceMode === "join"
                  ? "bg-white text-slate-800 shadow-sm"
                  : "text-slate-400 hover:text-slate-700"
              }`}
            >
              Join Workspace
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleCreateOrJoinWorkspaceSubmit} className="space-y-4">
            {workspaceMode === "create" ? (
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wide">
                  Workspace Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Finance Team"
                  value={newWorkspaceName}
                  onChange={(e) => setNewWorkspaceName(e.target.value)}
                  className="w-full p-3.5 bg-slate-50 border border-slate-100 rounded-2xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition"
                />
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wide">
                  Invite Code
                </label>
                <input
                  type="text"
                  placeholder="e.g. EX-123456"
                  value={joinInviteCode}
                  onChange={(e) => setJoinInviteCode(e.target.value)}
                  className="w-full p-3.5 bg-slate-50 border border-slate-100 rounded-2xl text-xs font-semibold text-slate-800 uppercase focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={wsLoading}
              className="w-full py-3.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-2xl text-xs transition cursor-pointer flex items-center justify-center gap-2"
            >
              {wsLoading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  <span>Please wait...</span>
                </>
              ) : (
                <span>
                  {workspaceMode === "create" ? "Create New Workspace" : "Join Workspace"}
                </span>
              )}
            </button>
          </form>

          {/* Footer controls */}
          <div className="pt-4 border-t border-slate-100 flex justify-between items-center text-xs">
            <span className="text-slate-400 font-medium truncate max-w-[200px]">Logged in as {user.email}</span>
            <button
              onClick={handleLogout}
              className="text-red-600 hover:text-red-700 font-bold transition flex items-center gap-1 cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>

        </div>
      </div>
    );
  }

  const navItems = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "database", label: "Search Database", icon: Database },
    { id: "upload", label: "Upload Bill", icon: UploadCloud, hideForViewer: true },
    { id: "reports", label: "Audit & Reports", icon: BarChart3 },
    { id: "insights", label: "Smart Insights & Analytics", icon: Lightbulb },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row font-sans relative">
      
      {/* 1. SIDEBAR NAVIGATION PANEL (Desktop) */}
      <aside className="hidden md:flex flex-col w-64 bg-slate-900 text-slate-300 border-r border-slate-800 flex-shrink-0">
        
        {/* Brand / Title Header */}
        <div className="p-6 border-b border-slate-800 flex items-center space-x-2">
          <div className="bg-emerald-600 text-white p-2 rounded-xl shadow-sm">
            <Building className="w-5 h-5" />
          </div>
          <span className="text-lg font-extrabold text-white tracking-tight">Expense <span className="text-emerald-500">AI</span></span>
        </div>

        {/* Workspace Display */}
        <div className="px-6 py-4 border-b border-slate-800/60 bg-slate-950/20 flex items-center justify-between">
          <div className="truncate pr-2">
            <span className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider">Active Workspace</span>
            <span className="text-xs font-bold text-white truncate block mt-0.5" title={workspace?.name}>
              {workspace?.name || "Corporate Setup"}
            </span>
          </div>
          <span className="text-[9px] font-bold text-emerald-400 bg-emerald-950/80 px-2 py-0.5 rounded-full uppercase border border-emerald-900 tracking-wider">
            {userProfile.role}
          </span>
        </div>

        {/* Nav Links */}
        <nav className="flex-grow p-4 space-y-1.5 mt-4">
          {navItems.map((item) => {
            if (item.hideForViewer && userProfile.role === "viewer") return null;
            const IconComp = item.icon;
            const isSelected = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id as any)}
                className={`w-full flex items-center space-x-3 py-3 px-4 rounded-xl text-xs font-bold transition cursor-pointer ${
                  isSelected 
                    ? "bg-emerald-600 text-white shadow-md shadow-emerald-900/10" 
                    : "text-slate-400 hover:bg-slate-800/50 hover:text-white"
                }`}
              >
                <IconComp className="w-4 h-4 flex-shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* User Card & Logout (Bottom) */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/25 space-y-3">
          <div className="flex items-center space-x-2.5 truncate">
            <div className="w-8 h-8 rounded-full bg-emerald-700 flex items-center justify-center text-xs font-extrabold text-white uppercase flex-shrink-0">
              {userProfile.name?.charAt(0) || "U"}
            </div>
            <div className="truncate leading-tight">
              <span className="text-xs font-bold text-white block truncate">{userProfile.name}</span>
              <span className="text-[10px] text-slate-500 block truncate">{userProfile.email}</span>
            </div>
          </div>
          
          <button
            id="btn-logout-desktop"
            onClick={handleLogout}
            className="w-full py-2.5 border border-slate-800 hover:border-red-900/50 hover:bg-red-950/10 hover:text-red-400 rounded-xl text-xs font-semibold text-slate-500 transition flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* 2. MOBILE HEADER & NAVIGATION (Hamburger) */}
      <header className="md:hidden bg-slate-900 text-white p-4 flex items-center justify-between border-b border-slate-800 z-30">
        <div className="flex items-center space-x-2">
          <div className="bg-emerald-600 p-1.5 rounded-lg text-white">
            <Building className="w-4 h-4" />
          </div>
          <span className="text-sm font-extrabold text-white">Expense <span className="text-emerald-500">AI</span></span>
        </div>

        <div className="flex items-center gap-2">
          {/* Real-time Notifications Bell */}
          <button
            onClick={() => setShowNotifSidebar(!showNotifSidebar)}
            className="p-2 text-slate-400 hover:text-white relative hover:bg-slate-800/40 rounded-full transition"
          >
            <Bell className="w-5 h-5" />
            {notifications.length > 0 && (
              <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-slate-900"></span>
            )}
          </button>

          <button
            onClick={() => setShowMobileMenu(!showMobileMenu)}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800/40 rounded-full transition"
          >
            {showMobileMenu ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* MOBILE DRAWER MENU */}
      {showMobileMenu && (
        <div className="md:hidden absolute top-[57px] inset-x-0 bg-slate-900 border-b border-slate-800 z-40 p-4 space-y-4 animate-in slide-in-from-top-3 duration-200">
          
          <div className="pb-3 border-b border-slate-800">
            <span className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider">Active Workspace</span>
            <span className="text-xs font-extrabold text-white mt-1 block truncate">
              {workspace?.name || "Corporate Setup"}
            </span>
            <span className="text-[9px] font-bold text-emerald-400 bg-emerald-950/80 px-2 py-0.5 rounded-full uppercase border border-emerald-900 tracking-wider inline-block mt-2">
              {userProfile.role}
            </span>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              if (item.hideForViewer && userProfile.role === "viewer") return null;
              const IconComp = item.icon;
              const isSelected = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id as any);
                    setShowMobileMenu(false);
                  }}
                  className={`w-full flex items-center space-x-3 py-3 px-4 rounded-xl text-xs font-bold transition ${
                    isSelected 
                      ? "bg-emerald-600 text-white" 
                      : "text-slate-400 hover:bg-slate-800 hover:text-white"
                  }`}
                >
                  <IconComp className="w-4 h-4 flex-shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="pt-3 border-t border-slate-800 space-y-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-emerald-600 flex items-center justify-center text-xs font-bold text-white uppercase">
                {userProfile.name?.charAt(0)}
              </div>
              <span className="text-xs font-bold text-white block">{userProfile.name}</span>
            </div>
            <button
              id="btn-logout-mobile"
              onClick={() => {
                setShowMobileMenu(false);
                handleLogout();
              }}
              className="w-full py-2.5 bg-slate-800 hover:bg-red-950/20 text-slate-400 hover:text-red-400 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}

      {/* 3. MAIN WORKSPACE CONTENT AREA */}
      <main className="flex-grow p-6 md:p-8 overflow-y-auto max-h-screen">
        
        {/* Top bar on desktop containing real-time Activity bell */}
        <div className="hidden md:flex justify-end mb-6 items-center space-x-4">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 font-semibold bg-white px-3 py-1.5 border rounded-xl shadow-sm border-slate-100">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Secure Database Connected</span>
          </div>

          <button
            onClick={() => setShowNotifSidebar(!showNotifSidebar)}
            className="bg-white hover:bg-slate-50 p-2.5 rounded-xl border text-slate-500 hover:text-slate-800 transition relative flex items-center gap-1.5 shadow-sm border-slate-100 cursor-pointer text-xs font-bold"
          >
            <Bell className="w-4 h-4 text-emerald-600" />
            <span>Activity Log</span>
            {notifications.length > 0 && (
              <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-white animate-pulse"></span>
            )}
          </button>
        </div>

        {/* ACTIVE SUB-VIEW SELECTOR */}
        <div className="animate-in fade-in duration-300">
          {activeTab === "dashboard" && (
            <DashboardView 
              invoices={filteredInvoices} 
              userProfile={userProfile} 
              memberProfiles={memberProfiles}
              onNavigateToUpload={() => setActiveTab("upload")}
              onNavigateToInvoices={() => setActiveTab("database")}
              workspaceCurrency={selectedCurrency || workspace?.currency || "INR"}
              defaultWorkspaceCurrency={workspace?.currency || "INR"}
              onRefresh={handleRefreshWorkspace}
              dateFilter={dateFilter}
              onCurrencyChange={handleCurrencyChange}
              onDateFilterChange={handleDateFilterChange}
              onResetFilters={handleResetFilters}
              workspaceName={workspace?.name || "Corporate Setup"}
              workspace={workspace}
            />
          )}

          {activeTab === "database" && (
            <InvoiceListView 
              invoices={filteredInvoices} 
              userProfile={userProfile} 
              memberProfiles={memberProfiles}
              onRefresh={handleRefreshWorkspace}
              workspaceCurrency={selectedCurrency || workspace?.currency || "INR"}
              workspace={workspace}
            />
          )}

          {activeTab === "upload" && userProfile.role !== "viewer" && (
            <UploadView 
              userProfile={userProfile} 
              existingInvoices={invoices}
              onUploadSuccess={() => {
                setActiveTab("database");
                handleRefreshWorkspace();
              }}
              workspaceCurrency={selectedCurrency || workspace?.currency || "INR"}
            />
          )}

          {activeTab === "reports" && (
            <ReportsView 
              invoices={filteredInvoices} 
              workspaceCurrency={selectedCurrency || workspace?.currency || "INR"}
            />
          )}

          {activeTab === "insights" && (
            <SmartInsightsView 
              invoices={filteredInvoices}
              workspaceCurrency={selectedCurrency || workspace?.currency || "INR"}
              workspaceName={workspace?.name || "Corporate Setup"}
              dateFilter={dateFilter}
            />
          )}

          {activeTab === "settings" && (
            <WorkspaceSettings 
              workspace={workspace} 
              userProfile={userProfile} 
              memberProfiles={memberProfiles}
              onRefresh={handleRefreshWorkspace}
            />
          )}
        </div>
      </main>

      {/* 4. FLOATING REAL-TIME ACTIVITY SIDEBAR */}
      {showNotifSidebar && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex justify-end font-sans">
          <div className="bg-white w-full max-w-sm h-full shadow-2xl p-6 border-l border-slate-100 flex flex-col justify-between animate-in slide-in-from-right duration-200">
            <div className="space-y-6 overflow-y-auto flex-grow pr-1">
              <div className="flex items-center justify-between pb-4 border-b">
                <span className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <Bell className="w-4 h-4 text-emerald-600 animate-bounce" />
                  Workspace Feed
                </span>
                <button
                  onClick={() => setShowNotifSidebar(false)}
                  className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-700 rounded-full transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <NotificationCenter notifications={notifications} />
            </div>

            <div className="pt-4 border-t border-slate-100 mt-4 text-center">
              <button
                onClick={() => setShowNotifSidebar(false)}
                className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs transition cursor-pointer"
              >
                Close Panel
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
