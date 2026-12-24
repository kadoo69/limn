import { describe, expect, it } from "vitest";
import { askingOnly, wantsYesOrNo } from "@/lib/socratic/questions";
import { createSampleGraph } from "./fixture";

const node = { ...createSampleGraph().nodes[0], title: "साहित्य के रूप", keyMechanism: "साहित्य निबन्ध, कहानियों या काव्य के रूप में हो सकता है।" };

describe("askingOnly", () => {
  it("replaces a question that tells the fact and wants a nod, and keeps one that asks", () => {
    const asked = askingOnly(node, {
      open: "क्या साहित्य निबन्ध, कहानियों या काव्य के रूप में हो सकता है?", narrower: "लेखक साहित्य के किन रूपों की बात करता है?",
      devil: "क्या चिट्ठी भी साहित्य हो सकती है?", fresh: "साहित्य निबन्ध या काव्य के रूप में कैसे आता है?",
    }, "hi-IN");
    expect(asked.open).toBe("किताब इस बारे में क्या कहती है: साहित्य के रूप?");
    expect(asked.narrower).toBe("लेखक साहित्य के किन रूपों की बात करता है?");
    expect(asked.devil).toBe("क्या चिट्ठी भी साहित्य हो सकती है?");
    expect(asked.fresh).not.toContain("निबन्ध");
  });

  it("knows a yes or no question from one that asks what", () => {
    expect(wantsYesOrNo("You said it slows down. Does habit help?")).toBe(true);
    expect(wantsYesOrNo("यदि भाषा सुंदर हो तो क्या वह असर डाल पाएगा?")).toBe(true);
    expect(wantsYesOrNo("If vessels are dead, does water still move?")).toBe(true);
    expect(wantsYesOrNo("साहित्य का उद्देश्य क्या है?")).toBe(false);
    expect(wantsYesOrNo("What does habit change?")).toBe(false);
  });
});
