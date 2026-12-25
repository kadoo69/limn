import { expect, it } from "vitest";
import { waitingWords } from "@/components/home/waiting";

it("says who left notes ahead, and how many", () => {
  expect(waitingWords({ count: 1, names: ["Asha"] })).toBe("Asha left you a note ahead.");
  expect(waitingWords({ count: 3, names: ["Asha", "Ravi"] })).toBe("Asha and Ravi left you three notes ahead.");
  expect(waitingWords({ count: 12, names: ["Asha", "Ravi", "Meera"] })).toBe("Asha and 2 friends left you 12 notes ahead.");
  expect(waitingWords({ count: 0, names: ["Asha"] })).toBe("");
  expect(waitingWords({ count: 2, names: [] })).toBe("");
});
