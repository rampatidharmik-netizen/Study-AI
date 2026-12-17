import { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { BarChart3, AlertTriangle } from 'lucide-react';
import api from '../services/api';
import { EmptyState, ErrorBanner, LoadingSpinner } from '../components/StatusViews';

export default function AnalyticsPage() {
  const [overview, setOverview] = useState(null);
  const [perf, setPerf] = useState(null);
  const [weakData, setWeakData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadAnalytics = async () => {
      setLoading(true);
      try {
        const [ovRes, perfRes, weakRes] = await Promise.all([
          api.get('/analytics/overview'),
          api.get('/analytics/performance'),
          api.get('/analytics/weak-topics'),
        ]);
        setOverview(ovRes.data.overview);
        setPerf(perfRes.data);
        setWeakData(weakRes.data);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    loadAnalytics();
  }, []);

  if (loading) return <LoadingSpinner label="Computing your learning analytics..." />;

  const hasAnyData =
    (overview?.quizzesCompleted || 0) > 0 ||
    (overview?.totalFlashcards || 0) > 0 ||
    (overview?.totalStudyMinutes || 0) > 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Performance Analytics</h1>
        <p className="mt-1 text-sm text-slate-500">
          Real-time insights from your completed quizzes, flashcard revisions, and study sessions.
        </p>
      </div>

      <ErrorBanner message={error} />

      {!hasAnyData ? (
        <EmptyState
          icon={BarChart3}
          title="No analytics data recorded yet"
          description="Complete your first quiz, review flashcards, or check off a study session to unlock real performance charts."
        />
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Quiz Score Trend */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-slate-900 mb-4">Quiz Score Improvement Trend</h2>
              {perf?.scoreTrend?.length ? (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={perf.scoreTrend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Line type="monotone" dataKey="score" stroke="#4F46E5" strokeWidth={3} dot={{ r: 4 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="text-sm text-slate-500 py-10 text-center">Complete quizzes to chart your score trend.</p>
              )}
            </div>

            {/* Subject-wise Scores */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-slate-900 mb-4">Subject-Wise Average Score</h2>
              {perf?.subjectScores?.length ? (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={perf.subjectScores}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="subject" tick={{ fontSize: 12 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="averageScore" name="Avg Score %" fill="#7C3AED" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="text-sm text-slate-500 py-10 text-center">No subject quiz scores yet.</p>
              )}
            </div>

            {/* Flashcard Mastery */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-slate-900 mb-4">Flashcard Revision Progress</h2>
              {perf?.flashcardProgress?.length ? (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={perf.flashcardProgress}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="subject" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="known" stackId="a" fill="#10B981" name="Known" />
                      <Bar dataKey="needs_revision" stackId="a" fill="#F59E0B" name="Needs Revision" />
                      <Bar dataKey="new" stackId="a" fill="#CBD5E1" name="New" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="text-sm text-slate-500 py-10 text-center">No flashcards reviewed yet.</p>
              )}
            </div>

            {/* Study Time Trend */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-slate-900 mb-4">Completed Study Minutes by Day</h2>
              {perf?.studyTimeTrend?.length ? (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={perf.studyTimeTrend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="minutes" fill="#0EA5E9" name="Minutes Studied" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="text-sm text-slate-500 py-10 text-center">Mark planner tasks complete to log study time.</p>
              )}
            </div>
          </div>

          {/* Weak Topics */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900 mb-4">Weak Topics &amp; Recommendations</h2>
            {weakData?.weakTopics?.length ? (
              <div className="grid gap-3 md:grid-cols-2">
                {weakData.weakTopics.map((wt, idx) => (
                  <div key={idx} className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-slate-900 text-sm">{wt.topic}</h3>
                        <span className="text-xs font-extrabold text-rose-600">{wt.accuracy}% accuracy</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">{wt.recommendation}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-emerald-700 bg-emerald-50 rounded-xl p-4 font-medium">
                Great work! No weak topics below 70% accuracy detected right now.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
