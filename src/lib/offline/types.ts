import type { TournamentRules } from "@/lib/cricket/rules-schema";
import type {
  LineupPlayer,
  MatchContext,
  ScoringEvent,
} from "@/lib/cricket/scoring-reducer";

export interface QueuedScoringEvent {
  clientUuid: string;
  matchId: string;
  seq: number;
  scorerEpoch: number;
  synced: boolean;
  syncedAt: number | null;
  createdAt: number;
  archivedStale?: boolean;
  event: ScoringEvent;
}

export interface OfflineMatchSession {
  matchId: string;
  tournamentId: string;
  scorerEpoch: number;
  isStaleEpoch: boolean;
  currentServerEpoch: number | null;
  lastSyncedSeq: number;
  rules: TournamentRules;
  lineup: LineupPlayer[];
  context: MatchContext;
  teamAName?: string;
  teamBName?: string;
  updatedAt: number;
}

export interface OfflineQueueStatus {
  matchId: string;
  pendingCount: number;
  syncedCount: number;
  totalCount: number;
  lastSyncedSeq: number;
  nextSeq: number;
  scorerEpoch: number;
  isOnline: boolean;
  isStaleEpoch: boolean;
  currentServerEpoch: number | null;
  storagePersisted: boolean | null;
}

export interface StoragePersistenceResult {
  supported: boolean;
  persisted: boolean;
}

export interface MatchEventsBackupPayload {
  schemaVersion: 1;
  exportedAt: string;
  matchId: string;
  tournamentId: string | null;
  scorerEpoch: number;
  isStaleEpoch: boolean;
  lastSyncedSeq: number;
  pendingCount: number;
  totalEvents: number;
  rules: TournamentRules | null;
  lineup: LineupPlayer[];
  context: MatchContext | null;
  events: QueuedScoringEvent[];
}
