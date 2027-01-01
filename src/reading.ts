import {
  readingEntries,
  withReadingNotes,
  type ReadingData,
  type ReadingPaper,
  type StudentExerciseCard,
} from 'crypto-lab-hidden-bit/experiments';
import readingList from './reading.json';

/** One record of src/reading.json, the page's Further reading list. That list is written into
 * index.html and README.md by scripts/reading-sync.mjs (npm run reading:write). */
export interface ReadingRecord {
  readonly label: string;
  readonly citation: string;
  readonly doi: string | null;
  readonly catalogId: string | null;
  readonly checkedUtc: string;
  readonly officialSource?: string;
  readonly linkLabel?: string;
  readonly noDoiReason?: string;
  readonly note: string;
}

export const READING_LIST: readonly ReadingRecord[] = readingList;

/** The Scope & sources panel and the Challenge card also point at papers from inside their own
 * panels. They name each paper by its DOI (or official source) in the Further reading list, with
 * the short name the card's links show. */

const EG = '10.1145/586110.586117';
const BLOM = '10.1007/3-540-39757-4_22';
const CPS = '10.1109/SECPRI.2003.1199337';
const DU = '10.1145/948109.948118';
const GURA = '10.1007/978-3-540-28632-5_9';
const SHORT_NAMES: Readonly<Record<string, string>> = {
  [EG]: 'Eschenauer and Gligor (ACM CCS 2002)',
  [BLOM]: 'Blom (EUROCRYPT 1984)',
  [CPS]: 'Chan, Perrig and Song (IEEE S&P 2003)',
  [DU]: 'Du, Deng, Han and Varshney (ACM CCS 2003)',
  [GURA]: 'Gura, Patel, Wander, Eberle and Shantz (CHES 2004)',
};

const keyOf = (record: ReadingRecord): string => record.doi ?? record.officialSource ?? '';

function paperFromList(key: string): ReadingPaper {
  const record = READING_LIST.find((entry) => keyOf(entry) === key);
  const short = SHORT_NAMES[key];
  if (!record || !short) throw new Error(`An exhibit cites ${key}, which is not in src/reading.json.`);
  return {
    ...(record.doi ? { doi: record.doi } : { url: record.officialSource }),
    cite: record.citation.replace(/\.$/, ''),
    short,
    library: record.catalogId ?? key,
    checkedUtc: record.checkedUtc,
  };
}

/** Exhibit id (an element id on the page) to the Further reading entries its panel cites, with the
 * panel's own sentence. The same sentences, each after its exhibit label, make up those entries'
 * notes in src/reading.json. */
export const EXHIBIT_NOTES = {
  'panel-why': [
    { paper: EG, why: 'The case for loading keys before deployment: one network-wide key is lost with any captured node, and a distinct key for every pair needs memory for n − 1 keys in each node. A random ring of k keys from a large pool sits between the two.' },
    { paper: BLOM, why: 'The other answer: each node stores a short column of a secret symmetric matrix and computes a key for any partner, with memory that the paper states is the least possible for its threshold.' },
    { paper: GURA, why: 'The “then and now” note’s figure: on an 8-bit Atmel ATmega128 at 8 MHz, a processor used on the Crossbow sensor motes, one secp160r1 point multiplication took 0.81 s, with 282 bytes of data memory and no cryptographic coprocessor; an RSA-1024 private-key operation took 10.99 s. Two 8-bit processors were measured, in 2004; the paper times the arithmetic, not a whole authenticated key exchange.' },
  ],
  'panel-deploy': [
    { paper: EG, why: 'The scheme as the exhibit runs it: rings drawn without replacement from a pool of P keys, shared-key discovery between neighbours, and the probability that two rings share a key, derived exactly in the paper’s appendix. The paper’s worked sentence says 75 keys from 10,000 give a probability of one half; the exact formula gives less than that, and the exhibit prints both.' },
  ],
  'panel-capture': [
    { paper: EG, why: 'Capture of an unshielded node reveals its whole ring, and with it every link elsewhere whose key is in that ring; the paper observes this in simulation rather than proving a bound.' },
    { paper: CPS, why: 'The measure the exhibit uses: the fraction of links between uncaptured nodes that the captured keys decrypt, for the basic scheme one minus the chance that a given key escaped every captured ring. The exhibit re-derives their Figure 2a value for 50 captures from the caption’s ring size and connection probability.' },
  ],
  'panel-blom': [
    { paper: BLOM, why: 'The construction: a public generator matrix whose every set of threshold-many columns is independent, a secret symmetric matrix, and a key for users i and j in row i, column j of a symmetric product. Fewer than the threshold of cooperating users learn nothing about other keys; that many learn all of them.' },
    { paper: DU, why: 'Blom’s scheme in the form used here: Vandermonde columns (1, s, s², …) generated from a node’s identifier, each node storing one row of the product with the secret matrix, and the name for the threshold behaviour — secure up to λ captured nodes, all keys exposed beyond.' },
  ],
  'panel-tradeoff': [
    { paper: CPS, why: 'Random key schemes reveal a fixed fraction of the network for a fixed number of captured nodes, whatever the network’s size, which is why the curve here depends on the number captured and not on n.' },
    { paper: DU, why: 'The comparison the exhibit draws: Blom’s scheme is perfect until its threshold and then fails completely, while random key rings degrade gradually; the paper’s multiple-space scheme is built to combine the two.' },
  ],
  challenge: [
    { paper: BLOM, why: 'Threshold-many captured users determine every key, and one fewer determine none: the two Blom exercises are exactly that statement.' },
    { paper: EG, why: 'Key identifiers are exchanged in the clear during shared-key discovery, so an attacker always knows which key protects a link and needs only to hold it.' },
  ],
} as const;

/** The exhibit names that head each note in the Further reading list. */
export const EXHIBIT_LABELS: Readonly<Record<keyof typeof EXHIBIT_NOTES, string>> = {
  'panel-why': 'Why predistribute',
  'panel-deploy': 'Rings and neighbours',
  'panel-capture': 'Node capture',
  'panel-blom': 'Blom’s threshold',
  'panel-tradeoff': 'The trade-off',
  challenge: 'Challenge',
};

const EXHIBIT_READING: ReadingData = {
  papers: Object.fromEntries(Object.keys(SHORT_NAMES).map((key) => [key, paperFromList(key)])),
  exhibits: EXHIBIT_NOTES,
  labels: EXHIBIT_LABELS,
};

export function withReading(id: keyof typeof EXHIBIT_NOTES, card: StudentExerciseCard): StudentExerciseCard {
  return withReadingNotes(EXHIBIT_READING, id, card);
}

/** The papers the exhibits cite, each with its exhibit notes. */
export function readingSources() {
  return readingEntries(EXHIBIT_READING);
}
