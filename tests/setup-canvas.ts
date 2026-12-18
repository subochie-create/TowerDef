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

  // jsdom has no layout: every element reports a zero rect, and Phaser's
  // scale manager maps input coordinates through the canvas parent's rect
  // (transformX) — without a layout the pointer lands nowhere and synthesised
  // clicks never hit. Give every element an identity 1280x720 rect.
  if (typeof Element !== 'undefined') {
    Element.prototype.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        right: 1280,
        bottom: 720,
        width: 1280,
        height: 720,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;
  }
}