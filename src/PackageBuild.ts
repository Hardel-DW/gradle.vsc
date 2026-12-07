import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { basename, dirname, join, relative } from "node:path";
import { RelativePattern, ShellExecution, workspace } from "vscode";
import { Build, EXCLUDE_GLOB, type Launch, type Project } from "./Build.ts";

const MANIFEST = "package.json";
export const PACKAGE_GLOB = `**/${MANIFEST}`;
const DEFAULT_MANAGER = "npm";
const LOCKFILES = [
	["pnpm-lock.yaml", "pnpm"],
	["yarn.lock", "yarn"],
	["bun.lock", "bun"],
	["bun.lockb", "bun"]
] as const;

interface Manifest {
	readonly name?: string;
	readonly packageManager?: string;
	readonly scripts?: Readonly<Record<string, string>>;
}

export class PackageBuild extends Build {
	private manager = DEFAULT_MANAGER;

	launch(project: Project, task: string, args: readonly string[]): Launch {
		const execution = new ShellExecution(this.manager, ["run", task, ...args], { cwd: dirname(project.file) });
		return { label: task, source: this.manager, execution };
	}

	protected async fetch(): Promise<Project> {
		const root = join(this.dir, MANIFEST);
		const manifest = await read(root);
		const locked = LOCKFILES.find(([lockfile]) => existsSync(join(this.dir, lockfile)))?.[1];
		this.manager = manifest.packageManager?.split("@")[0] ?? locked ?? DEFAULT_MANAGER;
		const files = await workspace.findFiles(new RelativePattern(this.dir, PACKAGE_GLOB), EXCLUDE_GLOB);
		const nested = files.map((file) => file.fsPath).filter((file) => dirname(file) !== this.dir);
		const children = await Promise.all(nested.sort().map(async (file) => this.describe(file, await read(file), [])));
		return this.describe(root, manifest, children);
	}

	private describe(file: string, manifest: Manifest, children: readonly Project[]): Project {
		const dir = dirname(file);
		return {
			path: relative(this.dir, dir),
			name: manifest.name ?? basename(dir),
			file,
			tasks: Object.entries(manifest.scripts ?? {}).map(([name, command]) => ({
				name,
				group: null,
				description: command,
				debuggable: false
			})),
			children
		};
	}
}

async function read(file: string): Promise<Manifest> {
	return JSON.parse(await readFile(file, "utf8"));
}
