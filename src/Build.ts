import { basename } from "node:path";
import type { ShellExecution, WorkspaceFolder } from "vscode";

export const EXCLUDE_GLOB = "**/{node_modules,build,dist,.gradle}/**";

export interface ProjectTask {
	readonly name: string;
	readonly group: string | null;
	readonly description: string | null;
	readonly debuggable: boolean;
}

export interface Project {
	readonly path: string;
	readonly name: string;
	readonly file: string;
	readonly tasks: readonly ProjectTask[];
	readonly children: readonly Project[];
}

export interface Launch {
	readonly label: string;
	readonly source: string;
	readonly execution: ShellExecution;
}

export interface BuildSource {
	readonly glob: string;
	create(dir: string, folder: WorkspaceFolder): Build;
}

export abstract class Build {
	readonly name: string;
	protected loaded: Project | undefined;
	private failure: string | undefined;
	private loading: Promise<void> | undefined;

	constructor(
		readonly dir: string,
		readonly folder: WorkspaceFolder
	) {
		this.name = basename(dir);
	}

	get project(): Project | undefined {
		return this.loaded;
	}

	get error(): string | undefined {
		return this.failure;
	}

	load(): Promise<void> {
		this.loading ??= this.refresh().finally(() => {
			this.loading = undefined;
		});
		return this.loading;
	}

	abstract launch(project: Project, task: string, args: readonly string[]): Launch;

	protected abstract fetch(): Promise<Project>;

	private async refresh(): Promise<void> {
		try {
			this.loaded = await this.fetch();
			this.failure = undefined;
		} catch (error) {
			this.loaded = undefined;
			this.failure = error instanceof Error ? error.message : String(error);
		}
	}
}
