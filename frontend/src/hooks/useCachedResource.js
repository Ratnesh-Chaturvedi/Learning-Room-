import { useState, useEffect, useCallback, useRef } from 'react';

/**
 * Shared SWR cached-resource hook:
 * 1. Hydrates synchronously from cache via `peek()`
 * 2. Subscribes to background cache updates via `subscribe()`
 * 3. Fetches fresh data via `fetcher()` cleanly with unmount protection
 */
export function useCachedResource({
  peek,
  subscribe,
  fetcher,
  extract,
  initialValue = [],
  deps = [],
}) {
  const extractRef = useRef(extract);
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    extractRef.current = extract;
    fetcherRef.current = fetcher;
  }, [extract, fetcher]);

  const [data, setData] = useState(() => {
    const cached = peek?.();
    return cached ? extract(cached) : initialValue;
  });
  const [isLoading, setIsLoading] = useState(() => !peek?.());
  const [errorMessage, setErrorMessage] = useState('');

  const reload = useCallback(async (forceRefresh = true) => {
    try {
      const res = await fetcherRef.current(forceRefresh ? { force: true } : undefined);
      setData(extractRef.current(res));
      setErrorMessage('');
    } catch (err) {
      setErrorMessage(err?.message || 'Failed to load data.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    const cached = peek?.();
    if (cached) {
      setData(extractRef.current(cached));
      setIsLoading(false);
    }

    const unsubscribe = subscribe?.((res) => {
      if (isMounted && res) {
        setData(extractRef.current(res));
        setErrorMessage('');
      }
    });

    (async () => {
      try {
        const res = await fetcherRef.current();
        if (isMounted) {
          setData(extractRef.current(res));
          setErrorMessage('');
        }
      } catch (err) {
        if (isMounted && !peek?.()) {
          setErrorMessage(err?.message || 'Failed to load data.');
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    })();

    return () => {
      isMounted = false;
      unsubscribe?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, setData, isLoading, errorMessage, reload };
}
