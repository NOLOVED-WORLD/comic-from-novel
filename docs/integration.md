# Integration Notes

## Environment variables

- `DEEPSEEK_API_KEY` – required, used for storyboard generation.
- `DEEPSEEK_BASE_URL` – optional, defaults to `https://api.deepseek.com`.
- `DEEPSEEK_MODEL` – optional, defaults to `deepseek-reasoner`.
- `DOUBAO_API_KEY` – required, used for Doubao Seedream image generation.
- `DOUBAO_BASE_URL` – optional, defaults to `https://ark.cn-beijing.volces.com/api/v3`.
- `DOUBAO_IMAGE_MODEL` – optional, defaults to `doubao-seedream-4-0-250828`.
- `DOUBAO_IMAGE_SIZE` – optional, defaults to `2K`.
- `LOG_LEVEL` – optional, sets pino log level (defaults to `info`).

## Doubao image generation

`generateImages` accepts:

- `prompt` *(string, required)* – panel prompt from the storyboard.
- `size` *(string, default `2K`)* – Doubao尺寸令牌，建议值：`2K`、`4K`。
- `maxImages` *(number, default `1`)* – leverage Doubao sequential generation to request multiple variants in a single call.
- `references` *(string[], optional)* – seed/reference images for image-to-image workflows.
- `sequential` *(object, optional)* – pass custom `mode` and `options` to fine-tune sequential generation (e.g. `{ mode: "manual", options: { max_images: 4 } }`).
- `responseFormat` *(string, default `b64_json`)* – set to `url` to receive remote URLs instead of base64 payloads.
- `userOptions` *(object, optional)* – forwarded verbatim to the API for advanced tuning.

Returns an array of `{ index, buffer, url, meta }` objects so the pipeline can either persist the primary image or branch on multiple variants.

Streaming responses (`stream: true`) are not yet supported; omit the flag to receive JSON responses.

## API contract

`POST /api/run` accepts:

- `novel` *(string, required)* – the novel chapter text.
- `panelImageCount` *(number, optional)* – request up to `n` variants per panel in a single Doubao call (clamped to `1…6`).
- `panelStyle` *(string, optional)* – forward a storyboard style (defaults to `manga-bw`).
- `panelSize` *(string, optional)* – override Doubao size token (`2K` or `4K`).

Response payload:

- `outDir` – relative public path for generated artifacts.
- `panels` – storyboard panel count.
- `panelImageCount` – image variants generated per panel.
- `panelSize` – actual size token used.
- `panelArtifacts` – ordered list of saved files and/or remote URLs per panel index.
