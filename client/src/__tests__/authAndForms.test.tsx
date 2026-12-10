import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProtectedRoute } from '../components/layout/ProtectedRoute';
import { ImageUploadField, validateImageFile } from '../components/ui/ImageUploadField';
import { ToastProvider } from '../contexts/ToastContext';
import { LandingPage } from '../pages/LandingPage';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import { ReportLostPage } from '../pages/ReportLostPage';

const mockUseAuth = vi.fn();
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>
}));

describe('FINDIT AI Frontend Components & Flows', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('validates registration fields (name, email, password length, password confirmation)', async () => {
    mockUseAuth.mockReturnValue({
      register: vi.fn(),
      firebaseReady: true,
      firebaseUser: null
    });

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ToastProvider>
          <RegisterPage />
        </ToastProvider>
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/Full name/i), 'A');
    await user.click(screen.getByRole('button', { name: /Create Account/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/at least 2 characters/i);

    await user.clear(screen.getByLabelText(/Full name/i));
    await user.type(screen.getByLabelText(/Full name/i), 'Alex Jordan');
    await user.type(screen.getByLabelText(/Email address/i), 'invalid-email');
    await user.click(screen.getByRole('button', { name: /Create Account/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/valid email/i);

    await user.clear(screen.getByLabelText(/Email address/i));
    await user.type(screen.getByLabelText(/Email address/i), 'alex@campus.edu');
    await user.type(screen.getByLabelText(/^Password/i), 'password123');
    await user.type(screen.getByLabelText(/Confirm password/i), 'mismatch123');
    await user.click(screen.getByRole('button', { name: /Create Account/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/do not match/i);
  });

  it('calls login with valid credentials and displays errors on failure', async () => {
    const loginMock = vi.fn().mockRejectedValue(new Error('Invalid credentials'));
    mockUseAuth.mockReturnValue({
      login: loginMock,
      firebaseReady: true,
      firebaseUser: null
    });

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ToastProvider>
          <LoginPage />
        </ToastProvider>
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/Email address/i), 'student@campus.edu');
    await user.type(screen.getByLabelText(/Password/i), 'secret123');
    await user.click(screen.getByRole('button', { name: /Sign In/i }));

    await waitFor(() =>
      expect(loginMock).toHaveBeenCalledWith('student@campus.edu', 'secret123')
    );
    expect(screen.getByRole('alert')).toHaveTextContent(/Invalid credentials/i);
  });

  it('redirects unauthenticated users from protected routes to /login', () => {
    mockUseAuth.mockReturnValue({
      firebaseUser: null,
      profile: null,
      loading: false
    });

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route path="/login" element={<div>Login Screen</div>} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <div>Secret Dashboard</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Login Screen')).toBeInTheDocument();
  });

  it('blocks non-admin users from accessing Admin Console', () => {
    mockUseAuth.mockReturnValue({
      firebaseUser: { uid: 'u1' },
      profile: { uid: 'u1', role: 'user' },
      loading: false
    });

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route path="/dashboard" element={<div>User Dashboard</div>} />
          <Route
            path="/admin"
            element={
              <ProtectedRoute requireAdmin>
                <div>Admin Console</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('User Dashboard')).toBeInTheDocument();
  });

  it('validates image file types and file sizes strictly', () => {
    const validPng = new File(['abc'], 'photo.png', { type: 'image/png' });
    expect(validateImageFile(validPng)).toBeNull();

    const invalidPdf = new File(['abc'], 'doc.pdf', { type: 'application/pdf' });
    expect(validateImageFile(invalidPdf)).toMatch(/Unsupported file type/i);

    const oversized = new File([new Uint8Array(6 * 1024 * 1024)], 'big.jpg', {
      type: 'image/jpeg'
    });
    expect(validateImageFile(oversized)).toMatch(/exceeds 5 MB/i);

    render(<ImageUploadField file={null} onChange={() => {}} />);
    expect(screen.getByText(/Click to upload item photo/i)).toBeInTheDocument();
  });

  it('validates lost item form fields and submits via API', async () => {
    mockUseAuth.mockReturnValue({
      firebaseUser: { uid: 'u1' },
      profile: { uid: 'u1', name: 'Alex', email: 'alex@campus.edu', role: 'user' },
      logout: vi.fn()
    });

    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (String(url).includes('/notifications')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({ success: true, data: [] })
          });
        }
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            data: {
              item: {
                id: 'lost-1',
                itemName: 'Blue Backpack',
                category: 'bags_luggage',
                description: 'Navy blue backpack with laptop sleeve.',
                characteristics: ['keychain'],
                location: 'Library',
                status: 'open',
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
                imageAnalysis: {
                  summary: 'Structured summary for Blue Backpack',
                  visibleCharacteristics: ['keychain'],
                  improvedDescription: 'Navy blue backpack with laptop sleeve.',
                  confidence: 'medium',
                  usedGemini: false,
                  analyzedAt: new Date().toISOString()
                }
              },
              matches: [],
              pipelineTrace: {
                detection: { status: 'fallback', usedGemini: false },
                matching: { candidatesEvaluated: 0, matchesCreated: 0 }
              }
            }
          })
        });
      })
    );

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ToastProvider>
          <ReportLostPage />
        </ToastProvider>
      </MemoryRouter>
    );

    await user.click(screen.getByRole('button', { name: /Submit Lost Report/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/at least 2 characters/i);

    await user.type(screen.getByLabelText(/Item Name/i), 'Blue Backpack');
    await user.type(
      screen.getByLabelText(/Detailed Description/i),
      'Navy blue backpack with laptop sleeve and keychain.'
    );
    await user.type(screen.getByLabelText(/Approximate Lost Date/i), '2026-12-10');
    await user.type(screen.getByLabelText(/Last Seen Location/i), 'Central Library');
    await user.click(screen.getByRole('button', { name: /Submit Lost Report/i }));

    await waitFor(() =>
      expect(screen.getByText(/Report Saved & Analyzed/i)).toBeInTheDocument()
    );
  });

  it('renders LandingPage branding, CTAs, and clearly labeled sample testimonials', async () => {
    mockUseAuth.mockReturnValue({ firebaseUser: null });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            databaseConnected: false,
            totalLostReports: 0,
            totalFoundReports: 0,
            totalMatches: 0,
            totalRecovered: 0
          }
        })
      })
    );

    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );

    await waitFor(() =>
      expect(
        screen.getByText(/Awaiting live Firebase database connection/i)
      ).toBeInTheDocument()
    );
    expect(screen.getByText(/Lost something\?/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Report Lost Item/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Report Found Item/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Sample \/ Demo Use Cases Only/i)).toBeInTheDocument();
  });
});
