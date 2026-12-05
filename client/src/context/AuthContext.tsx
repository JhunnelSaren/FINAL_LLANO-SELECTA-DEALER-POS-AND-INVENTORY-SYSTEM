import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { User } from '../types';
import { apiRequest, getAuthToken } from '../utils/api';
import { ModuleKey, hasModulePermission } from '../utils/permissions';

const IDLE_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes of inactivity
const WARNING_WINDOW_MS = 60 * 1000; // Warn 60 seconds before auto-logout
const LAST_ACTIVITY_KEY = 'llano_last_activity';
const LOGOUT_REASON_KEY = 'llano_logout_reason';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  idleWarningSeconds: number | null;
  logoutReason: string | null;
  login: (usernameOrEmail: string, password: string, rememberMe?: boolean) => Promise<void>;
  logout: (reason?: string) => void;
  resetInactivityTimer: () => void;
  clearLogoutReason: () => void;
  isAdmin: boolean;
  hasModuleAccess: (moduleKey: ModuleKey) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function clearSessionStorage() {
  localStorage.removeItem('llano_token');
  localStorage.removeItem('token');
  localStorage.removeItem('llano_user');
  localStorage.removeItem(LAST_ACTIVITY_KEY);
  sessionStorage.removeItem('llano_token');
  sessionStorage.removeItem('token');
  sessionStorage.removeItem('llano_user');
}

function hasExpiredDueToInactivity(): boolean {
  const raw = localStorage.getItem(LAST_ACTIVITY_KEY);
  if (!raw) return false;
  const lastActivity = Number(raw);
  return Number.isFinite(lastActivity) && lastActivity > 0 && Date.now() - lastActivity >= IDLE_TIMEOUT_MS;
}

