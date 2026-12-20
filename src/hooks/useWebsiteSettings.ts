import { useCallback, useEffect, useState } from 'react';
import { fetchWebsiteSettings } from '../firebase/firestore';
import { DEFAULT_WEBSITE_SETTINGS, type WebsiteSettings } from '../types/profile';

export function useWebsiteSettings() {
  const [settings, setSettings] = useState<WebsiteSettings>(DEFAULT_WEBSITE_SETTINGS);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const next = await fetchWebsiteSettings();
      setSettings(next);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { settings, loading, reload, setSettings };
}
