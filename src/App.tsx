import React, { useState, useEffect } from "react";
import { Mail, Lock, RefreshCw } from "lucide-react";
import { Dashboard } from "./components/Dashboard";
import { ManagePlayers } from "./components/ManagePlayers";
import { PlayersRegistration } from "./components/PlayersRegistration";
import { SummarySheetPrint } from "./components/SummarySheetPrint";
import { AddPlayer } from "./components/AddPlayer";
import { supabase } from "./supabase";

type Page = "dashboard" | "players" | "registrations" | "summary-sheet" | "add-player";

export default function App() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [captchaInput, setCaptchaInput] = useState("");
  const [captchaQuestion, setCaptchaQuestion] = useState({ num1: 0, num2: 0, answer: 0 });

  const [errors, setErrors] = useState({ email: "", password: "", captcha: "" });
  const [authError, setAuthError] = useState("");
  const [loading, setLoading] = useState(false);

  const [showDashboard, setShowDashboard] = useState(false);
  const [loggedInEmail, setLoggedInEmail] = useState("");
  const [currentPage, setCurrentPage] = useState<Page>("dashboard");

  // captcha
  const generateCaptcha = () => {
    const num1 = Math.floor(Math.random() * 10) + 1;
    const num2 = Math.floor(Math.random() * 10) + 1;
    setCaptchaQuestion({ num1, num2, answer: num1 + num2 });
    setCaptchaInput("");
  };

  useEffect(() => {
    generateCaptcha();
  }, []);

  // ✅ Keep UI logged-in state ALWAYS synced with Supabase session
  useEffect(() => {
    let mounted = true;

    const syncFromSession = async () => {
      const { data } = await supabase.auth.getSession();
      const user = data.session?.user;

      if (!mounted) return;

      if (!user) {
        setShowDashboard(false);
        setLoggedInEmail("");
        return;
      }

      // Optional: validate profile exists + active
      const { data: profile } = await supabase
        .from("profiles")
        .select("id, is_active")
        .eq("id", user.id)
        .maybeSingle();

      if (!mounted) return;

      if (profile && (profile as any).is_active !== false) {
        setLoggedInEmail(user.email ?? "");
        setShowDashboard(true);
        setCurrentPage("dashboard");
      } else {
        await supabase.auth.signOut();
        setShowDashboard(false);
        setLoggedInEmail("");
      }
    };

    syncFromSession();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user;

      if (!user) {
        setShowDashboard(false);
        setLoggedInEmail("");
        return;
      }

      setLoggedInEmail(user.email ?? "");
      setShowDashboard(true);
      setCurrentPage("dashboard");
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  // validation
  const validateEmail = (value: string) => {
    if (!value) return "Email is required";
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(value)) return "Please enter a valid email address";
    return "";
  };

  const validatePassword = (value: string) => {
    if (!value) return "Password is required";
    if (value.length < 6) return "Password must be at least 6 characters";
    return "";
  };

  const validateCaptcha = (input: string) => {
    if (!input) return "Please solve the captcha";
    if (parseInt(input) !== captchaQuestion.answer) return "Incorrect captcha answer";
    return "";
  };

  // ✅ Login
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");

    const emailVal = email.trim();
    const emailError = validateEmail(emailVal);
    const passwordError = validatePassword(password);
    const captchaError = validateCaptcha(captchaInput);

    setErrors({ email: emailError, password: passwordError, captcha: captchaError });

    if (emailError || passwordError || captchaError) {
      if (captchaError) generateCaptcha();
      return;
    }

    setLoading(true);

    try {
      // 1) Supabase Auth session created here ✅
      const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
        email: emailVal,
        password,
      });

      if (signInError || !signInData.user) {
        throw new Error(signInError?.message || "Login failed");
      }

      const user = signInData.user;

      // 2) enforce profile exists (your mapping table)
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("id, is_active")
        .eq("id", user.id)
        .maybeSingle();

      if (profileError || !profile) {
        await supabase.auth.signOut();
        throw new Error(profileError?.message || "Access denied. Profile not found.");
      }

      if ((profile as any).is_active === false) {
        await supabase.auth.signOut();
        throw new Error("Access denied. Profile is inactive.");
      }

      // ✅ Success
      setLoggedInEmail(user.email ?? emailVal);
      setShowDashboard(true);
      setCurrentPage("dashboard");
    } catch (err: any) {
      setAuthError(err?.message || "Login failed");
      generateCaptcha();
    } finally {
      setLoading(false);
    }
  };

  // ✅ Logout
  const handleLogout = async () => {
    await supabase.auth.signOut();

    setShowDashboard(false);
    setLoggedInEmail("");
    setEmail("");
    setPassword("");
    setCaptchaInput("");
    setErrors({ email: "", password: "", captcha: "" });
    setAuthError("");
    setCurrentPage("dashboard");
    generateCaptcha();
  };

  const handleNavigate = (page: string) => {
    setCurrentPage(page as Page);
  };

  // ---- Logged-in pages
  if (showDashboard) {
    if (currentPage === "players") {
      return (
        <ManagePlayers userEmail={loggedInEmail} onLogout={handleLogout} onNavigate={handleNavigate} />
      );
    }
    if (currentPage === "registrations") {
      return (
        <PlayersRegistration userEmail={loggedInEmail} onLogout={handleLogout} onNavigate={handleNavigate} />
      );
    }
    if (currentPage === "summary-sheet") {
      return (
        <SummarySheetPrint userEmail={loggedInEmail} onLogout={handleLogout} onNavigate={handleNavigate} />
      );
    }
    if (currentPage === "add-player") {
      return <AddPlayer userEmail={loggedInEmail} onLogout={handleLogout} onNavigate={handleNavigate} />;
    }
    return <Dashboard userEmail={loggedInEmail} onLogout={handleLogout} onNavigate={handleNavigate} />;
  }

  // ---- Login UI (same as yours)
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#e8ebef] p-4">
      <div className="bg-white rounded-lg shadow-lg p-8 w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-gray-800 mb-2" style={{ fontFamily: "serif" }}>
            Gatka Federation of Maharashtra
          </h1>
          <p className="text-gray-600 text-sm">Login to your account</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {authError && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded p-3 text-sm">
              {authError}
            </div>
          )}

          <div>
            <div className="relative">
              <input
                type="text"
                placeholder="Email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors({ ...errors, email: "" });
                }}
                className={`w-full px-4 py-3 pr-10 border ${
                  errors.email ? "border-red-500" : "border-gray-300"
                } rounded focus:outline-none focus:border-blue-500 transition-colors`}
              />
              <Mail className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            </div>
            {errors.email && <p className="text-red-500 text-sm mt-1">{errors.email}</p>}
          </div>

          <div>
            <div className="relative">
              <input
                type="password"
                placeholder="Password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errors.password) setErrors({ ...errors, password: "" });
                }}
                className={`w-full px-4 py-3 pr-10 border ${
                  errors.password ? "border-red-500" : "border-gray-300"
                } rounded focus:outline-none focus:border-blue-500 transition-colors`}
              />
              <Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            </div>
            {errors.password && <p className="text-red-500 text-sm mt-1">{errors.password}</p>}
          </div>

          <div>
            <div className="bg-gray-50 border border-gray-300 rounded p-4 mb-2">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <span className="text-gray-700">What is </span>
                  <span className="bg-white px-3 py-1 rounded border border-gray-300 font-mono">
                    {captchaQuestion.num1} + {captchaQuestion.num2}
                  </span>
                  <span className="text-gray-700">?</span>
                </div>
                <button
                  type="button"
                  onClick={generateCaptcha}
                  className="text-blue-600 hover:text-blue-700 transition-colors"
                  title="Refresh captcha"
                >
                  <RefreshCw className="w-5 h-5" />
                </button>
              </div>

              <input
                type="text"
                placeholder="Enter answer"
                value={captchaInput}
                onChange={(e) => {
                  setCaptchaInput(e.target.value);
                  if (errors.captcha) setErrors({ ...errors, captcha: "" });
                }}
                className={`w-full px-4 py-2 border ${
                  errors.captcha ? "border-red-500" : "border-gray-300"
                } rounded focus:outline-none focus:border-blue-500 transition-colors`}
              />
            </div>

            {errors.captcha && <p className="text-red-500 text-sm mt-1">{errors.captcha}</p>}
          </div>

          <button
            type="submit"
            disabled={loading}
            className={`w-full text-white py-3 rounded transition-colors ${
              loading ? "bg-blue-400 cursor-not-allowed" : "bg-blue-600 hover:bg-blue-700"
            }`}
          >
            {loading ? "Logging in..." : "Login Now"}
          </button>
        </form>
      </div>
    </div>
  );
}
