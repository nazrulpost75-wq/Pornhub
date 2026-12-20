import { useCallback, useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { OfflineIndicator } from './components/OfflineIndicator';
import { Home } from './pages/Home';
import { About } from './pages/About';
import { Admin } from './pages/Admin';
import { useWebsiteSettings } from './hooks/useWebsiteSettings';

function normalizePath(rawPath: string): string {
  const cleaned = rawPath.replace(/\/+$/, '');
  return cleaned || '/';
}

export default function App() {
  const [currentPath, setCurrentPath] = useState<string>(() =>
    normalizePath(window.location.pathname)
  );
  const { settings, setSettings } = useWebsiteSettings();

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(normalizePath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (settings.websiteName) {
      document.title =
        currentPath === '/about'
          ? `About — ${settings.websiteName}`
          : currentPath === '/adminriad'
          ? `Admin — ${settings.websiteName}`
          : `${settings.websiteName} — Global Famous-Person Directory`;
    }
  }, [settings.websiteName, currentPath]);

  const navigate = useCallback((targetPath: string) => {
    const normalized = normalizePath(targetPath);
    if (window.location.pathname !== normalized) {
      window.history.pushState({}, '', normalized);
    }
    setCurrentPath(normalized);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (currentPath === '/adminriad') {
    return (
      <ErrorBoundary>
        <Admin
          settings={settings}
          onSettingsUpdated={setSettings}
          onNavigate={navigate}
        />
        <OfflineIndicator />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen fv-canvas flex flex-col">
        <Navbar
          logoText={settings.logoText}
          currentPath={currentPath}
          onNavigate={navigate}
        />

        <div className="flex-1">
          {currentPath === '/about' ? (
            <About settings={settings} onNavigate={navigate} />
          ) : (
            <Home settings={settings} />
          )}
        </div>

        <Footer
          logoText={settings.logoText}
          footerText={settings.footerText}
          onNavigate={navigate}
        />
        <OfflineIndicator />
      </div>
    </ErrorBoundary>
  );
}
