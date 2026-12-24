import React, { useState } from "react";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  CheckCircle2,
  Sparkles,
  UserCheck,
  UserPlus,
  AlertCircle,
  XCircle,
  ShieldAlert,
} from "lucide-react";
import { MoasLogo } from "../MoasLogo";
import { RegisteredUser } from "../../types";
import { ForgotPasswordModal } from "../modals/ForgotPasswordModal";

interface LoginViewProps {
  initialEmail?: string;
  onDirectLoginSuccess: (user: RegisteredUser) => void;
  onNewUserDetected: (email: string) => void;
  onNavigateRegister: (email?: string) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  initialEmail = "",
  onDirectLoginSuccess,
  onNewUserDetected,
  onNavigateRegister,
}) => {
  const [identifier, setIdentifier] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [isForgotPasswordOpen, setIsForgotPasswordOpen] = useState(false);
  const [routingStatus, setRoutingStatus] = useState<{
    type: "success" | "wrongPassword" | "notFound" | "offline";
    message: string;
  } | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void login(identifier, password);
  };

  const login = async (givenIdentifier: string, givenPassword: string) => {
    const cleanIdentifier = givenIdentifier.trim().toLowerCase();
    const cleanPassword = givenPassword.trim();

    if (!cleanIdentifier) {
      setRoutingStatus({
        type: "notFound",
        message: "Please enter your User ID, Username, or Email.",
      });
      return;
    }

    if (!cleanPassword) {
      setRoutingStatus({
        type: "wrongPassword",
        message: "Please enter your account password.",
      });
      return;
    }

    setIsLoading(true);

    try {
      // Authenticate securely via backend API
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: cleanIdentifier,
          password: cleanPassword,
        }),
      });

      const data = await res.json();

      if (res.ok && data.success && data.user) {
        if (data.token) {
          localStorage.setItem("moas_auth_token", data.token);
        }

        const isEmployer = data.user.role?.toLowerCase() === "employer";
        const targetDashboardName = isEmployer
          ? "Employer Dashboard"
          : "Job Seeker Dashboard";

        setRoutingStatus({
          type: "success",
          message: `Credentials verified! Role: ${
            isEmployer ? "Employer / Hiring Organization" : "Job Seeker / Candidate"
          }. Welcome back, ${data.user.name}. Redirecting to ${targetDashboardName}...`,
        });

        setTimeout(() => {
          setIsLoading(false);
          onDirectLoginSuccess(data.user);
        }, 500);
      } else {
        setIsLoading(false);
        if (res.status === 404 || data.code === "USER_NOT_FOUND") {
          setRoutingStatus({
            type: "notFound",
            message: data.error || `No account found for "${givenIdentifier.trim()}". Please check your credentials or create a new account.`,
          });
        } else {
          setRoutingStatus({
            type: "wrongPassword",
            message: data.error || "Incorrect password. Please verify your password and try again.",
          });
        }
      }
    } catch (err: any) {
      setIsLoading(false);
      setRoutingStatus({
        type: "offline",
        message: "Could not reach the MOAS server, so your password was not checked. Please try again later.",
      });
    }
  };

  return (
    <div className="min-h-screen bg-[#faf8fc] flex flex-col justify-between">
      {/* Top Bar with Brand */}
      <header className="w-full max-w-7xl mx-auto px-6 py-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <MoasLogo size="sm" showSubtitle={false} />
          <span className="text-xs font-bold text-indigo-800 tracking-wider hidden sm:inline uppercase">
            ML Opportunities & Algorithmic Services
          </span>
        </div>
        <button
          onClick={() => onNavigateRegister(identifier)}
          className="text-xs sm:text-sm font-semibold text-indigo-700 hover:text-indigo-800 px-4 py-2 rounded-xl hover:bg-indigo-50 border border-indigo-200/80 transition-all cursor-pointer flex items-center gap-1.5"
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>Create Account</span>
        </button>
      </header>

      {/* Main Split Section */}
      <main className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex-1 flex items-center justify-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 bg-white rounded-3xl border border-slate-200/90 shadow-xl overflow-hidden">
          {/* Left Decorative Banner */}
          <div className="lg:col-span-6 bg-gradient-to-br from-[#290f4d] via-[#351364] to-[#0d1194] p-8 sm:p-12 text-white flex flex-col justify-center relative overflow-hidden">
            {/* Background geometric accents */}
            <div className="absolute top-0 right-0 w-80 h-80 bg-indigo-400/10 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute bottom-0 left-0 w-72 h-72 bg-navy-900/30 rounded-full blur-2xl pointer-events-none" />

            <div className="relative z-10">
              <MoasLogo size="md" lightMode={true} showSubtitle={true} className="items-start" />

              <div className="mt-8">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-300/30 text-indigo-200 text-xs font-semibold uppercase tracking-wider mb-4">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-300" />
                  Intelligent Algorithmic Matching
                </span>
                <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
                  Find Opportunities. <br />
                  <span className="text-indigo-300">Build Your Future.</span>
                </h1>
                <p className="mt-4 text-sm text-slate-200 leading-relaxed max-w-md">
                  Sign in with your verified MOAS User ID or username to access algorithmic job matching, active applications, and direct recruiter messages.
                </p>
              </div>
            </div>
          </div>

          {/* Right Form Card */}
          <div className="lg:col-span-6 p-8 sm:p-12 flex flex-col justify-center">
            <div className="max-w-md w-full mx-auto">
              <div className="text-left">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-bold mb-3">
                  <UserCheck className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Secure Account Portal</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
                  Login to MOAS
                </h2>
                <p className="mt-2 text-sm text-slate-600 leading-normal">
                  Enter your User ID or Username and password to log in.
                </p>
              </div>

              {/* Status Alert Notifications */}
              {routingStatus && (
                <div
                  className={`mt-5 p-3.5 rounded-2xl border text-xs font-medium flex items-start gap-2.5 transition-all ${
                    routingStatus.type === "success"
                      ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                      : routingStatus.type === "wrongPassword"
                      ? "bg-rose-50 border-rose-200 text-rose-900"
                      : "bg-cyan-50 border-cyan-200 text-cyan-900"
                  }`}
                >
                  {routingStatus.type === "success" ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : routingStatus.type === "wrongPassword" ? (
                    <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-cyan-600 shrink-0 mt-0.5" />
                  )}
                  <div className="flex-1">
                    <span>{routingStatus.message}</span>
                    {routingStatus.type === "notFound" && (
                      <div className="mt-2">
                        <button
                          type="button"
                          onClick={() => onNavigateRegister(identifier)}
                          className="px-3 py-1 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1"
                        >
                          <span>Create Account with "{identifier}"</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Login Form */}
              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                {/* User ID / Username / Email */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    User ID or Username
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="text"
                      value={identifier}
                      onChange={(e) => {
                        setIdentifier(e.target.value);
                        if (routingStatus) setRoutingStatus(null);
                      }}
                      required
                      placeholder="Enter your User ID, username, or email"
                      className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white text-slate-800 transition-all placeholder-slate-400 font-medium"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 pl-1">
                    Supports your <span className="font-semibold text-slate-700">User ID</span>, <span className="font-semibold text-slate-700">Username</span>, or registered email.
                  </p>
                </div>

                {/* Password */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsForgotPasswordOpen(true)}
                      className="text-xs font-semibold text-indigo-700 hover:text-indigo-800 cursor-pointer"
                    >
                      Forgot Password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock
                      className={`absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 ${
                        routingStatus?.type === "wrongPassword" ? "text-rose-500" : "text-slate-400"
                      }`}
                    />
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (routingStatus?.type === "wrongPassword") setRoutingStatus(null);
                      }}
                      required
                      placeholder="Enter your password"
                      className={`w-full pl-10 pr-11 py-3 bg-slate-50 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:bg-white text-slate-800 transition-all placeholder-slate-400 ${
                        routingStatus?.type === "wrongPassword"
                          ? "border-rose-400 focus:ring-rose-500 bg-rose-50/40"
                          : "border-slate-200 focus:ring-indigo-500"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-1"
                      title={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  {routingStatus?.type === "wrongPassword" && (
                    <p className="text-[11px] text-rose-600 font-semibold mt-1 pl-1 flex items-center gap-1">
                      <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                      <span>Password is incorrect. Please re-enter your password.</span>
                    </p>
                  )}
                </div>

                {/* Remember Me */}
                <div className="flex items-center justify-between py-1">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span className="text-xs text-slate-600 font-medium">
                      Remember Me
                    </span>
                  </label>
                </div>

                {/* Primary Login button */}
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-3 px-4 bg-indigo-700 hover:bg-indigo-800 active:bg-indigo-900 text-white rounded-xl font-bold text-sm shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
                >
                  {isLoading ? (
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>
                      <span>Login</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>

              {import.meta.env.VITE_BROWSER_MODE && (
                <div className="mt-5 grid gap-2 sm:grid-cols-2">
                  <p className="text-sm font-semibold text-slate-700 sm:col-span-2">Look around without an account</p>
                  <button type="button" disabled={isLoading} onClick={() => login("candidate@moas.ai", "Candidate@1234")} className="rounded-xl border border-indigo-300 text-indigo-800 font-semibold text-sm px-4 py-3 hover:bg-indigo-50 cursor-pointer disabled:opacity-60">
                    Enter as a job seeker
                  </button>
                  <button type="button" disabled={isLoading} onClick={() => login("employer@moas.ai", "Employer@1234")} className="rounded-xl border border-indigo-300 text-indigo-800 font-semibold text-sm px-4 py-3 hover:bg-indigo-50 cursor-pointer disabled:opacity-60">
                    Enter as an employer
                  </button>
                </div>
              )}

              {/* Bottom Notice */}
              <div className="mt-6 pt-5 border-t border-slate-100 text-center">
                <p className="text-xs text-slate-500">
                  New to MOAS?{" "}
                  <button
                    type="button"
                    onClick={() => onNavigateRegister(identifier)}
                    className="font-bold text-indigo-700 hover:text-indigo-800 underline cursor-pointer"
                  >
                    Create account with username & strong password
                  </button>
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full max-w-7xl mx-auto px-6 py-6 text-center text-xs text-slate-400">
        © {new Date().getFullYear()} MOAS Platform Inc. All rights reserved. • ML Opportunities & Algorithmic Services
      </footer>

      {/* Forgot Password Modal */}
      <ForgotPasswordModal
        isOpen={isForgotPasswordOpen}
        onClose={() => setIsForgotPasswordOpen(false)}
        initialIdentifier={identifier}
      />
    </div>
  );
};
