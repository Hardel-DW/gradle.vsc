import { dirname, sep } from "node:path";
import {
	type Disposable,
	EventEmitter,
	type LogOutputChannel,
	RelativePattern,
	type Uri,
	type WorkspaceFolder,
	window,
	workspace
} from "vscode";
import { type Build, type BuildSource, EXCLUDE_GLOB } from "./Build.ts";
import { VIEW_ID } from "./TaskTree.ts";

interface Entry {
	readonly source: BuildSource;
	readonly build: Build;
}

export class Builds implements Disposable {
	private entries: readonly Entry[] = [];
	private discovery: Promise<void>;
	private readonly changed = new EventEmitter<void>();
	private readonly disposables: Disposable[];
	readonly onDidChange = this.changed.event;

	constructor(
		private readonly sources: readonly BuildSource[],
		private readonly log: LogOutputChannel
	) {
		const watchers = sources.flatMap((source) => {
			const watcher = workspace.createFileSystemWatcher(source.glob);
			const moved = (uri: Uri) => this.discover().then(() => this.reload(source, uri));
			return [
				watcher,
				watcher.onDidCreate(moved),
				watcher.onDidDelete(moved),
				watcher.onDidChange((uri) => this.reload(source, uri))
			];
		});
		this.disposables = [...watchers, this.changed, workspace.onDidChangeWorkspaceFolders(() => this.discover())];
		this.discovery = this.scan();
	}

	async all(): Promise<readonly Build[]> {
		await this.discovery;
		return this.entries.map((entry) => entry.build);
	}

	async reloadAll(): Promise<void> {
		await Promise.all(this.entries.map((entry) => this.load(entry.build)));
	}

	dispose(): void {
		for (const disposable of this.disposables) disposable.dispose();
	}

	private discover(): Promise<void> {
		this.discovery = this.discovery.then(() => this.scan());
		return this.discovery;
	}

	private async scan(): Promise<void> {
		const located = await Promise.all((workspace.workspaceFolders ?? []).map((folder) => this.locate(folder)));
		this.entries = located.flat();
		this.changed.fire();
	}

	private async locate(folder: WorkspaceFolder): Promise<Entry[]> {
		const candidates = await Promise.all(this.sources.map(async (source) => ({ source, dirs: await roots(folder, source.glob) })));
		const [{ source, dirs }] = candidates.toSorted((a, b) => depth(a.dirs) - depth(b.dirs));
		return dirs.map(
			(dir) => this.entries.find((entry) => entry.source === source && entry.build.dir === dir) ?? this.create(source, dir, folder)
		);
	}

	private create(source: BuildSource, dir: string, folder: WorkspaceFolder): Entry {
		const build = source.create(dir, folder);
		if (!build.project) void this.load(build);
		return { source, build };
	}

	private reload(source: BuildSource, uri: Uri): void {
		const owner = this.entries.find((entry) => entry.source === source && uri.fsPath.startsWith(entry.build.dir + sep));
		if (owner) void this.load(owner.build);
	}

	private async load(build: Build): Promise<void> {
		await window.withProgress({ location: { viewId: VIEW_ID } }, () => build.load());
		if (build.error) this.log.error(`${build.dir}\n${build.error}`);
		this.changed.fire();
	}
}

async function roots(folder: WorkspaceFolder, glob: string): Promise<string[]> {
	const files = await workspace.findFiles(new RelativePattern(folder, glob), EXCLUDE_GLOB);
	const dirs = [...new Set(files.map((file) => dirname(file.fsPath)))].sort();
	return dirs.filter((dir, index) => !dirs.slice(0, index).some((parent) => dir.startsWith(parent + sep)));
}

function depth(dirs: readonly string[]): number {
	return Math.min(...dirs.map((dir) => dir.split(sep).length));
}
