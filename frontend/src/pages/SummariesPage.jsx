import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Sparkles, FileText, Download, Edit3, Trash2, Save, X, HelpCircle, ChevronDown, ChevronUp } from 'lucide-react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import ConfirmDialog from '../components/ConfirmDialog';
import { EmptyState, ErrorBanner, LoadingSpinner } from '../components/StatusViews';

const SUMMARY_STYLES = [
  { value: 'short', label: 'Short Summary' },
  { value: 'detailed', label: 'Detailed Summary' },
  { value: 'exam_notes', label: 'Exam Preparation Notes' },
  { value: 'bullet_points', label: 'Bullet-Point Summary' },
  { value: 'chapter_wise', label: 'Chapter-Wise Summary' },
];

export default function SummariesPage() {
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [materials, setMaterials] = useState([]);
  const [summaries, setSummaries] = useState([]);
  const [selectedMaterialId, setSelectedMaterialId] = useState(searchParams.get('materialId') || '');
  const [summaryType, setSummaryType] = useState('detailed');
  const [activeSummary, setActiveSummary] = useState(null);

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [generatingQA, setGeneratingQA] = useState(false);
  const [openAnswers, setOpenAnswers] = useState({});

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      try {
        const [matRes, sumRes] = await Promise.all([api.get('/materials'), api.get('/summaries')]);
        const mats = matRes.data.materials || [];
        const sums = sumRes.data.summaries || [];
        setMaterials(mats);
        setSummaries(sums);
        if (!selectedMaterialId && mats.length) {
          setSelectedMaterialId(mats[0].id);
        }
        if (sums.length) {
          setActiveSummary(sums[0]);
        }
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, []);

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!selectedMaterialId) {
      showToast('Upload and select a study material first.', 'error');
      return;
    }
    setGenerating(true);
    setError('');
    try {
      const { data } = await api.post('/summaries/generate', {
        materialId: selectedMaterialId,
        summaryType,
      });
      setSummaries((prev) => [data.summary, ...prev]);
      setActiveSummary(data.summary);
      setEditing(false);
      showToast('AI summary generated and saved!', 'success');
    } catch (err) {
      setError(err.message);
      showToast(err.message, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const startEdit = () => {
    if (!activeSummary) return;
    setEditTitle(activeSummary.title);
    setEditContent(activeSummary.content);
    setEditing(true);
  };

  const saveEdit = async () => {
    if (!activeSummary) return;
    setSaving(true);
    try {
      const { data } = await api.put(`/summaries/${activeSummary.id}`, {
        title: editTitle,
        content: editContent,
      });
      setSummaries((prev) => prev.map((s) => (s.id === data.summary.id ? data.summary : s)));
      setActiveSummary(data.summary);
      setEditing(false);
      showToast('Summary updated!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/summaries/${deleteTarget.id}`);
      const remaining = summaries.filter((s) => s.id !== deleteTarget.id);
      setSummaries(remaining);
      if (activeSummary?.id === deleteTarget.id) {
        setActiveSummary(remaining[0] || null);
      }
      setDeleteTarget(null);
      showToast('Summary deleted.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleGenerateQA = async () => {
    if (!activeSummary?.materialId) return;
    setGeneratingQA(true);
    try {
      const { data } = await api.post('/summaries/important-questions', {
        materialId: activeSummary.materialId,
        summaryId: activeSummary.id,
        count: 6,
      });
      const updated = data.summary || { ...activeSummary, importantQuestions: data.importantQuestions };
      setSummaries((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setActiveSummary(updated);
      setOpenAnswers({});
      showToast('Important Questions & Answers generated!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setGeneratingQA(false);
    }
  };

  const exportSummary = (summary) => {
    const lines = [
      `# ${summary.title}`,
      `Subject: ${summary.subject} | Style: ${summary.summaryType}`,
      '',
      summary.content,
      '',
      summary.keyConcepts?.length ? `## Key Concepts\n- ${summary.keyConcepts.join('\n- ')}` : '',
      summary.definitions?.length
        ? `\n## Key Definitions\n${summary.definitions.map((d) => `- **${d.term}**: ${d.definition}`).join('\n')}`
        : '',
      summary.formulas?.length
        ? `\n## Important Formulas\n${summary.formulas.map((f) => `- **${f.name}**: \`${f.expression}\` — ${f.explanation}`).join('\n')}`
        : '',
    ].join('\n');

    const blob = new Blob([lines], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${summary.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">AI Summaries &amp; Study Notes</h1>
        <p className="mt-1 text-sm text-slate-500">
          Generate structured notes, key concepts, definitions, and formulas grounded in your uploaded materials.
        </p>
      </div>

      {/* Generator Bar */}
      <form onSubmit={handleGenerate} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm grid gap-3 md:grid-cols-3">
        <select
          value={selectedMaterialId}
          onChange={(e) => setSelectedMaterialId(e.target.value)}
          className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-medium focus:border-indigo-500 focus:outline-none"
        >
          <option value="">Select study material...</option>
          {materials.map((m) => (
            <option key={m.id} value={m.id}>
              {m.fileName} ({m.subject})
            </option>
          ))}
        </select>

        <select
          value={summaryType}
          onChange={(e) => setSummaryType(e.target.value)}
          className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-medium focus:border-indigo-500 focus:outline-none"
        >
          {SUMMARY_STYLES.map((st) => (
            <option key={st.value} value={st.value}>{st.label}</option>
          ))}
        </select>

        <button
          type="submit"
          disabled={generating || !selectedMaterialId}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4" />
          {generating ? 'Generating Summary...' : 'Generate AI Summary'}
        </button>
      </form>

      <ErrorBanner message={error} />

      {loading ? (
        <LoadingSpinner label="Loading summaries..." />
      ) : summaries.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No summaries yet"
          description="Select an uploaded material above and choose your preferred summary style."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Saved Summaries List */}
          <div className="space-y-2.5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">Saved Summaries</h2>
            {summaries.map((sum) => (
              <button
                key={sum.id}
                type="button"
                onClick={() => {
                  setActiveSummary(sum);
                  setEditing(false);
                }}
                className={`w-full text-left rounded-2xl border p-4 transition-all ${
                  activeSummary?.id === sum.id
                    ? 'border-indigo-500 bg-indigo-50/70 shadow-sm'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-indigo-600">{sum.subject}</span>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                    {sum.summaryType}
                  </span>
                </div>
                <p className="mt-1.5 font-bold text-slate-900 line-clamp-2 text-sm">{sum.title}</p>
                <p className="mt-1 text-xs text-slate-500">{sum.materialName}</p>
              </button>
            ))}
          </div>

          {/* Active Summary Detail */}
          <div className="lg:col-span-2">
            {activeSummary && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="flex-1 min-w-0">
                    {editing ? (
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-lg font-bold"
                      />
                    ) : (
                      <h2 className="text-xl font-extrabold text-slate-900">{activeSummary.title}</h2>
                    )}
                    <p className="mt-1 text-xs text-slate-500">
                      Source: {activeSummary.materialName} • Style: {activeSummary.summaryType}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {editing ? (
                      <>
                        <button
                          type="button"
                          onClick={saveEdit}
                          disabled={saving}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          <Save className="h-3.5 w-3.5" /> {saving ? 'Saving...' : 'Save'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditing(false)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
                        >
                          <X className="h-3.5 w-3.5" /> Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={handleGenerateQA}
                          disabled={generatingQA}
                          className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                        >
                          <HelpCircle className="h-3.5 w-3.5" />
                          {generatingQA ? 'Generating Q&A...' : 'Important Q&A'}
                        </button>
                        <button
                          type="button"
                          onClick={startEdit}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => exportSummary(activeSummary)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Download className="h-3.5 w-3.5" /> Export
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(activeSummary)}
                          className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Delete
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {editing ? (
                  <textarea
                    rows={12}
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-4 text-sm leading-relaxed focus:border-indigo-500 focus:outline-none"
                  />
                ) : (
                  <div className="whitespace-pre-wrap text-sm text-slate-700 leading-relaxed">
                    {activeSummary.content}
                  </div>
                )}

                {activeSummary.keyConcepts?.length > 0 && (
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 mb-2">Key Concepts</h3>
                    <div className="flex flex-wrap gap-2">
                      {activeSummary.keyConcepts.map((c, idx) => (
                        <span key={idx} className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {activeSummary.definitions?.length > 0 && (
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 mb-2">Key Definitions</h3>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {activeSummary.definitions.map((d, idx) => (
                        <div key={idx} className="rounded-xl bg-slate-50 p-3 border border-slate-100">
                          <p className="text-xs font-bold text-slate-900">{d.term}</p>
                          <p className="mt-1 text-xs text-slate-600">{d.definition}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeSummary.formulas?.length > 0 && (
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 mb-2">Important Formulas</h3>
                    <div className="space-y-2">
                      {activeSummary.formulas.map((f, idx) => (
                        <div key={idx} className="rounded-xl bg-purple-50/60 p-3 border border-purple-100">
                          <p className="text-xs font-bold text-purple-900">{f.name}</p>
                          <code className="mt-1 block text-xs font-mono text-purple-800">{f.expression}</code>
                          {f.explanation && <p className="mt-1 text-xs text-slate-600">{f.explanation}</p>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeSummary.importantQuestions?.length > 0 && (
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 mb-2">Important Questions &amp; Answers</h3>
                    <div className="space-y-2.5">
                      {activeSummary.importantQuestions.map((iq, idx) => {
                        const isOpen = Boolean(openAnswers[iq.id || idx]);
                        return (
                          <div key={iq.id || idx} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                            <button
                              type="button"
                              onClick={() =>
                                setOpenAnswers((prev) => ({ ...prev, [iq.id || idx]: !isOpen }))
                              }
                              className="flex w-full items-start justify-between gap-3 text-left"
                            >
                              <div>
                                <span className="text-[11px] font-bold uppercase text-indigo-600">
                                  {iq.topic} • {iq.importance || 'high'} priority
                                </span>
                                <p className="mt-0.5 text-sm font-bold text-slate-900">
                                  {idx + 1}. {iq.question}
                                </p>
                              </div>
                              {isOpen ? (
                                <ChevronUp className="h-4 w-4 text-slate-500 shrink-0 mt-1" />
                              ) : (
                                <ChevronDown className="h-4 w-4 text-slate-500 shrink-0 mt-1" />
                              )}
                            </button>
                            {isOpen && (
                              <p className="mt-2.5 rounded-lg bg-white p-3 text-xs text-slate-700 border border-slate-100 leading-relaxed">
                                <strong>Model Answer:</strong> {iq.answer}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {activeSummary.uncertainties?.length > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                    <p className="font-bold">Notes on Source Clarity:</p>
                    <ul className="mt-1 list-disc pl-4 space-y-0.5">
                      {activeSummary.uncertainties.map((u, i) => (
                        <li key={i}>{u}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Summary"
        description={`Delete "${deleteTarget?.title}" permanently?`}
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
