// يتحقق من أن رسالة الالتزام تتبع Conventional Commits، مثل: feat: ... أو fix(auth): ...
import { readFileSync } from "node:fs";

const subject = readFileSync(process.argv[2], "utf8").split("\n")[0];
const ok =
  /^(feat|fix|perf|refactor|style|docs|test|chore|build|ci|revert)(\([\w\-./]+\))?!?: .+/.test(subject) ||
  /^(Merge|Revert) /.test(subject) ||
  /^(fixup|squash)! /.test(subject);

if (!ok) {
  console.error(
    `\n✖ Commit message must follow Conventional Commits: "type(scope): summary"\n` +
      `  types: feat fix perf refactor style docs test chore build ci revert\n` +
      `  got:   "${subject}"\n`,
  );
  process.exit(1);
}
