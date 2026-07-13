'use client';

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  ReactNode,
} from 'react';

export type Theme = 'light' | 'dark';

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

const STORAGE_KEY = 'gaopulse-theme';

/**
 * Read the CURRENT data-theme attribute that the anti-flicker inline script
 * has already set on <html>. Falls back to 'light' on the server or if the
 * attribute is missing for any reason.
 */
function getInitialTheme(): Theme {
  if (typeof document === 'undefined') {
    return 'light';
  }
  const attr = document.documentElement.getAttribute('data-theme');
  if (attr === 'light' || attr === 'dark') {
    return attr;
  }
  return 'light';
}

interface ThemeProviderProps {
  children: ReactNode;
}

export function ThemeProvider({ children }: ThemeProviderProps) {
  // useState initializer runs on the client during hydration. Because the
  // anti-flicker script has already set data-theme before React hydrates,
  // this will read the correct value. On the server it returns 'light'.
  const [theme, setThemeState] = useState<Theme>(getInitialTheme);

  // After mount, ensure React state matches the attribute (in case the
  // initializer ran before the script somehow — defensive).
  useEffect(() => {
    const current = getInitialTheme();
    if (current !== theme) {
      setThemeState(current);
    }
  }, [theme]);

  const applyTheme = useCallback((next: Theme) => {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // localStorage may be unavailable (private mode, etc.) — ignore.
    }
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    applyTheme(theme === 'light' ? 'dark' : 'light');
  }, [theme, applyTheme]);

  const setTheme = useCallback((next: Theme) => {
    applyTheme(next);
  }, [applyTheme]);

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
