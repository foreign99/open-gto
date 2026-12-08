# GTO Libre Batch Solver CLI (`/batch`)

Offline native Rust CLI built on the pinned `foreign99/postflop-solver` commit
(`9d1509fe5077d019825f833eed04b16d342dfda1`) for solving Cash 100bb and MTT ChipEV
(40bb / 20bb) postflop spots in 16-bit mode and exporting compressed **OGTO v1**
binary chunks.

## Build

```bash
cd batch
cargo build --release
```

Pure Rust (`rayon` + `brotli` + `serde` + `clap` without `color`/`windows-sys`) —
no C/C++ compiler required on Windows GNU, macOS, or Linux.

## Commands

```bash
# 1. Estimate 32-bit vs 16-bit RAM before solving
./target/release/open-gto-batch estimate --formation cash-100bb-btn-bb-srp --flop As7d2c

# 2. Run the 5-flop calibration gate across Cash 100bb, MTT 40bb, and MTT 20bb
./target/release/open-gto-batch calibrate --out ../app/public/chunks/v1 --target-exploit 0.5

# 3. Solve a single formation + flop and emit Brotli (.br) artifacts for Cloudflare R2 upload
./target/release/open-gto-batch solve \
  --formation mtt-40bb-btn-bb-srp \
  --flop JsTs6d \
  --out ./dist-r2/v1 \
  --target-exploit 0.5 \
  --write-br
```

## Cloudflare R2 Serving & COEP Compatibility

Because Cloudflare Pages sends `Cross-Origin-Embedder-Policy: require-corp` for
multi-threaded WASM (`SharedArrayBuffer`), the R2 custom domain serving `/v1/*`
must set these response headers:

- `Cross-Origin-Resource-Policy: cross-origin`
- `Access-Control-Allow-Origin: https://<your-pages-domain>`
- `Cache-Control: public, max-age=31536000, immutable`
- `Content-Encoding: br` (when uploading `.bin.br` files stripped of `.br` suffix)

Point the frontend at your R2 bucket custom domain at build time via:

```bash
VITE_CHUNKS_BASE_URL=https://chunks.example.com/v1 npm run build
```
