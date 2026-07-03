import React, { useState, useEffect } from "react";
import { Workspace, UserProfile, UserRole } from "../types";
import { Copy, Check, Users, Shield, Link, Key, Trash2, Building, Sparkles, Coins, ArrowLeft } from "lucide-react";
import { doc, updateDoc, getDoc, writeBatch, collection, query, where, getDocs } from "firebase/firestore";
import { db } from "../lib/firebase";
import { SUPPORTED_CURRENCIES } from "../utils";
import { motion, AnimatePresence } from "motion/react";

interface WorkspaceSettingsProps {
  workspace: Workspace | null;
  userProfile: UserProfile | null;
  memberProfiles?: { [uid: string]: UserProfile };
  onRefresh: () => void;
}

export default function WorkspaceSettings({ workspace, userProfile, memberProfiles = {}, onRefresh }: WorkspaceSettingsProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [savingRoleId, setSavingRoleId] = useState<string | null>(null);
  const [updatingCurrency, setUpdatingCurrency] = useState(false);
  const [memberToRemove, setMemberToRemove] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletingWorkspaceState, setDeletingWorkspaceState] = useState(false);
  const [activeLegalPage, setActiveLegalPage] = useState<"privacy" | "terms" | "disclaimer" | "contact" | null>(null);

  const showToast = (message: string, type: "success" | "error") => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 3000);
  };

  const inviteLink = `${window.location.origin}?invite=${workspace?.inviteCode || ""}`;

  const handleCurrencyChange = async (newCurrency: string) => {
    if (!workspace || !userProfile) return;

    const isOwner = workspace.ownerId === userProfile.id;
    if (!isOwner) {
      alert("Permission denied. Only the Workspace Owner can modify workspace settings.");
      return;
    }

    setUpdatingCurrency(true);

    try {
      const wsDocRef = doc(db, "workspaces", workspace.id);
      await updateDoc(wsDocRef, {
        currency: newCurrency
      });
      onRefresh();
    } catch (err) {
      console.error(err);
      alert("Failed to update currency setting.");
    } finally {
      setUpdatingCurrency(false);
    }
  };

  const handleCopyCode = () => {
    if (!workspace) return;
    navigator.clipboard.writeText(workspace.inviteCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(inviteLink);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleRoleChange = async (targetUid: string, newRole: UserRole) => {
    if (!workspace || !userProfile) return;
    
    // Check permissions: only the owner can update roles
    const isOwner = workspace.ownerId === userProfile.id;
    if (!isOwner) {
      alert("Permission denied. Only the Workspace Owner can modify roles.");
      return;
    }

    // Owner cannot change their own role or other admin's role unless they are the owner
    if (targetUid === workspace.ownerId && newRole !== "admin") {
      alert("You cannot change the role of the workspace owner.");
      return;
    }

    setSavingRoleId(targetUid);

    try {
      const wsDocRef = doc(db, "workspaces", workspace.id);
      const updatedMembers = { ...workspace.members, [targetUid]: newRole };
      
      await updateDoc(wsDocRef, {
        members: updatedMembers
      });

      // Also update that user's specific profile role so they get immediate UI updates on reload
      const userRef = doc(db, "users", targetUid);
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        await updateDoc(userRef, {
          role: newRole
        });
      }

      onRefresh();
    } catch (err) {
      console.error(err);
      alert("Failed to update user role.");
    } finally {
      setSavingRoleId(null);
    }
  };

  const handleRemoveMember = (targetUid: string) => {
    if (!workspace || !userProfile) return;

    const isOwner = workspace.ownerId === userProfile.id;
    if (!isOwner) {
      showToast("Permission denied. Only the Workspace Owner can remove members.", "error");
      return;
    }

    if (targetUid === workspace.ownerId) {
      showToast("You cannot remove the workspace owner.", "error");
      return;
    }

    setMemberToRemove(targetUid);
  };

  const confirmRemoveMember = async (targetUid: string) => {
    if (!workspace || !userProfile) return;

    setSavingRoleId(targetUid);

    try {
      const batch = writeBatch(db);
      const wsDocRef = doc(db, "workspaces", workspace.id);
      
      const updatedMembers = { ...workspace.members };
      delete updatedMembers[targetUid];

      const updatedEmails = { ...workspace.memberEmails };
      delete updatedEmails[targetUid];

      const updatedNames = { ...workspace.memberNames || {} };
      delete updatedNames[targetUid];

      batch.update(wsDocRef, {
        members: updatedMembers,
        memberEmails: updatedEmails,
        memberNames: updatedNames
      });

      // Kick user from workspace in their user profile by setting workspaceId to blank
      const targetUserDocRef = doc(db, "users", targetUid);
      batch.update(targetUserDocRef, {
        workspaceId: "",
        role: "viewer" // default fallback
      });

      await batch.commit();

      showToast("Member removed successfully.", "success");
      onRefresh();
    } catch (err) {
      console.error(err);
      showToast("Failed to remove member. Please try again.", "error");
    } finally {
      setSavingRoleId(null);
    }
  };

  const handleDeleteWorkspace = async () => {
    if (!workspace || !userProfile) return;

    const isOwner = workspace.ownerId === userProfile.id;
    if (!isOwner) {
      showToast("Permission denied. Only the Workspace Owner can delete the workspace.", "error");
      return;
    }

    setDeletingWorkspaceState(true);
    setShowDeleteConfirm(false);

    try {
      const batch = writeBatch(db);

      // 1. Get and delete all invoices/expenses belonging to this workspace
      const invoicesQuery = query(collection(db, "invoices"), where("workspaceId", "==", workspace.id));
      const invoicesSnapshot = await getDocs(invoicesQuery);
      
      // Delete invoices from Firebase Storage if they have images
      for (const invDoc of invoicesSnapshot.docs) {
        const invData = invDoc.data();
        if (invData.imageUrl && (invData.imageUrl.startsWith("http") || invData.imageUrl.startsWith("gs://"))) {
          try {
            const { ref, deleteObject } = await import("firebase/storage");
            const { storage } = await import("../lib/firebase");
            const storageRef = ref(storage, invData.imageUrl);
            await deleteObject(storageRef);
          } catch (storageErr) {
            console.warn("Skipping storage image deletion on workspace delete:", storageErr);
          }
        }
        batch.delete(invDoc.ref);
      }

      // 2. Get and delete all notifications for this workspace
      const notificationsQuery = query(collection(db, "notifications"), where("workspaceId", "==", workspace.id));
      const notificationsSnapshot = await getDocs(notificationsQuery);
      notificationsSnapshot.docs.forEach((notifDoc) => {
        batch.delete(notifDoc.ref);
      });

      // 3. Update all member profiles to clear their workspaceId and role
      const memberUids = Object.keys(workspace.members || {});
      memberUids.forEach((uid) => {
        const userDocRef = doc(db, "users", uid);
        batch.update(userDocRef, {
          workspaceId: "",
          role: "viewer"
        });
      });

      // 4. Delete the workspace document itself
      const wsDocRef = doc(db, "workspaces", workspace.id);
      batch.delete(wsDocRef);

      // Commit the batch write
      await batch.commit();

      showToast("Workspace deleted successfully.", "success");
      onRefresh();
    } catch (err) {
      console.error("Error deleting workspace:", err);
      showToast("Failed to delete workspace. Please try again.", "error");
    } finally {
      setDeletingWorkspaceState(false);
    }
  };

  if (activeLegalPage) {
    return (
      <div className="max-w-3xl mx-auto space-y-6 font-sans animate-fade-in py-4">
        {/* Back button */}
        <button
          id="btn-back-to-settings"
          onClick={() => setActiveLegalPage(null)}
          className="flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-slate-800 transition cursor-pointer bg-slate-100 hover:bg-slate-200 px-4 py-2.5 rounded-2xl"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Settings
        </button>

        {/* Render selected content */}
        <div className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm space-y-6 overflow-y-auto max-h-[80vh] scrollbar-thin">
          {activeLegalPage === "privacy" && (
            <div className="space-y-5 text-slate-600">
              <div className="flex items-center gap-3 text-emerald-600 pb-3 border-b border-slate-100">
                <div className="bg-emerald-50 p-2.5 rounded-2xl">
                  <Shield className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-800">Privacy Policy</h2>
                  <p className="text-[10px] text-slate-400 mt-0.5">Last Updated: July 2, 2026</p>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-slate-700">
                Welcome to Expense AI. Your privacy is important to us. This Privacy Policy explains what information we collect, how we use it, and how we protect it when you use our application.
              </p>
              
              <div className="space-y-2 bg-slate-50/50 p-4 rounded-2xl border border-slate-100/50">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">1. Information We Collect</h3>
                <p className="text-xs leading-relaxed text-slate-500 mb-2">When you use Expense AI, we may collect:</p>
                <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600 font-medium">
                  <li>Full Name</li>
                  <li>Email Address</li>
                  <li>Workspace Information</li>
                  <li>User Role (Owner, Admin, Editor, Viewer)</li>
                  <li>Uploaded Invoice Images or PDF Files</li>
                  <li>AI Extracted Invoice Data</li>
                  <li>Manual Expense Entries</li>
                  <li>Quick Expense Entries</li>
                  <li>Expense Reports and Analytics</li>
                  <li>Application Usage Information (such as login activity and basic error logs)</li>
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">2. How We Use Your Information</h3>
                <p className="text-xs leading-relaxed text-slate-500 mb-2">We use your information to:</p>
                <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600 font-medium">
                  <li>Create and manage your account.</li>
                  <li>Authenticate your identity.</li>
                  <li>Process uploaded invoices using AI.</li>
                  <li>Store and organize expense records.</li>
                  <li>Generate reports and analytics.</li>
                  <li>Enable collaboration within shared workspaces.</li>
                  <li>Improve application performance and security.</li>
                </ul>
              </div>

              <div className="space-y-2 bg-slate-50/50 p-4 rounded-2xl border border-slate-100/50">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">3. AI Processing</h3>
                <p className="text-xs leading-relaxed text-slate-500 mb-2">When you upload an invoice, AI automatically extracts information such as:</p>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 pl-5 pb-2 text-xs text-slate-600 font-medium">
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                    <span>Shop Name</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                    <span>Invoice Number</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                    <span>Date</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                    <span>Products</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                    <span>Quantity</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                    <span>Brand</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                    <span>Prices</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                    <span>Total Amount</span>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-slate-500 italic border-t border-slate-100/60 pt-2 mt-2">
                  AI-generated results may not always be completely accurate. Users should review extracted information before saving.
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">4. Data Storage</h3>
                <p className="text-xs leading-relaxed text-slate-600">
                  Your information is securely stored using Google Firebase services, including:
                </p>
                <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600 font-medium">
                  <li>Firebase Authentication</li>
                  <li>Cloud Firestore</li>
                  <li>Firebase Storage</li>
                </ul>
                <p className="text-xs leading-relaxed text-slate-600 mt-2">
                  Reasonable security measures are used to protect your information.
                </p>
              </div>

              <div className="space-y-2 bg-slate-50/50 p-4 rounded-2xl border border-slate-100/50">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">5. Workspace Privacy</h3>
                <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600 font-medium">
                  <li>Only members of the same workspace can access that workspace's expense data.</li>
                  <li>Users from other workspaces cannot access your information.</li>
                  <li>Workspace Owners manage member access and permissions.</li>
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">6. Data Sharing</h3>
                <p className="text-xs leading-relaxed text-slate-600">
                  We do not sell your personal information. We only share information:
                </p>
                <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600 font-medium">
                  <li>With members of your workspace.</li>
                  <li>When required by applicable law.</li>
                  <li>When necessary to protect the security of the application.</li>
                </ul>
              </div>

              <div className="space-y-2 bg-slate-50/50 p-4 rounded-2xl border border-slate-100/50">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">7. Data Deletion</h3>
                <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600 font-medium">
                  <li>Workspace Owners may delete an entire workspace.</li>
                  <li>When a workspace is deleted, all associated expense records, uploaded invoices, reports, and workspace data are permanently removed.</li>
                  <li>Users who are removed from a workspace immediately lose access to its data.</li>
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">8. Security</h3>
                <p className="text-xs leading-relaxed text-slate-600">
                  We implement appropriate technical measures to help protect your information. However, no online service can guarantee absolute security.
                </p>
              </div>

              <div className="space-y-2 bg-slate-50/50 p-4 rounded-2xl border border-slate-100/50">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">9. Your Rights</h3>
                <p className="text-xs leading-relaxed text-slate-500 mb-2">You may:</p>
                <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600 font-medium">
                  <li>Access your stored information.</li>
                  <li>Update your profile information.</li>
                  <li>Leave a workspace.</li>
                  <li>Request deletion of your account or workspace data, where applicable.</li>
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">10. Changes to this Policy</h3>
                <p className="text-xs leading-relaxed text-slate-600">
                  We may update this Privacy Policy from time to time. Any significant changes will be reflected by updating the "Last Updated" date.
                </p>
              </div>

              <div className="space-y-3 bg-emerald-50/40 p-4 rounded-2xl border border-emerald-100 text-emerald-950">
                <h3 className="text-xs font-bold text-emerald-900 uppercase tracking-wider">11. Contact Us</h3>
                <p className="text-xs leading-relaxed">
                  If you have questions regarding this Privacy Policy, please contact us.
                </p>
                <p className="text-xs font-bold">
                  Email: <a href="mailto:bisnumondal963@.com" className="underline hover:text-emerald-700">bisnumondal963@.com</a>
                </p>
              </div>
            </div>
          )}

          {activeLegalPage === "terms" && (
            <div className="space-y-4 text-slate-600">
              <div className="flex items-center gap-3 text-blue-600 pb-3 border-b">
                <div className="bg-blue-50 p-2.5 rounded-2xl">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-800">Terms of Service</h2>
                  <p className="text-[10px] text-slate-400 mt-0.5">Last Updated: July 2, 2026</p>
                </div>
              </div>

              <p className="text-xs leading-relaxed">
                Welcome to Expense AI. By accessing or using our services, you agree to be bound by these Terms of Service.
              </p>

              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">1. Account & Workspace Eligibility</h3>
                <p className="text-xs leading-relaxed">
                  Users must log in via a valid Google Account or email credentials. You are solely responsible for all actions taken inside your workspace, including invite code distribution and membership modifications.
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">2. Acceptable Use</h3>
                <p className="text-xs leading-relaxed">
                  You agree not to upload malicious files, exploit receipt OCR parsers, or attempt to bypass Firestore security rules. We reserve the right to suspend accounts violating system integrity.
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">3. Workspace Data Limitations</h3>
                <p className="text-xs leading-relaxed">
                  Workspace resources and AI-extracted details depend on Firebase and Gemini services. We do not guarantee uninterrupted system availability or 100% OCR extraction accuracy.
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">4. Amendments</h3>
                <p className="text-xs leading-relaxed">
                  We update these terms occasionally to match new feature rollouts. Continued usage of Expense AI implies acceptance of modified terms.
                </p>
              </div>
            </div>
          )}

          {activeLegalPage === "disclaimer" && (
            <div className="space-y-4 text-slate-600">
              <div className="flex items-center gap-3 text-amber-600 pb-3 border-b">
                <div className="bg-amber-50 p-2.5 rounded-2xl">
                  <Coins className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-800">Disclaimer</h2>
                  <p className="text-[10px] text-slate-400 mt-0.5">Last Updated: July 2, 2026</p>
                </div>
              </div>

              <p className="text-xs leading-relaxed font-semibold text-amber-700 bg-amber-50/55 p-3 rounded-xl border border-amber-100">
                ⚠️ For informational and workspace tracking purposes only.
              </p>

              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">1. Not Financial or Tax Advice</h3>
                <p className="text-xs leading-relaxed">
                  Expense AI provides automated categorization and receipt extraction tools powered by Google Gemini models. The calculations, metrics, tax estimations, and reports provided are for auxiliary convenience and do not constitute certified professional financial, accounting, or tax advice.
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">2. Accuracy of AI OCR</h3>
                <p className="text-xs leading-relaxed">
                  AI-driven extraction of receipt metadata, grand totals, merchant names, and itemized entries may occasionally contain errors due to handwriting, camera lighting, or custom invoice formats. Users must review and verify all extracted data points before reporting or filing.
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">3. Limitation of Liability</h3>
                <p className="text-xs leading-relaxed">
                  Expense AI, its developers, and affiliates are not liable for any financial losses, audit discrepancies, database storage lags, or business disruptions arising from your reliance on our tools.
                </p>
              </div>
            </div>
          )}

          {activeLegalPage === "contact" && (
            <div className="space-y-4 text-slate-600">
              <div className="flex items-center gap-3 text-purple-600 pb-3 border-b">
                <div className="bg-purple-50 p-2.5 rounded-2xl">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-800">Contact & Support</h2>
                  <p className="text-[10px] text-slate-400 mt-0.5">Help Center & Team Contacts</p>
                </div>
              </div>

              <p className="text-xs leading-relaxed">
                Have questions, feedback, or need assistance with your workspace? Our team is ready to assist you.
              </p>

              <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100 space-y-4 text-slate-700">
                <div className="space-y-1">
                  <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide">Developer Support</span>
                  <span className="text-xs font-bold text-slate-800">support@expenseai.app</span>
                </div>
                <div className="space-y-1">
                  <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide">Business Queries</span>
                  <span className="text-xs font-bold text-slate-800">enterprise@expenseai.app</span>
                </div>
                <div className="space-y-1">
                  <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide">Workspace Technical Support</span>
                  <p className="text-xs leading-relaxed text-slate-500">
                    Please include your active Workspace ID and Registered Owner email when submitting ticket queries.
                  </p>
                </div>
              </div>

              <p className="text-xs text-slate-400 leading-relaxed">
                * Note: For workspace-specific problems, please check with your workspace Admin/Owner to confirm they haven't modified your membership role settings.
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8 font-sans">
      
      {/* Title Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Workspace Management</h1>
        <p className="text-sm text-slate-500 mt-1">
          Manage member permissions, roles, and configure workspace invites.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
        
        {/* Invite link card (Left column) */}
        <div className="md:col-span-5 space-y-6">
          <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-5">
            <div className="flex items-center space-x-3 text-emerald-600">
              <div className="bg-emerald-50 p-2.5 rounded-2xl">
                <Building className="w-5 h-5" />
              </div>
              <span className="text-sm font-bold text-slate-800 tracking-tight">Workspace Details</span>
            </div>

            <div className="space-y-4">
              <div>
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide">Workspace Name</span>
                <span className="text-base font-extrabold text-slate-800 block mt-1">{workspace?.name || "Corporate Setup"}</span>
              </div>

              <div>
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide">Your Role</span>
                <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 py-1 px-3 rounded-full border border-emerald-100 inline-block mt-1 uppercase tracking-wider">
                  {userProfile?.role}
                </span>
              </div>
            </div>
          </div>

          {/* Currency Settings Card */}
          <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-5">
            <div className="flex items-center space-x-3 text-amber-600">
              <div className="bg-amber-50 p-2.5 rounded-2xl">
                <Coins className="w-5 h-5" />
              </div>
              <span className="text-sm font-bold text-slate-800 tracking-tight">Currency Settings</span>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              Choose the default currency for all dashboards, lists, and generated reports in this workspace.
            </p>

            <div className="space-y-1.5 pt-1">
              <label htmlFor="select-workspace-currency" className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide">
                Default Workspace Currency
              </label>
              <select
                id="select-workspace-currency"
                value={workspace?.currency || "INR"}
                disabled={(workspace && workspace.ownerId !== userProfile?.id) || updatingCurrency}
                onChange={(e) => handleCurrencyChange(e.target.value)}
                className="w-full text-xs p-3 border border-slate-200 rounded-2xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium text-slate-700 disabled:opacity-60 cursor-pointer"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
              {(workspace && workspace.ownerId !== userProfile?.id) && (
                <p className="text-[10px] text-slate-400 italic">
                  * Only the Workspace Owner can edit currency settings.
                </p>
              )}
            </div>
          </div>

          <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-5">
            <div className="flex items-center space-x-3 text-blue-600">
              <div className="bg-blue-50 p-2.5 rounded-2xl">
                <Sparkles className="w-5 h-5" />
              </div>
              <span className="text-sm font-bold text-slate-800 tracking-tight">Invite Members</span>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              Share these credentials with your team, family, or employees. Anyone who registers with this code will join your workspace.
            </p>

            <div className="space-y-4 pt-2">
              {/* Invite Code */}
              <div className="space-y-1.5">
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide">Invite Code</span>
                <div className="flex items-center gap-2">
                  <div className="flex-grow p-3 bg-slate-50 border rounded-2xl font-mono text-xs font-bold text-slate-800 text-center tracking-widest select-all">
                    {workspace?.inviteCode || "EXP-CODE"}
                  </div>
                  <button
                    id="btn-copy-invite-code"
                    onClick={handleCopyCode}
                    className="p-3 border rounded-2xl bg-white hover:bg-slate-50 transition text-slate-500 cursor-pointer"
                  >
                    {copiedCode ? <Check className="w-4 h-4 text-emerald-600 animate-scale" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Invite Link */}
              <div className="space-y-1.5">
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide">Direct Invite Link</span>
                <div className="flex items-center gap-2">
                  <div className="flex-grow p-3 bg-slate-50 border rounded-2xl text-[10px] font-medium text-slate-500 truncate select-all">
                    {inviteLink}
                  </div>
                  <button
                    id="btn-copy-invite-link"
                    onClick={handleCopyLink}
                    className="p-3 border rounded-2xl bg-white hover:bg-slate-50 transition text-slate-500 cursor-pointer"
                  >
                    {copiedLink ? <Check className="w-4 h-4 text-emerald-600 animate-scale" /> : <Link className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Member directory card (Right column) */}
        <div className="md:col-span-7 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-6">
          <div className="flex items-center space-x-3 text-purple-600 pb-2 border-b border-slate-100">
            <div className="bg-purple-50 p-2.5 rounded-2xl">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <span className="text-sm font-bold text-slate-800 tracking-tight block">Workspace Directory</span>
              <span className="text-[10px] text-slate-400 block mt-0.5">Total members: {Object.keys(workspace?.members || {}).length}</span>
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto pr-1">
            {workspace && Object.entries(workspace.members).map(([uid, role]) => {
              const email = workspace.memberEmails?.[uid] || "Workspace Member";
              const isOwner = uid === workspace.ownerId;
              const isMe = uid === userProfile?.id;
              
              const profile = memberProfiles[uid];
              const registeredName = (profile && profile.name && profile.name.trim() !== "") ? profile.name : null;
              const displayName = registeredName || (workspace.memberNames?.[uid] || email.split("@")[0]);

              return (
                <div key={uid} className="py-4 flex items-center justify-between gap-4">
                  <div className="space-y-1 truncate">
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="text-sm font-bold text-slate-800 truncate">{displayName}</span>
                      {isMe && <span className="text-[9px] font-bold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">You</span>}
                    </div>
                    <span className="text-[11px] text-slate-400 block truncate">{email}</span>
                  </div>

                  <div className="flex items-center gap-3">
                    {/* Role dropdown/selector */}
                    {isOwner ? (
                      <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-100 uppercase tracking-wider flex items-center gap-1">
                        <Shield className="w-3 h-3" /> Owner
                      </span>
                    ) : (workspace && workspace.ownerId === userProfile?.id) ? (
                      <div className="flex items-center gap-2">
                        <select
                          value={role}
                          disabled={savingRoleId === uid}
                          onChange={(e) => handleRoleChange(uid, e.target.value as UserRole)}
                          className="text-[10px] font-bold p-1 border rounded-lg bg-white"
                        >
                          <option value="admin">Admin</option>
                          <option value="editor">Editor</option>
                          <option value="viewer">Viewer</option>
                        </select>

                        <button
                          disabled={savingRoleId === uid}
                          onClick={() => handleRemoveMember(uid)}
                          className="p-1 text-slate-400 hover:text-red-600 rounded transition animate-fade-in"
                          title="Remove Member"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span className="text-[10px] font-bold text-slate-500 bg-slate-50 px-2.5 py-1 rounded-full border border-slate-100 uppercase tracking-wider">
                        {role}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

      </div>

      {workspace && workspace.ownerId === userProfile?.id && (
        <div className="bg-red-50/50 p-6 rounded-3xl border border-red-100 shadow-sm space-y-4 animate-fade-in mt-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-red-900 flex items-center gap-2">
                🗑️ Delete Workspace
              </h3>
              <p className="text-xs text-red-700 leading-relaxed max-w-xl">
                This action is permanent and cannot be undone. Deleting this workspace will permanently remove workspace information, all expense records, and member list.
              </p>
            </div>
            <button
              id="btn-delete-workspace"
              onClick={() => setShowDeleteConfirm(true)}
              className="py-2.5 px-5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-2xl text-xs transition cursor-pointer shrink-0 shadow-sm shadow-red-100"
            >
              Delete Workspace
            </button>
          </div>
        </div>
      )}

      {/* Legal Section */}
      <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-5 mt-8 animate-fade-in">
        <div className="flex items-center space-x-3 text-slate-600 pb-2 border-b border-slate-100">
          <div className="bg-slate-50 p-2.5 rounded-2xl">
            <Shield className="w-5 h-5 text-slate-500" />
          </div>
          <div>
            <span className="text-sm font-bold text-slate-800 tracking-tight block">Legal & Agreements</span>
            <span className="text-[10px] text-slate-400 block mt-0.5">Privacy Policy, Terms of Service, Disclaimer, Contact & Support</span>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-1">
          <button
            id="btn-legal-privacy"
            onClick={() => setActiveLegalPage("privacy")}
            className="flex items-center gap-3 p-4 rounded-2xl border border-slate-100 bg-slate-50/50 hover:bg-slate-50 hover:border-slate-200 transition text-left cursor-pointer group"
          >
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl group-hover:bg-emerald-100 transition">
              <Shield className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-bold text-slate-800 block">Privacy Policy</span>
              <span className="text-[9px] text-slate-400 block mt-0.5">Your data rights</span>
            </div>
          </button>

          <button
            id="btn-legal-terms"
            onClick={() => setActiveLegalPage("terms")}
            className="flex items-center gap-3 p-4 rounded-2xl border border-slate-100 bg-slate-50/50 hover:bg-slate-50 hover:border-slate-200 transition text-left cursor-pointer group"
          >
            <div className="p-2 bg-blue-50 text-blue-600 rounded-xl group-hover:bg-blue-100 transition">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-bold text-slate-800 block">Terms of Service</span>
              <span className="text-[9px] text-slate-400 block mt-0.5">Usage guidelines</span>
            </div>
          </button>

          <button
            id="btn-legal-disclaimer"
            onClick={() => setActiveLegalPage("disclaimer")}
            className="flex items-center gap-3 p-4 rounded-2xl border border-slate-100 bg-slate-50/50 hover:bg-slate-50 hover:border-slate-200 transition text-left cursor-pointer group"
          >
            <div className="p-2 bg-amber-50 text-amber-600 rounded-xl group-hover:bg-amber-100 transition">
              <Coins className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-bold text-slate-800 block">Disclaimer</span>
              <span className="text-[9px] text-slate-400 block mt-0.5">Limits of liability</span>
            </div>
          </button>

          <button
            id="btn-legal-contact"
            onClick={() => setActiveLegalPage("contact")}
            className="flex items-center gap-3 p-4 rounded-2xl border border-slate-100 bg-slate-50/50 hover:bg-slate-50 hover:border-slate-200 transition text-left cursor-pointer group"
          >
            <div className="p-2 bg-purple-50 text-purple-600 rounded-xl group-hover:bg-purple-100 transition">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-bold text-slate-800 block">Contact & Support</span>
              <span className="text-[9px] text-slate-400 block mt-0.5">Help & ticketing</span>
            </div>
          </button>
        </div>
      </div>

      {/* Toast Notification Container */}
      <div className="fixed top-5 right-5 z-50 space-y-2 pointer-events-none max-w-sm w-full">
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: -20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.2 } }}
              className={`p-4 rounded-2xl shadow-xl flex items-center gap-3 border pointer-events-auto ${
                toast.type === "success" 
                  ? "bg-emerald-50 border-emerald-100 text-emerald-950 shadow-emerald-100/40" 
                  : "bg-red-50 border-red-100 text-red-950 shadow-red-100/40"
              }`}
            >
              <div className={`p-1.5 rounded-xl ${toast.type === "success" ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>
                <Check className="w-4 h-4" />
              </div>
              <span className="text-xs font-bold">{toast.message}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Confirmation Dialog Modal */}
      <AnimatePresence>
        {memberToRemove && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl max-w-sm w-full p-6 border border-slate-100 shadow-xl space-y-6"
            >
              <div className="text-center space-y-2">
                <div className="mx-auto w-12 h-12 bg-red-50 text-red-500 rounded-full flex items-center justify-center mb-4">
                  <Trash2 className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-bold text-slate-800">Remove Member</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Are you sure you want to remove this member from the workspace?
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => setMemberToRemove(null)}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={async () => {
                    const uid = memberToRemove;
                    setMemberToRemove(null);
                    await confirmRemoveMember(uid);
                  }}
                  className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-xl text-xs transition cursor-pointer"
                >
                  Remove Member
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Workspace Confirmation Dialog Modal */}
      <AnimatePresence>
        {showDeleteConfirm && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl max-w-md w-full p-6 border border-slate-100 shadow-xl space-y-6"
            >
              <div className="text-center space-y-3">
                <div className="mx-auto w-12 h-12 bg-red-50 text-red-500 rounded-full flex items-center justify-center mb-2">
                  <Trash2 className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-extrabold text-slate-800">Delete Workspace</h3>
                <div className="text-left text-xs text-slate-500 leading-relaxed bg-slate-50 p-4 rounded-2xl border border-slate-100 space-y-2">
                  <p className="font-bold text-slate-700">
                    This action is permanent and cannot be undone. Deleting this workspace will permanently remove:
                  </p>
                  <ul className="list-disc pl-5 space-y-1 text-slate-600">
                    <li>Workspace information</li>
                    <li>All expense records</li>
                    <li>AI extracted invoice data</li>
                    <li>Uploaded invoices/images</li>
                    <li>Reports</li>
                    <li>Analytics</li>
                    <li>Member list</li>
                    <li>Invite code</li>
                    <li>All workspace settings</li>
                  </ul>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  disabled={deletingWorkspaceState}
                  onClick={() => setShowDeleteConfirm(false)}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs transition cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  disabled={deletingWorkspaceState}
                  onClick={handleDeleteWorkspace}
                  className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-xl text-xs transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {deletingWorkspaceState ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      <span>Deleting...</span>
                    </>
                  ) : (
                    <span>Delete Workspace</span>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
