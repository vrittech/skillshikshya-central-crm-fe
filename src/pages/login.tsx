import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { AuthLayout } from "@/components/layout/auth-layout";
import { AlertBanner } from "@/components/states/alert-banner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/context/auth";
import { apiErrorMessage } from "@/lib/api";
import { authService } from "@/services/auth.service";

type Mode = "login" | "forgot-email" | "forgot-sent";

/** A path in this app to go to after signing in; anything else goes home. */
function safeNext(from: string | undefined) {
  if (!from || !from.startsWith("/") || from.startsWith("//") || from.startsWith("/login")) return "/";
  return from;
}

export default function LoginPage() {
  const { status, login } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("login");
  const location = useLocation();
  const state = location.state as { email?: string; from?: string } | null;
  // After accepting an invite, the email is filled in.
  const [email, setEmail] = useState(state?.email ?? "");
  // The page the user was sent here from, e.g. a lead opened from an email.
  const next = safeNext(state?.from);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);

  if (status === "authenticated") return <Navigate to={next} replace />;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Request failed"));
    } finally {
      setBusy(false);
    }
  }

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await login(email, password);
      navigate(next, { replace: true });
    });
  };

  const handleForgotEmail = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await authService.forgotPassword(email);
      setMode("forgot-sent");
    });
  };

  const titles: Record<Mode, { title: string; description: string }> = {
    login: { title: "Welcome back", description: "Sign in to continue." },
    "forgot-email": { title: "Forgot password", description: "Enter your email to get a reset link." },
    "forgot-sent": { title: "Check your email", description: "We've sent a reset link." },
  };

  return (
    <AuthLayout title={titles[mode].title} description={titles[mode].description}>
      {mode === "login" && (
        <>
          <form onSubmit={handleLogin} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="email" required>
                Email
              </Label>
              <Input
                id="email"
                type="email"
                autoComplete="username"
                placeholder="you@skillshikshya.com"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password" required>
                Password
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pr-10"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="text-muted-foreground hover:text-foreground absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer"
                  onClick={() => setShowPassword((s) => !s)}
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>
            <Button loading={busy} type="submit" className="hover:bg-primary-600 w-full">
              Sign in
            </Button>
          </form>
          <div className="mt-4 text-center">
            <button type="button" className="font-general-sans cursor-pointer text-sm text-[#676a79] underline-offset-2 hover:text-[#26272c] hover:underline" onClick={() => setMode("forgot-email")}>
              Forgot password?
            </button>
          </div>
        </>
      )}

      {mode === "forgot-email" && (
        <>
          <form onSubmit={handleForgotEmail} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="fp-email" required>
                Email
              </Label>
              <Input
                id="fp-email"
                type="email"
                placeholder="you@skillshikshya.com"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <Button loading={busy} type="submit" className="hover:bg-primary-600 w-full">
              Send reset link
            </Button>
          </form>
          <div className="mt-6 text-center">
            <button type="button" className="font-general-sans cursor-pointer text-sm text-[#676a79] underline-offset-2 hover:text-[#26272c] hover:underline" onClick={() => setMode("login")}>
              Back to sign in
            </button>
          </div>
        </>
      )}

      {mode === "forgot-sent" && (
        <>
          <AlertBanner intent="info">
            If an account exists for <span className="font-medium">{email}</span>, the link is on its way. It expires
            in 15 minutes.
          </AlertBanner>
          <div className="mt-6 text-center">
            <button type="button" className="font-general-sans cursor-pointer text-sm text-[#676a79] underline-offset-2 hover:text-[#26272c] hover:underline" onClick={() => setMode("login")}>
              Back to sign in
            </button>
          </div>
        </>
      )}
    </AuthLayout>
  );
}
