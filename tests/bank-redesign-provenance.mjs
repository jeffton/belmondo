import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

async function hashFile(filename, algorithm, git = false) {
  const sha = createHash(algorithm);
  if (git) sha.update(`blob ${(await stat(filename)).size}\0`);
  for await (const chunk of createReadStream(filename)) sha.update(chunk);
  return sha.digest("hex");
}

export async function sourceReceipt(root, revision) {
  if (revision === "diagnostics-only") return { revision, verified: false };
  const repo =
    process.env.BELMONDO_REPO || fileURLToPath(new URL("..", import.meta.url));
  function git(...args) {
    return execFileSync("git", ["-C", repo, ...args], { encoding: "utf8" });
  }
  const commit = git("rev-parse", revision + "^{commit}").trim();
  const tree = git("rev-parse", commit + "^{tree}").trim();
  const entries = git("ls-tree", "-rz", tree)
    .split("\0")
    .filter(Boolean)
    .map((record) => {
      const [entry, file] = record.split("\t");
      const [, type, oid] = entry.split(" ");
      assert.equal(type, "blob");
      return [oid, file];
    });
  for (const [expected, file] of entries) {
    assert.equal(
      await hashFile(resolve(root, file), "sha1", true),
      expected,
      file,
    );
  }
  return { revision: commit, tree, verified: true, files: entries.length };
}

export async function buildReceipt(root) {
  const files = (
    await readdir(root, {
      encoding: "utf8",
      recursive: true,
      withFileTypes: true,
    })
  )
    .filter((entry) => entry.isFile())
    .map((entry) => resolve(entry.parentPath, entry.name))
    .sort();
  const sha = createHash("sha256");
  for (const file of files) {
    sha.update(file.slice(root.length));
    sha.update(await hashFile(file, "sha256"));
  }
  return { sha256: sha.digest("hex"), files: files.length };
}
