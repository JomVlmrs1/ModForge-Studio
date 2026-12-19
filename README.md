# ModStudio — Minecraft Java Edition IDE

A browser-based, Visual Studio Code-inspired workspace for creating Minecraft Java Edition mods.

## Features
- CodeMirror editor with Java syntax highlighting, line numbers, bracket matching and autocomplete.
- Project explorer with file and Java class creation.
- Fabric starter project with Gradle files and mod metadata.
- Mod name, mod ID, loader and Minecraft version controls.
- Browser-local project persistence and source-file downloads.
- Problems, Output, Terminal preview and Fabric API quick-help panels.
- Responsive layout for desktop and mobile.

## Run locally
Serve this directory with any static web server and open index.html.

## GitHub Pages
This repository includes a Pages deployment workflow. Enable GitHub Pages in repository Settings → Pages and select GitHub Actions as the build/deployment source.

## Build limitation
The current browser IDE edits and downloads source files. It does not yet compile a Minecraft mod JAR. A Gradle build runner/API still needs to be connected before Build JAR can produce a real installable JAR.
