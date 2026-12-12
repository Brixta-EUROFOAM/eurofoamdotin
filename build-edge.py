import os
import shutil
import tempfile
import subprocess
import json
from pathlib import Path

root = Path.cwd()

assert (root / "open-next.config.ts").exists()
assert (root / "deploy-edge.py").exists()

env = {
    k: os.environ[k]
    for k in ["PATH", "HOME", "USER", "TMPDIR", "TERM"]
    if k in os.environ
}

env.update({
    "NODE_ENV": "production",
    "NEXT_TELEMETRY_DISABLED": "1",
    "CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV": "false",
    "CLOUDFLARE_INCLUDE_PROCESS_ENV": "false",
    "CLOUDFLARE_ACCOUNT_ID":
        "da30184003d3524052a9b36365e6cffc"
})

public = subprocess.check_output([
    "node", "-e",
    """
    const {combinedEnv} = require('@next/env')
      .loadEnvConfig(process.cwd(), false);
    console.log(JSON.stringify(
      Object.fromEntries(
        Object.entries(combinedEnv)
          .filter(([k]) => k.startsWith('NEXT_PUBLIC_'))
      )
    ));
    """
], env=env, text=True)

env.update(json.loads(public.splitlines()[-1]))

backup = Path(tempfile.mkdtemp(
    prefix="gadda-build-env-",
    dir=root.parent
))

moved = []

try:
    paths = [
        *root.glob(".env*"),
        *root.glob(".dev.vars*")
    ]

    if (root / "data").exists():
        paths.append(root / "data")

    for p in paths:
        p.rename(backup / p.name)
        moved.append(p.name)

    for directory in [".next", ".open-next"]:
        p = root / directory
        if p.exists():
            shutil.rmtree(p)

    subprocess.run([
        "npx", "--no-install",
        "opennextjs-cloudflare", "build"
    ], env=env, check=True)

finally:
    for name in moved:
        destination = root / name

        if destination.exists():
            destination.rename(
                backup / ("build-generated-" + name)
            )

        (backup / name).rename(destination)

    if not any(backup.iterdir()):
        backup.rmdir()
    else:
        print("Build-generated temporary data retained at:", backup)

print("SUCCESS: Clean Edge build completed.")
