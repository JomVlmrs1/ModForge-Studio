# ModForge Studio Java Build Worker

Private asynchronous build API used by ModForge Studio to compile generated Minecraft Java Edition projects into installable `.jar` files.

- Runtime: Node.js + Gradle 8.14 + JDK 21.
- `GET /health` is a public readiness check.
- `POST /build` requires `x-modforge-token` and returns a build job ID immediately.
- `GET /build/:id` reports `queued`, `running`, `succeeded`, or `failed`.
- `GET /build/:id/download` streams the compiled JAR after success.
- Configure `MODFORGE_BUILD_TOKEN` in Railway and the matching Hatchable project secret before enabling builds.
- Jobs and temporary build files expire after 15 minutes; source and assets are deleted after expiry or failed builds.
