// Default Bloom sizing: n = 5,000 entities/cell, target FPR p = 1%
// m = -n * ln(p) / (ln 2)^2 ≈ 47,925 -> 48,000 bits (6,000 bytes compact bitset)
// k = (m / n) * ln 2 ≈ 6.65 -> 7 hashes
export const DEFAULT_BLOOM_M = 48_000;
export const DEFAULT_BLOOM_K = 7;

const encoder = new TextEncoder();

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  if (!b64) return new Uint8Array(0);
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i]!.toString(16).padStart(2, "0");
  }
  return out;
}

/**
 * Privacy-preserving SHA-256(pepper || canonicalIri) digest.
 * Returns both hex key (for entity_refs) and Kirsch-Mitzenmacher double-hash indices.
 */
export async function hashEntity(
  canonicalIri: string,
  pepper: string,
  m: number = DEFAULT_BLOOM_M,
  k: number = DEFAULT_BLOOM_K
): Promise<{ hashHex: string; indices: number[] }> {
  const input = encoder.encode(`${pepper}|${canonicalIri}`);
  const digestBuf = await crypto.subtle.digest("SHA-256", input);
  const digest = new Uint8Array(digestBuf);
  const view = new DataView(digestBuf);

  // Extract two independent 32-bit unsigned ints for Kirsch-Mitzenmacher double hashing
  const h1 = view.getUint32(0, false);
  const rawH2 = view.getUint32(4, false);
  // Ensure h2 is non-zero and coprime-friendly so indices always spread across m
  const h2 = rawH2 === 0 ? 0x9e3779b1 : rawH2 | 1;

  const indices: number[] = new Array(k);
  for (let i = 0; i < k; i++) {
    // Unsigned 32-bit arithmetic prevents negative remainders
    const combined = (h1 + Math.imul(i, h2)) >>> 0;
    indices[i] = combined % m;
  }

  return {
    hashHex: bytesToHex(digest),
    indices,
  };
}

/**
 * Compact 1-bit Bloom Filter probe (O(k), zero allocations).
 */
export function testBitset(bitset: Uint8Array, indices: number[]): boolean {
  if (bitset.length === 0) return false;
  for (let i = 0; i < indices.length; i++) {
    const bit = indices[i]!;
    const byteIdx = bit >>> 3;
    const mask = 1 << (bit & 7);
    if (byteIdx >= bitset.length || (bitset[byteIdx]! & mask) === 0) {
      return false;
    }
  }
  return true;
}

export function emptyBitsetBase64(m: number = DEFAULT_BLOOM_M): string {
  return bytesToBase64(new Uint8Array(Math.ceil(m / 8)));
}

/**
 * 4-bit Counting Bloom Filter (2 counters packed per byte).
 * Supports safe entity additions & retractions with saturation at 15
 * (saturated counters are never decremented to preserve zero-false-negative safety).
 */
export class CountingBloomFilter {
  readonly m: number;
  readonly k: number;
  readonly counters: Uint8Array; // length = ceil(m / 2)

  constructor(m: number = DEFAULT_BLOOM_M, k: number = DEFAULT_BLOOM_K, counters?: Uint8Array) {
    this.m = m;
    this.k = k;
    const expectedLen = Math.ceil(m / 2);
    if (counters && counters.length === expectedLen) {
      this.counters = counters;
    } else {
      this.counters = new Uint8Array(expectedLen);
    }
  }

  static fromBase64(b64: string, m: number = DEFAULT_BLOOM_M, k: number = DEFAULT_BLOOM_K): CountingBloomFilter {
    if (!b64) return new CountingBloomFilter(m, k);
    return new CountingBloomFilter(m, k, base64ToBytes(b64));
  }

  toBase64(): string {
    return bytesToBase64(this.counters);
  }

  getCounter(bitIndex: number): number {
    const byteIdx = bitIndex >>> 1;
    const byte = this.counters[byteIdx] ?? 0;
    return (bitIndex & 1) === 0 ? byte & 0x0f : (byte >>> 4) & 0x0f;
  }

  private setCounter(bitIndex: number, value: number): void {
    const clamped = value < 0 ? 0 : value > 15 ? 15 : value;
    const byteIdx = bitIndex >>> 1;
    const current = this.counters[byteIdx] ?? 0;
    if ((bitIndex & 1) === 0) {
      this.counters[byteIdx] = (current & 0xf0) | clamped;
    } else {
      this.counters[byteIdx] = (current & 0x0f) | (clamped << 4);
    }
  }

  increment(indices: number[]): void {
    for (let i = 0; i < indices.length; i++) {
      const idx = indices[i]!;
      const curr = this.getCounter(idx);
      if (curr < 15) {
        this.setCounter(idx, curr + 1);
      }
    }
  }

  decrement(indices: number[]): void {
    for (let i = 0; i < indices.length; i++) {
      const idx = indices[i]!;
      const curr = this.getCounter(idx);
      // Do not decrement saturated counters (15) to avoid false negatives
      if (curr > 0 && curr < 15) {
        this.setCounter(idx, curr - 1);
      }
    }
  }

  has(indices: number[]): boolean {
    for (let i = 0; i < indices.length; i++) {
      if (this.getCounter(indices[i]!) === 0) {
        return false;
      }
    }
    return true;
  }

  /**
   * Compacts 4-bit counters into a 1-bit standard Bloom filter bitset for edge routing.
   */
  toCompactBitset(): Uint8Array {
    const bitset = new Uint8Array(Math.ceil(this.m / 8));
    for (let bit = 0; bit < this.m; bit++) {
      if (this.getCounter(bit) > 0) {
        bitset[bit >>> 3]! |= 1 << (bit & 7);
      }
    }
    return bitset;
  }

  toCompactBitsetBase64(): string {
    return bytesToBase64(this.toCompactBitset());
  }

  nonZeroBits(): number {
    let count = 0;
    for (let bit = 0; bit < this.m; bit++) {
      if (this.getCounter(bit) > 0) count++;
    }
    return count;
  }

  fillRatio(): number {
    return this.m === 0 ? 0 : this.nonZeroBits() / this.m;
  }

  estimatedFpr(entityCount: number): number {
    if (entityCount <= 0 || this.m <= 0) return 0;
    return Math.pow(1 - Math.exp((-this.k * entityCount) / this.m), this.k);
  }
}
