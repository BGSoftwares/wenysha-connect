import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, login as apiLogin, clearAuth, revokeSession, getStoredUser, getToken, getErrorMessage, isMfaChallenge, restoreSession } from '@/lib/api';

interface User {
  id: number;
  username: string;
  email: string;
  first_name?: string;
  last_name?: string;
  role?: string;
  full_name?: string;
}

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(false);
  const navigate = useNavigate();

  const checkAuth = useCallback(async () => {
    try {
      await restoreSession();
      if (!getToken()) {
        setUser(null);
        setIsOffline(false);
        return;
      }
      const result = await api.get<User>('/auth/me/');
      setUser(result);
      setIsOffline(false);
    } catch (err: unknown) {
      const message = getErrorMessage(err);
      if (/token|credential|authentication|unauthori[sz]ed|refresh session/i.test(message)) {
        clearAuth();
        setUser(null);
        setIsOffline(false);
      } else {
        // A real network outage may still use the safe, non-secret profile and
        // read cache. An expired or rejected session must not enter this path.
        const stored = getStoredUser();
        if (stored) {
          setUser(stored as User);
          setIsOffline(true);
        } else {
          setUser(null);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  const login = async (username: string, password: string) => {
    setError(null);
    setLoading(true);

    try {
      const result = await apiLogin(username, password);
      if (isMfaChallenge(result)) {
        setError("Two-step verification is on for this account. Please sign in on the main sign-in page.");
        setLoading(false);
        return false;
      }
      setUser(result.user as User);
      setIsOffline(false);
      setLoading(false);
      return true;
    } catch (err: unknown) {
      setError(getErrorMessage(err));
      setLoading(false);
      return false;
    }
  };

  const logout = async () => {
    revokeSession();
    clearAuth();
    setUser(null);
    navigate('/portal');
  };

  return {
    user,
    loading,
    error,
    isAuthenticated: !!user,
    isOffline,
    login,
    logout,
    checkAuth,
  };
}
