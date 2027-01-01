/**
 * Review K1 (2027-01-01): what "equal memory" compares, in bits and bytes.
 *
 * Exhibit 05 gives both schemes m slots: an Eschenauer–Gligor ring of m pool keys, and a Blom
 * column of m = λ + 1 field elements. A slot count is not a byte count. Under stated parameters:
 *
 *   EG secret storage     m keys × keyBits          (keyBits is an assumption: the pool keys'
 *                                                    length is not fixed by the scheme)
 *   EG discovery data     m identifiers × ⌈log2 P⌉   (stored, and broadcast in the clear — EG §2.1)
 *   Blom secret storage   m elements × bits(p − 1)   (elements of F_p, packed)
 *   Blom public data      its own identifier, one element of F_p; a neighbour sends its identifier
 *   link key              keyBits for EG; bits(p − 1) for Blom — a 31-bit key when p = 2^31 − 1
 *   Blom at keyBits       a field of at least keyBits bits makes every slot keyBits wide
 *   work per link         EG: merge two sorted lists, at most 2m − 1 comparisons;
 *                         Blom: Horner's rule, λ multiplications and λ additions mod p
 */
export const bitLength = (x: bigint): number => (x <= 0n ? 0 : x.toString(2).length);

export interface StorageCompare {
  readonly m: number;
  readonly P: number;
  readonly p: string;
  readonly keyBits: number;
  readonly egIdBits: number;
  readonly blomElementBits: number;
  readonly egSecretBits: number;
  readonly egDiscoveryBits: number;
  readonly blomSecretBits: number;
  readonly blomPublicBits: number;
  readonly egLinkKeyBits: number;
  readonly blomLinkKeyBits: number;
  readonly blomSecretBitsAtKeyLength: number;
  readonly egComparisons: number;
  readonly blomMultiplications: number;
}

export function storageCompare(m: number, P: number, p: bigint, keyBits = 128): StorageCompare {
  const egIdBits = bitLength(BigInt(P - 1));
  const blomElementBits = bitLength(p - 1n);
  const lambda = m - 1;
  return {
    m, P, p: String(p), keyBits, egIdBits, blomElementBits,
    egSecretBits: m * keyBits,
    egDiscoveryBits: m * egIdBits,
    blomSecretBits: (lambda + 1) * blomElementBits,
    blomPublicBits: blomElementBits,
    egLinkKeyBits: keyBits,
    blomLinkKeyBits: blomElementBits,
    blomSecretBitsAtKeyLength: (lambda + 1) * Math.max(keyBits, blomElementBits),
    egComparisons: 2 * m - 1,
    blomMultiplications: lambda,
  };
}

/** Bits as "N bits (B bytes)", bytes rounded up. */
export const bitsAndBytes = (bits: number): string => `${bits.toLocaleString('en-US')} bits (${Math.ceil(bits / 8).toLocaleString('en-US')} bytes)`;
