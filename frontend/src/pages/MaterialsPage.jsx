import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UploadCloud,
  FileText,
  Search,
  Trash2,
  Eye,
  Sparkles,
  Layers,
  CheckSquare,
  X,
} from 'lucide-react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import ConfirmDialog from '../components/ConfirmDialog';
import { EmptyState, ErrorBanner, LoadingSpinner } from '../components/StatusViews';

const ALLOWED_TYPES = ['pdf', 'docx', 'txt'];
const MAX_SIZE_BYTES = 10 * 1024 * 1024;

export default function MaterialsPage() {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');

  const [selectedFile, setSelectedFile] = useState(null);
  const [subject, setSubject] = useState('');
  const [inputMode, setInputMode] = useState('upload'); // upload | paste
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const [previewDoc, setPreviewDoc] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchMaterials = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/materials');
      setMaterials(data.materials || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMaterials();
  }, [fetchMaterials]);

  const validateAndSelectFile = (file) => {
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_TYPES.includes(ext)) {
      showToast('Unsupported file type. Please upload PDF, DOCX, or TXT.', 'error');
      return;
    }
    if (file.size === 0) {
      showToast('The selected file is empty.', 'error');
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      showToast('File size exceeds the 10 MB limit.', 'error');
      return;
    }
    setSelectedFile(file);
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (inputMode === 'paste') {
      if (pasteText.trim().length < 20) {
        showToast('Please paste at least 20 characters of study material.', 'error');
        return;
      }
      setUploading(true);
      try {
        const { data } = await api.post('/materials/paste', {
          title: pasteTitle.trim() || 'Pasted Study Notes',
          subject: subject.trim() || 'General',
          content: pasteText,
        });
        setMaterials((prev) => [data.material, ...prev]);
        setPasteTitle('');
        setPasteText('');
        setSubject('');
        showToast('Study notes saved and processed!', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setUploading(false);
      }
      return;
    }

    if (!selectedFile) {
      showToast('Please select a file first.', 'error');
      return;
    }
    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('subject', subject.trim() || 'General');

    setUploading(true);
    setUploadProgress(0);
    try {
      const { data } = await api.post('/materials/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) {
            setUploadProgress(Math.round((evt.loaded / evt.total) * 100));
          }
        },
      });
      setMaterials((prev) => [data.material, ...prev]);
      setSelectedFile(null);
      setSubject('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      showToast('Document uploaded and text extracted!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const openPreview = async (mat) => {
    setPreviewLoading(true);
    setPreviewDoc({ ...mat, extractedText: '' });
    try {
      const { data } = await api.get(`/materials/${mat.id}`);
      setPreviewDoc(data.material);
    } catch (err) {
      showToast(err.message, 'error');
      setPreviewDoc(null);
    } finally {
      setPreviewLoading(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/materials/${deleteTarget.id}`);
      setMaterials((prev) => prev.filter((m) => m.id !== deleteTarget.id));
      showToast('Document deleted.', 'success');
      setDeleteTarget(null);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setDeleting(false);
    }
  };

  const subjects = [...new Set(materials.map((m) => m.subject).filter(Boolean))];
  const filtered = materials.filter((m) => {
    const matchesSubject = !subjectFilter || m.subject === subjectFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      m.fileName?.toLowerCase().includes(q) ||
      m.subject?.toLowerCase().includes(q) ||
      m.preview?.toLowerCase().includes(q);
    return matchesSubject && matchesSearch;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">My Study Materials</h1>
        <p className="mt-1 text-sm text-slate-500">
          Upload PDF, DOCX, or TXT notes (up to 10 MB). Extracted text powers summaries, flashcards, quizzes, and your AI tutor.
        </p>
      </div>

      {/* Upload / Paste Form */}
      <form onSubmit={handleUpload} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
          <button
            type="button"
            onClick={() => setInputMode('upload')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
              inputMode === 'upload' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Upload File (PDF / DOCX / TXT)
          </button>
          <button
            type="button"
            onClick={() => setInputMode('paste')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
              inputMode === 'paste' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Paste Study Notes
          </button>
        </div>

        {inputMode === 'upload' ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              validateAndSelectFile(e.dataTransfer.files?.[0]);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`cursor-pointer rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${
              dragging ? 'border-indigo-500 bg-indigo-50' : 'border-slate-300 hover:border-indigo-400 hover:bg-slate-50'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt"
              className="hidden"
              onChange={(e) => validateAndSelectFile(e.target.files?.[0])}
            />
            <UploadCloud className="mx-auto h-10 w-10 text-indigo-600" />
            <p className="mt-3 text-sm font-bold text-slate-900">
              {selectedFile ? selectedFile.name : 'Drag & drop your study document here, or click to browse'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {selectedFile
                ? `${(selectedFile.size / 1024).toFixed(1)} KB ready to process`
                : 'Supported formats: PDF, DOCX, TXT (Max 10 MB)'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <input
              type="text"
              value={pasteTitle}
              onChange={(e) => setPasteTitle(e.target.value)}
              placeholder="Note title (e.g. Chapter 4 Thermodynamics Notes)"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            <textarea
              rows={5}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder="Paste your lecture notes, textbook excerpts, or study content here..."
              className="w-full rounded-xl border border-slate-300 p-3.5 text-sm leading-relaxed focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Subject tag (e.g. Biology, Calculus, Operating Systems)"
            className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          <button
            type="submit"
            disabled={uploading || (inputMode === 'upload' ? !selectedFile : pasteText.trim().length < 20)}
            className="rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors"
          >
            {uploading
              ? inputMode === 'upload'
                ? `Uploading ${uploadProgress}%...`
                : 'Saving Notes...'
              : inputMode === 'upload'
                ? 'Upload & Process'
                : 'Save Study Notes'}
          </button>
        </div>

        {uploading && inputMode === 'upload' && (
          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
            <div className="h-full bg-indigo-600 transition-all" style={{ width: `${uploadProgress}%` }} />
          </div>
        )}
      </form>

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search materials by name, subject, or content..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
        >
          <option value="">All Subjects</option>
          {subjects.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      <ErrorBanner message={error} onRetry={fetchMaterials} />

      {loading ? (
        <LoadingSpinner label="Loading your materials..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No study materials found"
          description="Upload a PDF, DOCX, or TXT document above to get started."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((mat) => (
            <div key={mat.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="inline-block rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
                      {mat.subject}
                    </span>
                    <h3 className="mt-2 truncate text-base font-bold text-slate-900">{mat.fileName}</h3>
                  </div>
                  <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold uppercase text-slate-600">
                    {mat.fileType}
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  {mat.wordCount} words • ~{mat.estimatedReadingMinutes} min read • {mat.pageCount} page(s)
                </p>
                <p className="mt-3 line-clamp-3 text-sm text-slate-600 bg-slate-50 rounded-xl p-3 border border-slate-100">
                  {mat.preview}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => navigate(`/dashboard/summaries?materialId=${mat.id}`)}
                    className="inline-flex items-center gap-1 rounded-lg bg-purple-50 px-2.5 py-1.5 text-xs font-semibold text-purple-700 hover:bg-purple-100"
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Summarize
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/dashboard/flashcards?materialId=${mat.id}`)}
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100"
                  >
                    <Layers className="h-3.5 w-3.5" /> Flashcards
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/dashboard/quizzes?materialId=${mat.id}`)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                  >
                    <CheckSquare className="h-3.5 w-3.5" /> Quiz
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openPreview(mat)}
                    aria-label="Preview document"
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                  >
                    <Eye className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(mat)}
                    aria-label="Delete document"
                    className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-3xl max-h-[85vh] flex flex-col rounded-2xl bg-white shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">{previewDoc.fileName}</h3>
                <p className="text-xs text-slate-500">{previewDoc.subject} • {previewDoc.wordCount} words</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              {previewLoading ? (
                <LoadingSpinner label="Loading extracted text..." />
              ) : (
                <pre className="whitespace-pre-wrap font-sans text-sm text-slate-700 leading-relaxed">
                  {previewDoc.extractedText}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Study Material"
        description={`Are you sure you want to permanently delete "${deleteTarget?.fileName}"?`}
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
