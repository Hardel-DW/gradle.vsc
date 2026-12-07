import { commands, type ExtensionContext, window } from "vscode";
import { Builds } from "./Builds.ts";
import { GRADLE_GLOB, GradleBuild } from "./GradleBuild.ts";
import { HiddenProjects } from "./HiddenProjects.ts";
import { PACKAGE_GLOB, PackageBuild } from "./PackageBuild.ts";
import { TaskRunner } from "./TaskRunner.ts";
import { TaskTree, VIEW_ID } from "./TaskTree.ts";
import type { ProjectNode, TaskNode } from "./TreeNodes.ts";

export function activate(context: ExtensionContext): void {
	const log = window.createOutputChannel("Task Runner", { log: true });
	const initScript = context.asAbsolutePath("resources/tasks.gradle");
	const builds = new Builds(
		[
			{ glob: GRADLE_GLOB, create: (dir, folder) => new GradleBuild(dir, folder, context.workspaceState, initScript) },
			{ glob: PACKAGE_GLOB, create: (dir, folder) => new PackageBuild(dir, folder) }
		],
		log
	);
	const runner = new TaskRunner();
	const tree = new TaskTree(context.extensionUri, builds, runner, new HiddenProjects(context.workspaceState));
	context.subscriptions.push(
		log,
		builds,
		runner,
		tree,
		window.registerTreeDataProvider(VIEW_ID, tree),
		commands.registerCommand("taskRunner.reload", () => builds.reloadAll()),
		commands.registerCommand("taskRunner.showHidden", () => tree.setShowingHidden(true)),
		commands.registerCommand("taskRunner.hideHidden", () => tree.setShowingHidden(false)),
		commands.registerCommand("taskRunner.hide", (node: ProjectNode) => tree.setHidden(node, true)),
		commands.registerCommand("taskRunner.unhide", (node: ProjectNode) => tree.setHidden(node, false)),
		commands.registerCommand("taskRunner.run", (node: TaskNode) => runner.run(node.build, node.project, node.task.name)),
		commands.registerCommand("taskRunner.debug", (node: TaskNode) => runner.debug(node.build, node.project, node.task.name))
	);
}
