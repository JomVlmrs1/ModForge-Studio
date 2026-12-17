# ModForge Studio

ModForge Studio is a GitHub Pages visual workspace for Minecraft Java mod projects. The canonical source of truth is this GitHub repository. The site does not require Hatchable or Railway hosting/build services.

## Website
- GitHub repository: https://github.com/JomVlmrs1/ModForge-Studio
- GitHub Pages: https://jomvlmrs1.github.io/ModForge-Studio/

## Generate and compile a real mod JAR
Mod generation and compilation run in GitHub Actions:

1. In this repository, open **Settings → Secrets and variables → Actions**.
2. Add a repository secret named `OPENAI_API_KEY` containing your own OpenAI API key. Never put the key in website code or commit it.
3. Open **Actions → Generate and build Minecraft mod JAR**.
4. Choose the mod name, lowercase mod ID, loader, exact Minecraft version, Java package, Java version, and describe the mod idea.
5. Select **Run workflow** and wait for the generation and Gradle build steps to finish.
6. Open the completed workflow run and download the artifact named `modforge-<mod-id>-<version>-jar`. The artifact contains the compiled `.jar`.

A successful Gradle build is required before a JAR is published as an artifact. If the build fails, open the failed workflow step and inspect its Gradle log. A successful build confirms compilation, not in-game gameplay testing.

## Important limits
- GitHub Actions is the build environment; no Hatchable API or Railway worker is used by the website's generation/build buttons.
- GitHub Actions is not a public unauthenticated build API. The workflow is launched from the repository's Actions page by an authorized GitHub user.
- The workflow currently generates the mod from the workflow inputs. The editor's locally saved elements and textures are not automatically uploaded into the workflow run.
- AI generation requires the repository secret `OPENAI_API_KEY`; usage may incur OpenAI API charges.
- Minecraft loader and game-version compatibility is validated by the generated Gradle build. Unsupported or inaccurate generated APIs can cause a build failure.

## Website deployment
The `.github/workflows/pages.yml` workflow publishes the static `public/` folder to GitHub Pages on pushes to `main`. In repository **Settings → Pages**, select **GitHub Actions** as the source if it is not already selected.

## Local preview
Serve the `public/` directory with a static HTTP server and open `index.html`.
