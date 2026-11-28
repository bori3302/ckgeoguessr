/** Plain, serializable leaderboard props (server page -> client component). */

export interface LbChallenge {
  id: number;
  index: number;
  title: string;
  date: string; // YYYY-MM-DD
  isFinale: boolean;
  participants: number;
}

export interface LbCell {
  lp: number;
  rank: number | null;
  tied: boolean;
  raw: number | null;
  roundsPlayed: number;
  b5k: number;
  bSniper: number;
  bCons: number;
  dropped: boolean;
  dnf: boolean;
  dq: boolean;
}

export interface LbRow {
  playerId: number;
  name: string;
  slug: string;
  avatarUrl: string | null;
  rank: number;
  tied: boolean;
  prevRank: number | null;
  totalPoints: number;
  totalBeforeDrops: number;
  droppedPoints: number;
  droppedLabel: string;
  rawCounted: number;
  wins: number;
  podiums: number;
  top10s: number;
  played: number;
  closed: number;
  dnfs: number;
  avgPlacement: number | null;
  bestFinish: number | null;
  bestFinishLabel: string | null;
  avgRaw: number | null;
  bestRaw: number | null;
  avgRound: number | null;
  fiveKRounds: number;
  bonus5k: number;
  bonusSniper: number;
  bonusConsistency: number;
  bonusTotal: number;
  finaleRank: number | null;
  finalePoints: number | null;
  /** Aligned with LbData.challenges. */
  cells: LbCell[];
}

export interface LbData {
  seasonNumber: number;
  challenges: LbChallenge[];
  rows: LbRow[];
  dropCount: number;
  dropsFinal: boolean;
  hasFinale: boolean;
}
