import { readFile, writeFile } from "node:fs/promises";
import { isAbsolute, relative } from "node:path";

const summaryPath = "coverage/coverage-summary.json";
const summary = JSON.parse(await readFile(summaryPath, "utf8"));
const portable = {};

for (const [file, metrics] of Object.entries(summary)) {
  const key = isAbsolute(file)
    ? relative(process.cwd(), file).replaceAll("\\", "/")
    : file;
  portable[key] = metrics;
}

await writeFile(summaryPath, `${JSON.stringify(portable, null, 2)}\n`);
