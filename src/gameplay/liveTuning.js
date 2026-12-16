// Recomputes derived values when a settings object changes, so settings can
// be tuned live from the browser console. If the new settings are invalid
// (derive throws), the error is reported and the last valid result is kept.
//
// Pure JS (no Phaser) so it can be unit tested in Node.

/**
 * @template S, R
 * @param {S} settings a flat object of numbers, e.g. MOVEMENT
 * @param {(settings: S) => R} derive
 * @param {(error: Error) => void} [onError]
 * @returns {() => R} returns the derived value for the current settings
 */
export function liveDerived(settings, derive, onError = (e) => console.warn(e.message)) {
  let key;
  let value;
  return () => {
    const next = Object.values(settings).join(',');
    if (next !== key) {
      key = next;
      try {
        value = derive(settings);
      } catch (error) {
        onError(error);
      }
    }
    return value;
  };
}
