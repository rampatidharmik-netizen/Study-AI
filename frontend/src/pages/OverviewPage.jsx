import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  Sparkles,
  Layers,
  CheckSquare,
  Clock,
  TrendingUp,
  CalendarDays,
  Upload,
  MessageSquare,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { EmptyState, ErrorBanner, LoadingSpinner } from '../components/StatusViews';

export default function OverviewPage() {
  const { profile, user } = useAuth();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOverview = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/analytics/overview');
      setOverview(data.overview);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  if (loading) return <LoadingSpinner label="Loading your study dashboard..." />;

  const displayName = profile?.name || user?.displayName || 'Student';
  const stats = [
    {
      label: 'Uploaded Documents',
      value: overview?.totalMaterials ?? 0,
      icon: FileText,
      color: 'bg-indigo-50 text-indigo-600',
    },
    {
      label: 'AI Summaries',
      value: overview?.totalSummaries ?? 0,
      icon: Sparkles,
      color: 'bg-purple-50 text-purple-600',
    },
    {
      label: 'Flashcards Created',
      value: overview?.totalFlashcards ?? 0,
      icon: Layers,
      color: 'bg-sky-50 text-sky-600',
    },
    {
      label: 'Quizzes Completed',
      value: overview?.quizzesCompleted ?? 0,
      icon: CheckSquare,
      color: 'bg-emerald-50 text-emerald-600',
    },
    {
      label: 'Avg Quiz Score',
      value: `${overview?.averageQuizScore ?? 0}%`,
      icon: TrendingUp,
      color: 'bg-amber-50 text-amber-600',
    },
    {
      label: 'Study Time',
      value: `${overview?.totalStudyMinutes ?? 0} min`,
      icon: Clock,
      color: 'bg-rose-50 text-rose-600',
    },
  ];

  const totalTasks = overview?.totalScheduledTasks ?? 0;
  const completedTasks = overview?.completedTasks ?? 0;
  const taskProgress = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const totalCards = overview?.totalFlashcards ?? 0;
  const knownCards = overview?.knownFlashcards ?? 0;
  const cardMastery = totalCards > 0 ? Math.round((knownCards / totalCards) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-indigo-600 via-indigo-600 to-purple-600 p-6 sm:p-7 text-white shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-200">Student Dashboard</p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold">Welcome back, {displayName}!</h1>
            <p className="mt-1.5 text-sm text-indigo-100">
              {profile?.preferences?.targetExam
                ? `Target exam: ${profile.preferences.targetExam} • Daily goal: ${profile.preferences.dailyStudyGoalMinutes || 120} min`
                : 'Upload study materials, generate active recall tools, and track your real exam progress.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              to="/dashboard/materials"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-indigo-700 shadow-sm hover:bg-indigo-50"
            >
              <Upload className="h-4 w-4" /> Upload Notes
            </Link>
            <Link
              to="/dashboard/assistant"
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-500/40 border border-white/20 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-500/60"
            >
              <MessageSquare className="h-4 w-4" /> Ask AI Tutor
            </Link>
          </div>
        </div>
      </div>

      <ErrorBanner message={error} onRetry={loadOverview} />

      {/* Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-500">{s.label}</span>
                <div className={`rounded-xl p-2.5 ${s.color}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-extrabold text-slate-900">{s.value}</p>
            </div>
          );
        })}
      </div>

      {/* Progress Indicators & Quick Actions */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
          <h2 className="text-lg font-bold text-slate-900">Learning Progress</h2>

          <div>
            <div className="flex justify-between text-sm font-semibold">
              <span className="text-slate-600">Study Plan Completion</span>
              <span className="text-indigo-600">{taskProgress}%</span>
            </div>
            <div className="mt-2 h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${taskProgress}%` }} />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {completedTasks} of {totalTasks} scheduled tasks completed
            </p>
          </div>

          <div>
            <div className="flex justify-between text-sm font-semibold">
              <span className="text-slate-600">Flashcard Mastery</span>
              <span className="text-emerald-600">{cardMastery}%</span>
            </div>
            <div className="mt-2 h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${cardMastery}%` }} />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {knownCards} of {totalCards} flashcards marked as known
            </p>
          </div>

          <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-2.5">
            <Link
              to="/dashboard/quizzes"
              className="rounded-xl bg-slate-50 p-3 text-center text-xs font-bold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 border border-slate-200"
            >
              Take a Quiz
            </Link>
            <Link
              to="/dashboard/planner"
              className="rounded-xl bg-slate-50 p-3 text-center text-xs font-bold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 border border-slate-200"
            >
              Study Planner
            </Link>
          </div>
        </div>

        {/* Upcoming Study Sessions */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-slate-900">Upcoming Sessions</h2>
            <Link to="/dashboard/planner" className="text-xs font-bold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1">
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {overview?.upcomingTasks?.length ? (
            <ul className="space-y-3">
              {overview.upcomingTasks.map((t) => (
                <li key={t.id} className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 border border-slate-100">
                  <CalendarDays className="h-4 w-4 text-indigo-600 mt-0.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 truncate">{t.title}</p>
                    <p className="text-xs text-slate-500">
                      {t.date} • {t.subject} • {t.durationMinutes} min
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={CalendarDays}
              title="No upcoming sessions"
              description="Generate a personalized study schedule based on your exam date."
              action={
                <Link
                  to="/dashboard/planner"
                  className="inline-flex rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
                >
                  Create Schedule
                </Link>
              }
            />
          )}
        </div>

        {/* Recent Activities */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900 mb-4">Recent Activity</h2>
          {overview?.recentActivities?.length ? (
            <ul className="space-y-3">
              {overview.recentActivities.map((act, idx) => (
                <li key={idx} className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 border border-slate-100">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 truncate">{act.title}</p>
                    <p className="text-xs text-slate-500">
                      {act.subject} • {act.timestamp ? new Date(act.timestamp).toLocaleDateString() : ''}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={FileText}
              title="No activity yet"
              description="Upload your first PDF, DOCX, or TXT file to start building summaries and quizzes."
            />
          )}
        </div>
      </div>
    </div>
  );
}
