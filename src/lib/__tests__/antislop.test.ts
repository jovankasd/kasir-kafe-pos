import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function collectSourceFiles(dir: string): string[] {
  const entries = readdirSync(dir);
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry);
    if (entry === "__tests__") continue;
    const st = statSync(full);
    if (st.isDirectory()) {
      files.push(...collectSourceFiles(full));
    } else if (full.endsWith(".ts") || full.endsWith(".tsx")) {
      files.push(full);
    }
  }
  return files;
}

describe("Anti-Slop source invariants", () => {
  const srcRoot = path.resolve(__dirname, "../..");
  const files = collectSourceFiles(srcRoot);

  it("contains zero em-dash characters in UI/app source files", () => {
    const violations: string[] = [];
    for (const file of files) {
      const content = readFileSync(file, "utf8");
      if (content.includes("\u2014")) {
        violations.push(path.relative(srcRoot, file));
      }
    }
    expect(violations).toEqual([]);
  });

  it("contains zero decorative emoji pictographs in UI/app source files", () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}]/u;
    const violations: string[] = [];
    for (const file of files) {
      const content = readFileSync(file, "utf8");
      if (emojiRegex.test(content)) {
        violations.push(path.relative(srcRoot, file));
      }
    }
    expect(violations).toEqual([]);
  });
});
