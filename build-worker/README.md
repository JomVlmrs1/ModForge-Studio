# ModForge Studio Java Build Worker

Private build API used by ModForge Studio to compile generated Minecraft Java Edition projects into real `.jar` files.

- Runtime: Node.js + Gradle 8.14 + Eclipse Temurin JDK 21.
- `GET /health` reports worker readiness.
- `POST /build` accepts `{ name, modId, loader, minecraftVersion, javaVersion, files: [{ path, content }], assets: [{ path, base64 }] }` and returns the compiled JAR as `application/java-archive`.
- Build failures return JSON with Gradle diagnostics.
- Source files are held in a temporary directory and deleted after each build.

The worker accepts Gradle project files produced by ModForge's source generator. Do not add credentials or secrets to generated projects.
