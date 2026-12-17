import { Link } from 'react-router-dom';
import {
  Sparkles,
  FileText,
  Layers,
  CheckSquare,
  CalendarDays,
  BarChart3,
  MessageSquare,
  ArrowRight,
  ShieldCheck,
  Zap,
  Clock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const features = [
  {
    icon: FileText,
    title: 'Smart Material Upload',
    desc: 'Upload PDF, DOCX, and TXT lecture notes or textbooks with instant text extraction and subject organization.',
    color: 'bg-indigo-50 text-indigo-600',
  },
  {
    icon: Sparkles,
    title: 'AI Study Summaries',
    desc: 'Turn dense chapters into short summaries, exam prep notes, key definitions, and important formulas.',
    color: 'bg-purple-50 text-purple-600',
  },
  {
    icon: Layers,
    title: 'Interactive Flashcards',
    desc: 'Generate active-recall flashcards automatically, flip to test yourself, and track cards needing revision.',
    color: 'bg-sky-50 text-sky-600',
  },
  {
    icon: CheckSquare,
    title: 'Adaptive AI Quizzes',
    desc: 'Practice with timed MCQs, True/False, and Short Answer questions complete with instant explanations.',
    color: 'bg-emerald-50 text-emerald-600',
  },
  {
    icon: CalendarDays,
    title: 'Adaptive Study Planner',
    desc: 'Build realistic daily study schedules prioritized around your exam dates, weak topics, and available hours.',
    color: 'bg-amber-50 text-amber-600',
  },
  {
    icon: BarChart3,
    title: 'Real Performance Analytics',
    desc: 'Monitor quiz score trends, topic accuracy, study time, and weak areas using live charts from your history.',
    color: 'bg-rose-50 text-rose-600',
  },
];

const steps = [
  {
    num: '01',
    title: 'Upload Your Materials',
    desc: 'Drag and drop your PDFs, Word documents, or text notes organized by subject.',
  },
  {
    num: '02',
    title: 'Generate Learning Tools',
    desc: 'Create summaries, flashcards, practice quizzes, and personalized study schedules in seconds.',
  },
  {
    num: '03',
    title: 'Master Weak Topics',
    desc: 'Track real performance analytics, chat with your AI tutor, and focus your time where it matters most.',
  },
];

export default function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-purple-600 text-white shadow-sm">
              <Sparkles className="h-5 w-5" />
            </div>
            <span className="text-xl font-extrabold tracking-tight text-slate-900">StudyAI</span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#features" className="hover:text-indigo-600 transition-colors">Features</a>
            <a href="#how-it-works" className="hover:text-indigo-600 transition-colors">How It Works</a>
            <a href="#benefits" className="hover:text-indigo-600 transition-colors">Benefits</a>
          </nav>

          <div className="flex items-center gap-3">
            {user ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors"
              >
                Open Dashboard <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors"
                >
                  Get Started <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden bg-gradient-to-b from-white via-indigo-50/40 to-slate-50 pt-16 pb-20 sm:pt-24 sm:pb-28">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3.5 py-1 text-xs font-semibold text-indigo-700">
              <Sparkles className="h-3.5 w-3.5" /> AI-Powered Smart Study Companion
            </div>
            <h1 className="mx-auto mt-6 max-w-4xl text-4xl font-extrabold tracking-tight text-slate-900 sm:text-6xl leading-[1.1]">
              Transform your notes into{' '}
              <span className="bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent">
                summaries, flashcards &amp; adaptive quizzes
              </span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-base sm:text-lg text-slate-600 leading-relaxed">
              Stop drowning in lengthy PDFs and scattered notes. StudyAI turns your study materials into structured
              revision tools, personalized schedules, and actionable exam analytics—all in one secure workspace.
            </p>
            <div className="mt-9 flex flex-col sm:flex-row items-center justify-center gap-3.5">
              <Link
                to={user ? '/dashboard' : '/register'}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-600/20 hover:bg-indigo-700 transition-all"
              >
                {user ? 'Go to Dashboard' : 'Start Studying Free'} <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#features"
                className="w-full sm:w-auto inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-bold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Explore Features
              </a>
            </div>
          </div>
        </section>

        <section id="features" className="py-20 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-3xl font-extrabold text-slate-900">Everything you need to prepare smarter</h2>
            <p className="mt-3 text-slate-600">
              Built for students who want deeper understanding, faster revision, and measurable exam readiness.
            </p>
          </div>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:shadow-md transition-shadow"
                >
                  <div className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${f.color}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-slate-900">{f.title}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        <section id="how-it-works" className="bg-white border-y border-slate-200 py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto">
              <h2 className="text-3xl font-extrabold text-slate-900">How StudyAI works</h2>
              <p className="mt-3 text-slate-600">Go from raw lecture notes to confident exam prep in three steps.</p>
            </div>
            <div className="mt-12 grid gap-8 md:grid-cols-3">
              {steps.map((s) => (
                <div key={s.num} className="rounded-2xl bg-slate-50 p-6 border border-slate-200">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-600">Step {s.num}</span>
                  <h3 className="mt-2 text-lg font-bold text-slate-900">{s.title}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{s.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="benefits" className="py-20 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-gradient-to-br from-indigo-600 to-purple-700 p-8 sm:p-12 text-white shadow-xl">
            <div className="grid gap-8 lg:grid-cols-2 lg:items-center">
              <div>
                <h2 className="text-3xl font-extrabold">Designed for focused, distraction-free learning</h2>
                <p className="mt-3 text-indigo-100 leading-relaxed">
                  Every summary, flashcard deck, quiz attempt, and chat session is securely tied to your private
                  student account.
                </p>
                <div className="mt-6 grid gap-4 sm:grid-cols-3">
                  <div className="rounded-xl bg-white/10 p-4 backdrop-blur">
                    <Clock className="h-5 w-5 text-indigo-200" />
                    <p className="mt-2 text-sm font-bold">Save Hours</p>
                    <p className="text-xs text-indigo-100">Instant structured notes</p>
                  </div>
                  <div className="rounded-xl bg-white/10 p-4 backdrop-blur">
                    <Zap className="h-5 w-5 text-indigo-200" />
                    <p className="mt-2 text-sm font-bold">Active Recall</p>
                    <p className="text-xs text-indigo-100">Quizzes &amp; flashcards</p>
                  </div>
                  <div className="rounded-xl bg-white/10 p-4 backdrop-blur">
                    <ShieldCheck className="h-5 w-5 text-indigo-200" />
                    <p className="mt-2 text-sm font-bold">Private Data</p>
                    <p className="text-xs text-indigo-100">Per-user isolation</p>
                  </div>
                </div>
              </div>
              <div className="rounded-2xl bg-white p-6 text-slate-900 shadow-lg">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600">
                    <MessageSquare className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900">Document-Grounded AI Tutor</h3>
                    <p className="text-xs text-slate-500">Ask questions directly about your uploaded materials</p>
                  </div>
                </div>
                <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-700 border border-slate-200">
                  &ldquo;Explain the difference between glycolysis and the Krebs cycle based on my Biology Chapter 4
                  notes.&rdquo;
                </p>
                <div className="mt-5">
                  <Link
                    to={user ? '/dashboard' : '/register'}
                    className="block w-full rounded-xl bg-indigo-600 py-3 text-center text-sm font-bold text-white hover:bg-indigo-700 transition-colors"
                  >
                    {user ? 'Continue Studying' : 'Create Free Student Account'}
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-8">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-500">
          <div className="flex items-center gap-2 font-semibold text-slate-800">
            <Sparkles className="h-4 w-4 text-indigo-600" /> StudyAI — Smart Study Companion
          </div>
          <p>&copy; {new Date().getFullYear()} StudyAI. Built for students.</p>
        </div>
      </footer>
    </div>
  );
}
