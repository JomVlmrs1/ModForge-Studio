# ModForge Studio

ModForge Studio is a GitHub Pages visual workspace for Minecraft Java mod projects. GitHub Actions performs the source generation and Gradle compilation. No Hatchable or Railway service is used.

## Website
- Repository: https://github.com/JomVlmrs1/ModForge-Studio
- Website: https://jomvlmrs1.github.io/ModForge-Studio/

## One-time setup
1. Open repository **Settings → Secrets and variables → Actions**.
2. Add a repository secret named `OPENAI_API_KEY` containing your own OpenAI API key. Never paste it into the website, browser console, or a Git commit.
3. Create a GitHub **fine-grained personal access token** restricted to this repository only:
   - Repository access: **Only select repositories → ModForge-Studio**
   - **Contents: Read and write**
   - **Actions: Read-only**
4. In ModForge Studio, press **Build & download JAR** and paste the token into the connection prompt. It is stored in session storage for this browser tab only. Closing the tab clears the saved session token. You can revoke it at GitHub Settings → Developer settings → Personal access tokens at any time.

## Automatic build
1. Set the mod name, ID, loader, Minecraft version, Java package, Java version, and mod idea in **Mod settings**.
2. Press **Build & download JAR** (or **Generate & build JAR**).
3. The website commits a small build-request JSON file to `mod-requests/`. That push automatically starts the GitHub Actions workflow.
4. The website checks the workflow run, waits for Gradle, then downloads the compiled `.jar` from the successful workflow artifact.
5. If a build fails or times out, the website shows the workflow link so you can inspect the logs.

The GitHub token is sent directly from your browser to api.github.com. It is not written into the repository or sent to a third-party service. Anyone with access to your active browser session could use a token stored in session storage, so revoke it if you suspect exposure.

## Current limitations
- The current generator creates the mod from the text description and project settings. Locally created visual elements, custom textures, model JSON, recipes and sounds are not yet transferred into the Gradle project by this automatic build pipeline.
- AI generation requires the repository secret `OPENAI_API_KEY`; API usage may incur charges.
- A successful Gradle build confirms compilation, not in-game gameplay testing. Loader APIs and Minecraft version compatibility can still cause build failures.

## Manual fallback
Open **Actions → Generate and build Minecraft mod JAR → Run workflow**. The workflow_dispatch route remains available for troubleshooting.

## Website deployment
The `.github/workflows/pages.yml` workflow publishes the static `public/` folder to GitHub Pages on pushes to `main`. In repository **Settings → Pages**, select **GitHub Actions** as the source.
