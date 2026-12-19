/**
 * Minimal typed event bus. Systems emit; UI/progression listen.
 * Keeps gameplay code free of scene/UI references.
 */
export class EventBus<M extends object> {
  private handlers = new Map<keyof M, Set<(payload: never) => void>>();
  /** event types whose handler error was already logged (spam guard) */
  private loggedErrors = new Set<keyof M>();

  /** Subscribe. Returns an unsubscribe function. */
  on<K extends keyof M>(type: K, fn: (payload: M[K]) => void): () => void {
    let set = this.handlers.get(type);
    if (!set) {
      set = new Set();
      this.handlers.set(type, set);
    }
    set.add(fn as (payload: never) => void);
    return () => this.off(type, fn);
  }

  off<K extends keyof M>(type: K, fn: (payload: M[K]) => void): void {
    this.handlers.get(type)?.delete(fn as (payload: never) => void);
  }

  emit<K extends keyof M>(type: K, payload: M[K]): void {
    const set = this.handlers.get(type);
    if (!set) return;
    // Snapshot copy: handlers subscribed during dispatch do NOT receive the
    // in-flight event (safer against mutate-during-iteration surprises), and
    // unsubscribing mid-emit cannot disturb the loop.
    for (const fn of [...set]) {
      try {
        (fn as (payload: M[K]) => void)(payload);
      } catch (err) {
        // Isolation: one throwing handler must not abort the remaining ones
        // or propagate into the emitter — emit() runs from inside the game
        // loop, where an exception surfaces as the fatal overlay. Logged at
        // most once per event type (a per-frame handler would spam).
        if (!this.loggedErrors.has(type)) {
          this.loggedErrors.add(type);
          console.error(
            `[EventBus] a handler for '${String(type)}' threw — continuing with the remaining handlers:`,
            err,
          );
        }
      }
    }
  }
}
