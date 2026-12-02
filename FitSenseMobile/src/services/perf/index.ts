import { getPerformance, trace } from '@react-native-firebase/perf';

/**
 * Wraps an asynchronous operation with a Firebase Performance custom trace.
 * Never throws if native performance monitoring is unavailable in tests/simulators.
 */
export async function traceAsync<T>(
  traceName: string,
  fn: () => Promise<T>,
  attributes?: Record<string, string>,
): Promise<T> {
  let perfTrace: ReturnType<typeof trace> | null = null;
  const startedAt = Date.now();
  try {
    const perf = getPerformance();
    perfTrace = trace(perf, traceName);
    if (attributes) {
      for (const [key, value] of Object.entries(attributes)) {
        perfTrace.putAttribute(key.slice(0, 40), String(value).slice(0, 100));
      }
    }
    perfTrace.start();
  } catch {
    perfTrace = null;
  }

  let ok = true;
  try {
    return await fn();
  } catch (err) {
    ok = false;
    throw err;
  } finally {
    if (perfTrace) {
      try {
        perfTrace.putAttribute('status', ok ? 'ok' : 'error');
        perfTrace.putMetric('duration_ms', Math.max(0, Date.now() - startedAt));
        perfTrace.stop();
      } catch {
        // Ignore stop error in mocked/offline runtimes
      }
    }
  }
}
