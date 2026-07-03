import React, { useState } from "react";
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  sendPasswordResetEmail 
} from "firebase/auth";
import { 
  doc, 
  setDoc, 
  getDoc, 
  collection, 
  query, 
  where, 
  getDocs,
  updateDoc
} from "firebase/firestore";
import { auth, db } from "../lib/firebase";
import { generateInviteCode } from "../utils";
import { LogIn, UserPlus, Key, Eye, EyeOff, Building, Link2, Info } from "lucide-react";

interface AuthScreenProps {
  onAuthSuccess: () => void;
}

export default function AuthScreen({ onAuthSuccess }: AuthScreenProps) {
  const [isLogin, setIsLogin] = useState(true);
  const [isReset, setIsReset] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  
  // Registration Flow Workspace Choice
  const [workspaceMode, setWorkspaceMode] = useState<"create" | "join">("create");
  const [workspaceName, setWorkspaceName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  
  // States
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");

    try {
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      const uid = userCredential.user.uid;

      // Verify user profile exists in Firestore
      const userDocRef = doc(db, "users", uid);
      const userDoc = await getDoc(userDocRef);

      if (!userDoc.exists()) {
        // If profile doesn't exist, log out or auto-create a default one
        setError("User profile not found. Please register a new account.");
        await auth.signOut();
        setLoading(false);
        return;
      }

      onAuthSuccess();
    } catch (err: any) {
      console.error(err);
      const errMsg = err.message || "";
      if (
        err.code === "auth/operation-not-allowed" ||
        errMsg.includes("auth/operation-not-allowed") ||
        errMsg.includes("operation-not-allowed")
      ) {
        setError("Email/Password Authentication is not enabled in your Firebase project. Please go to the Firebase Console -> Authentication -> Sign-in method and enable 'Email/Password'.");
      } else if (
        err.code === "auth/user-not-found" || 
        err.code === "auth/wrong-password" || 
        err.code === "auth/invalid-credential" ||
        errMsg.includes("auth/user-not-found") ||
        errMsg.includes("auth/wrong-password") ||
        errMsg.includes("auth/invalid-credential") ||
        errMsg.includes("invalid-credential")
      ) {
        setError("Invalid email or password. Please try again.");
      } else {
        setError(errMsg || "An error occurred during sign in.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");

    if (!name.trim()) {
      setError("Please enter your name.");
      setLoading(false);
      return;
    }

    if (workspaceMode === "create" && !workspaceName.trim()) {
      setError("Please enter a workspace name.");
      setLoading(false);
      return;
    }

    if (workspaceMode === "join" && !inviteCode.trim()) {
      setError("Please enter a workspace invite code.");
      setLoading(false);
      return;
    }

    try {
      // 1. If joining, first verify the invite code before creating user auth
      let targetWorkspaceId = "";
      let targetWorkspaceName = "";

      if (workspaceMode === "join") {
        const cleanCode = inviteCode.toUpperCase().trim();
        const q = query(collection(db, "workspaces"), where("inviteCode", "==", cleanCode));
        const querySnapshot = await getDocs(q);

        if (querySnapshot.empty) {
          setError("Invalid invite code. Please check and try again.");
          setLoading(false);
          return;
        }

        const wsDoc = querySnapshot.docs[0];
        targetWorkspaceId = wsDoc.id;
        targetWorkspaceName = wsDoc.data().name;
      }

      // 2. Create actual user credentials or use existing if already authenticated
      let uid = "";
      if (auth.currentUser && auth.currentUser.email === email) {
        uid = auth.currentUser.uid;
      } else {
        try {
          const userCredential = await createUserWithEmailAndPassword(auth, email, password);
          uid = userCredential.user.uid;
        } catch (authErr: any) {
          if (authErr.code === "auth/email-already-in-use" || authErr.message?.includes("email-already-in-use")) {
            // Attempt to authenticate with the password they provided to complete their setup
            try {
              const userCredential = await signInWithEmailAndPassword(auth, email, password);
              uid = userCredential.user.uid;
            } catch (loginErr: any) {
              // If credentials don't match, propagate the original already-in-use error
              throw authErr;
            }
          } else {
            throw authErr;
          }
        }
      }

      if (workspaceMode === "create") {
        // Create new workspace
        const wsId = "ws-" + Math.random().toString(36).substring(2, 11);
        const code = generateInviteCode();

        const workspaceData = {
          id: wsId,
          name: workspaceName.trim(),
          inviteCode: code,
          ownerId: uid,
          members: {
            [uid]: "admin"
          },
          memberEmails: {
            [uid]: email
          },
          memberNames: {
            [uid]: name.trim()
          },
          createdAt: new Date()
        };

        await setDoc(doc(db, "workspaces", wsId), workspaceData);
        targetWorkspaceId = wsId;
      } else {
        // Join existing workspace
        const wsDocRef = doc(db, "workspaces", targetWorkspaceId);
        const wsDoc = await getDoc(wsDocRef);
        const wsData = wsDoc.data();

        if (wsData) {
          const updatedMembers = { ...wsData.members, [uid]: "viewer" };
          const updatedMemberEmails = { ...wsData.memberEmails, [uid]: email };
          const updatedMemberNames = { ...wsData.memberNames || {}, [uid]: name.trim() };
          await updateDoc(wsDocRef, {
            members: updatedMembers,
            memberEmails: updatedMemberEmails,
            memberNames: updatedMemberNames
          });
        }
      }

      // 3. Create User Profile
      await setDoc(doc(db, "users", uid), {
        id: uid,
        email,
        name: name.trim(),
        workspaceId: targetWorkspaceId,
        role: workspaceMode === "create" ? "admin" : "viewer",
        createdAt: new Date()
      });

      // Send a notification to the workspace members
      const notifyId = "notif-" + Math.random().toString(36).substring(2, 11);
      await setDoc(doc(db, "notifications", notifyId), {
        id: notifyId,
        workspaceId: targetWorkspaceId,
        message: `${name.trim()} joined the workspace.`,
        type: "upload",
        createdAt: new Date(),
        userEmail: email,
        userName: name.trim()
      });

      onAuthSuccess();
    } catch (err: any) {
      console.error(err);
      const errMsg = err.message || "";
      if (
        err.code === "auth/operation-not-allowed" ||
        errMsg.includes("auth/operation-not-allowed") ||
        errMsg.includes("operation-not-allowed")
      ) {
        setError("Email/Password Authentication is not enabled in your Firebase project. Please go to the Firebase Console -> Authentication -> Sign-in method and enable 'Email/Password'.");
      } else if (err.code === "auth/email-already-in-use" || errMsg.includes("auth/email-already-in-use") || errMsg.includes("email-already-in-use")) {
        setError("This email address is already in use. Try signing in instead.");
      } else if (err.code === "auth/weak-password" || errMsg.includes("auth/weak-password") || errMsg.includes("weak-password")) {
        setError("Password should be at least 6 characters.");
      } else {
        setError(errMsg || "An error occurred during registration.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");

    try {
      await sendPasswordResetEmail(auth, email);
      setMessage("Password reset email sent! Check your inbox.");
    } catch (err: any) {
      console.error(err);
      if (err.code === "auth/user-not-found") {
        setError("No user found with this email address.");
      } else {
        setError(err.message || "An error occurred. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  // Extract invite code from URL if present
  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("invite");
    if (code) {
      setIsLogin(false);
      setWorkspaceMode("join");
      setInviteCode(code);
    }
  }, []);

  return (
    <div id="auth-container" className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center items-center space-x-2">
          <div className="bg-emerald-600 text-white p-3 rounded-2xl shadow-md shadow-emerald-200">
            <Building className="w-8 h-8" />
          </div>
          <span className="text-3xl font-extrabold text-slate-900 tracking-tight">Expense <span className="text-emerald-600">AI</span></span>
        </div>
        <h2 className="mt-6 text-center text-xl font-medium text-slate-600">
          {isReset 
            ? "Reset your password" 
            : isLogin 
              ? "Sign in to manage expenses" 
              : "Create your workspace account"}
        </h2>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-6 shadow-xl shadow-slate-100 rounded-3xl border border-slate-100 sm:px-10">
          
          {error && (
            <div className="mb-4 bg-red-50 border-l-4 border-red-500 p-4 rounded-xl text-sm text-red-700 flex items-start space-x-2">
              <span>{error}</span>
            </div>
          )}

          {message && (
            <div className="mb-4 bg-emerald-50 border-l-4 border-emerald-500 p-4 rounded-xl text-sm text-emerald-700">
              <span>{message}</span>
            </div>
          )}

          {isReset ? (
            <form onSubmit={handleResetPassword} className="space-y-6">
              <div>
                <label htmlFor="reset-email" className="block text-sm font-semibold text-slate-700">
                  Email address
                </label>
                <div className="mt-1">
                  <input
                    id="reset-email"
                    name="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="appearance-none block w-full px-4 py-3 border border-slate-200 rounded-2xl shadow-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-slate-800 transition"
                    placeholder="you@example.com"
                  />
                </div>
              </div>

              <div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex justify-center py-3 px-4 border border-transparent rounded-2xl shadow-md text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500 transition disabled:opacity-50"
                >
                  {loading ? "Sending..." : "Send Reset Link"}
                </button>
              </div>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => setIsReset(false)}
                  className="text-sm font-medium text-emerald-600 hover:text-emerald-700 focus:outline-none transition"
                >
                  Back to Sign In
                </button>
              </div>
            </form>
          ) : isLogin ? (
            <form onSubmit={handleLogin} className="space-y-5">
              <div>
                <label htmlFor="login-email" className="block text-sm font-semibold text-slate-700">
                  Email address
                </label>
                <div className="mt-1">
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="appearance-none block w-full px-4 py-3 border border-slate-200 rounded-2xl shadow-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-slate-800 transition"
                    placeholder="you@example.com"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center">
                  <label htmlFor="login-password" className="block text-sm font-semibold text-slate-700">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsReset(true)}
                    className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 transition"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="mt-1 relative">
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="appearance-none block w-full px-4 py-3 border border-slate-200 rounded-2xl shadow-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-slate-800 transition pr-10"
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 transition"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              <div>
                <button
                  id="btn-login-submit"
                  type="submit"
                  disabled={loading}
                  className="w-full flex justify-center py-3 px-4 border border-transparent rounded-2xl shadow-md text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500 transition disabled:opacity-50"
                >
                  {loading ? "Signing in..." : <><LogIn className="w-4 h-4 mr-2" /> Sign In</>}
                </button>
              </div>

              <div className="relative my-4">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-100"></div>
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="px-2 bg-white text-slate-400 uppercase tracking-wider font-semibold">New to Expense AI?</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsLogin(false)}
                className="w-full flex justify-center py-3 px-4 border border-slate-200 rounded-2xl shadow-sm text-sm font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-slate-500 transition"
              >
                <UserPlus className="w-4 h-4 mr-2" /> Register Workspace Account
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label htmlFor="reg-name" className="block text-sm font-semibold text-slate-700">
                  Full Name
                </label>
                <div className="mt-1">
                  <input
                    id="reg-name"
                    name="name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="appearance-none block w-full px-4 py-3 border border-slate-200 rounded-2xl shadow-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-slate-800 transition"
                    placeholder="John Doe"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reg-email" className="block text-sm font-semibold text-slate-700">
                  Email address
                </label>
                <div className="mt-1">
                  <input
                    id="reg-email"
                    name="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="appearance-none block w-full px-4 py-3 border border-slate-200 rounded-2xl shadow-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-slate-800 transition"
                    placeholder="you@example.com"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reg-password" className="block text-sm font-semibold text-slate-700">
                  Password
                </label>
                <div className="mt-1 relative">
                  <input
                    id="reg-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="appearance-none block w-full px-4 py-3 border border-slate-200 rounded-2xl shadow-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-slate-800 transition pr-10"
                    placeholder="At least 6 characters"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 transition"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              {/* Workspace Options */}
              <div className="pt-2 border-t border-slate-100">
                <span className="block text-sm font-semibold text-slate-700 mb-2">Workspace setup</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setWorkspaceMode("create")}
                    className={`py-3 px-4 rounded-2xl text-xs font-semibold flex flex-col items-center justify-center border transition ${
                      workspaceMode === "create"
                        ? "bg-emerald-50 border-emerald-500 text-emerald-700 shadow-sm"
                        : "bg-white border-slate-200 text-slate-500 hover:bg-slate-50"
                    }`}
                  >
                    <Building className="w-4 h-4 mb-1" />
                    Create Workspace
                  </button>
                  <button
                    type="button"
                    onClick={() => setWorkspaceMode("join")}
                    className={`py-3 px-4 rounded-2xl text-xs font-semibold flex flex-col items-center justify-center border transition ${
                      workspaceMode === "join"
                        ? "bg-emerald-50 border-emerald-500 text-emerald-700 shadow-sm"
                        : "bg-white border-slate-200 text-slate-500 hover:bg-slate-50"
                    }`}
                  >
                    <Link2 className="w-4 h-4 mb-1" />
                    Join Existing
                  </button>
                </div>
              </div>

              {workspaceMode === "create" ? (
                <div>
                  <label htmlFor="reg-workspace-name" className="block text-sm font-semibold text-slate-700">
                    Workspace Name
                  </label>
                  <div className="mt-1">
                    <input
                      id="reg-workspace-name"
                      name="workspaceName"
                      type="text"
                      required
                      value={workspaceName}
                      onChange={(e) => setWorkspaceName(e.target.value)}
                      className="appearance-none block w-full px-4 py-3 border border-slate-200 rounded-2xl shadow-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-slate-800 transition"
                      placeholder="My Family, Acme Corp, Shop, etc."
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label htmlFor="reg-invite-code" className="block text-sm font-semibold text-slate-700">
                    Workspace Invite Code
                  </label>
                  <div className="mt-1">
                    <input
                      id="reg-invite-code"
                      name="inviteCode"
                      type="text"
                      required
                      value={inviteCode}
                      onChange={(e) => setInviteCode(e.target.value)}
                      className="appearance-none block w-full px-4 py-3 border border-slate-200 rounded-2xl shadow-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-slate-800 uppercase transition"
                      placeholder="EXP-XXXXXX"
                    />
                  </div>
                  <div className="mt-1 flex items-center space-x-1 text-xs text-slate-400">
                    <Info className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>You'll join with a <b>Viewer (View-Only)</b> role by default.</span>
                  </div>
                </div>
              )}

              <div className="pt-2">
                <button
                  id="btn-register-submit"
                  type="submit"
                  disabled={loading}
                  className="w-full flex justify-center py-3 px-4 border border-transparent rounded-2xl shadow-md text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500 transition disabled:opacity-50"
                >
                  {loading ? "Registering..." : <><Key className="w-4 h-4 mr-2" /> Register & Setup</>}
                </button>
              </div>

              <div className="text-center pt-2">
                <button
                  type="button"
                  onClick={() => setIsLogin(true)}
                  className="text-sm font-medium text-emerald-600 hover:text-emerald-700 focus:outline-none transition"
                >
                  Already have an account? Sign In
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
