import { connect } from "node:net";
import { setTimeout } from "node:timers/promises";
import { type Disposable, debug, EventEmitter, Task, type TaskDefinition, TaskPanelKind, tasks } from "vscode";
import type { Build, Project } from "./Build.ts";

const TASK_TYPE = "taskRunner";
const JVM_DEBUG_ARG = "--debug-jvm";
const DEBUG_PORT = 5005;
const DEBUG_POLL_MS = 500;

interface RunDefinition extends TaskDefinition {
	readonly build: string;
	readonly project: string;
	readonly task: string;
	readonly args: readonly string[];
}

export class TaskRunner implements Disposable {
	private readonly running = new Set<string>();
	private readonly changed = new EventEmitter<void>();
	private readonly disposables: Disposable[];
	readonly onDidChange = this.changed.event;

	constructor() {
		this.disposables = [
			this.changed,
			tasks.onDidStartTask((event) => this.track(event.execution.task, true)),
			tasks.onDidEndTask((event) => this.track(event.execution.task, false))
		];
	}

	isRunning(build: Build, project: Project, task: string): boolean {
		return this.running.has(runningKey(build.dir, project.path, task));
	}

	async run(build: Build, project: Project, task: string): Promise<void> {
		await tasks.executeTask(this.create(build, project, task, []));
	}

	async debug(build: Build, project: Project, task: string): Promise<void> {
		await tasks.executeTask(this.create(build, project, task, [JVM_DEBUG_ARG]));
		do {
			await setTimeout(DEBUG_POLL_MS);
			if (await isListening(DEBUG_PORT)) {
				await debug.startDebugging(build.folder, {
					type: "intellij_jvm",
					request: "attach",
					name: task,
					hostName: "localhost",
					port: DEBUG_PORT
				});
				return;
			}
		} while (this.isRunning(build, project, task));
	}

	dispose(): void {
		for (const disposable of this.disposables) disposable.dispose();
	}

	private create(build: Build, project: Project, task: string, args: readonly string[]): Task {
		const definition: RunDefinition = { type: TASK_TYPE, build: build.dir, project: project.path, task, args };
		const { label, source, execution } = build.launch(project, task, args);
		const created = new Task(definition, build.folder, label, source, execution);
		created.presentationOptions = { panel: TaskPanelKind.Dedicated, clear: true };
		return created;
	}

	private track(task: Task, running: boolean): void {
		if (task.definition.type !== TASK_TYPE) return;
		const { build, project, task: name } = task.definition as RunDefinition;
		if (running) this.running.add(runningKey(build, project, name));
		else this.running.delete(runningKey(build, project, name));
		this.changed.fire();
	}
}

function runningKey(build: string, project: string, task: string): string {
	return `${build}|${project}|${task}`;
}

function isListening(port: number): Promise<boolean> {
	return new Promise((resolve) => {
		const socket = connect(port, "localhost")
			.once("connect", () => {
				socket.destroy();
				resolve(true);
			})
			.once("error", () => resolve(false));
	});
}
