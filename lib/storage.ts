// Pluggable dataset row-block storage layer.
// Supports Cloudflare R2 (env.DATA_BUCKET), Workers Static Assets (env.ASSETS),
// or bundled block-data.json fallback with bounded LRU cache.
import { gunzipSync } from "node:zlib";
import { Buffer } from "node:buffer";
import { env } from "cloudflare:workers";
import bundledBlocks from "./block-data.json";
import { splitCSVRecords } from "./csv";

export const BLOCK_ROWS = 512;
const MAX_CACHED_BLOCKS = 64;
const blockCache = new Map<string, string[]>();

type R2BucketLike = {
  get(key: string): Promise<{ text(): Promise<string>; arrayBuffer(): Promise<ArrayBuffer> } | null>;
};
type FetcherLike = {
  fetch(input: string | Request): Promise<Response>;
};
type WorkerStorageEnv = {
  DATA_BUCKET?: R2BucketLike;
  ASSETS?: FetcherLike;
};

function rememberBlock(key: string, records: string[]): string[] {
  if (blockCache.has(key)) blockCache.delete(key);
  else if (blockCache.size >= MAX_CACHED_BLOCKS) {
    const oldest = blockCache.keys().next().value;
    if (oldest !== undefined) blockCache.delete(oldest);
  }
  blockCache.set(key, records);
  return records;
}

function decodeBase64GzipBlock(compressed: string): string[] {
  const inflated = gunzipSync(Buffer.from(compressed, "base64")).toString("utf8");
  return splitCSVRecords(inflated);
}

export async function loadRowBlock(datasetId: string, version: string, blockIndex: number): Promise<string[]> {
  const cacheKey = `${datasetId}@${version}:${blockIndex}`;
  const hit = blockCache.get(cacheKey);
  if (hit) return rememberBlock(cacheKey, hit);

  const workerEnv = (env || {}) as unknown as WorkerStorageEnv;

  // 1. Optional R2 object storage: blocks/<id>.<version>.<index>.csv.gz or .b64
  if (workerEnv.DATA_BUCKET) {
    const obj = await workerEnv.DATA_BUCKET.get(`blocks/${datasetId}.${version}.${blockIndex}.b64`);
    if (obj) {
      return rememberBlock(cacheKey, decodeBase64GzipBlock((await obj.text()).trim()));
    }
  }

  // 2. Bundled base64 gzip blocks (default for local SQLite, tests, and single-bundle Workers)
  const localSeries = (bundledBlocks as Record<string, string[] | undefined>)[datasetId];
  if (localSeries && localSeries[blockIndex] !== undefined) {
    return rememberBlock(cacheKey, decodeBase64GzipBlock(localSeries[blockIndex]));
  }

  // 3. Optional Static Assets CSV fallback when Worker bundle omits block-data.json
  if (workerEnv.ASSETS) {
    const res = await workerEnv.ASSETS.fetch(
      new Request(`https://assets.local/data/${datasetId}.${version}.csv`),
    );
    if (res.ok) {
      const allRecords = splitCSVRecords(await res.text()).slice(1); // drop header
      for (let idx = 0; idx * BLOCK_ROWS < allRecords.length; idx++) {
        rememberBlock(
          `${datasetId}@${version}:${idx}`,
          allRecords.slice(idx * BLOCK_ROWS, (idx + 1) * BLOCK_ROWS),
        );
      }
      return blockCache.get(cacheKey) || [];
    }
  }

  throw new Error(`Missing row block ${blockIndex} for dataset ${datasetId}`);
}
