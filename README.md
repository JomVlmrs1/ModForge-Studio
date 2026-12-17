# ModForge Studio

ModForge Studio is a visual-first workspace for planning Minecraft Java mod projects. It includes mod elements, a pixel texture editor, recipe blueprints, OGG sound assets, biome and dimension entries, a JSON model studio, and optional AI-assisted Java source generation.

## Project hosting

- Hatchable app: https://modforge-studio-ss8e.hatchable.site
- Hatchable hosts the full-stack app and the `/api/generate` endpoint.
- GitHub repository: https://github.com/JomVlmrs1/ModForge-Studio
- GitHub Pages publishes the static `public/` frontend only. It does not run Hatchable API functions, so AI source generation requires the Hatchable backend.

## Exporting and building a mod

1. Create or open a ModForge project.
2. Add elements and assets, generate Java source where available, and select the matching Minecraft version and loader.
3. Choose **Export source ZIP**. The archive preserves the project manifest, textures, sounds, models, recipes, generated source files, and a Gradle build workflow.
4. Extract the project and push its contents to a GitHub repository.
5. Run the included **Build Minecraft mod JAR** workflow from the repository Actions tab.
6. Only after Gradle succeeds, download the workflow artifact containing the compiled JAR. Install it with the matching Minecraft version and loader.

**Important:** A source ZIP is not an installable mod. ModForge does not rename source archives to `.jar` or claim that a JAR has been compiled. The generated GitHub Actions workflow is a build route for a valid Gradle project; the loader dependencies and generated source must still be compatible and the workflow must pass.

## Supported AI source-generation loaders

The current generator accepts Fabric, Forge, NeoForge, and Quilt. Other loader choices shown in older saved projects are marked unsupported in the current UI.

AI generation requires a working provider configured in the Hatchable project Setup. GitHub Pages cannot execute `api/generate.js`.

## Repository layout

- `public/` — browser application and editor assets.
- `api/generate.js` — Hatchable AI-assisted Java source generation endpoint.
- `hatchable.toml` — Hatchable AI configuration.
- `.github/workflows/pages.yml` — deploys `public/` to GitHub Pages when Pages is enabled for the repository.
- `.github/workflows/validate.yml` — checks JavaScript syntax and required website assets.

## GitHub Pages setup

If the Pages workflow reports that the site is not enabled, the repository owner must open **Settings → Pages** and set the source to **GitHub Actions**. The GitHub integration connected to this project does not have repository-admin permission to change that setting.

## Local preview

Serve the `public/` directory with a static HTTP server and open `index.html`. Some browser features require HTTP rather than opening the file directly.
