import { describe, expect, it } from "vitest";
import { fitPhoto, unreadPhotoMessage } from "@/lib/client/addChapter";

describe("photo shrinking and HEIC errors", () => {
  it("steps quality down at full size before shrinking dimensions", async () => {
    const tried: Array<[number, number]> = [];
    let currentScale = 0;

    const result = await fitPhoto(
      100,
      (scale) => {
        currentScale = scale;
        return true;
      },
      async (quality) => {
        tried.push([currentScale, quality]);
        const size = currentScale === 1 ? 200 : 80;
        return new Blob([new Uint8Array(size)], { type: "image/jpeg" });
      },
    );

    expect(result?.size).toBe(80);
    expect(tried).toEqual([
      [1, 0.82],
      [1, 0.7],
      [1, 0.58],
      [1, 0.45],
      [0.8, 0.82],
    ]);
  });

  it("returns null when no quality or scale fits under the limit", async () => {
    const result = await fitPhoto(
      10,
      () => true,
      async () => new Blob([new Uint8Array(50)], { type: "image/jpeg" }),
    );
    expect(result).toBeNull();
  });

  it("explains an undecodable HEIC photo in one plain sentence", () => {
    const message = unreadPhotoMessage([new File([], "IMG_1024.HEIC", { type: "image/heic" })]);
    expect(message).toContain("HEIC");
    expect(message).toContain("JPEG");
    expect(message.replace("IMG_1024.HEIC", "file").match(/[.!?]/g)).toHaveLength(1);
    expect(message).not.toContain("\u2014");
  });
});
