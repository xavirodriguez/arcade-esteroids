/**
 * Canvas 2D rendering adapter for shared renderer utilities.
 * Implements the platform-specific drawing operations for HTML5 Canvas.
 */

/**
 * Minimal camera context required by the shared transform utility.
 */
type CanvasCameraContext = Pick<CanvasRenderingContext2D, "translate" | "scale">;

/**
 * Camera transform adapter for CanvasRenderingContext2D
 */
export const canvasCameraAdapter = {
  translate: (ctx: CanvasCameraContext, x: number, y: number): void => {
    ctx.translate(x, y);
  },
  scale: (ctx: CanvasCameraContext, x: number, y: number): void => {
    ctx.scale(x, y);
  },
};

/**
 * Entity transform adapter for CanvasRenderingContext2D
 */
export const canvasEntityAdapter = {
  translate: (ctx: CanvasRenderingContext2D, x: number, y: number): void => {
    ctx.translate(x, y);
  },
  rotate: (ctx: CanvasRenderingContext2D, rad: number): void => {
    ctx.rotate(rad);
  },
  scale: (ctx: CanvasRenderingContext2D, x: number, y: number): void => {
    ctx.scale(x, y);
  },
  save: (ctx: CanvasRenderingContext2D): void => {
    ctx.save();
  },
  restore: (ctx: CanvasRenderingContext2D): void => {
    ctx.restore();
  },
  setGlobalAlpha: (ctx: CanvasRenderingContext2D, alpha: number): void => {
    ctx.globalAlpha = alpha;
  },
};

/**
 * Sprite transform adapter for CanvasRenderingContext2D
 */
export const canvasSpriteAdapter = {
  scale: (ctx: CanvasRenderingContext2D, x: number, y: number): void => {
    ctx.scale(x, y);
  },
};

/**
 * Viewport/letterbox adapter for CanvasRenderingContext2D
 */
export const canvasViewportAdapter = {
  save: (ctx: CanvasRenderingContext2D): void => {
    ctx.save();
  },
  restore: (ctx: CanvasRenderingContext2D): void => {
    ctx.restore();
  },
  translate: (ctx: CanvasRenderingContext2D, x: number, y: number): void => {
    ctx.translate(x, y);
  },
  scale: (ctx: CanvasRenderingContext2D, x: number, y: number): void => {
    ctx.scale(x, y);
  },
  setTransform: (
    ctx: CanvasRenderingContext2D,
    a: number,
    b: number,
    c: number,
    d: number,
    e: number,
    f: number
  ): void => {
    ctx.setTransform?.(a, b, c, d, e, f);
  },
  clipRect: (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number
  ): void => {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
  },
  fillRect: (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    color: string
  ): void => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  },
};