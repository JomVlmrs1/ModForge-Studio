import json
import os
import re
import sys
import urllib.request
import urllib.error
from pathlib import Path

def required(name):
    value = os.environ.get(name, "").strip()
    if not value:
        raise SystemExit(f"Missing required environment value: {name}")
    return value

api_key = required("OPENAI_API_KEY")
mod_name = required("MOD_NAME")
mod_id = required("MOD_ID")
loader = required("MOD_LOADER")
mc_version = required("MINECRAFT_VERSION")
package_name = required("JAVA_PACKAGE")
idea = required("MOD_IDEA")
java_version = required("JAVA_VERSION")

if not re.fullmatch(r"[a-z][a-z0-9_]{1,47}", mod_id):
    raise SystemExit("Mod ID must start with a lowercase letter and contain 2–48 lowercase letters, digits or underscores.")
if not re.fullmatch(r"[A-Za-z_$][A-Za-z0-9_$]*(\.[A-Za-z_$][A-Za-z0-9_$]*)+", package_name):
    raise SystemExit("Java package is invalid.")
if loader not in {"Fabric", "Forge", "NeoForge", "Quilt"}:
    raise SystemExit("Unsupported mod loader.")
if not mc_version or len(mc_version) > 24:
    raise SystemExit("Minecraft version is invalid.")

prompt = f"""Create an original, complete Minecraft Java Edition mod project that compiles for exactly:
Mod name: {mod_name}
Mod ID: {mod_id}
Loader: {loader}
Minecraft version: {mc_version}
Java version: {java_version}
Java package: {package_name}
User idea: {idea}

Return ONLY JSON: {{ "files": [{{"path":"relative/path","content":"complete file text"}}], "notes":["..."] }}.
Include complete Gradle build/settings files, exact compatible loader plugin/dependencies, metadata, Java entrypoint, resources and README. Use real APIs for this exact Minecraft/loader version; never invent APIs or silently change versions. Keep client-only classes out of common/server entrypoints. Implement the requested behavior rather than TODO stubs. If compatibility cannot be established, say so in notes and do not fabricate source. Use no binaries, secrets, absolute paths or files outside a normal Gradle project. Limit to 60 files and 12 MB total source. Ensure a real Gradle build produces an installable JAR under build/libs."""

payload = {
    "model": "gpt-4.1",
    "messages": [
        {"role": "system", "content": "You are a senior Minecraft Java mod engineer. Return valid JSON only. Prioritize exact version compatibility and compilable code. Never claim a build has passed."},
        {"role": "user", "content": prompt}
    ],
    "response_format": {"type": "json_object"}
}
request = urllib.request.Request(
    "https://api.openai.com/v1/chat/completions",
    data=json.dumps(payload).encode(),
    headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
    method="POST"
)
try:
    with urllib.request.urlopen(request, timeout=240) as response:
        result = json.loads(response.read())
except urllib.error.HTTPError as error:
    detail = error.read().decode("utf-8", "replace")[:3000]
    raise SystemExit(f"OpenAI source generation failed (HTTP {error.code}): {detail}")
except Exception as error:
    raise SystemExit(f"OpenAI source generation failed: {error}")

content = result["choices"][0]["message"]["content"]
project = json.loads(content)
files = project.get("files")
if not isinstance(files, list) or not files or len(files) > 60:
    raise SystemExit("The AI response did not contain between 1 and 60 project files.")

root = Path("mod-project")
root.mkdir(exist_ok=True)
total = 0
for item in files:
    path = str(item.get("path", "")).replace("\\", "/")
    body = item.get("content")
    parts = path.split("/")
    if (not path or path.startswith("/") or any(p in {"", ".", ".."} or p.startswith(".") for p in parts)
            or not isinstance(body, str)):
        raise SystemExit(f"Rejected unsafe or invalid generated file: {path[:120]}")
    data = body.encode("utf-8")
    total += len(data)
    if len(data) > 2 * 1024 * 1024 or total > 12 * 1024 * 1024:
        raise SystemExit("Generated project exceeds the source size limit.")
    target = root.joinpath(*parts)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)

if not ((root / "build.gradle").exists() or (root / "build.gradle.kts").exists()):
    raise SystemExit("Generated project is missing build.gradle.")
if not ((root / "settings.gradle").exists() or (root / "settings.gradle.kts").exists()):
    raise SystemExit("Generated project is missing settings.gradle.")
(root / "modforge-generation-notes.json").write_text(json.dumps(project.get("notes", []), indent=2), encoding="utf-8")
print(f"Generated {len(files)} source/resource files ({total} bytes). Gradle compilation will verify the project next.")
