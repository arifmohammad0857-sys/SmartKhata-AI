import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, KeyRound, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Logo } from './Logo';

type AuthTab = 'login' | 'register' | 'forgot';

export const AuthView: React.FC = () => {
  const {
    firebaseUser,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    sendResetEmail,
    resendVerificationEmail,
    refreshAuthUser,
    logout,
  } = useAuth();

  const [tab, setTab] = useState<AuthTab>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const mapAuthError = (err: unknown): string => {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('auth/operation-not-allowed')) {
      return 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication > Sign-in method). You can sign in immediately with Google below, or enable Email/Password in your Firebase Console.';
    }
    if (msg.includes('auth/popup-closed-by-user')) {
      return 'Sign-in popup was closed before completing authentication.';
    }
    if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
      return 'Invalid email address or password. Please check your credentials.';
    }
    if (msg.includes('auth/email-already-in-use')) {
      return 'An account with this email already exists. Please sign in instead.';
    }
    if (msg.includes('auth/weak-password')) {
      return 'Password must be at least 6 characters long.';
    }
    return msg;
  };

  const handleGoogle = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (tab === 'login') {
        await signInWithEmail(email, password);
      } else if (tab === 'register') {
        if (!name.trim()) {
          setError('Please enter your full name.');
          setBusy(false);
          return;
        }
        await registerWithEmail(name, email, password);
        setNotice('Account created. A verification email has been sent to your inbox.');
      } else {
        await sendResetEmail(email);
        setNotice('Password reset instructions have been sent to your email address.');
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  // Signed in with unverified email gate
  if (firebaseUser && !firebaseUser.emailVerified) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8">
          <Logo variant="dark" />
          <div className="mt-6">
            <div className="w-11 h-11 rounded-lg bg-emerald-50 text-[#10B981] flex items-center justify-center mb-4">
              <Mail className="w-5 h-5" />
            </div>
            <h1 className="font-display text-xl font-bold text-[#101B2B]">
              Verify your email address
            </h1>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              We sent a verification link to <span className="font-medium text-[#101B2B]">{firebaseUser.email}</span>.
              Verify your email to unlock your SmartKhata AI financial ledger.
            </p>

            {error && (
              <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {error}
              </div>
            )}
            {notice && (
              <div className="mt-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                {notice}
              </div>
            )}

            <div className="mt-6 flex flex-col gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError(null);
                  try {
                    await refreshAuthUser();
                  } catch (err) {
                    setError(mapAuthError(err));
                  } finally {
                    setBusy(false);
                  }
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#101B2B] text-white text-sm font-medium hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className="w-4 h-4" />
                I have verified — Continue
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError(null);
                  try {
                    await resendVerificationEmail();
                    setNotice('Verification email re-sent. Please check your inbox.');
                  } catch (err) {
                    setError(mapAuthError(err));
                  } finally {
                    setBusy(false);
                  }
                }}
                className="w-full px-4 py-2.5 rounded-lg border border-slate-200 text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Resend Verification Email
              </button>
              <button
                type="button"
                onClick={() => logout()}
                className="text-xs text-slate-500 hover:text-[#101B2B] mt-1 cursor-pointer"
              >
                Sign out and use a different account
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F7FA] grid lg:grid-cols-12">
      {/* Left Brand & Editorial Showcase */}
      <div className="lg:col-span-6 bg-[#101B2B] text-white flex flex-col justify-between p-8 lg:p-12 relative overflow-hidden">
        <div className="relative z-10">
          <Logo variant="light" />
          <div className="mt-10 max-w-lg">
            <p className="text-xs font-medium tracking-wide text-[#10B981]">
              Indian SME Financial Intelligence
            </p>
            <h1 className="font-display text-3xl lg:text-4xl font-bold mt-2 leading-tight text-balance">
              Smart Business. Smarter Money. Better Decisions.
            </h1>
            <p className="text-slate-300 text-sm lg:text-base mt-4 leading-relaxed">
              Manage daily income and expenses, track customer Khata credit, scan vendor bills with Gemini AI, monitor inventory valuation, and forecast sales in Indian Rupees.
            </p>
          </div>
        </div>

        <div className="relative z-10 mt-8 rounded-xl overflow-hidden border border-slate-700/70 bg-slate-900">
          {!imgFailed ? (
            <div className="relative aspect-[4/3] max-h-[340px] w-full">
              <img
                src="/src/assets/images/smartkhata_hero_workspace_1796031526027.jpg"
                alt="Indian business entrepreneur reviewing financial charts and ledger"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#101B2B]/90 via-[#101B2B]/30 to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-200">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
                  AI Invoice OCR
                </span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span>Digital Khata</span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span>Python ML Sales Forecasting</span>
              </div>
            </div>
          ) : (
            <div className="p-8 bg-gradient-to-br from-[#16263D] to-[#0D1624] text-slate-300 text-sm">
              Digital Accounting · Digital Khata · Inventory · ML Forecasting
            </div>
          )}
        </div>

        <div className="relative z-10 mt-6 flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0" />
          <span>Business-isolated cloud records with verified session authentication</span>
        </div>
      </div>

      {/* Right Authentication Card */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-7 sm:p-8">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display text-xl font-bold text-[#101B2B]">
                {tab === 'login'
                  ? 'Sign in to SmartKhata AI'
                  : tab === 'register'
                  ? 'Create your business account'
                  : 'Reset your password'}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {tab === 'login'
                  ? 'Access your ledger, Khata, and AI financial workspace'
                  : tab === 'register'
                  ? 'Set up secure cloud accounting for your business'
                  : 'We will email you a password recovery link'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogle}
            className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-lg bg-[#101B2B] text-white text-sm font-medium hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#FFFFFF"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
              />
            </svg>
            Continue with Google
          </button>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-xs text-slate-400">or use email</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg mb-5">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError(null);
                setNotice(null);
              }}
              className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'login' ? 'bg-white text-[#101B2B] shadow-xs' : 'text-slate-600 hover:text-[#101B2B]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setError(null);
                setNotice(null);
              }}
              className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'register' ? 'bg-white text-[#101B2B] shadow-xs' : 'text-slate-600 hover:text-[#101B2B]'
              }`}
            >
              Register
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('forgot');
                setError(null);
                setNotice(null);
              }}
              className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'forgot' ? 'bg-white text-[#101B2B] shadow-xs' : 'text-slate-600 hover:text-[#101B2B]'
              }`}
            >
              Forgot Password
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed">
              {error}
            </div>
          )}
          {notice && (
            <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 leading-relaxed">
              {notice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {tab === 'register' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Aarav Patel"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981] text-[#101B2B]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                required
                maxLength={180}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@yourbusiness.in"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981] text-[#101B2B]"
              />
            </div>

            {tab !== 'forgot' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-[#10B981] text-[#101B2B]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#10B981] text-white text-sm font-medium hover:bg-emerald-600 transition-colors cursor-pointer disabled:opacity-60"
            >
              {tab === 'forgot' ? (
                <>
                  <KeyRound className="w-4 h-4" />
                  Send Reset Link
                </>
              ) : (
                <>
                  {tab === 'login' ? 'Sign In with Email' : 'Create Account'}
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
