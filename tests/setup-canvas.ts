/**
 * jsdom lacks the `CanvasRenderingContext2D` global that Phaser's device
 * probe checks at module scope (jsdom only exposes it with node-canvas).
 * Borrow the constructor off jsdom's (@napi-rs/canvas) 2d context so the
 * CANVAS renderer's feature gate passes in scene-flow tests.
 */
if (typeof document !== 'undefined') {
  const w = window as unknown as Record<string, unknown>;
  if (!w.CanvasRenderingContext2D) {
    const ctx = document.createElement('canvas').getContext('2d');
    w.CanvasRenderingContext2D = ctx ? Object.getPrototypeOf(ctx).constructor : class {};
  }
}