function getStoredUser(): User | null {
  if (hasExpiredDueToInactivity()) {
    clearSessionStorage();
    sessionStorage.setItem(LOGOUT_REASON_KEY, 'You were automatically logged out due to inactivity.');
    return null;
  }
  const saved = localStorage.getItem('llano_user') || sessionStorage.getItem('llano_user');
  try { return saved ? JSON.parse(saved) : null; } catch { return null; }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => getStoredUser());
  const [token, setToken] = useState<string | null>(() => getAuthToken());
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [idleWarningSeconds, setIdleWarningSeconds] = useState<number | null>(null);
  const [logoutReason, setLogoutReason] = useState<string | null>(() => sessionStorage.getItem(LOGOUT_REASON_KEY));
  const lastWriteRef = useRef<number>(0);

  const logout = useCallback((reason?: string) => {
    setToken(null);
    setUser(null);
    setIdleWarningSeconds(null);
    clearSessionStorage();
    if (reason) {
      sessionStorage.setItem(LOGOUT_REASON_KEY, reason);
      setLogoutReason(reason);
    } else {
      sessionStorage.removeItem(LOGOUT_REASON_KEY);
      setLogoutReason(null);
    }
  }, []);

  const clearLogoutReason = useCallback(() => {
    sessionStorage.removeItem(LOGOUT_REASON_KEY);
    setLogoutReason(null);
  }, []);

  const resetInactivityTimer = useCallback(() => {
    const now = Date.now();
    lastWriteRef.current = now;
    localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
    setIdleWarningSeconds(null);
  }, []);

  useEffect(() => {
    const verifyUser = async () => {
      if (hasExpiredDueToInactivity()) {
        logout('You were automatically logged out due to inactivity.');
        setIsLoading(false);
        return;
      }
      const activeToken = getAuthToken();
      if (activeToken) {
        if (!localStorage.getItem(LAST_ACTIVITY_KEY)) {
          localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
        }
        try {
          const freshUser = await apiRequest<User>('/auth/me');
          setUser(freshUser);
          const storage = localStorage.getItem('llano_token') || localStorage.getItem('token')
            ? localStorage
            : sessionStorage;
          storage.setItem('llano_user', JSON.stringify(freshUser));
        } catch {
          // A network outage should not discard the cached session. A rejected
          // token is handled separately by the session-expired event.
          setUser(getStoredUser());
        }
      }
      setIsLoading(false);
    };
    verifyUser();
  }, [token, logout]);

  useEffect(() => {
    if (!token) return;
    let lastRefresh = Date.now();
    const refreshPermissions = async () => {
      const now = Date.now();
      if (now - lastRefresh < 15000) return;
      lastRefresh = now;
      try {
        const freshUser = await apiRequest<User>('/auth/me');
        setUser(freshUser);
        const storage = localStorage.getItem('llano_token') || localStorage.getItem('token')
          ? localStorage
          : sessionStorage;
        storage.setItem('llano_user', JSON.stringify(freshUser));
      } catch {
        // Ignore transient offline refresh issues.
      }
    };
    const onFocus = () => { void refreshPermissions(); };
    window.addEventListener('focus', onFocus);
    const interval = window.setInterval(() => { void refreshPermissions(); }, 30000);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.clearInterval(interval);
    };
  }, [token]);

  useEffect(() => {
    const handleExpired = () => logout('Your session expired. Please sign in again.');
    window.addEventListener('llano:session-expired', handleExpired);
    return () => window.removeEventListener('llano:session-expired', handleExpired);
  }, [logout]);

  // Automatic inactivity logout monitor
  useEffect(() => {
    if (!user) {
      setIdleWarningSeconds(null);
      return;
    }

    if (!localStorage.getItem(LAST_ACTIVITY_KEY)) {
      localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
    }

    const recordActivity = () => {
      const now = Date.now();
      if (idleWarningSeconds !== null || now - lastWriteRef.current >= 3000) {
        lastWriteRef.current = now;
        localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
        if (idleWarningSeconds !== null) {
          setIdleWarningSeconds(null);
        }
      }
    };

    const checkInactivity = () => {
      const raw = localStorage.getItem(LAST_ACTIVITY_KEY);
      const lastActivity = raw ? Number(raw) : Date.now();
      if (!Number.isFinite(lastActivity) || lastActivity <= 0) return;

      const elapsed = Date.now() - lastActivity;
      if (elapsed >= IDLE_TIMEOUT_MS) {
        logout('You were automatically logged out due to inactivity.');
      } else if (elapsed >= IDLE_TIMEOUT_MS - WARNING_WINDOW_MS) {
        const remaining = Math.max(1, Math.ceil((IDLE_TIMEOUT_MS - elapsed) / 1000));
        setIdleWarningSeconds(remaining);
      } else {
        setIdleWarningSeconds((prev) => (prev !== null ? null : prev));
      }
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkInactivity();
      }
    };

    const handleStorage = (event: StorageEvent) => {
      if ((event.key === 'llano_token' || event.key === 'token') && !getAuthToken()) {
        logout();
      }
    };

    const events: (keyof WindowEventMap)[] = [
      'mousemove',
      'mousedown',
      'keydown',
      'touchstart',
      'scroll',
      'click',
    ];
    events.forEach((evt) => window.addEventListener(evt, recordActivity, { passive: true }));
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('storage', handleStorage);

    const interval = window.setInterval(checkInactivity, 5000);

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, recordActivity));
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('storage', handleStorage);
      window.clearInterval(interval);
    };
  }, [user, idleWarningSeconds, logout]);

  const login = async (usernameOrEmail: string, password: string, rememberMe = false) => {
    const res = await apiRequest<{ success: boolean; token: string; user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ usernameOrEmail, password }),
    });

    clearSessionStorage();
    clearLogoutReason();
    const now = Date.now();
    lastWriteRef.current = now;
    localStorage.setItem(LAST_ACTIVITY_KEY, String(now));

    setToken(res.token);
    setUser(res.user);
    const storage = rememberMe ? localStorage : sessionStorage;
    storage.setItem('llano_token', res.token);
    storage.setItem('token', res.token);
    storage.setItem('llano_user', JSON.stringify(res.user));
  };

  const isAdmin = user?.role === 'Admin';
  const hasModuleAccess = useCallback(
    (moduleKey: ModuleKey) => hasModulePermission(user, moduleKey),
    [user],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        idleWarningSeconds,
        logoutReason,
        login,
        logout,
        resetInactivityTimer,
        clearLogoutReason,
        isAdmin,
        hasModuleAccess,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
