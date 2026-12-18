"""Generate the registry manifest from the exact release asset bytes."""
import hashlib
import json
from pathlib import Path
import sys

root = Path(__file__).resolve().parents[1]
artifact = Path(sys.argv[1])
server = json.loads((root / 'server.json').read_text())
package = server['packages'][0]
assert package['identifier'].endswith('/' + artifact.name)
package['fileSha256'] = hashlib.sha256(artifact.read_bytes()).hexdigest()
print(json.dumps(server, indent=2))
