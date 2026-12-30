# Getting started on Windows

## 1. Extract Folder

The archive contains a root folder called `RiabilApp`. Choose a local working directory, such as `C:\Users\Username\source`, and use **Estrai tutto** from the File Explorer. If `source` does not exist, create it. The folder to open in the client will then be `C:\Users\Username\source\RiabilApp`.

Verification that `README.md` and `AGENTS.md` are immediately inside the folder you open. If the extraction creates an intermediate folder with the name of the archive, open the `RiabilApp` subfolder that contains these files.

## 2. Open the local project

In the desktop client select **Codex**. Add or open a local project and select the `RiabilApp` folder; in the Windows guide the action is referred to as **Add new project** and you can use **Ctrl+O**. The language and version of the client can change the text of the command. Choose execution on the local computer if the client has a choice of the working environment.

Documentation distinguishes a local project linked to a folder from a ChatGPT project that organizes conversations and sources. To edit these files, the local project is needed. The Windows client supports the native agent with PowerShell; this is the proposed initial mode for this workstation.

## 3. Start the first task

Open `FIRST_MESSAGE.txt`, copy the content and send it in a new Codex conversation within the local project. The first job will check the tools present and use the documents in this folder as context.

Installing the client does not imply that Git, JDK, Node, or Docker are already present. Local control will determine what is available and what installations are needed. A manual copy of this conversation is not required: the operating context and specifications are included in the package.

## Expected result of first activity

- Summary of detected instruments, versions and any shortcomings.
- Local Git repository initialized, if Git is available and does not already exist.
- Backend/frontend/database foundation consistent with verified versions.
- Start commands and results of documented checks.
- Any precise blocks, without declaring an unexecuted build successful.

## Official references consulted on 23 November 2026

- [Windows Client](https://learn.chatgpt.com/docs/windows/windows-app)
- [Projects and conversations](https://learn.chatgpt.com/docs/projects)
- [Initial Guide](https://learn.chatgpt.com/docs/quickstart)
