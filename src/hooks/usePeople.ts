import { useCallback, useEffect, useRef, useState } from 'react';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import {
  fetchAllPublishedPeople,
  fetchPublishedPeoplePage,
  incrementProfileView,
  parseFriendlyError,
} from '../firebase/firestore';
import type { PersonProfile } from '../types/profile';

const PAGE_SIZE = 8;

export function usePeople() {
  const [people, setPeople] = useState<PersonProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadingSearchIndex, setLoadingSearchIndex] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const loadedOnceRef = useRef(false);
  const fullIndexLoadedRef = useRef(false);
  const fullIndexPromiseRef = useRef<Promise<void> | null>(null);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError(null);
    fullIndexLoadedRef.current = false;
    fullIndexPromiseRef.current = null;
    try {
      const page = await fetchPublishedPeoplePage(PAGE_SIZE, null);
      setPeople(page.people);
      cursorRef.current = page.lastDoc;
      setHasMore(page.hasMore);
      if (!page.hasMore) {
        fullIndexLoadedRef.current = true;
      }
    } catch (err) {
      setError(parseFriendlyError(err, 'Unable to load published profiles right now.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (loadedOnceRef.current) return;
    loadedOnceRef.current = true;
    void loadInitial();
  }, [loadInitial]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore || !cursorRef.current) return;
    setLoadingMore(true);
    setError(null);
    try {
      const page = await fetchPublishedPeoplePage(PAGE_SIZE, cursorRef.current);
      setPeople((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        const uniqueNext = page.people.filter((p) => !seen.has(p.id));
        return [...prev, ...uniqueNext];
      });
      cursorRef.current = page.lastDoc;
      setHasMore(page.hasMore);
      if (!page.hasMore) {
        fullIndexLoadedRef.current = true;
      }
    } catch (err) {
      setError(parseFriendlyError(err, 'Unable to load additional profiles.'));
    } finally {
      setLoadingMore(false);
    }
  }, [hasMore, loadingMore]);

  const ensureAllLoaded = useCallback(async () => {
    if (fullIndexLoadedRef.current || !hasMore) return;
    if (fullIndexPromiseRef.current) {
      await fullIndexPromiseRef.current;
      return;
    }

    const promise = (async () => {
      setLoadingSearchIndex(true);
      try {
        const all = await fetchAllPublishedPeople(150);
        setPeople((prev) => {
          const byId = new Map<string, PersonProfile>();
          all.forEach((p) => byId.set(p.id, p));
          prev.forEach((p) => {
            if (!byId.has(p.id)) byId.set(p.id, p);
          });
          return Array.from(byId.values());
        });
        cursorRef.current = null;
        setHasMore(false);
        fullIndexLoadedRef.current = true;
      } catch (err) {
        console.warn('Search index fetch failed; filtering loaded profiles only:', err);
      } finally {
        setLoadingSearchIndex(false);
        fullIndexPromiseRef.current = null;
      }
    })();

    fullIndexPromiseRef.current = promise;
    await promise;
  }, [hasMore]);

  const registerView = useCallback(async (personId: string) => {
    const incremented = await incrementProfileView(personId);
    if (incremented) {
      setPeople((prev) =>
        prev.map((p) => (p.id === personId ? { ...p, views: (p.views || 0) + 1 } : p))
      );
    }
  }, []);

  return {
    people,
    loading,
    loadingMore,
    loadingSearchIndex,
    hasMore,
    error,
    reload: loadInitial,
    loadMore,
    ensureAllLoaded,
    registerView,
  };
}
