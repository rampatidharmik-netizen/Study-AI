import { useEffect, useState } from 'react';
import { CalendarDays, Sparkles, Plus, Trash2, RefreshCw, CheckCircle2, Circle, Edit3 } from 'lucide-react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import ConfirmDialog from '../components/ConfirmDialog';
import { EmptyState, ErrorBanner, LoadingSpinner } from '../components/StatusViews';

export default function PlannerPage() {
  const { showToast } = useToast();
  const [schedule, setSchedule] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  // Form state
  const [subjects, setSubjects] = useState([{ subject: '', topics: '', difficulty: 'medium' }]);
  const [examDate, setExamDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 10);
    return d.toISOString().slice(0, 10);
  });
  const [dailyHours, setDailyHours] = useState(2);

  const [editingTask, setEditingTask] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadSchedule = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/planner');
      setSchedule(data.schedule);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSchedule();
  }, []);

  const addSubjectRow = () => {
    setSubjects((prev) => [...prev, { subject: '', topics: '', difficulty: 'medium' }]);
  };

  const updateSubjectRow = (idx, field, val) => {
    setSubjects((prev) => prev.map((row, i) => (i === idx ? { ...row, [field]: val } : row)));
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    const cleaned = subjects
      .filter((s) => s.subject.trim())
      .map((s) => ({
        subject: s.subject.trim(),
        topics: s.topics
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        difficulty: s.difficulty,
      }));
    if (!cleaned.length) {
      showToast('Enter at least one subject.', 'error');
      return;
    }

    setGenerating(true);
    setError('');
    try {
      const { data } = await api.post('/planner/generate', {
        subjects: cleaned,
        examDate,
        dailyAvailableHours: Number(dailyHours),
      });
      setSchedule(data.schedule);
      showToast('Adaptive study schedule generated!', 'success');
    } catch (err) {
      setError(err.message);
      showToast(err.message, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const toggleComplete = async (task) => {
    try {
      const { data } = await api.put(`/planner/tasks/${task.id}`, {
        completed: !task.completed,
      });
      setSchedule(data.schedule);
      showToast(!task.completed ? 'Task completed & study session logged!' : 'Task marked incomplete.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const saveTaskEdit = async (e) => {
    e.preventDefault();
    if (!editingTask) return;
    try {
      const { data } = await api.put(`/planner/tasks/${editingTask.id}`, {
        title: editingTask.title,
        date: editingTask.date,
        durationMinutes: Number(editingTask.durationMinutes),
        priority: editingTask.priority,
      });
      setSchedule(data.schedule);
      setEditingTask(null);
      showToast('Study task updated.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const confirmDeleteTask = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const { data } = await api.delete(`/planner/tasks/${deleteTarget.id}`);
      setSchedule(data.schedule);
      setDeleteTarget(null);
      showToast('Task removed.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setDeleting(false);
    }
  };

  const rescheduleIncomplete = async () => {
    try {
      const { data } = await api.post('/planner/reschedule-incomplete');
      setSchedule(data.schedule);
      showToast(data.message, 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // Group tasks by calendar date
  const groupedByDate = (schedule?.tasks || []).reduce((acc, t) => {
    const key = t.date || 'Unscheduled';
    if (!acc[key]) acc[key] = [];
    acc[key].push(t);
    return acc;
  }, {});

  const priorityBadge = {
    high: 'bg-rose-50 text-rose-700 border-rose-200',
    medium: 'bg-amber-50 text-amber-700 border-amber-200',
    low: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Adaptive Study Planner</h1>
          <p className="mt-1 text-sm text-slate-500">
            AI builds realistic daily schedules prioritizing your weak quiz topics, difficulty, and exam dates.
          </p>
        </div>
        {schedule && (
          <button
            type="button"
            onClick={rescheduleIncomplete}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Reschedule Overdue Tasks
          </button>
        )}
      </div>

      {/* Generator Form */}
      <form onSubmit={handleGenerate} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="space-y-3">
          {subjects.map((row, idx) => (
            <div key={idx} className="grid gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={row.subject}
                onChange={(e) => updateSubjectRow(idx, 'subject', e.target.value)}
                placeholder="Subject (e.g. Biology)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={row.topics}
                onChange={(e) => updateSubjectRow(idx, 'topics', e.target.value)}
                placeholder="Topics (comma-separated)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={row.difficulty}
                onChange={(e) => updateSubjectRow(idx, 'difficulty', e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <button
            type="button"
            onClick={addSubjectRow}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-700"
          >
            <Plus className="h-4 w-4" /> Add Another Subject
          </button>

          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-semibold text-slate-600">
              Exam Date:
              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="ml-2 rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-semibold text-slate-600">
              Daily Hours:
              <input
                type="number"
                min={0.5}
                max={14}
                step={0.5}
                value={dailyHours}
                onChange={(e) => setDailyHours(e.target.value)}
                className="ml-2 w-20 rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <button
              type="submit"
              disabled={generating}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {generating ? 'Building Schedule...' : 'Generate Plan'}
            </button>
          </div>
        </div>
      </form>

      <ErrorBanner message={error} />

      {loading ? (
        <LoadingSpinner label="Loading your study planner..." />
      ) : !schedule?.tasks?.length ? (
        <EmptyState
          icon={CalendarDays}
          title="No active study schedule"
          description="Enter your subjects, exam date, and daily available hours above to generate a tailored plan."
        />
      ) : (
        <div className="space-y-5">
          {schedule.strategySummary && (
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 text-sm text-indigo-950">
              <strong>Planner Strategy:</strong> {schedule.strategySummary}
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            {Object.entries(groupedByDate).map(([date, dayTasks]) => {
              const totalMins = dayTasks.reduce((sum, t) => sum + Number(t.durationMinutes || 0), 0);
              return (
                <div key={date} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2">
                      <CalendarDays className="h-4 w-4 text-indigo-600" />
                      <h3 className="font-extrabold text-slate-900">{date}</h3>
                    </div>
                    <span className="text-xs font-semibold text-slate-500">{totalMins} min scheduled</span>
                  </div>

                  <ul className="space-y-2.5">
                    {dayTasks.map((task) => (
                      <li
                        key={task.id}
                        className={`rounded-xl border p-3.5 transition-colors ${
                          task.completed ? 'bg-slate-50 border-slate-100 opacity-75' : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() => toggleComplete(task)}
                            className="mt-0.5 text-indigo-600 shrink-0"
                            aria-label="Toggle task completion"
                          >
                            {task.completed ? (
                              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                            ) : (
                              <Circle className="h-5 w-5 text-slate-300 hover:text-indigo-500" />
                            )}
                          </button>

                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold uppercase ${priorityBadge[task.priority] || priorityBadge.medium}`}>
                                {task.priority}
                              </span>
                              <span className="text-xs font-semibold text-indigo-600">{task.subject}</span>
                              <span className="text-xs text-slate-400">• {task.durationMinutes} min</span>
                            </div>
                            <p className={`mt-1 text-sm font-bold ${task.completed ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                              {task.title}
                            </p>
                            {task.breakRecommendation && (
                              <p className="mt-1 text-xs text-slate-500">Break tip: {task.breakRecommendation}</p>
                            )}
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setEditingTask({ ...task })}
                              className="p-1 text-slate-400 hover:text-indigo-600"
                              aria-label="Edit task"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(task)}
                              className="p-1 text-slate-400 hover:text-rose-600"
                              aria-label="Delete task"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {editingTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <form onSubmit={saveTaskEdit} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Edit Study Session</h3>
            <input
              type="text"
              value={editingTask.title}
              onChange={(e) => setEditingTask({ ...editingTask, title: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="date"
                value={editingTask.date}
                onChange={(e) => setEditingTask({ ...editingTask, date: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={10}
                max={480}
                value={editingTask.durationMinutes}
                onChange={(e) => setEditingTask({ ...editingTask, durationMinutes: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingTask(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Study Task"
        description={`Remove "${deleteTarget?.title}" from your schedule?`}
        confirmLabel="Remove"
        loading={deleting}
        onConfirm={confirmDeleteTask}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
