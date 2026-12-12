import os
import json
import re
import subprocess
from pathlib import Path

cfg = json.loads(Path("wrangler.jsonc").read_text())

assert cfg["name"] == "gadda-main-storefront"
assert not cfg.get("routes")
assert not cfg.get("route")
assert not cfg.get("env")
assert cfg["main"] == "edge-main-entry.mjs"
assert cfg["preview_urls"] is False
assert Path(".open-next/worker.js").exists(), "Build missing"
assert not list(Path(".").glob(".dev.vars*"))

print("Checking generated bundle for credentials...")

secrets = {}

for mode in ["production", "development", "test"]:
    env = dict(os.environ, NODE_ENV=mode)

    output = subprocess.check_output([
        "node", "-e",
        """
        const r = require('@next/env').loadEnvConfig(
            process.cwd(),
            process.env.NODE_ENV === 'development'
        );
        console.log(JSON.stringify(r.combinedEnv));
        """
    ], env=env, text=True)

    for k, v in json.loads(output.splitlines()[-1]).items():
        if (
            re.search(
                r"PASSWORD|PASSWD|SECRET|TOKEN|KEY|DATABASE_URL|DSN|AUTH",
                k, re.I
            )
            and not k.startswith("NEXT_PUBLIC_")
            and len(v) >= 8
        ):
            secrets[(k, v)] = True

for f in Path(".open-next").rglob("*"):
    if f.is_file():
        data = f.read_bytes()

        for name, value in secrets:
            if value.encode() in data:
                raise SystemExit(
                    f"BLOCKED: {name} found in {f}"
                )

print("Known-secret scan PASSED.")

env = {
    k: os.environ[k]
    for k in ["PATH", "HOME", "USER", "TMPDIR", "TERM"]
    if k in os.environ
}

env.update({
    "CLOUDFLARE_ACCOUNT_ID":
        "da30184003d3524052a9b36365e6cffc",
    "CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV": "false",
    "CLOUDFLARE_INCLUDE_PROCESS_ENV": "false"
})

subprocess.run([
    "npx", "wrangler", "deploy",
    "--config", "wrangler.jsonc"
], env=env, check=True)

print("GADDA Edge deployment successful.")
print("Production routes unchanged.")
