import { useState } from 'react';
import { User, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ErrorBanner } from '../components/StatusViews';

export default function ProfilePage() {
  const { profile, user, updateUserProfile, changePassword } = useAuth();
  const { showToast } = useToast();

  const [name, setName] = useState(profile?.name || user?.displayName || '');
  const [targetExam, setTargetExam] = useState(profile?.preferences?.targetExam || '');
  const [dailyGoal, setDailyGoal] = useState(profile?.preferences?.dailyStudyGoalMinutes || 120);
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [savingPass, setSavingPass] = useState(false);
  const [error, setError] = useState('');

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setError('');
    setSavingProfile(true);
    try {
      await updateUserProfile({
        name: name.trim(),
        preferences: {
          ...profile?.preferences,
          targetExam: targetExam.trim(),
          dailyStudyGoalMinutes: Number(dailyGoal),
        },
      });
      showToast('Profile details saved!', 'success');
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setError('');
    if (newPass.length < 8 || !/[A-Za-z]/.test(newPass) || !/\d/.test(newPass)) {
      setError('New password must be at least 8 characters and include letters and numbers.');
      return;
    }
    setSavingPass(true);
    try {
      await changePassword(currentPass, newPass);
      setCurrentPass('');
      setNewPass('');
      showToast('Password updated successfully!', 'success');
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingPass(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Student Profile</h1>
        <p className="mt-1 text-sm text-slate-500">Manage your personal details, study goals, and password.</p>
      </div>

      <ErrorBanner message={error} />

      <form onSubmit={handleProfileSave} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
          <User className="h-5 w-5 text-indigo-600" />
          <h2 className="text-lg font-bold text-slate-900">Personal Details</h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Email Address</label>
            <input
              type="email"
              disabled
              value={profile?.email || user?.email || ''}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Target Exam / Course</label>
            <input
              type="text"
              value={targetExam}
              onChange={(e) => setTargetExam(e.target.value)}
              placeholder="e.g. Computer Science Finals"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Daily Study Goal (Minutes)</label>
            <input
              type="number"
              min={15}
              max={720}
              value={dailyGoal}
              onChange={(e) => setDailyGoal(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingProfile}
          className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {savingProfile ? 'Saving...' : 'Save Profile'}
        </button>
      </form>

      <form onSubmit={handlePasswordChange} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
          <Lock className="h-5 w-5 text-indigo-600" />
          <h2 className="text-lg font-bold text-slate-900">Change Password</h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Current Password</label>
            <input
              type="password"
              value={currentPass}
              onChange={(e) => setCurrentPass(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">New Password</label>
            <input
              type="password"
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              placeholder="Min 8 chars, letters & numbers"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingPass}
          className="rounded-xl border border-slate-300 bg-slate-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {savingPass ? 'Updating Password...' : 'Update Password'}
        </button>
      </form>

      <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-5 flex items-start gap-3">
        <ShieldCheck className="h-5 w-5 text-indigo-600 shrink-0 mt-0.5" />
        <p className="text-xs text-slate-700 leading-relaxed">
          <strong>Account Security:</strong> Your authentication is handled by Firebase Authentication, and all uploaded
          documents, summaries, quizzes, and chat logs are strictly isolated to your authenticated user ID.
        </p>
      </div>
    </div>
  );
}
