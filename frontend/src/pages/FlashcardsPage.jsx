import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Layers,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Shuffle,
  CheckCircle2,
  RotateCcw,
  Edit3,
  Trash2,
} from 'lucide-react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import ConfirmDialog from '../components/ConfirmDialog';
import { EmptyState, ErrorBanner, LoadingSpinner } from '../components/StatusViews';

export default function FlashcardsPage() {
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [materials, setMaterials] = useState([]);
  const [sets, setSets] = useState([]);
  const [activeSet, setActiveSet] = useState(null);
  const [selectedMaterialId, setSelectedMaterialId] = useState(searchParams.get('materialId') || '');
  const [count, setCount] = useState(10);

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [filterMode, setFilterMode] = useState('all'); // all | needs_revision

  const [editingCard, setEditingCard] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      try {
        const [matRes, fcRes] = await Promise.all([api.get('/materials'), api.get('/flashcards')]);
        const mats = matRes.data.materials || [];
        const fcSets = fcRes.data.flashcardSets || [];
        setMaterials(mats);
        setSets(fcSets);
        if (!selectedMaterialId && mats.length) setSelectedMaterialId(mats[0].id);
        if (fcSets.length) setActiveSet(fcSets[0]);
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
    if (!selectedMaterialId) return;
    setGenerating(true);
    setError('');
    try {
      const { data } = await api.post('/flashcards/generate', {
        materialId: selectedMaterialId,
        count: Number(count),
      });
      setSets((prev) => [data.flashcardSet, ...prev]);
      setActiveSet(data.flashcardSet);
      setCardIndex(0);
      setFlipped(false);
      setFilterMode('all');
      showToast('Flashcard deck generated!', 'success');
    } catch (err) {
      setError(err.message);
      showToast(err.message, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const visibleCards = (activeSet?.cards || []).filter((c) =>
    filterMode === 'needs_revision' ? c.status === 'needs_revision' : true
  );
  const currentCard = visibleCards[cardIndex] || null;

  const updateSetCards = async (updatedCards, message) => {
    if (!activeSet) return;
    try {
      const { data } = await api.put(`/flashcards/${activeSet.id}`, { cards: updatedCards });
      setSets((prev) => prev.map((s) => (s.id === data.flashcardSet.id ? data.flashcardSet : s)));
      setActiveSet(data.flashcardSet);
      if (message) showToast(message, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const markStatus = async (status) => {
    if (!currentCard || !activeSet) return;
    const updated = activeSet.cards.map((c) => (c.id === currentCard.id ? { ...c, status } : c));
    await updateSetCards(updated);
    setFlipped(false);
    if (cardIndex < visibleCards.length - 1) {
      setCardIndex((i) => i + 1);
    }
  };

  const shuffleDeck = () => {
    if (!activeSet) return;
    const copy = [...activeSet.cards];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    setActiveSet({ ...activeSet, cards: copy });
    setCardIndex(0);
    setFlipped(false);
    showToast('Deck shuffled!', 'info');
  };

  const saveCardEdit = async (e) => {
    e.preventDefault();
    if (!editingCard || !activeSet) return;
    const updated = activeSet.cards.map((c) => (c.id === editingCard.id ? editingCard : c));
    await updateSetCards(updated, 'Flashcard updated.');
    setEditingCard(null);
  };

  const confirmDeleteSet = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/flashcards/${deleteTarget.id}`);
      const remaining = sets.filter((s) => s.id !== deleteTarget.id);
      setSets(remaining);
      if (activeSet?.id === deleteTarget.id) {
        setActiveSet(remaining[0] || null);
        setCardIndex(0);
      }
      setDeleteTarget(null);
      showToast('Flashcard collection deleted.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setDeleting(false);
    }
  };

  const knownCount = (activeSet?.cards || []).filter((c) => c.status === 'known').length;
  const revisionCount = (activeSet?.cards || []).filter((c) => c.status === 'needs_revision').length;
  const totalCount = activeSet?.cards?.length || 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">AI Flashcards</h1>
        <p className="mt-1 text-sm text-slate-500">
          Review active-recall decks generated from your notes and track cards that need revision.
        </p>
      </div>

      {/* Generator */}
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
          value={count}
          onChange={(e) => setCount(e.target.value)}
          className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-medium focus:border-indigo-500 focus:outline-none"
        >
          <option value={5}>5 Flashcards</option>
          <option value={10}>10 Flashcards</option>
          <option value={15}>15 Flashcards</option>
          <option value={20}>20 Flashcards</option>
        </select>

        <button
          type="submit"
          disabled={generating || !selectedMaterialId}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4" />
          {generating ? 'Generating Deck...' : 'Generate Flashcards'}
        </button>
      </form>

      <ErrorBanner message={error} />

      {loading ? (
        <LoadingSpinner label="Loading flashcard decks..." />
      ) : sets.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No flashcard collections yet"
          description="Select an uploaded document above to automatically create flashcards."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Decks list */}
          <div className="space-y-2.5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">Your Collections</h2>
            {sets.map((fs) => (
              <div
                key={fs.id}
                onClick={() => {
                  setActiveSet(fs);
                  setCardIndex(0);
                  setFlipped(false);
                  setFilterMode('all');
                }}
                className={`cursor-pointer rounded-2xl border p-4 transition-all ${
                  activeSet?.id === fs.id
                    ? 'border-indigo-500 bg-indigo-50/70 shadow-sm'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-indigo-600">{fs.subject}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteTarget(fs);
                    }}
                    aria-label="Delete collection"
                    className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-1 font-bold text-slate-900 text-sm">{fs.title}</p>
                <p className="mt-1 text-xs text-slate-500">{fs.cards?.length || 0} cards</p>
              </div>
            ))}
          </div>

          {/* Interactive Study Deck */}
          <div className="lg:col-span-2 space-y-4">
            {activeSet && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900">{activeSet.title}</h2>
                    <p className="text-xs text-slate-500">
                      Known: {knownCount}/{totalCount} • Needs revision: {revisionCount}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setFilterMode(filterMode === 'all' ? 'needs_revision' : 'all');
                        setCardIndex(0);
                        setFlipped(false);
                      }}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                        filterMode === 'needs_revision'
                          ? 'border-amber-300 bg-amber-50 text-amber-800'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {filterMode === 'needs_revision' ? 'Showing: Needs Revision' : 'Filter: Needs Revision'}
                    </button>
                    <button
                      type="button"
                      onClick={shuffleDeck}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Shuffle className="h-3.5 w-3.5" /> Shuffle
                    </button>
                  </div>
                </div>

                {currentCard ? (
                  <>
                    <div
                      onClick={() => setFlipped((f) => !f)}
                      className="cursor-pointer rounded-2xl border-2 border-indigo-100 bg-gradient-to-br from-white to-indigo-50/40 p-8 min-h-[240px] flex flex-col justify-between shadow-sm hover:border-indigo-300 transition-all"
                    >
                      <div className="flex items-center justify-between">
                        <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
                          {flipped ? 'Answer' : 'Question'} • {currentCard.topic}
                        </span>
                        <span className="text-xs font-semibold text-slate-400">
                          Card {cardIndex + 1} of {visibleCards.length} (Click to flip)
                        </span>
                      </div>

                      <div className="my-6 text-center">
                        <p className="text-lg sm:text-xl font-bold text-slate-900 leading-relaxed">
                          {flipped ? currentCard.answer : currentCard.question}
                        </p>
                      </div>

                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>
                          Status:{' '}
                          <strong className="uppercase">{currentCard.status?.replace('_', ' ') || 'new'}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingCard({ ...currentCard });
                          }}
                          className="inline-flex items-center gap-1 text-indigo-600 hover:underline font-semibold"
                        >
                          <Edit3 className="h-3.5 w-3.5" /> Edit Card
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={cardIndex === 0}
                          onClick={() => {
                            setCardIndex((i) => Math.max(0, i - 1));
                            setFlipped(false);
                          }}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                        >
                          <ChevronLeft className="h-4 w-4" /> Previous
                        </button>
                        <button
                          type="button"
                          disabled={cardIndex >= visibleCards.length - 1}
                          onClick={() => {
                            setCardIndex((i) => Math.min(visibleCards.length - 1, i + 1));
                            setFlipped(false);
                          }}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                        >
                          Next <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => markStatus('needs_revision')}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Needs Revision
                        </button>
                        <button
                          type="button"
                          onClick={() => markStatus('known')}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Mark Known
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <EmptyState
                    icon={CheckCircle2}
                    title="No cards match this filter"
                    description="All cards in this deck are either known or new."
                  />
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Edit Card Modal */}
      {editingCard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <form onSubmit={saveCardEdit} className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Edit Flashcard</h3>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Question</label>
              <textarea
                rows={3}
                value={editingCard.question}
                onChange={(e) => setEditingCard({ ...editingCard, question: e.target.value })}
                className="w-full rounded-xl border border-slate-300 p-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Answer</label>
              <textarea
                rows={3}
                value={editingCard.answer}
                onChange={(e) => setEditingCard({ ...editingCard, answer: e.target.value })}
                className="w-full rounded-xl border border-slate-300 p-2.5 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingCard(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
              >
                Save Card
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Flashcard Collection"
        description={`Delete "${deleteTarget?.title}" and all its cards?`}
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={confirmDeleteSet}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
