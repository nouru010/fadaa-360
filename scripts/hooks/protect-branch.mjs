// يمنع الالتزام أو الدفع المباشر إلى الفروع المحمية. التغييرات تمر عبر Pull Request.
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

const PROTECTED = ["main"];
const mode = process.argv[2];

function fail(msg) {
  console.error(`\n✖ ${msg}\n  Create a branch from dev (git switch -c feat/x dev) and open a pull request.\n`);
  process.exit(1);
}

if (mode === "commit") {
  const branch = execSync("git branch --show-current", { encoding: "utf8" }).trim();
  if (PROTECTED.includes(branch)) fail(`Direct commits to "${branch}" are not allowed.`);
} else if (mode === "push") {
  // git passes "<local ref> <local sha> <remote ref> <remote sha>" lines on stdin.
  const input = readFileSync(0, "utf8");
  for (const line of input.split("\n")) {
    const remoteRef = line.trim().split(/\s+/)[2];
    if (!remoteRef) continue;
    const name = remoteRef.replace(/^refs\/heads\//, "");
    if (PROTECTED.includes(name)) fail(`Direct pushes to "${name}" are not allowed.`);
  }
}
