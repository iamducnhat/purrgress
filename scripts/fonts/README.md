# Rethink Sans VN for Purrgress

The two web cuts start from [Rethink Sans in Google Fonts](https://github.com/google/fonts/tree/456eaf569d256a8c35acff67b2e003e518bacc04/ofl/rethinksans). Only this upstream TTF is required. Both cuts use the [SIL Open Font License 1.1](../../public/fonts/licenses/rethink-sans-vn.txt).

The script instantiates weights 400 and 600. It draws the horn and hook with quadratic paths, uses a scaled period for the dot below and composes the remaining tones from Rethink Sans. The internal family name is **Rethink Sans VN Purrgress**. The CSS alias remains **Rethink Sans VN**.

Run these commands from the project root. The fonts already ship with the project. Building them is optional.

```sh
python3 -m venv .local/font-env
.local/font-env/bin/python -m pip install fonttools==4.60.1 brotli==1.0.9
curl -fL 'https://raw.githubusercontent.com/google/fonts/456eaf569d256a8c35acff67b2e003e518bacc04/ofl/rethinksans/RethinkSans%5Bwght%5D.ttf' -o .local/rethink.ttf
.local/font-env/bin/python scripts/fonts/build.py .local/rethink.ttf
.local/font-env/bin/python scripts/fonts/check.py
```

The build checks the source digest before reading glyphs. The last command requires the HarfBuzz `hb-shape` executable for the composition checks.
