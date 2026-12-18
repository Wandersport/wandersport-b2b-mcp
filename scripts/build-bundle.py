"""Build a ZIP-format MCPB with production dependencies and compiled server."""
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import zipfile

root = Path(__file__).resolve().parents[1]
output = root / 'release'
output.mkdir(exist_ok=True)
with tempfile.TemporaryDirectory(dir=output) as temp:
    stage = Path(temp)
    for name in ('package.json', 'package-lock.json', 'manifest.json', 'LICENSE', 'README.md'):
        shutil.copyfile(root / name, stage / name)
    shutil.copytree(root / 'dist', stage / 'dist')
    subprocess.run(['npm', 'ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'], cwd=stage, check=True)
    package = json.loads((stage / 'package.json').read_text())
    manifest = json.loads((stage / 'manifest.json').read_text())
    assert manifest['version'] == package['version']
    artifact = output / (package['name'] + '.mcpb')
    with zipfile.ZipFile(artifact, 'w', compression=zipfile.ZIP_DEFLATED) as archive:
        for path in sorted(stage.rglob('*')):
            relative = path.relative_to(stage)
            if path.is_file() and '.bin' not in relative.parts:
                info = zipfile.ZipInfo(relative.as_posix(), date_time=(2020, 1, 1, 0, 0, 0))
                info.external_attr = 0o100644 << 16
                archive.writestr(info, path.read_bytes(), compress_type=zipfile.ZIP_DEFLATED)
    print(artifact)
