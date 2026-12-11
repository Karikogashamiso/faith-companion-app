import { describe, expect, it } from "bun:test";
import { PLAY_LOAD_LIMIT_MS, PLAY_START_LIMIT_MS, stallStep } from "../src/lib/playback-stall";

const LOADED = 4;
const LOADING = 1;

describe("stallStep", () => {
  it("waits while a play request is fresh", () => {
    expect(stallStep(0, LOADED, false)).toBe("wait");
    expect(stallStep(PLAY_START_LIMIT_MS - 1, LOADED, true)).toBe("wait");
  });
  it("reloads once when the data is there but the position does not move", () => {
    expect(stallStep(PLAY_START_LIMIT_MS, LOADED, false)).toBe("reload");
  });
  it("stops after the reload did not help", () => {
    expect(stallStep(PLAY_START_LIMIT_MS, LOADED, true)).toBe("stop");
  });
  it("gives a track that is still loading more time", () => {
    expect(stallStep(PLAY_START_LIMIT_MS, LOADING, false)).toBe("wait");
    expect(stallStep(PLAY_LOAD_LIMIT_MS - 1, LOADING, false)).toBe("wait");
    expect(stallStep(PLAY_LOAD_LIMIT_MS, LOADING, false)).toBe("reload");
    expect(stallStep(PLAY_LOAD_LIMIT_MS, LOADING, true)).toBe("stop");
  });
});
