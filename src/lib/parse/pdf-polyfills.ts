/**
 * Runtime polyfills for PDF.js 6 on older iOS Safari / WebKit browsers.
 * Installed on the main thread and inside the PDF worker before PDF.js loads.
 */

type MutableGlobal = typeof globalThis & Record<string, unknown>;

function cloneValue<T>(value: T, seen: Map<unknown, unknown>): T {
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value)) return seen.get(value) as T;
  if (value instanceof Date) return new Date(value.getTime()) as T;
  if (value instanceof RegExp) return new RegExp(value.source, value.flags) as T;
  if (value instanceof ArrayBuffer) return value.slice(0) as T;
  if (ArrayBuffer.isView(value)) {
    const view = value as ArrayBufferView;
    if (view instanceof DataView) {
      return new DataView(view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength)) as T;
    }
    const Ctor = (view as unknown as { constructor: new (source: ArrayBufferView) => ArrayBufferView }).constructor;
    return new Ctor(view) as T;
  }
  if (value instanceof Map) {
    const out = new Map();
    seen.set(value, out);
    value.forEach((v, k) => out.set(cloneValue(k, seen), cloneValue(v, seen)));
    return out as T;
  }
  if (value instanceof Set) {
    const out = new Set();
    seen.set(value, out);
    value.forEach((v) => out.add(cloneValue(v, seen)));
    return out as T;
  }
  if (Array.isArray(value)) {
    const out: unknown[] = [];
    seen.set(value, out);
    for (const item of value) out.push(cloneValue(item, seen));
    return out as T;
  }
  const proto = Object.getPrototypeOf(value);
  const out = Object.create(proto) as Record<PropertyKey, unknown>;
  seen.set(value, out);
  for (const key of Reflect.ownKeys(value)) {
    try {
      out[key] = cloneValue((value as Record<PropertyKey, unknown>)[key], seen);
    } catch {
      // Skip non-cloneable properties. PDF.js only needs plain data objects here.
    }
  }
  return out as T;
}

