declare const process: { env: Record<string, string | undefined> };

declare module "cloudflare:workers" {
  export interface PreparedStatement {
    bind(...values: unknown[]): {
      first<T = Record<string, unknown>>(): Promise<T | null>;
      run(): Promise<{ meta: { changes: number } }>;
      all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
    };
  }
  export interface D1Database {
    prepare(query: string): PreparedStatement;
  }
  export const env: {
    DB: D1Database;
    DATA_BUCKET?: {
      get(key: string): Promise<{ text(): Promise<string>; arrayBuffer(): Promise<ArrayBuffer> } | null>;
    };
    ASSETS?: {
      fetch(input: string | Request): Promise<Response>;
    };
  };
}

declare module "node:zlib" {
  export function gunzipSync(buf: Uint8Array): { toString(encoding?: string): string };
}

declare module "node:buffer" {
  export const Buffer: {
    from(data: string, encoding?: string): Uint8Array;
  };
}

declare module "next" {
  export type Metadata = Record<string, unknown>;
}

