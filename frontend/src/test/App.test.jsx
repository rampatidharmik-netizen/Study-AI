import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import LandingPage from '../pages/LandingPage';
import LoginPage from '../pages/LoginPage';
import RegisterPage from '../pages/RegisterPage';
import MaterialsPage from '../pages/MaterialsPage';
import QuizzesPage from '../pages/QuizzesPage';
import QuizAssessmentPage from '../pages/QuizAssessmentPage';
import { ToastProvider } from '../context/ToastContext';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

const mockAuthState = {
  user: null,
  profile: null,
  loading: false,
  isConfigured: true,
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
};

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockAuthState,
}));

const mockApiGet = vi.fn();
const mockApiPost = vi.fn();

vi.mock('../services/api', () => ({
  default: {
    get: (...args) => mockApiGet(...args),
    post: (...args) => mockApiPost(...args),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('StudyAI Frontend Component & Flow Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockApiGet.mockResolvedValue({ data: { materials: [], quizzes: [], attempts: [] } });
  });

  it('renders LandingPage with StudyAI branding and CTAs', () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <LandingPage />
        </ToastProvider>
      </MemoryRouter>
    );
    expect(screen.getByText('StudyAI')).toBeInTheDocument();
    expect(screen.getByText(/Transform your notes into/i)).toBeInTheDocument();
    expect(screen.getByText(/Start Studying Free/i)).toBeInTheDocument();
  });

  it('validates empty login form submission', async () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <LoginPage />
        </ToastProvider>
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }));
    expect(await screen.findByText(/Please enter both your email and password/i)).toBeInTheDocument();
  });

  it('validates mismatched passwords on registration', async () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <RegisterPage />
        </ToastProvider>
      </MemoryRouter>
    );
    fireEvent.change(screen.getByLabelText(/Full name/i), { target: { value: 'Alex Student' } });
    fireEvent.change(screen.getByLabelText(/Email address/i), { target: { value: 'alex@test.edu' } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'StudyPass123' } });
    fireEvent.change(screen.getByLabelText(/Confirm password/i), { target: { value: 'Different123' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Account/i }));
    expect(await screen.findByText(/Passwords do not match/i)).toBeInTheDocument();
  });

  it('renders MaterialsPage and rejects unsupported file types', async () => {
    const { container } = render(
      <MemoryRouter>
        <ToastProvider>
          <MaterialsPage />
        </ToastProvider>
      </MemoryRouter>
    );
    await waitFor(() => expect(mockApiGet).toHaveBeenCalledWith('/materials'));
    const input = container.querySelector('input[type="file"]');
    const badFile = new File(['hello'], 'malware.exe', { type: 'application/octet-stream' });
    fireEvent.change(input, { target: { files: [badFile] } });
    expect(await screen.findByText(/Unsupported file type/i)).toBeInTheDocument();
  });

  it('loads QuizzesPage and allows starting and submitting a quiz', async () => {
    mockApiGet.mockImplementation((url) => {
      if (url === '/materials') {
        return Promise.resolve({ data: { materials: [{ id: 'm1', fileName: 'bio.pdf', subject: 'Biology' }] } });
      }
      if (url === '/quizzes') {
        return Promise.resolve({
          data: {
            quizzes: [
              {
                id: 'q1',
                title: 'Biology: Cell Quiz',
                difficulty: 'easy',
                questionCount: 1,
                subject: 'Biology',
                questions: [
                  {
                    id: 'q_1',
                    type: 'mcq',
                    topic: 'Cells',
                    question: 'What is the powerhouse of the cell?',
                    options: ['Mitochondria', 'Nucleus'],
                  },
                ],
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: { attempts: [] } });
    });

    mockApiPost.mockResolvedValue({
      data: {
        attempt: {
          id: 'att1',
          quizTitle: 'Biology: Cell Quiz',
          score: 100,
          correctAnswers: 1,
          totalQuestions: 1,
          timeTakenSeconds: 5,
          topicPerformance: [{ topic: 'Cells', accuracy: 100, correct: 1, total: 1 }],
          suggestedRevisionTopics: [],
          results: [
            {
              questionId: 'q_1',
              question: 'What is the powerhouse of the cell?',
              userAnswer: 'Mitochondria',
              correctAnswer: 'Mitochondria',
              isCorrect: true,
              explanation: 'Mitochondria produce ATP.',
            },
          ],
        },
      },
    });

    render(
      <MemoryRouter initialEntries={['/dashboard/quizzes']}>
        <ToastProvider>
          <Routes>
            <Route path="/dashboard/quizzes" element={<QuizzesPage />} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>
    );

    const startBtn = await screen.findByRole('button', { name: /Start Quiz/i });
    fireEvent.click(startBtn);
    expect(await screen.findByText(/What is the powerhouse of the cell/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mitochondria' }));
    fireEvent.click(screen.getByRole('button', { name: /Submit Quiz/i }));
    expect(await screen.findByText(/Quiz Results/i)).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();
  });

  it('supports manual paste mode on MaterialsPage and QuizAssessmentPage rendering', async () => {
    mockApiPost.mockResolvedValue({
      data: {
        material: {
          id: 'm2',
          fileName: 'Organic Chem Notes',
          fileType: 'note',
          subject: 'Chemistry',
          wordCount: 12,
          estimatedReadingMinutes: 1,
          pageCount: 1,
          preview: 'Alkanes are saturated hydrocarbons.',
        },
      },
    });

    render(
      <MemoryRouter>
        <ToastProvider>
          <MaterialsPage />
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() => expect(mockApiGet).toHaveBeenCalledWith('/materials'));
    fireEvent.click(screen.getByRole('button', { name: /Paste Study Notes/i }));
    fireEvent.change(screen.getByPlaceholderText(/Note title/i), { target: { value: 'Organic Chem Notes' } });
    fireEvent.change(screen.getByPlaceholderText(/Paste your lecture notes/i), {
      target: { value: 'Alkanes are saturated hydrocarbons with single carbon bonds.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Study Notes/i }));
    expect(await screen.findByText('Organic Chem Notes')).toBeInTheDocument();

    mockApiGet.mockImplementation((url) => {
      if (url === '/quizzes/history') {
        return Promise.resolve({
          data: {
            attempts: [
              {
                id: 'att-1',
                quizTitle: 'Chemistry Quiz',
                subject: 'Chemistry',
                difficulty: 'medium',
                score: 80,
                correctAnswers: 4,
                incorrectAnswers: 1,
                totalQuestions: 5,
                results: [],
              },
            ],
          },
        });
      }
      if (url === '/analytics/weak-topics') {
        return Promise.resolve({ data: { weakTopics: [], topicAccuracy: [] } });
      }
      return Promise.resolve({ data: { scoreTrend: [], subjectScores: [] } });
    });
    mockApiPost.mockResolvedValue({
      data: {
        insights: {
          summary: 'Strong progress in Chemistry.',
          recommendations: ['Practice naming alkenes next.'],
          priorityFocus: 'Alkenes',
        },
      },
    });

    render(
      <MemoryRouter>
        <ToastProvider>
          <QuizAssessmentPage />
        </ToastProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText(/Quiz Performance & Assessment/i)).toBeInTheDocument();
    expect(await screen.findByText('80.0%')).toBeInTheDocument();
    expect(screen.getByText(/Practice naming alkenes next/i)).toBeInTheDocument();
  });
});
