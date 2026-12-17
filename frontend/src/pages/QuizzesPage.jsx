import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CheckSquare,
  Clock,
  Sparkles,
  CheckCircle2,
  XCircle,
  History,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Award,
} from 'lucide-react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { EmptyState, ErrorBanner, LoadingSpinner } from '../components/StatusViews';

export default function QuizzesPage() {
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [materials, setMaterials] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [history, setHistory] = useState([]);
  const [tab, setTab] = useState('take'); // take | history

  // Generator state
  const [selectedMaterialId, setSelectedMaterialId] = useState(searchParams.get('materialId') || '');
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState('medium');
  const [numQuestions, setNumQuestions] = useState(5);
  const [questionTypes, setQuestionTypes] = useState(['mcq', 'true_false']);

  // Active quiz state
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [attemptResult, setAttemptResult] = useState(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [clientAttemptId, setClientAttemptId] = useState('');
  const timerRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadAll = async () => {
      setLoading(true);
      try {
        const [mRes, qRes, hRes] = await Promise.all([
          api.get('/materials'),
          api.get('/quizzes'),
          api.get('/quizzes/history'),
        ]);
        const mats = mRes.data.materials || [];
        setMaterials(mats);
        setQuizzes(qRes.data.quizzes || []);
        setHistory(hRes.data.attempts || []);
        if (!selectedMaterialId && mats.length) setSelectedMaterialId(mats[0].id);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    loadAll();
    return () => clearInterval(timerRef.current);
  }, []);

  const startTimer = () => {
    clearInterval(timerRef.current);
    setElapsedSeconds(0);
    timerRef.current = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
  };

  const startQuiz = (quiz) => {
    setActiveQuiz(quiz);
    setCurrentQuestionIdx(0);
    setAnswers({});
    setAttemptResult(null);
    setClientAttemptId(`att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    setTab('take');
    startTimer();
  };

  const toggleType = (t) => {
    setQuestionTypes((prev) =>
      prev.includes(t) ? (prev.length > 1 ? prev.filter((x) => x !== t) : prev) : [...prev, t]
    );
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!selectedMaterialId) return;
    setGenerating(true);
    setError('');
    try {
      const { data } = await api.post('/quizzes/generate', {
        materialId: selectedMaterialId,
        topic: topic.trim(),
        difficulty,
        numQuestions: Number(numQuestions),
        questionTypes,
      });
      setQuizzes((prev) => [data.quiz, ...prev]);
      startQuiz(data.quiz);
      showToast('Quiz ready! Timer started.', 'success');
    } catch (err) {
      setError(err.message);
      showToast(err.message, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmitQuiz = async (e) => {
    e.preventDefault();
    if (!activeQuiz || submitting || attemptResult) return;
    setSubmitting(true);
    clearInterval(timerRef.current);
    try {
      const { data } = await api.post(`/quizzes/${activeQuiz.id}/submit`, {
        answers,
        timeTakenSeconds: elapsedSeconds,
        clientAttemptId,
      });
      setAttemptResult(data.attempt);
      setHistory((prev) => [data.attempt, ...prev]);
      showToast(`Quiz graded! Score: ${data.attempt.score}%`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const formatTime = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">AI Practice Quizzes</h1>
          <p className="mt-1 text-sm text-slate-500">
            Test your understanding with timed quizzes, automatic grading, and topic-wise explanations.
          </p>
        </div>
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setTab('take')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${
              tab === 'take' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Quiz Studio
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold ${
              tab === 'history' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="h-3.5 w-3.5" /> History ({history.length})
          </button>
        </div>
      </div>

      <ErrorBanner message={error} />

      {tab === 'history' ? (
        loading ? (
          <LoadingSpinner label="Loading quiz history..." />
        ) : history.length === 0 ? (
          <EmptyState
            icon={History}
            title="No quiz attempts yet"
            description="Generate and complete a quiz to see your score history and topic breakdowns."
          />
        ) : (
          <div className="space-y-3">
            {history.map((att) => (
              <div key={att.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
                    {att.subject} • {att.difficulty}
                  </span>
                  <h3 className="mt-1.5 font-bold text-slate-900">{att.quizTitle}</h3>
                  <p className="text-xs text-slate-500">
                    {att.correctAnswers}/{att.totalQuestions} correct • Time: {formatTime(att.timeTakenSeconds || 0)} •{' '}
                    {att.completedAt ? new Date(att.completedAt).toLocaleString() : ''}
                  </p>
                </div>
                <div className="text-right">
                  <p className={`text-2xl font-extrabold ${att.score >= 70 ? 'text-emerald-600' : 'text-amber-600'}`}>
                    {att.score}%
                  </p>
                  {att.suggestedRevisionTopics?.length > 0 && (
                    <p className="text-xs text-rose-600 font-semibold">
                      Revise: {att.suggestedRevisionTopics.join(', ')}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <>
          {/* Quiz Generator Form */}
          <form onSubmit={handleGenerate} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div className="grid gap-3 md:grid-cols-4">
              <select
                value={selectedMaterialId}
                onChange={(e) => setSelectedMaterialId(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-medium focus:border-indigo-500 focus:outline-none"
              >
                <option value="">Select study material...</option>
                {materials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fileName} ({m.subject})
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Focus topic (optional)"
                className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
              />

              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-medium focus:border-indigo-500 focus:outline-none"
              >
                <option value="easy">Easy Difficulty</option>
                <option value="medium">Medium Difficulty</option>
                <option value="hard">Hard Difficulty</option>
              </select>

              <select
                value={numQuestions}
                onChange={(e) => setNumQuestions(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-medium focus:border-indigo-500 focus:outline-none"
              >
                <option value={3}>3 Questions</option>
                <option value={5}>5 Questions</option>
                <option value={8}>8 Questions</option>
                <option value={10}>10 Questions</option>
                <option value={15}>15 Questions</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-700">
                <span>Question types:</span>
                {[
                  { id: 'mcq', label: 'Multiple Choice' },
                  { id: 'true_false', label: 'True / False' },
                  { id: 'short_answer', label: 'Short Answer' },
                ].map((qt) => (
                  <label key={qt.id} className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={questionTypes.includes(qt.id)}
                      onChange={() => toggleType(qt.id)}
                      className="rounded text-indigo-600"
                    />
                    {qt.label}
                  </label>
                ))}
              </div>

              <button
                type="submit"
                disabled={generating || !selectedMaterialId}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                {generating ? 'Generating Quiz...' : 'Generate Quiz'}
              </button>
            </div>
          </form>

          {/* Active Quiz or Result */}
          {attemptResult ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">Quiz Results</span>
                  <h2 className="text-2xl font-extrabold text-slate-900 mt-1">{attemptResult.quizTitle}</h2>
                </div>
                <div className="flex items-center gap-6">
                  <div className="text-center">
                    <p className="text-xs text-slate-500">Score</p>
                    <p className={`text-3xl font-extrabold ${attemptResult.score >= 70 ? 'text-emerald-600' : 'text-amber-600'}`}>
                      {attemptResult.score}%
                    </p>
                  </div>
                  <div className="text-center">
                    <p className="text-xs text-slate-500">Correct</p>
                    <p className="text-xl font-bold text-slate-900">
                      {attemptResult.correctAnswers}/{attemptResult.totalQuestions}
                    </p>
                  </div>
                  <div className="text-center">
                    <p className="text-xs text-slate-500">Time</p>
                    <p className="text-xl font-bold text-slate-900">{formatTime(attemptResult.timeTakenSeconds)}</p>
                  </div>
                </div>
              </div>

              {attemptResult.suggestedRevisionTopics?.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                  <strong>Suggested Revision Topics:</strong> {attemptResult.suggestedRevisionTopics.join(', ')}
                </div>
              )}

              {/* Topic breakdown */}
              <div className="grid gap-3 sm:grid-cols-3">
                {attemptResult.topicPerformance?.map((tp) => (
                  <div key={tp.topic} className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                    <p className="text-xs font-bold text-slate-900">{tp.topic}</p>
                    <p className="mt-1 text-sm font-extrabold text-indigo-600">
                      {tp.accuracy}% ({tp.correct}/{tp.total})
                    </p>
                  </div>
                ))}
              </div>

              {/* Per-question explanations */}
              <div className="space-y-4">
                {attemptResult.results?.map((r, idx) => (
                  <div
                    key={r.questionId}
                    className={`rounded-2xl border p-4 ${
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
                    <p className="mt-2 text-xs text-slate-700">
                      <strong>Your answer:</strong> {r.userAnswer || '(No answer)'} •{' '}
                      <strong>Correct answer:</strong> {r.correctAnswer}
                    </p>
                    <p className="mt-1.5 text-xs text-slate-600 bg-white/80 rounded-lg p-2.5 border border-slate-100">
                      <strong>Explanation:</strong> {r.explanation}
                    </p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => startQuiz(activeQuiz)}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-700"
                >
                  <RotateCcw className="h-4 w-4" /> Retake Quiz
                </button>
                <Link
                  to="/dashboard/quiz-assessment"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
                >
                  <Award className="h-4 w-4 text-indigo-600" /> View Quiz Assessment
                </Link>
              </div>
            </div>
          ) : activeQuiz ? (
            (() => {
              const totalQ = activeQuiz.questions.length;
              const safeIdx = Math.min(currentQuestionIdx, Math.max(0, totalQ - 1));
              const q = activeQuiz.questions[safeIdx];
              const answeredCount = activeQuiz.questions.filter((item) => Boolean(answers[item.id]?.trim?.() || answers[item.id])).length;

              return (
                <form onSubmit={handleSubmitQuiz} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
                        {activeQuiz.subject} • {activeQuiz.difficulty}
                      </span>
                      <h2 className="mt-1.5 text-xl font-extrabold text-slate-900">{activeQuiz.title}</h2>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-bold text-slate-500">
                        Answered {answeredCount}/{totalQ}
                      </span>
                      <div className="inline-flex items-center gap-2 rounded-xl bg-slate-100 px-3.5 py-2 text-sm font-bold text-slate-800">
                        <Clock className="h-4 w-4 text-indigo-600" /> {formatTime(elapsedSeconds)}
                      </div>
                    </div>
                  </div>

                  {/* Question navigator pills */}
                  <div className="flex flex-wrap gap-2">
                    {activeQuiz.questions.map((item, idx) => {
                      const isCurrent = idx === safeIdx;
                      const isAnswered = Boolean(answers[item.id]);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setCurrentQuestionIdx(idx)}
                          className={`h-8 w-8 rounded-lg text-xs font-bold transition-colors ${
                            isCurrent
                              ? 'bg-indigo-600 text-white shadow-sm'
                              : isAnswered
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {idx + 1}
                        </button>
                      );
                    })}
                  </div>

                  {/* Single question view */}
                  {q && (
                    <div className="rounded-2xl border border-slate-200 p-5 space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-indigo-600">
                          Question {safeIdx + 1} of {totalQ} • {q.topic}
                        </span>
                        <span className="text-[11px] font-semibold uppercase text-slate-400">
                          {q.type.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-base sm:text-lg font-bold text-slate-900">{q.question}</p>

                      {q.type === 'short_answer' ? (
                        <textarea
                          rows={3}
                          value={answers[q.id] || ''}
                          onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                          placeholder="Write your concise answer..."
                          className="w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-indigo-500 focus:outline-none"
                        />
                      ) : (
                        <div className="grid gap-2.5 sm:grid-cols-2">
                          {q.options.map((opt) => {
                            const selected = answers[q.id] === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                                className={`text-left rounded-xl border px-4 py-3 text-sm font-medium transition-all ${
                                  selected
                                    ? 'border-indigo-600 bg-indigo-50 text-indigo-900 font-bold'
                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={safeIdx === 0}
                        onClick={() => setCurrentQuestionIdx((i) => Math.max(0, i - 1))}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      >
                        <ChevronLeft className="h-4 w-4" /> Previous
                      </button>
                      <button
                        type="button"
                        disabled={safeIdx >= totalQ - 1}
                        onClick={() => setCurrentQuestionIdx((i) => Math.min(totalQ - 1, i + 1))}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      >
                        Next <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {submitting ? 'Grading Quiz...' : 'Submit Quiz'}
                    </button>
                  </div>
                </form>
              );
            })()
          ) : quizzes.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {quizzes.map((qz) => (
                <div key={qz.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex items-center justify-between gap-4">
                  <div>
                    <span className="text-xs font-bold text-indigo-600 uppercase">{qz.difficulty}</span>
                    <h3 className="mt-1 font-bold text-slate-900">{qz.title}</h3>
                    <p className="text-xs text-slate-500">{qz.questionCount} questions</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => startQuiz(qz)}
                    className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
                  >
                    Start Quiz
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={CheckSquare}
              title="No quizzes generated yet"
              description="Select a study material above and click Generate Quiz to start practicing."
            />
          )}
        </>
      )}
    </div>
  );
}
