import { expect, it } from "vitest";
import { afterCheck, faceOf, newClosing, PIECES, sumOf } from "./cash";

it("adds up notes and coins, also when both have the same value", () => {
  const cash = { "note-20000": 6, "note-200": 2, "coin-200": 3, "coin-50": 1 };
  expect(sumOf(cash)).toBe(121050);
  expect(sumOf(cash, "note")).toBe(120400);
  expect(new Set(PIECES.map(({ key }) => key)).size).toBe(14);
  expect([20000, 100, 50].map(faceOf)).toEqual(["200", "1", "50p"]);
});

it("goes on from the answer to a count", () => {
  const draft = newClosing();
  const again = afterCheck({ again: true });
  expect(again.step).toBe("again");
  expect(again.countId).not.toBe(draft.countId);
  expect(afterCheck({ again: false, difference: 0, toReview: false }).step).toBe("away");
  expect(afterCheck({ again: false, difference: -500, toReview: true })).toMatchObject({
    step: "why",
    difference: -500,
    toReview: true,
  });
});
