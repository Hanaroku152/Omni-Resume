import type { Page } from "@playwright/test";
import sample from "./fixtures/extended.json" with { type: "json" };

// Preserve coverage of the former public example's extended sheet and artwork.
export async function seedExtended(page: Page) {
  await page.addInitScript((doc) => {
    const key = "diyjobresume.docs.v1";
    if (localStorage.getItem(key)) return;
    // Exercise the old document after the one-time demo upgrade.
    localStorage.setItem("omni.resume.backendSample.v11", "done");
    const item = { id: "extended", updatedAt: Date.now(), name: doc.name, doc };
    localStorage.setItem(key, JSON.stringify({ activeId: item.id, items: [item] }));
  }, sample);
}
