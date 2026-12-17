import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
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
} from 'recharts';
import {
  Award,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Sparkles,
  TrendingUp,
  ChevronDown,
  ChevronUp,
  CheckSquare,
} from 'lucide-react';
import api from '../services/api';
import { EmptyState, ErrorBanner, LoadingSpinner } from '../components/StatusViews';

export default function QuizAssessmentPage() {
  const [attempts, setAttempts] = useState([]);
  const [perf, setPerf] = useState(null);
  const [weakData, setWeakData] = useState(null);
  const [insights, setInsights] = useState(null);
  const [expandedAttemptId, setExpandedAttemptId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadAssessment = async () => {
      setLoading(true);
      setError('');
      try {
        const [histRes, perfRes, weakRes, insRes] = await Promise.all([
          api.get('/quizzes/history'),
          api.get('/analytics/performance'),
          api.get('/analytics/weak-topics'),
          api.post('/analytics/insights').catch(() => ({ data: { insights: null } })),
        ]);
        const list = histRes.data.attempts || [];
        setAttempts(list);
        if (list.length) setExpandedAttemptId(list[0].id);
        setPerf(perfRes.data);
        setWeakData(weakRes.data);
        setInsights(insRes.data?.insights || null);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    loadAssessment();
  }, []);

  if (loading) return <LoadingSpinner label="Loading quiz assessment report..." />;

  const totalAttempts = attempts.length;
  const totalCorrect = attempts.reduce((sum, a) => sum + Number(a.correctAnswers || 0), 0);
  const totalQuestions = attempts.reduce((sum, a) => sum + Number(a.totalQuestions || 0), 0);
  const totalIncorrect = Math.max(0, totalQuestions - totalCorrect);
  const avgPercentage = totalAttempts
    ? (attempts.reduce((sum, a) => sum + Number(a.score || 0), 0) / totalAttempts).toFixed(1)
    : '0.0';
  const bestScore = totalAttempts
    ? Math.max(...attempts.map((a) => Number(a.score || 0)))
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Quiz Performance &amp; Assessment</h1>
          <p className="mt-1 text-sm text-slate-500">
            Track scores, inspect correct and incorrect answers, uncover weak topics, and get study recommendations.
          </p>
        </div>
        <Link
          to="/dashboard/quizzes"
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-700"
        >
          <CheckSquare className="h-4 w-4" /> Take Another Quiz
        </Link>
      </div>

      <ErrorBanner message={error} />

      {totalAttempts === 0 ? (
        <EmptyState
          icon={Award}
          title="No quiz assessments yet"
          description="Complete your first AI-generated quiz to see detailed score breakdowns, weak topic alerts, and improvement recommendations."
          action={
            <Link
              to="/dashboard/quizzes"
              className="inline-flex rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
            >
              Go to Quiz Generator
            </Link>
          }
        />
      ) : (
        <>
          {/* Summary Metrics */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">Average Percentage</p>
              <p className="mt-2 text-3xl font-extrabold text-indigo-600">{avgPercentage}%</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">Best Quiz Score</p>
              <p className="mt-2 text-3xl font-extrabold text-emerald-600">{bestScore}%</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">Total Correct / Questions</p>
              <p className="mt-2 text-3xl font-extrabold text-slate-900">
                {totalCorrect} <span className="text-base font-semibold text-slate-400">/ {totalQuestions}</span>
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">Incorrect Answers</p>
              <p className="mt-2 text-3xl font-extrabold text-rose-600">{totalIncorrect}</p>
            </div>
          </div>

          {/* Improvement Recommendations */}
          {insights && (
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-6 space-y-3">
              <div className="flex items-center gap-2 text-indigo-900">
                <Sparkles className="h-5 w-5 text-indigo-600" />
                <h2 className="text-base font-extrabold">Personalized Improvement Recommendations</h2>
              </div>
              <p className="text-sm text-indigo-950">{insights.summary}</p>
              {insights.priorityFocus && (
                <p className="text-xs font-bold text-indigo-800">
                  Priority Focus Next: <span className="underline">{insights.priorityFocus}</span>
                </p>
              )}
              {insights.recommendations?.length > 0 && (
                <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
                  {insights.recommendations.map((rec, i) => (
                    <li key={i}>{rec}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Charts */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2 mb-4">
                <TrendingUp className="h-4 w-4 text-indigo-600" />
                <h2 className="text-base font-bold text-slate-900">Quiz Score History Trend</h2>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={perf?.scoreTrend || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="score" stroke="#4F46E5" strokeWidth={3} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-slate-900 mb-4">Subject-Wise Quiz Average (%)</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={perf?.subjectScores || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="subject" tick={{ fontSize: 12 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="averageScore" name="Avg %" fill="#7C3AED" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Weak Topics */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900 mb-3">Weak Subjects &amp; Topics</h2>
            {weakData?.weakTopics?.length ? (
              <div className="grid gap-3 md:grid-cols-2">
                {weakData.weakTopics.map((wt, idx) => (
                  <div key={idx} className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {wt.topic} <span className="text-rose-600">({wt.accuracy}%)</span>
                      </p>
                      <p className="mt-1 text-xs text-slate-600">{wt.recommendation}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-emerald-700 bg-emerald-50 rounded-xl p-4 font-medium">
                No weak topics below 70% accuracy detected across your quiz attempts!
              </p>
            )}
          </div>

          {/* Detailed Attempt Review */}
          <div className="space-y-3">
            <h2 className="text-lg font-bold text-slate-900">Previous Quiz Attempts &amp; Answer Review</h2>
            {attempts.map((att) => {
              const isOpen = expandedAttemptId === att.id;
              return (
                <div key={att.id} className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setExpandedAttemptId(isOpen ? '' : att.id)}
                    className="w-full p-5 flex flex-wrap items-center justify-between gap-4 text-left hover:bg-slate-50/70"
                  >
                    <div>
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
                        {att.subject} • {att.difficulty}
                      </span>
                      <h3 className="mt-1 font-bold text-slate-900">{att.quizTitle}</h3>
                      <p className="text-xs text-slate-500">
                        {att.correctAnswers} correct • {att.incorrectAnswers ?? (att.totalQuestions - att.correctAnswers)} incorrect •{' '}
                        {att.completedAt ? new Date(att.completedAt).toLocaleString() : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`text-2xl font-extrabold ${att.score >= 70 ? 'text-emerald-600' : 'text-amber-600'}`}>
                        {att.score}%
                      </span>
                      {isOpen ? <ChevronUp className="h-5 w-5 text-slate-400" /> : <ChevronDown className="h-5 w-5 text-slate-400" />}
                    </div>
                  </button>

                  {isOpen && att.results?.length > 0 && (
                    <div className="border-t border-slate-100 p-5 space-y-3 bg-slate-50/40">
                      {att.results.map((r, idx) => (
                        <div
                          key={r.questionId || idx}
                          className={`rounded-xl border p-4 ${
                            r.isCorrect ? 'border-emerald-200 bg-emerald-50/40' : 'border-rose-200 bg-rose-50/40'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <p className="text-sm font-bold text-slate-900">
                              {idx + 1}. {r.question}
                            </p>
                            {r.isCorrect ? (
                              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                            ) : (
                              <XCircle className="h-5 w-5 text-rose-600 shrink-0" />
                            )}
                          </div>
                          <p className="mt-1.5 text-xs text-slate-700">
                            <strong>Your answer:</strong> {r.userAnswer || '(No answer)'} •{' '}
                            <strong>Correct answer:</strong> {r.correctAnswer}
                          </p>
                          <p className="mt-1.5 text-xs text-slate-600 bg-white rounded-lg p-2.5 border border-slate-100">
                            <strong>Explanation:</strong> {r.explanation}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
