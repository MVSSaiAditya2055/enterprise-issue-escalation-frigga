import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../api/client';

const AuthContext = createContext(null);
const TOKEN_KEY = 'resolvenow_token';

// Share the signed-in profile and authentication actions across React routes.
export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(Boolean(token));

  useEffect(() => {
    let isMounted = true;

    if (!token) {
      setIsLoading(false);
      return () => { isMounted = false; };
    }

    apiRequest('/auth/me', { token })
      .then(({ user: currentUser }) => {
        if (isMounted && localStorage.getItem(TOKEN_KEY) === token) {
          setUser(currentUser);
        }
      })
      .catch((error) => {
        // Only a confirmed unauthorized response invalidates this still-current token.
        if (!isMounted || localStorage.getItem(TOKEN_KEY) !== token) return;
        if (error.status !== 401) return;

        localStorage.removeItem(TOKEN_KEY);
        setToken(null);
        setUser(null);
      })
      .finally(() => {
        if (isMounted && localStorage.getItem(TOKEN_KEY) === token) setIsLoading(false);
      });

    return () => { isMounted = false; };
  }, [token]);

  // Persist the token only after the backend has accepted the credentials.
  async function authenticate(path, credentials) {
    const result = await apiRequest(path, {
      method: 'POST',
      body: JSON.stringify(credentials)
    });
    localStorage.setItem(TOKEN_KEY, result.token);
    setToken(result.token);
    setUser(result.user);
    return result.user;
  }

  async function login(credentials) {
    return authenticate('/auth/login', credentials);
  }

  async function register(details) {
    return authenticate('/auth/register', details);
  }

  function logout() {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
  }

  const value = useMemo(() => ({
    user,
    token,
    isLoading,
    login,
    register,
    logout
  }), [user, token, isLoading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// Fail clearly if a component is rendered outside the application's auth provider.
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider.');
  }
  return context;
}
