import React, { createContext, useContext, useState, useEffect } from 'react';
import { api, setAccessToken } from '../api/client';

export interface User {
  id: string;
  username: string;
  email: string;
  emailVerified: boolean;
  mfaEnabled: boolean;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (userData: User, accessToken: string) => void;
  logout: () => Promise<void>;
  fetchCurrentUser: () => Promise<void>;
  initCsrfToken: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const initCsrfToken = async () => {
    try {
      await api.get('/auth/csrf-token');
    } catch (error) {
      console.error('Failed to initialize CSRF token', error);
    }
  };

  const fetchCurrentUser = async () => {
    try {
      const response = await api.get('/auth/me');
      setUser(response.data.user);
    } catch (error) {
      setUser(null);
      setAccessToken(null);
    }
  };

  // On initial mount, get CSRF token and attempt silent session refresh
  useEffect(() => {
    const initAuth = async () => {
      await initCsrfToken();
      try {
        const res = await api.post('/auth/refresh');
        setAccessToken(res.data.accessToken);
        await fetchCurrentUser();
      } catch (err) {
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    initAuth();
  }, []);

  const login = (userData: User, accessToken: string) => {
    setAccessToken(accessToken);
    setUser(userData);
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch (error) {
      console.error('Logout request failed', error);
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, fetchCurrentUser, initCsrfToken }}>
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
