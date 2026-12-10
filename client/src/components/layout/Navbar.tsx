import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu, SearchCheck, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { Button } from '../ui/Button';

export function BrandLogo({ dark = false }: { dark?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5 focus-visible:outline-none">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-electric-500 to-electric-700 text-white shadow-sm">
        <SearchCheck className="h-5 w-5" aria-hidden="true" />
      </div>
      <div className="flex flex-col leading-none">
        <span
          className={`text-base font-extrabold tracking-tight ${
            dark ? 'text-white' : 'text-navy-900'
          }`}
        >
          FINDIT <span className="text-electric-500">AI</span>
        </span>
        <span
          className={`text-[10px] font-medium ${
            dark ? 'text-slate-300' : 'text-slate-500'
          }`}
        >
          Lost &amp; Found Detective
        </span>
      </div>
    </Link>
  );
}

export function Navbar() {
  const { firebaseUser } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <nav
        aria-label="Primary navigation"
        className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8"
      >
        <BrandLogo />

        <div className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
          <a href="/#how-it-works" className="hover:text-electric-600">
            How It Works
          </a>
          <a href="/#ai-agents" className="hover:text-electric-600">
            AI Agents
          </a>
          <a href="/#faq" className="hover:text-electric-600">
            FAQ
          </a>
        </div>

        <div className="hidden items-center gap-3 md:flex">
          {firebaseUser ? (
            <Link
              to="/dashboard"
              className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-electric-600 to-electric-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:from-electric-700 hover:to-navy-800"
            >
              Go to Dashboard
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="inline-flex items-center justify-center rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-electric-600 to-electric-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:from-electric-700 hover:to-navy-800"
              >
                Get Started
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          aria-label="Toggle mobile menu"
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((prev) => !prev)}
          className="rounded-lg p-2 text-slate-700 hover:bg-slate-100 md:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </nav>

      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
          <div className="flex flex-col gap-3 text-sm font-medium text-slate-700">
            <a
              href="/#how-it-works"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg px-2 py-1.5 hover:bg-slate-50"
            >
              How It Works
            </a>
            <a
              href="/#ai-agents"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg px-2 py-1.5 hover:bg-slate-50"
            >
              AI Agents
            </a>
            <a
              href="/#faq"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg px-2 py-1.5 hover:bg-slate-50"
            >
              FAQ
            </a>
            <div className="mt-2 flex flex-col gap-2 border-t border-slate-100 pt-3">
              {firebaseUser ? (
                <Link to="/dashboard" onClick={() => setMobileOpen(false)}>
                  <Button className="w-full">Go to Dashboard</Button>
                </Link>
              ) : (
                <>
                  <Link to="/login" onClick={() => setMobileOpen(false)}>
                    <Button variant="outline" className="w-full">
                      Sign In
                    </Button>
                  </Link>
                  <Link to="/register" onClick={() => setMobileOpen(false)}>
                    <Button className="w-full">Get Started</Button>
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
