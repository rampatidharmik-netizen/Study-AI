import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Shield, Trash2, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import ConfirmDialog from '../components/ConfirmDialog';

export default function SettingsPage() {
  const { profile, updateUserProfile, deleteAccount, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [emailNotifications, setEmailNotifications] = useState(
    profile?.preferences?.emailNotifications ?? true
  );
  const [studyReminders, setStudyReminders] = useState(
    profile?.preferences?.studyReminders ?? true
  );
  const [saving, setSaving] = useState(false);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const savePreferences = async () => {
    setSaving(true);
    try {
      await updateUserProfile({
        preferences: {
          ...profile?.preferences,
          emailNotifications,
          studyReminders,
        },
      });
      showToast('Notification preferences updated.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      await deleteAccount();
      showToast('Account and study data permanently deleted.', 'info');
      navigate('/');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setDeleting(false);
      setConfirmDeleteOpen(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Settings &amp; Privacy</h1>
        <p className="mt-1 text-sm text-slate-500">Control notification preferences, data privacy, and account management.</p>
      </div>

      {/* Notifications */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <Bell className="h-5 w-5 text-indigo-600" />
          <h2 className="text-lg font-bold text-slate-900">Notification Preferences</h2>
        </div>

        <label className="flex items-center justify-between cursor-pointer">
          <div>
            <p className="text-sm font-semibold text-slate-900">Study Reminders</p>
            <p className="text-xs text-slate-500">Highlight upcoming daily tasks and exam deadlines.</p>
          </div>
          <input
            type="checkbox"
            checked={studyReminders}
            onChange={(e) => setStudyReminders(e.target.checked)}
            className="h-4 w-4 rounded text-indigo-600"
          />
        </label>

        <label className="flex items-center justify-between cursor-pointer">
          <div>
            <p className="text-sm font-semibold text-slate-900">Email Summaries &amp; Updates</p>
            <p className="text-xs text-slate-500">Receive occasional product and account security notices.</p>
          </div>
          <input
            type="checkbox"
            checked={emailNotifications}
            onChange={(e) => setEmailNotifications(e.target.checked)}
            className="h-4 w-4 rounded text-indigo-600"
          />
        </label>

        <button
          type="button"
          onClick={savePreferences}
          disabled={saving}
          className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Preferences'}
        </button>
      </div>

      {/* Data Privacy */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
        <div className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-indigo-600" />
          <h2 className="text-lg font-bold text-slate-900">Data Privacy &amp; Processing</h2>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">
          Uploaded documents are processed in memory on our secure Flask backend to extract text, and only the extracted
          study content and your generated learning artifacts are stored under your private user ID in Cloud Firestore.
          Documents are never publicly exposed or shared with other students.
        </p>
      </div>

      {/* Session & Danger Zone */}
      <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-6 space-y-4">
        <h2 className="text-lg font-bold text-rose-950">Account Actions</h2>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-4 w-4" /> Log Out
          </button>
          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-rose-700"
          >
            <Trash2 className="h-4 w-4" /> Delete Account Permanently
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete Your StudyAI Account?"
        description="This will permanently delete your profile, uploaded materials, summaries, flashcards, quizzes, study plans, and chat history. This action cannot be undone."
        confirmLabel="Yes, Delete Everything"
        loading={deleting}
        onConfirm={handleDeleteAccount}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
}
