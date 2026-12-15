"""Regenerate the downloadable helper with reproducible bytes."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
root = Path(__file__).resolve().parents[1] / 'public'
with ZipFile(root / 'second-look-skill.zip', 'w') as z:
    for name in ['SKILL.md', 'second-look.py']:
        z.writestr(ZipInfo('second-look/' + name), (root / name).read_bytes(), compress_type=ZIP_DEFLATED)
