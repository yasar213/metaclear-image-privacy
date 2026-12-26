# MetaClear

Browser-based image metadata inspection and removal. Supports JPEG, PNG and WebP and reads a bounded set of EXIF, XMP and container metadata. It can re-encode an image locally to remove common embedded metadata.

## Run locally

`python3 -m http.server 8080`

Open http://localhost:8080. No account, API token or server upload is required for image processing. The tool does not promise removal of invisible watermarks or all steganographic information.

## Tests

`node --test tests/metadata.test.cjs`
