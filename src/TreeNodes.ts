import { type IconPath, ThemeIcon, TreeItem, TreeItemCollapsibleState, Uri } from "vscode";
import type { Build, Project, ProjectTask } from "./Build.ts";

export interface TaskIcons {
	readonly idle: IconPath;
	readonly running: IconPath;
}

export class BuildNode extends TreeItem {
	constructor(readonly build: Build) {
		super(build.name, TreeItemCollapsibleState.Expanded);
		this.id = `build:${build.dir}`;
		this.resourceUri = Uri.file(build.dir);
		this.iconPath = ThemeIcon.Folder;
		this.tooltip = build.dir;
	}
}

export class ProjectNode extends TreeItem {
	constructor(
		readonly build: Build,
		readonly project: Project,
		hidden: boolean
	) {
		super(project.name, TreeItemCollapsibleState.Collapsed);
		this.id = `project:${build.dir}|${project.path}`;
		this.resourceUri = Uri.file(project.file);
		this.iconPath = ThemeIcon.File;
		this.contextValue = hidden ? "hiddenProject" : "project";
		this.description = hidden ? "hidden" : undefined;
	}
}

export class GroupNode extends TreeItem {
	constructor(
		readonly build: Build,
		readonly project: Project,
		readonly tasks: readonly ProjectTask[],
		name: string
	) {
		super(name, TreeItemCollapsibleState.Collapsed);
		this.id = `group:${build.dir}|${project.path}|${name}`;
		this.iconPath = new ThemeIcon("file-submodule");
	}
}

export class TaskNode extends TreeItem {
	constructor(
		readonly build: Build,
		readonly project: Project,
		readonly task: ProjectTask,
		running: boolean,
		icons: TaskIcons
	) {
		super(task.name, TreeItemCollapsibleState.None);
		this.id = `task:${build.dir}|${project.path}|${task.name}`;
		this.tooltip = task.description ?? task.name;
		this.iconPath = running ? icons.running : icons.idle;
		this.contextValue = running ? "runningTask" : task.debuggable ? "debuggableTask" : "task";
	}
}

export class MessageNode extends TreeItem {
	constructor(label: string, icon: string, tooltip?: string) {
		super(label, TreeItemCollapsibleState.None);
		this.iconPath = new ThemeIcon(icon);
		this.tooltip = tooltip;
	}
}
