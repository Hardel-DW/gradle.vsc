import { commands, type Disposable, EventEmitter, type TreeDataProvider, type TreeItem, TreeItemCollapsibleState, Uri } from "vscode";
import type { Build, Project, ProjectTask } from "./Build.ts";
import type { Builds } from "./Builds.ts";
import type { HiddenProjects } from "./HiddenProjects.ts";
import type { TaskRunner } from "./TaskRunner.ts";
import { BuildNode, GroupNode, MessageNode, ProjectNode, type TaskIcons, TaskNode } from "./TreeNodes.ts";

export const VIEW_ID = "taskRunner.tasks";

export class TaskTree implements TreeDataProvider<TreeItem>, Disposable {
	private showingHidden = false;
	private readonly icons: TaskIcons;
	private readonly changed = new EventEmitter<void>();
	private readonly disposables: Disposable[];
	readonly onDidChangeTreeData = this.changed.event;

	constructor(
		extensionUri: Uri,
		private readonly builds: Builds,
		private readonly runner: TaskRunner,
		private readonly hidden: HiddenProjects
	) {
		const icon = (name: string) => ({
			light: Uri.joinPath(extensionUri, "resources", "light", name),
			dark: Uri.joinPath(extensionUri, "resources", "dark", name)
		});
		this.icons = { idle: icon("script.svg"), running: icon("loading.svg") };
		this.disposables = [this.changed, builds.onDidChange(() => this.changed.fire()), runner.onDidChange(() => this.changed.fire())];
	}

	async setShowingHidden(showing: boolean): Promise<void> {
		this.showingHidden = showing;
		await commands.executeCommand("setContext", "taskRunner.showingHidden", showing);
		this.changed.fire();
	}

	async setHidden(node: ProjectNode, hidden: boolean): Promise<void> {
		await this.hidden.set(node.build, node.project, hidden);
		this.changed.fire();
	}

	getTreeItem(node: TreeItem): TreeItem {
		return node;
	}

	async getChildren(node?: TreeItem): Promise<TreeItem[]> {
		if (node instanceof BuildNode) return this.content(node.build);
		if (node instanceof ProjectNode) return this.projectContent(node);
		if (node instanceof GroupNode) return this.taskNodes(node.build, node.project, node.tasks);
		const builds = await this.builds.all();
		return builds.length === 1 ? this.content(builds[0]) : builds.map((build) => new BuildNode(build));
	}

	dispose(): void {
		for (const disposable of this.disposables) disposable.dispose();
	}

	private content(build: Build): TreeItem[] {
		if (build.error) return [new MessageNode("Failed to load tasks", "error", build.error)];
		if (!build.project) return [new MessageNode("Loading tasks", "loading~spin")];
		const projects = this.visible(build, build.project);
		if (projects.length === 1) projects[0].collapsibleState = TreeItemCollapsibleState.Expanded;
		return projects;
	}

	private visible(build: Build, project: Project): ProjectNode[] {
		const hidden = this.hidden.has(build, project);
		if (hidden && !this.showingHidden) return project.children.flatMap((child) => this.visible(build, child));
		return [new ProjectNode(build, project, hidden)];
	}

	private projectContent({ build, project }: ProjectNode): TreeItem[] {
		const grouped = Map.groupBy(project.tasks, (task) => task.group);
		const groups = [...grouped.keys()]
			.filter((name) => name !== null)
			.sort((a, b) => a.localeCompare(b))
			.map((name) => new GroupNode(build, project, grouped.get(name)!, name));
		const ungrouped = this.taskNodes(build, project, grouped.get(null) ?? []);
		return [...groups, ...ungrouped, ...project.children.flatMap((child) => this.visible(build, child))];
	}

	private taskNodes(build: Build, project: Project, tasks: readonly ProjectTask[]): TaskNode[] {
		return tasks.map((task) => new TaskNode(build, project, task, this.runner.isRunning(build, project, task.name), this.icons));
	}
}
