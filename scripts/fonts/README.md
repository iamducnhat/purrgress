# Rethink Sans VN 2.0

Purrgress serves the full upright and italic [Rethink Sans VN 2.0](https://github.com/iamducnhat/rethink-sans-vn/releases/tag/v2.000) WOFF2 files locally. Each covers weights 400 through 800. The full set keeps all the characters from the previous web fonts. The browser loads the italic face when the page calls for it.

Calico, Russian Blue, White Pearl and Ginger use this family. Tabby uses the system UI font first. Black Cat keeps its monospace fonts. The public policy pages use the same Rethink files.

## Reinstall or verify

The fonts ship in `public/fonts`. No download or Python setup is required to run the app. To restore the original web fonts, run these commands from the project root.

```sh
mkdir -p .local
curl -fL 'https://github.com/iamducnhat/rethink-sans-vn/releases/download/v2.000/Rethink-Sans-VN-2.0.zip' -o .local/Rethink-Sans-VN-2.0.zip
python3 scripts/fonts/build.py .local/Rethink-Sans-VN-2.0.zip
```

The importer verifies the archive and each of its three inputs against pinned SHA-256 hashes before writing anything. It copies the original data into versioned filenames that work under the app root and GitHub Pages.

```sh
python3 -m venv .local/font-env
.local/font-env/bin/python -m pip install fonttools==4.68.0 brotli==1.2.1 uharfbuzz==0.57.0
.local/font-env/bin/python scripts/fonts/check.py
```

The optional shaping check covers both files, the weight axis, all 146 Vietnamese forms, the đồng sign and decomposed text. The [upstream source and test notes](https://github.com/iamducnhat/rethink-sans-vn/blob/v2.000/docs/BUILD.md) describe how the outlines and variable masters were made. Include the [SIL Open Font License 1.1](../../public/fonts/licenses/rethink-sans-vn.txt) with the web fonts.
