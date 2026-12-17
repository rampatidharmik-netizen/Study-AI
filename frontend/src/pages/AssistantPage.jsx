import { useEffect, useState } from 'react';
import { MessageSquare, Send, Sparkles, BookOpen, Trash2 } from 'lucide-react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { EmptyState, ErrorBanner, LoadingSpinner } from '../components/StatusViews';

export default function AssistantPage() {
  const { showToast } = useToast();
  const [materials, setMaterials] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [activeConv, setActiveConv] = useState(null);
  const [selectedMaterialId, setSelectedMaterialId] = useState('');
  const [input, setInput] = useState('');

  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      try {
        const [mRes, cRes] = await Promise.all([
          api.get('/materials'),
          api.get('/assistant/history'),
        ]);
        setMaterials(mRes.data.materials || []);
        const convs = cRes.data.conversations || [];
        setConversations(convs);
        if (convs.length) setActiveConv(convs[0]);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, []);

  const sendMessage = async (textOverride) => {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;
    setSending(true);
    setError('');
    if (!textOverride) setInput('');

    try {
      const { data } = await api.post('/assistant/chat', {
        message: text,
        materialId: selectedMaterialId || activeConv?.materialId || '',
        conversationId: activeConv?.id || '',
      });
      const updatedConv = data.conversation;
      setActiveConv(updatedConv);
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === updatedConv.id);
        return exists
          ? prev.map((c) => (c.id === updatedConv.id ? updatedConv : c))
          : [updatedConv, ...prev];
      });
    } catch (err) {
      setError(err.message);
      showToast(err.message, 'error');
    } finally {
      setSending(false);
    }
  };

  const deleteConv = async (id) => {
    try {
      await api.delete(`/assistant/history/${id}`);
      const remaining = conversations.filter((c) => c.id !== id);
      setConversations(remaining);
      if (activeConv?.id === id) setActiveConv(remaining[0] || null);
      showToast('Conversation deleted.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const sourceLabels = {
    document: { text: 'Grounded in Your Document', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    mixed: { text: 'Document + General Knowledge', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
    general_knowledge: { text: 'General Academic Knowledge', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">AI Study Assistant</h1>
          <p className="mt-1 text-sm text-slate-500">
            Ask questions about your uploaded materials, simplify complex concepts, or request practice examples.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveConv(null)}
          className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
        >
          + New Chat
        </button>
      </div>

      <ErrorBanner message={error} />

      {loading ? (
        <LoadingSpinner label="Loading AI assistant..." />
      ) : (
        <div className="grid gap-6 lg:grid-cols-4">
          {/* History Sidebar */}
          <div className="space-y-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">Recent Chats</h2>
            {conversations.length === 0 ? (
              <p className="text-xs text-slate-500">No saved conversations yet.</p>
            ) : (
              conversations.map((c) => (
                <div
                  key={c.id}
                  onClick={() => setActiveConv(c)}
                  className={`cursor-pointer rounded-xl border p-3 flex items-center justify-between gap-2 ${
                    activeConv?.id === c.id
                      ? 'border-indigo-500 bg-indigo-50/70'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-slate-900">{c.title}</p>
                    {c.materialName && <p className="truncate text-[11px] text-indigo-600">{c.materialName}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteConv(c.id);
                    }}
                    className="text-slate-400 hover:text-rose-600 p-1"
                    aria-label="Delete conversation"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Chat Area */}
          <div className="lg:col-span-3 rounded-2xl border border-slate-200 bg-white shadow-sm flex flex-col min-h-[520px]">
            {/* Context Selector */}
            <div className="border-b border-slate-100 p-4 flex flex-wrap items-center gap-3">
              <BookOpen className="h-4 w-4 text-indigo-600 shrink-0" />
              <select
                value={selectedMaterialId || activeConv?.materialId || ''}
                onChange={(e) => setSelectedMaterialId(e.target.value)}
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm font-medium focus:border-indigo-500 focus:outline-none"
              >
                <option value="">General Study Mode (No specific document)</option>
                {materials.map((m) => (
                  <option key={m.id} value={m.id}>
                    Context: {m.fileName} ({m.subject})
                  </option>
                ))}
              </select>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {!activeConv?.messages?.length ? (
                <EmptyState
                  icon={MessageSquare}
                  title="Ask StudyAI anything"
                  description="Select a study document above for document-grounded answers, or ask any concept question below."
                />
              ) : (
                activeConv.messages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl p-4 text-sm leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-50 border border-slate-200 text-slate-800'
                      }`}
                    >
                      {msg.role === 'assistant' && msg.sourceBasis && (
                        <span
                          className={`mb-2 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                            (sourceLabels[msg.sourceBasis] || sourceLabels.general_knowledge).cls
                          }`}
                        >
                          <Sparkles className="h-3 w-3" />
                          {(sourceLabels[msg.sourceBasis] || sourceLabels.general_knowledge).text}
                        </span>
                      )}
                      <div className="whitespace-pre-wrap">{msg.content}</div>
                      {msg.documentEvidence && (
                        <p className="mt-2 rounded-lg bg-white p-2.5 text-xs text-slate-600 border border-slate-200">
                          <strong>Document note:</strong> {msg.documentEvidence}
                        </p>
                      )}
                      {msg.followUpSuggestions?.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {msg.followUpSuggestions.map((s, sIdx) => (
                            <button
                              key={sIdx}
                              type="button"
                              onClick={() => sendMessage(s)}
                              className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
              {sending && <p className="text-xs font-semibold text-indigo-600 animate-pulse">StudyAI is thinking...</p>}
            </div>

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="border-t border-slate-100 p-4 flex gap-2.5"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask a question about your notes or any study topic..."
                className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Send className="h-4 w-4" /> Send
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
