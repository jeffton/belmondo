import { expect } from "@playwright/test";

export async function verifyResultSheet(page, classSpec, laps) {
  const sheet = page.locator("#result-data");
  const rows = sheet.locator(".result-line");
  for (let lap = 1; lap <= laps; lap++)
    await expect(sheet).toContainText(`LAP / ${lap}`);
  await expect(rows.filter({ hasText: "CLASS" })).toContainText(classSpec.name);
  await expect(rows.filter({ hasText: "LAP /" })).toHaveCount(laps);
  await expect(
    rows.filter({ hasText: "TOTAL TIME" }).locator(".new-record-mark"),
  ).toHaveText("NEW RECORD");
  return sheet.innerText();
}
