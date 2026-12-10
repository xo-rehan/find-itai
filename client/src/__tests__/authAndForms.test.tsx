import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ProtectedRoute } from '../components/layout/ProtectedRoute';
import { ImageUploadField, validateImageFile } from '../components/ui/ImageUploadField';
import { ToastProvider } from '../contexts/ToastContext';
import { LandingPage } from '../pages/LandingPage';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';

// Mock AuthContext cleanly for UI tests
const mockUseAuth = vi.fn();
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>
}));

describe('FINDIT AI Frontend Components & Flows', () => {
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

    await waitFor(() => expect(loginMock).toHaveBeenCalledWith('student@campus.edu', 'secret123'));
    expect(screen.getByRole('alert')).toHaveTextContent(/Invalid credentials/i);
  });

  it('redirects unauthenticated users from protected routes and blocks non-admins from Admin Console', () => {
    mockUseAuth.mockReturnValue({
      firebaseUser: null,
      profile: null,
      loading: false
    });

    const { rerender } = render(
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

    // Authenticated regular user trying to visit /admin
    mockUseAuth.mockReturnValue({
      firebaseUser: { uid: 'u1' },
      profile: { uid: 'u1', role: 'user' },
      loading: false
    });

    rerender(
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

  it('renders LandingPage branding, CTAs, and clearly labeled sample testimonials', () => {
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

    expect(screen.getByText(/Lost something\?/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Report Lost Item/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Report Found Item/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Sample \/ Demo Use Cases Only/i)).toBeInTheDocument();
  });
});
