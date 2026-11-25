import { execFileSync } from "node:child_process";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const index = process.argv.indexOf("--plugin");
if (index < 0) throw new Error("--plugin requires a package directory");
const directory = resolve(root, process.argv[index + 1]);
execFileSync(process.execPath, [join(directory, "scripts/build-client.mjs"), ...process.argv.slice(index + 2)], {
	cwd: directory, stdio: "inherit"
});
