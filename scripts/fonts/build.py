"""Import the two variable web fonts and OFL from the pinned 2.000 release ZIP."""

import argparse
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile

TARGET = Path(__file__).resolve().parents[2] / "public" / "fonts"
PACKAGE = "Rethink-Sans-VN-2.0"
FILES = {
    "web/RethinkSansVN2[wght].woff2": (
        "rethink-sans-vn-2.000.woff2",
        "37a935d1826cc0ce541a0c3cf268d932471df63df3ccacb0ef843915c31288a2",
    ),
    "web/RethinkSansVN2-Italic[wght].woff2": (
        "rethink-sans-vn-2.000-italic.woff2",
        "575a28ba123b2a786a1dee77ff66200a495506629a40b870a55eef441cffd4e6",
    ),
    "OFL.txt": (
        "licenses/rethink-sans-vn.txt",
        "957414da7e19bc804976e3793497877be29c271b61bccce757a8b01feab4078a",
    ),
}


def install(path):
    if sha256(path.read_bytes()).hexdigest() != (
        "814c2ac910158f8eca52e5475fb3995b2e5b826630396b0b601eb202d8a70f75"
    ):
        raise ValueError("Expected the Rethink Sans VN v2.000 release archive")
    # Validate every file before updating the first. Never extract arbitrary ZIP paths.
    ready = {}
    with ZipFile(path) as archive:
        for key, (name, digest) in FILES.items():
            data = archive.read(f"{PACKAGE}/{key}")
            if sha256(data).hexdigest() != digest:
                raise ValueError(f"Unexpected release file: {key}")
            ready[name] = data
    for name, data in ready.items():
        p = TARGET / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)
        print(name, len(data))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    install(parser.parse_args().archive)
