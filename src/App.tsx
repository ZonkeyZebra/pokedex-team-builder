import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, Navigate, Route, Routes, useLocation } from "react-router-dom";
import pokeballIcon from "../imgs/pokeball_icon.png";
import { useAuth } from "./lib/auth";
import { isSupabaseConfigured } from "./lib/supabase";
import DismissibleNotice from "./components/DismissibleNotice";
import SignInPage from "./pages/SignInPage";

const ForgotPasswordPage = lazy(() => import("./pages/ForgotPasswordPage"));
const HomePage = lazy(() => import("./pages/HomePage"));
const PokedexPage = lazy(() => import("./pages/PokedexPage"));
const PokemonDetailPage = lazy(() => import("./pages/PokemonDetailPage"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));
const TeamBuilderPage = lazy(() => import("./pages/TeamBuilderPage"));
const ToolsPage = lazy(() => import("./pages/ToolsPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const GymLeadersPage = lazy(() => import("./pages/GymLeadersPage"));

const NAV_ITEMS = [
  {
    to: "/pokedex", label: "Pokédex",
    icon: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18" /></>
  },
  {
    to: "/team-builder", label: "Team builder",
    icon: <><rect x="4" y="4" width="7" height="7" /><rect x="13" y="4" width="7" height="7" />
      <rect x="4" y="13" width="7" height="7" /><rect x="13" y="13" width="7" height="7" /></>
  },
  {
    to: "/tools", label: "Battle tools",
    icon: <><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></>
  },
  {
    to: "/gym-leaders", label: "Gym Leaders",
    icon: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18" /></>
  },
  {
    to: "/settings", label: "Settings",
    icon: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a7.8 7.8 0 0 1-1.4.8l-.3 1.8h-2.8l-.3-1.8a7.8 7.8 0 0 1-1.4-.8l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.6l-1.4-1.1 1.4-2.4 1.7.7a7.8 7.8 0 0 1 1.4-.8l.3-1.8h2.8l.3 1.8a7.8 7.8 0 0 1 1.4.8l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.6Z" /></>
  },

];

function PageLoading() {
  return <main className="center-screen"><p className="muted">Loading page…</p></main>;
}

function AppLayout({ children }: { children: ReactNode }) {
  const { signOut, session } = useAuth();
  const location = useLocation();
  const [signOutError, setSignOutError] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  async function handleSignOut() {
    setSignOutError(null);
    try {
      await signOut();
    } catch (error) {
      setSignOutError(
        error instanceof Error ? error.message : "Could not sign out.",
      );
    }
  }

  return (
    <div className={`app-shell${location.pathname.startsWith("/pokedex/") ? " detail-mode" : ""}`}>
      <header className="topbar">
        <Link className="brand" to="/home" aria-label="Pokédex home">
          <img className="brand-mark" src={pokeballIcon} alt="Poké Ball" />
        </Link>
        <nav className="topnav" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => (
            <NavLink key={item.to} to={item.to}>
              <svg aria-hidden="true" fill="none" height="22" stroke="currentColor"
                strokeWidth="2" viewBox="0 0 24 24" width="22">{item.icon}</svg>
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="account">
          <span className="account-email">{session?.user.email}</span>
          <button className="text-button" onClick={handleSignOut}>Sign out</button>
        </div>
      </header>
      {signOutError && <DismissibleNotice kind="error" onDismiss={() => setSignOutError(null)} role="alert">
        {signOutError}
      </DismissibleNotice>}
      {children}
    </div>
  );
}

function ProtectedRoutes() {
  const { session, loading, error } = useAuth();
  const location = useLocation();

  if (!isSupabaseConfigured) {
    return (
      <main className="center-screen">
        <section className="auth-card">
          <p className="eyebrow">Setup needed</p>
          <h1>Connect your Supabase project</h1>
          <p className="muted">
            Copy <code>.env.example</code> to <code>.env.local</code>, then add
            your project URL and anon/publishable key.
          </p>
        </section>
      </main>
    );
  }

  if (loading) {
    return <main className="center-screen"><p className="muted">Checking your session…</p></main>;
  }

  if (location.pathname === "/forgot-password") {
    return <Suspense fallback={<PageLoading />}><ForgotPasswordPage /></Suspense>;
  }

  if (location.pathname === "/reset-password") {
    return <Suspense fallback={<PageLoading />}><ResetPasswordPage /></Suspense>;
  }

  if (!session) {
    if (location.pathname === "/") {
      return <SignInPage authError={error} />;
    }
    return <Navigate to="/" replace state={{ from: location.pathname }} />;
  }

  if (location.pathname === "/") return <Navigate to="/home" replace />;

  return (
    <AppLayout>
      <Routes>
        <Route path="/home" element={<Suspense fallback={<PageLoading />}><HomePage /></Suspense>} />
        <Route path="/pokedex" element={<Suspense fallback={<PageLoading />}><PokedexPage /></Suspense>} />
        <Route
          path="/pokedex/:pokemonId"
          element={
            <Suspense fallback={<PageLoading />}>
              <PokemonDetailPage />
            </Suspense>
          }
        />
        <Route path="/team-builder" element={<Suspense fallback={<PageLoading />}><TeamBuilderPage /></Suspense>} />
        <Route path="/tools" element={<Suspense fallback={<PageLoading />}><ToolsPage /></Suspense>} />
        <Route path="/gym-leaders" element={<Suspense fallback={<PageLoading />}><GymLeadersPage /></Suspense>} />
        <Route path="/settings" element={<Suspense fallback={<PageLoading />}><SettingsPage /></Suspense>} />
        <Route path="*" element={<Navigate to="/home" replace />} />
      </Routes>
    </AppLayout>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/*" element={<ProtectedRoutes />} />
    </Routes>
  );
}
