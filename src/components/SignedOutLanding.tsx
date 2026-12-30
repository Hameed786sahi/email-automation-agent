import { useState } from 'react';
import { Radar } from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton.tsx';

interface SignedOutLandingProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
}

export function SignedOutLanding({
  onSignIn,
  isSigningIn,
  notice,
}: SignedOutLandingProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="w-full border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <Radar className="w-5 h-5 text-navy-900" aria-hidden="true" />
            <span className="font-display text-lg font-bold tracking-tight text-navy-900">
              Innovation Radar AI
            </span>
          </div>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#workflow" className="hover:text-navy-900 transition-colors whitespace-nowrap shrink-0">
              Workflow
            </a>
            <a href="#coverage" className="hover:text-navy-900 transition-colors whitespace-nowrap shrink-0">
              Industries
            </a>
            <a href="#permissions" className="hover:text-navy-900 transition-colors whitespace-nowrap shrink-0">
              Gmail Access
            </a>
          </nav>
          <button
            type="button"
            onClick={onSignIn}
            disabled={isSigningIn}
            className="px-4 py-2 text-sm font-medium text-white bg-navy-900 hover:bg-navy-800 rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {isSigningIn ? 'Connecting...' : 'Connect Gmail'}
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-12 lg:py-20 flex flex-col gap-16">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-medium text-navy-700 tracking-wide mb-3">
              Automated Innovation Briefings
            </p>
            <h1
              className="font-display text-navy-900 font-bold tracking-tight leading-[1.1] mb-5"
              style={{
                fontSize: 'clamp(2.25rem, 4vw, 3.35rem)',
                textWrap: 'balance',
              }}
            >
              Discover What&apos;s Next, and Deliver It Automatically.
            </h1>
            <p className="text-base leading-relaxed text-slate-600 max-w-xl mb-8">
              Innovation Radar AI searches twelve technology and engineering industries
              for recent breakthroughs, drafts a formatted newsletter issue, and sends
              it individually to your active subscribers through your Gmail account.
            </p>

            <div className="flex flex-wrap items-center gap-4 mb-5">
              <GoogleSignInButton
                onClick={onSignIn}
                disabled={isSigningIn}
                label={isSigningIn ? 'Signing in...' : 'Sign in with Google'}
              />
            </div>

            {notice && (
              <p
                role="alert"
                className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3.5 py-2.5 max-w-lg"
              >
                {notice}
              </p>
            )}

            <p id="permissions" className="text-xs leading-relaxed text-slate-500 max-w-lg mt-2">
              Only requests permission to send emails from Gmail and display your sender
              address. Innovation Radar AI never reads your inbox, never asks for your
              password, and keeps access tokens strictly in session memory.
            </p>
          </div>

          <div className="lg:col-span-6 flex">
            <div className="w-full rounded-lg border border-slate-200 bg-white overflow-hidden flex items-center justify-center">
              {!imgFailed ? (
                <img
                  src="/src/assets/images/radar_editorial_hero_1798644511326.jpg"
                  alt="Concentric radar arcs with translucent navy prisms representing cross-industry research scanning"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover min-h-[300px]"
                />
              ) : (
                <div className="w-full h-full min-h-[300px] bg-gradient-to-br from-slate-100 to-slate-200 flex flex-col items-center justify-center gap-3 p-8 text-navy-900">
                  <Radar className="w-12 h-12" />
                  <p className="font-display font-semibold text-lg">Innovation Radar AI</p>
                </div>
              )}
            </div>
          </div>
        </section>

        <section id="workflow" className="border-t border-slate-200 pt-10">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div>
              <p className="font-mono text-xs text-slate-500 tabular-nums mb-2">01</p>
              <h2 className="font-display text-lg font-semibold text-navy-900 mb-2">
                Grounded Research
              </h2>
              <p className="text-sm leading-relaxed text-slate-600">
                Scans live web sources with Google Search grounding to gather 10 to 20
                recent, deduplicated breakthroughs with original source links.
              </p>
            </div>
            <div>
              <p className="font-mono text-xs text-slate-500 tabular-nums mb-2">02</p>
              <h2 className="font-display text-lg font-semibold text-navy-900 mb-2">
                Editorial Newsletter
              </h2>
              <p className="text-sm leading-relaxed text-slate-600">
                Selects the top 5 to 10 innovations and builds a crisp white-and-navy
                HTML and plain-text edition with a lead story and industry sections.
              </p>
            </div>
            <div>
              <p className="font-mono text-xs text-slate-500 tabular-nums mb-2">03</p>
              <h2 className="font-display text-lg font-semibold text-navy-900 mb-2">
                Individual Gmail Delivery
              </h2>
              <p className="text-sm leading-relaxed text-slate-600">
                Sends each active subscriber their own email with an unsubscribe link,
                spacing, retry controls, and real delivery confirmations.
              </p>
            </div>
          </div>
        </section>

        <section id="coverage" className="border-t border-slate-200 pt-10">
          <h2 className="font-display text-sm font-semibold text-navy-900 mb-3">
            Monitored Industries
          </h2>
          <p className="text-sm leading-relaxed text-slate-600 max-w-4xl">
            Artificial Intelligence and Software · Electrical and Electronics ·
            Mechanical Engineering · Civil Engineering and Construction · Agriculture
            and AgriTech · Robotics and Automation · Healthcare and Biotechnology ·
            Renewable Energy · Space and Aerospace · Automotive · Science and Research ·
            Other emerging industries
          </p>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>Innovation Radar AI · Discover What&apos;s Next.</span>
          <span>Subscriber lists stay in memory and reset when the server restarts.</span>
        </div>
      </footer>
    </div>
  );
}