export function installPdfJsPolyfills(scope: MutableGlobal = globalThis as MutableGlobal): void {
  const g = scope as MutableGlobal & { Promise: typeof Promise & { withResolvers?: unknown; try?: unknown } };

  if (g.Promise && typeof g.Promise.withResolvers !== 'function') {
    g.Promise.withResolvers = function withResolvers<T>() {
      let resolve!: (value: T | PromiseLike<T>) => void;
      let reject!: (reason?: unknown) => void;
      const promise = new g.Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    };
  }

  if (g.Promise && typeof g.Promise.try !== 'function') {
    g.Promise.try = function tryFn<T>(fn: (...args: unknown[]) => T | PromiseLike<T>, ...args: unknown[]) {
      return new g.Promise<T>((resolve, reject) => {
        try {
          resolve(fn(...args));
        } catch (error) {
          reject(error);
        }
      });
    };
  }

  const mapProto = (g.Map as typeof Map | undefined)?.prototype as (Map<unknown, unknown> & { getOrInsertComputed?: unknown }) | undefined;
  if (mapProto && typeof mapProto.getOrInsertComputed !== 'function') {
    mapProto.getOrInsertComputed = function getOrInsertComputed(key: unknown, callback: (key: unknown) => unknown) {
      if (this.has(key)) return this.get(key);
      const value = callback(key);
      this.set(key, value);
      return value;
    };
  }

  const weakMapProto = (g.WeakMap as typeof WeakMap | undefined)?.prototype as (WeakMap<object, unknown> & { getOrInsertComputed?: unknown }) | undefined;
  if (weakMapProto && typeof weakMapProto.getOrInsertComputed !== 'function') {
    weakMapProto.getOrInsertComputed = function getOrInsertComputed(key: object, callback: (key: object) => unknown) {
      if (this.has(key)) return this.get(key);
      const value = callback(key);
      this.set(key, value);
      return value;
    };
  }

  const URLClass = g.URL as (typeof URL & { parse?: (url: string, base?: string) => URL | null }) | undefined;
  if (URLClass && typeof URLClass.parse !== 'function') {
    URLClass.parse = function parse(url: string, base?: string): URL | null {
      try {
        return new URLClass(url, base);
      } catch {
        return null;
      }
    };
  }

  const bytesProto = (g.Uint8Array as typeof Uint8Array | undefined)?.prototype as
    | (Uint8Array & {
        toHex?: () => string;
        setFromHex?: (hex: string) => { read: number; written: number };
        toBase64?: (options?: unknown) => string;
      })
    | undefined;
  if (bytesProto && typeof bytesProto.toHex !== 'function') {
    bytesProto.toHex = function toHex() {
      let out = '';
      for (const byte of this) out += byte.toString(16).padStart(2, '0');
      return out;
    };
  }
  if (bytesProto && typeof bytesProto.setFromHex !== 'function') {
    bytesProto.setFromHex = function setFromHex(hex: string) {
      const clean = String(hex).replace(/[^0-9a-fA-F]/g, '');
      const count = Math.min(this.length, Math.floor(clean.length / 2));
      for (let i = 0; i < count; i += 1) this[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
      return { read: count * 2, written: count };
    };
  }
  if (bytesProto && typeof bytesProto.toBase64 !== 'function') {
    bytesProto.toBase64 = function toBase64() {
      let binary = '';
      for (const byte of this) binary += String.fromCharCode(byte);
      return btoa(binary);
    };
  }
  const U8 = g.Uint8Array as (typeof Uint8Array & { fromBase64?: (value: string) => Uint8Array }) | undefined;
  if (U8 && typeof U8.fromBase64 !== 'function') {
    U8.fromBase64 = function fromBase64(value: string) {
      const binary = atob(String(value));
      const out = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
      return out;
    };
  }

  const abortSignal = g.AbortSignal as (typeof AbortSignal & { any?: (signals: AbortSignal[]) => AbortSignal }) | undefined;
  if (abortSignal && typeof abortSignal.any !== 'function') {
    abortSignal.any = function any(signals: AbortSignal[]) {
      const controller = new g.AbortController();
      for (const signal of signals) {
        if (signal.aborted) {
          controller.abort((signal as AbortSignal & { reason?: unknown }).reason);
          return controller.signal;
        }
      }
      for (const signal of signals) {
        signal.addEventListener(
          'abort',
          () => controller.abort((signal as AbortSignal & { reason?: unknown }).reason),
          { once: true },
        );
      }
      return controller.signal;
    };
  }

  const arrayBufferProto = (g.ArrayBuffer as typeof ArrayBuffer | undefined)?.prototype as
    | (ArrayBuffer & { transferToFixedLength?: () => ArrayBuffer; transfer?: () => ArrayBuffer })
    | undefined;
  if (arrayBufferProto && typeof arrayBufferProto.transferToFixedLength !== 'function') {
    arrayBufferProto.transferToFixedLength = function transferToFixedLength() {
      return this.slice(0);
    };
  }
  if (arrayBufferProto && typeof arrayBufferProto.transfer !== 'function') {
    arrayBufferProto.transfer = function transfer() {
      return this.slice(0);
    };
  }

  if (typeof g.structuredClone !== 'function') {
    g.structuredClone = function structuredClone<T>(value: T) {
      return cloneValue(value, new Map());
    };
  }

  if (typeof g.Iterator === 'undefined') {
    const iteratorProto = Object.getPrototypeOf(Object.getPrototypeOf([][Symbol.iterator]()));
    const IteratorCtor = function Iterator() {
      throw new TypeError('Iterator is an abstract class.');
    };
    IteratorCtor.prototype = iteratorProto;
    g.Iterator = IteratorCtor;
  }
  const iteratorProto = (g.Iterator as { prototype: { join?: unknown } }).prototype;
  if (iteratorProto && typeof iteratorProto.join !== 'function') {
    iteratorProto.join = function join(separator = ',') {
      return Array.from(this as unknown as Iterable<unknown>)
        .join(separator)
        .toString();
    };
  }

  const ReadableStreamCtor = g.ReadableStream as (typeof ReadableStream & { prototype: ReadableStream & Record<PropertyKey, unknown> }) | undefined;
  if (ReadableStreamCtor && typeof (ReadableStreamCtor.prototype as Record<PropertyKey, unknown>)[Symbol.asyncIterator] !== 'function') {
    (ReadableStreamCtor.prototype as Record<PropertyKey, unknown>)[Symbol.asyncIterator] = function asyncIterator(this: ReadableStream<unknown>) {
      const reader = this.getReader();
      return {
        next: () =>
          reader.read().then(({ done, value }: ReadableStreamReadResult<unknown>) =>
            done ? { done: true, value: undefined } : { done: false, value },
          ),
        return: () => {
          reader.releaseLock();
          return Promise.resolve({ done: true, value: undefined });
        },
        throw: (error: unknown) => {
          void reader.cancel(error).catch(() => undefined);
          return Promise.reject(error);
        },
      };
    };
  }
}

installPdfJsPolyfills();
