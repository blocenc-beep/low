/**
 * Creates a debounced function that delays invoking the provided function
 * until after `wait` milliseconds have elapsed since the last time it was called.
 */
export function debounce<T extends (...args: Parameters<T>) => ReturnType<T>>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  return function (...args: Parameters<T>) {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
    timeoutId = setTimeout(() => {
      func(...args);
      timeoutId = null;
    }, wait);
  };
}

/**
 * Creates a debounced function that also tracks if realtime is connected.
 * Returns a function with an additional `isRealtimeConnected` setter.
 */
export function createSmartDebounce<T extends (...args: Parameters<T>) => ReturnType<T>>(
  func: T,
  wait: number
) {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  let pendingCall = false;

  const debouncedFn = function (...args: Parameters<T>) {
    pendingCall = true;
    
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
    
    timeoutId = setTimeout(() => {
      if (pendingCall) {
        func(...args);
        pendingCall = false;
      }
      timeoutId = null;
    }, wait);
  };

  // Immediate execution (bypasses debounce)
  debouncedFn.immediate = function (...args: Parameters<T>) {
    if (timeoutId) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
    pendingCall = false;
    func(...args);
  };

  // Cancel any pending execution
  debouncedFn.cancel = function () {
    if (timeoutId) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
    pendingCall = false;
  };

  return debouncedFn;
}
