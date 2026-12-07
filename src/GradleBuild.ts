import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { type Memento, ShellExecution, type WorkspaceFolder } from "vscode";
import { Build, type Launch, type Project } from "./Build.ts";

export const GRADLE_GLOB = "**/{settings.gradle,settings.gradle.kts}";
const MARKER = "GRADLE_TASKS_JSON ";
const WRAPPER = process.platform === "win32" ? "gradlew.bat" : "gradlew";
const MAX_OUTPUT = 64 * 1024 * 1024;
const execFileAsync = promisify(execFile);

export class GradleBuild extends Build {
	constructor(
		dir: string,
		folder: WorkspaceFolder,
		private readonly cache: Memento,
		private readonly initScript: string
	) {
		super(dir, folder);
		this.loaded = cache.get(this.cacheKey);
	}

	launch(project: Project, task: string, args: readonly string[]): Launch {
		const line = [project.path === ":" ? `:${task}` : `${project.path}:${task}`, ...args];
		return { label: line.join(" "), source: "gradle", execution: new ShellExecution(this.command, line, { cwd: this.dir }) };
	}

	protected async fetch(): Promise<Project> {
		await this.cache.update(this.cacheKey, undefined);
		const args = ["--quiet", "--dry-run", "--no-configuration-cache", "--init-script", this.initScript, "help"];
		const { stdout } = await execFileAsync(quote(this.command), args.map(quote), {
			cwd: this.dir,
			shell: true,
			maxBuffer: MAX_OUTPUT
		});
		const line = stdout.split(/\r?\n/).find((output) => output.startsWith(MARKER));
		if (!line) throw new Error(`Gradle did not print the task list.\n${stdout}`);
		const project: Project = JSON.parse(line.slice(MARKER.length));
		await this.cache.update(this.cacheKey, project);
		return project;
	}

	private get command(): string {
		const wrapper = join(this.dir, WRAPPER);
		return existsSync(wrapper) ? wrapper : "gradle";
	}

	private get cacheKey(): string {
		return `tasks:${this.dir}`;
	}
}

function quote(arg: string): string {
	return `"${arg}"`;
}
