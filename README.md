Task Runner, a side panel for VS Code that lists and runs the Gradle tasks or the package.json scripts of the workspace.
Made after dropping the Microsoft and Red Hat Java packs for the JetBrains "Java and Kotlin by IntelliJ IDEA" extension only, to get the Gradle tabs back, lighter and less buggy.
Requires VS Code 1.139 or newer.

Features:
- Scans the workspace folders and shows the Gradle tasks of every build and module.
- Shows the scripts of package.json, one run button per script, with the packages of a monorepo as modules.
- Handles one kind per workspace folder: Gradle or package.json, never both.
- Runs tasks, or debugs Gradle tasks with the JetBrains debugger.
- Hides the modules you do not use.

License: MIT, icons from microsoft/vscode-gradle (MIT).
