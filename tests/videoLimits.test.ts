import { describe, expect, it } from "bun:test";
import { exceedsDriveVideoLimit, MAX_DRIVE_VIDEO_BYTES, MAX_LOCAL_VIDEO_BYTES } from "../src/components/admin/promo/videoLimits";
describe("Video import size guard", () => {
  it("allows the exact Drive limit but preflights larger originals", () => {
    expect(exceedsDriveVideoLimit(MAX_DRIVE_VIDEO_BYTES)).toBe(false);
    expect(exceedsDriveVideoLimit(MAX_DRIVE_VIDEO_BYTES + 1)).toBe(true);
  });
  it("does not block unknown size metadata before server verification", () => {
    expect(exceedsDriveVideoLimit(0)).toBe(false);
    expect(exceedsDriveVideoLimit(NaN)).toBe(false);
  });
  it("keeps local device uploads separately bounded", () => {
    expect(MAX_LOCAL_VIDEO_BYTES).toBe(250 * 1024 * 1024);
    expect(exceedsDriveVideoLimit(MAX_LOCAL_VIDEO_BYTES)).toBe(true);
  });
});
