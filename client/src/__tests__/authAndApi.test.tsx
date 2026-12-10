import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

describe('AuthProvider, API Token Forwarding, Dashboard & Matches Flows', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it('restores auth session across remounts and attaches Bearer ID token in apiRequest', async () => {
    const getIdTokenMock = vi.fn().mockResolvedValue('firebase-jwt-test-token');
    let authCallback: ((u: unknown) => void) | null = null;
    const mockUser = {
      uid: 'u-123',
      email: 'student@campus.edu',
      displayName: 'Test Student',
      getIdToken: getIdTokenMock
    };

    const signInMock = vi.fn().mockResolvedValue({ user: mockUser });
    const createUserMock = vi.fn().mockResolvedValue({ user: mockUser });
    const updateProfileMock = vi.fn().mockResolvedValue(undefined);
    const signOutMock = vi.fn().mockResolvedValue(undefined);

    vi.doMock('../lib/firebase', () => ({
      isFirebaseConfigured: true,
      auth: { currentUser: mockUser }
    }));

    vi.doMock('firebase/auth', () => ({
      onAuthStateChanged: vi.fn((_auth, cb) => {
        authCallback = cb;
        cb(mockUser);
        return () => {};
      }),
      signInWithEmailAndPassword: signInMock,
      createUserWithEmailAndPassword: createUserMock,
      updateProfile: updateProfileMock,
      signOut: signOutMock,
      sendPasswordResetEmail: vi.fn()
    }));

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          uid: 'u-123',
          name: 'Test Student',
          email: 'student@campus.edu',
          role: 'user',
          createdAt: '2026-12-10T10:00:00Z'
        }
      })
    });
    vi.stubGlobal('fetch', fetchMock);

    const { AuthProvider: DynamicAuthProvider, useAuth: useDynamicAuth } = await import(
      '../contexts/AuthContext'
    );
    const { apiRequest } = await import('../lib/api');

    function Harness() {
      const { firebaseUser, profile, loading, login, register, logout } = useDynamicAuth();
      if (loading) return <div>Auth Loading...</div>;
      return (
        <div>
          <div data-testid="auth-state">
            {firebaseUser ? `Signed in: ${profile?.name ?? firebaseUser.email}` : 'Signed out'}
          </div>
          <button onClick={() => login('user@campus.edu', 'password123')}>Trigger Login</button>
          <button
            onClick={() =>
              register({
                name: 'New Student',
                email: 'new@campus.edu',
                password: 'password123',
                institution: 'Engineering Dept'
              })
            }
          >
            Trigger Register
          </button>
          <button onClick={() => logout()}>Trigger Logout</button>
        </div>
      );
    }

    const user = userEvent.setup();
    const { unmount } = render(
      <DynamicAuthProvider>
        <Harness />
      </DynamicAuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByTestId('auth-state')).toHaveTextContent('Signed in: Test Student')
    );

    // Verify Bearer ID token forwarded to backend
    await apiRequest('/items/lost?mine=true');
    expect(getIdTokenMock).toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/items/lost?mine=true',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer firebase-jwt-test-token'
        })
      })
    );

    await user.click(screen.getByText('Trigger Login'));
    expect(signInMock).toHaveBeenCalled();

    await user.click(screen.getByText('Trigger Register'));
    expect(createUserMock).toHaveBeenCalled();
    expect(updateProfileMock).toHaveBeenCalled();

    await user.click(screen.getByText('Trigger Logout'));
    expect(signOutMock).toHaveBeenCalled();

    // Simulate page refresh (remount with persisted Firebase user callback)
    unmount();
    render(
      <DynamicAuthProvider>
        <Harness />
      </DynamicAuthProvider>
    );
    await waitFor(() =>
      expect(screen.getByTestId('auth-state')).toHaveTextContent('Signed in: Test Student')
    );
    expect(authCallback).not.toBeNull();
  });

  it('renders MatchesPage structured explanations, differences, disclaimer, and rejects match', async () => {
    vi.doMock('../contexts/AuthContext', () => ({
      useAuth: () => ({
        firebaseUser: { uid: 'owner-1' },
        profile: { uid: 'owner-1', name: 'Owner', email: 'owner@campus.edu', role: 'user' },
        logout: vi.fn()
      }),
      AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>
    }));

    const matchesData = [
      {
        id: 'm-1',
        lostItemId: 'lost-123456',
        foundItemId: 'found-123456',
        lostUserId: 'owner-1',
        foundUserId: 'finder-1',
        similarityScore: 78,
        scoreBreakdown: {
          characteristics: 80,
          description: 75,
          imageSimilarity: 70,
          location: 90,
          time: 85,
          usedGeminiVisualComparison: false,
          imageMethodNote: 'Estimated from extracted attributes.'
        },
        explanation: 'High alignment on brand and library location.',
        matchingReasons: ['Matching brand: Apple', 'Exact location match: Library'],
        potentialDifferences: ['Only one report includes a photograph'],
        recommendedNextAction: 'Complete private ownership verification questions.',
        locationCompatibility: 'Exact location match: Library',
        timeCompatibility: 'Found within 6 hours of reported loss.',
        verificationStatus: 'awaiting_owner',
        status: 'potential',
        isEstimatedScore: true,
        createdAt: '2026-12-10T10:00:00Z',
        updatedAt: '2026-12-10T10:00:00Z',
        lostItem: {
          id: 'lost-123456',
          itemName: 'MacBook Air',
          category: 'electronics',
          description: 'Silver laptop',
          characteristics: ['Apple'],
          location: 'Library',
          status: 'matched',
          createdAt: '2026-12-10T10:00:00Z',
          updatedAt: '2026-12-10T10:00:00Z'
        },
        foundItem: {
          id: 'found-123456',
          itemName: 'Apple Laptop',
          category: 'electronics',
          description: 'Silver Apple laptop',
          characteristics: ['Apple'],
          location: 'Library',
          safeHandoverLocation: 'Help Desk',
          status: 'matched',
          createdAt: '2026-12-10T10:00:00Z',
          updatedAt: '2026-12-10T10:00:00Z'
        },
        verificationId: 'v-1'
      }
    ];

    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (String(url).includes('/notifications')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ success: true, data: [] })
        });
      }
      if (init?.method === 'PATCH' && String(url).includes('/matches/m-1/status')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            data: { ...matchesData[0], status: 'dismissed', verificationStatus: 'rejected' }
          })
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ success: true, data: matchesData })
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const { ToastProvider } = await import('../contexts/ToastContext');
    const { MatchesPage: DynamicMatchesPage } = await import('../pages/MatchesPage');

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ToastProvider>
          <DynamicMatchesPage />
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() =>
      expect(screen.getByText(/High alignment on brand and library location/i)).toBeInTheDocument()
    );
    expect(screen.getByText(/Relevant Similarities/i)).toBeInTheDocument();
    expect(screen.getByText(/Potential Differences/i)).toBeInTheDocument();
    expect(screen.getByText(/Only one report includes a photograph/i)).toBeInTheDocument();
    expect(screen.getByText(/never proof of ownership/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Reject Match/i }));
    await user.click(screen.getByRole('button', { name: /Yes, Reject Match/i }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/matches/m-1/status',
        expect.objectContaining({ method: 'PATCH' })
      )
    );
  });

  it('renders DashboardPage stats including Pending Verifications and empty states', async () => {
    vi.doMock('../contexts/AuthContext', () => ({
      useAuth: () => ({
        firebaseUser: { uid: 'u-1' },
        profile: { uid: 'u-1', name: 'Alex', email: 'alex@campus.edu', role: 'user' },
        logout: vi.fn()
      }),
      AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>
    }));

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data: [] })
      })
    );

    const { ToastProvider } = await import('../contexts/ToastContext');
    const { DashboardPage: DynamicDashboardPage } = await import('../pages/DashboardPage');
    render(
      <MemoryRouter>
        <ToastProvider>
          <DynamicDashboardPage />
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() =>
      expect(screen.getByText('Pending Verifications')).toBeInTheDocument()
    );
    expect(screen.getByText(/No reports submitted yet/i)).toBeInTheDocument();
    expect(screen.getByText(/No pending verifications/i)).toBeInTheDocument();
  });
});
