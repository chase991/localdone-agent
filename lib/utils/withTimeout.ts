export type TimeoutResult<T> = {
  value: T;
  timedOut: boolean;
};

export function withTimeoutResult<T>(
  promise: Promise<T>,
  ms: number,
  fallbackValue: T
): Promise<TimeoutResult<T>> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<TimeoutResult<T>>((resolve) => {
    timeoutId = setTimeout(() => {
      resolve({ value: fallbackValue, timedOut: true });
    }, ms);
  });

  return Promise.race([
    promise.then((value) => ({ value, timedOut: false })),
    timeoutPromise
  ]).finally(() => {
    if (timeoutId) clearTimeout(timeoutId);
  });
}
