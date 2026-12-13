import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { drawDonut, getCanvasSurface } from "../charts.js";

function createRecordingContext() {
  const calls = [];
  return {
    calls,
    fillStyle: "",
    font: "",
    setTransform: (...args) => calls.push(["setTransform", ...args]),
    clearRect: (...args) => calls.push(["clearRect", ...args]),
    fillText: (...args) => calls.push(["fillText", ...args]),
  };
}

function createCanvas({ clientWidth = 300, clientHeight = 150 } = {}) {
  const ctx = createRecordingContext();
  const canvas = {
    clientWidth,
    clientHeight,
    width: 0,
    height: 0,
    getContext: vi.fn(() => ctx),
  };
  return { canvas, ctx };
}

beforeEach(() => {
  globalThis.window = { devicePixelRatio: 2 };
});

afterEach(() => {
  delete globalThis.window;
});

describe("getCanvasSurface", () => {
  it("sizes the backing store by the device pixel ratio and scales the context", () => {
    const { canvas, ctx } = createCanvas({
      clientWidth: 300,
      clientHeight: 150,
    });

    const surface = getCanvasSurface(canvas);

    expect(canvas.getContext).toHaveBeenCalledWith("2d");
    expect(canvas.width).toBe(600);
    expect(canvas.height).toBe(300);
    expect(ctx.calls[0]).toEqual(["setTransform", 2, 0, 0, 2, 0, 0]);
    expect(ctx.calls[1]).toEqual(["clearRect", 0, 0, 300, 150]);
    expect(surface).toEqual({ ctx, width: 300, height: 150 });
  });

  it("falls back to a ratio of 1 when the device reports none", () => {
    globalThis.window = {};
    const { canvas } = createCanvas({
      clientWidth: 300,
      clientHeight: 150,
    });

    getCanvasSurface(canvas);

    expect(canvas.width).toBe(300);
    expect(canvas.height).toBe(150);
  });

  it("clamps an unlaid-out canvas to one CSS pixel", () => {
    const { canvas } = createCanvas({ clientWidth: 0, clientHeight: 0 });

    const surface = getCanvasSurface(canvas);

    expect(canvas.width).toBe(2);
    expect(canvas.height).toBe(2);
    expect(surface.width).toBe(1);
    expect(surface.height).toBe(1);
  });
});

describe("drawDonut", () => {
  it("draws the empty state and clears the legend when there is no spend", () => {
    const { canvas, ctx } = createCanvas({
      clientWidth: 360,
      clientHeight: 260,
    });
    const legend = { innerHTML: "stale legend", appendChild: vi.fn() };

    drawDonut(canvas, legend, new Map(), "USD");

    expect(legend.innerHTML).toBe("");
    expect(legend.appendChild).not.toHaveBeenCalled();
    expect(ctx.fillStyle).toBe("#55656c");
    expect(ctx.font).toBe("16px IBM Plex Sans");
    expect(ctx.calls.filter(([name]) => name === "fillText")).toEqual([
      ["fillText", "No commitment mix yet", 20, 34],
    ]);
  });
});
