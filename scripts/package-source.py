"""Package only version-controlled files in the source download, omitting local state and credentials."""
from pathlib import Path
from subprocess import check_output
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

with ZipFile("dist/second-look-source.zip", "w") as archive:
    for name in check_output(["git", "ls-files", "-z"]).decode().split("\0"):
        if name and Path(name).is_file() and not Path(name).is_symlink():
            archive.writestr(ZipInfo("second-look/" + name), Path(name).read_bytes(), compress_type=ZIP_DEFLATED)
