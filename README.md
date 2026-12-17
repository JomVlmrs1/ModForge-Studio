# ModForge Studio

ModForge Studio is a visual workspace for planning Minecraft Java mod projects, editing mod elements and textures, and generating starter Java source projects.

## Live deployment

The current Hatchable deployment is live at https://modforge-studio-ss8e.hatchable.site (version 15).

## Repository layout

- `public/` — browser application served by GitHub Pages.
- `api/generate.js` — Hatchable server function for AI-assisted source generation.
- `hatchable.toml` — Hatchable AI configuration.
- `.github/workflows/pages.yml` — automatically publishes `public/` to GitHub Pages on pushes to `main`.

## GitHub Pages deployment

1. Open the repository Settings → Pages.
2. Set the build and deployment source to **GitHub Actions**.
3. Push changes to `main`, or run the workflow manually from the Actions tab.
4. GitHub Actions will publish the contents of `public/`.

The workflow includes automatic Pages enablement. GitHub Pages still needs the repository Pages site to be configured for GitHub Actions if it has not already been enabled.

## Important: backend functionality

GitHub Pages is static hosting. It does not execute Hatchable API functions. The `/api/generate` endpoint in `public/app.js` therefore requires a compatible deployed backend; `api/generate.js` is included here as source for the Hatchable deployment, but is not run by GitHub Pages. AI generation on the GitHub Pages copy will not work until the frontend is configured to call a deployed backend with the appropriate CORS and security settings.

## Local preview

Serve the `public/` directory with any static HTTP server and open `index.html`. Some browser features may require HTTP rather than opening the file directly.

## Project status

This repository mirrors the current Hatchable project files. Generated mod source projects still need to be built with the selected Minecraft loader's Gradle toolchain before they become installable `.jar` files.
