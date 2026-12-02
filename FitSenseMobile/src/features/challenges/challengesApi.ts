import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  type QueryConstraint,
} from '@react-native-firebase/firestore';

import { LocalDb } from '../../services/native';
import { traceAsync } from '../../services/perf';
import { useAuthStore } from '../../stores/useAuthStore';
import { useTodayActivity } from '../../stores/useTodayActivity';
import { todayIsoDate } from '../../utils/date';
import type {
  ChallengeItem,
  ChallengeParticipant,
  ChallengeStatusFilter,
  CreateChallengeInput,
} from './types';

function toMillis(raw: any): number {
  if (!raw) return Date.now();
  if (typeof raw?.toMillis === 'function') return raw.toMillis();
  if (typeof raw === 'number') return raw;
  return Date.now();
}

function mapChallengeDoc(d: any): ChallengeItem {
  const data = typeof d.data === 'function' ? d.data() : d.data || {};
  return {
    id: d.id,
    title: data.title ?? 'Thử thách FitSense',
    description: data.description ?? '',
    targetSteps: Number(data.targetSteps ?? 50000),
    status: data.status === 'COMPLETED' ? 'COMPLETED' : 'ACTIVE',
    startDate: data.startDate ?? todayIsoDate(),
    endDate: data.endDate ?? todayIsoDate(),
    creatorUid: data.creatorUid ?? '',
    creatorName: data.creatorName ?? 'Runner',
    participantCount: Number(data.participantCount ?? 0),
    createdAtMs: toMillis(data.createdAt),
  };
}

function mapParticipantDoc(d: any): ChallengeParticipant {
  const data = typeof d.data === 'function' ? d.data() : d.data || {};
  return {
    uid: data.uid ?? d.id,
    displayName: data.displayName ?? 'Runner',
    steps: Number(data.steps ?? 0),
    distanceKm: Number(data.distanceKm ?? 0),
    updatedAtMs: toMillis(data.updatedAt),
    joinedAtMs: data.joinedAt ? toMillis(data.joinedAt) : undefined,
  };
}

function resolveUserInfo() {
  const user = useAuthStore.getState().user;
  if (!user?.uid) {
    throw new Error('Bạn cần đăng nhập để tham gia thử thách');
  }
  const displayName = (user.displayName || user.email?.split('@')[0] || 'FitSense Runner').slice(
    0,
    80,
  );
  return { uid: user.uid, displayName };
}

async function getTodayProgress(): Promise<{ steps: number; distanceKm: number }> {
  const storeState = useTodayActivity.getState();
  const roomToday = await LocalDb.getTodayActivity().catch(() => null);
  const rawSteps = Math.max(roomToday?.steps ?? 0, storeState.steps ?? 0);
  const rawDistanceM = Math.max(roomToday?.distanceM ?? 0, storeState.distanceM ?? 0);

  const steps = Math.min(500000, Math.max(0, Math.round(rawSteps)));
  const distanceKm = Math.min(500, Math.max(0, Number((rawDistanceM / 1000).toFixed(2))));
  return { steps, distanceKm };
}

function buildChallengesQuery(
  statusFilter: ChallengeStatusFilter,
  pageSize: number,
  cursorDoc?: any,
) {
  const db = getFirestore();
  const ref = collection(db, 'challenges');
  const constraints: QueryConstraint[] = [];
  if (statusFilter !== 'ALL') {
    constraints.push(where('status', '==', statusFilter));
  }
  constraints.push(orderBy('endDate', 'desc'));
  if (cursorDoc) {
    constraints.push(startAfter(cursorDoc));
  }
  constraints.push(limit(pageSize));
  return query(ref, ...constraints);
}

export const challengesApi = {
  subscribeFirstPage: (
    statusFilter: ChallengeStatusFilter,
    pageSize: number,
    onUpdate: (items: ChallengeItem[], lastDoc: any | null, hasMore: boolean) => void,
    onError?: (err: Error) => void,
  ): (() => void) => {
    const q = buildChallengesQuery(statusFilter, pageSize);
    return onSnapshot(
      q,
      snap => {
        const docs = snap?.docs ?? [];
        onUpdate(
          docs.map(mapChallengeDoc),
          docs.length > 0 ? docs[docs.length - 1] : null,
          docs.length >= pageSize,
        );
      },
      err => onError?.(err),
    );
  },

  fetchOlderPage: async (
    statusFilter: ChallengeStatusFilter,
    cursorDoc: any,
    pageSize = 20,
  ): Promise<{ items: ChallengeItem[]; lastDoc: any | null; hasMore: boolean }> => {
    const q = buildChallengesQuery(statusFilter, pageSize, cursorDoc);
    const snap = await getDocs(q);
    const docs = snap?.docs ?? [];
    return {
      items: docs.map(mapChallengeDoc),
      lastDoc: docs.length > 0 ? docs[docs.length - 1] : null,
      hasMore: docs.length >= pageSize,
    };
  },

  createChallenge: async (input: CreateChallengeInput): Promise<string> => {
    const { uid, displayName } = resolveUserInfo();
    const title = input.title.trim().slice(0, 100);
    if (title.length < 3) {
      throw new Error('Tên thử thách phải từ 3 ký tự trở lên');
    }
    const targetSteps = Math.min(500000, Math.max(500, Math.round(input.targetSteps)));
    const startDate = todayIsoDate();
    const endDate = /^\d{4}-\d{2}-\d{2}$/.test(input.endDate)
      ? input.endDate
      : todayIsoDate(new Date(Date.now() + 7 * 86400_000));

    return traceAsync(
      'challenge_create_trace',
      async () => {
        const db = getFirestore();
        const createdRef = await addDoc(collection(db, 'challenges'), {
          title,
          description: input.description.trim().slice(0, 300),
          targetSteps,
          status: 'ACTIVE',
          startDate,
          endDate,
          creatorUid: uid,
          creatorName: displayName,
          participantCount: 1,
          createdAt: serverTimestamp(),
        });

        const progress = await getTodayProgress();
        await setDoc(doc(db, 'challenges', createdRef.id, 'participants', uid), {
          uid,
          displayName,
          steps: progress.steps,
          distanceKm: progress.distanceKm,
          updatedAt: serverTimestamp(),
          joinedAt: serverTimestamp(),
        });

        return createdRef.id;
      },
      { target_steps: String(targetSteps) },
    );
  },

  subscribeChallengeDetail: (
    challengeId: string,
    onUpdate: (challenge: ChallengeItem | null) => void,
    onError?: (err: Error) => void,
  ): (() => void) => {
    const db = getFirestore();
    return onSnapshot(
      doc(db, 'challenges', challengeId),
      snap => {
        const exists =
          typeof snap?.exists === 'function' ? snap.exists() : Boolean((snap as any)?.exists);
        onUpdate(exists ? mapChallengeDoc(snap) : null);
      },
      err => onError?.(err),
    );
  },

  subscribeLeaderboard: (
    challengeId: string,
    onUpdate: (participants: ChallengeParticipant[]) => void,
    onError?: (err: Error) => void,
  ): (() => void) => {
    const db = getFirestore();
    const q = query(
      collection(db, 'challenges', challengeId, 'participants'),
      orderBy('steps', 'desc'),
      orderBy('updatedAt', 'desc'),
      limit(50),
    );
    return onSnapshot(
      q,
      snap => {
        const docs = snap?.docs ?? [];
        onUpdate(docs.map(mapParticipantDoc));
      },
      err => onError?.(err),
    );
  },

  joinOrSyncChallenge: async (challengeId: string): Promise<{ joinedNew: boolean; steps: number }> => {
    const { uid, displayName } = resolveUserInfo();
    return traceAsync(
      'challenge_sync_trace',
      async () => {
        const db = getFirestore();
        const participantRef = doc(db, 'challenges', challengeId, 'participants', uid);
        const existingSnap = await getDoc(participantRef);
        const alreadyJoined =
          typeof existingSnap?.exists === 'function'
            ? existingSnap.exists()
            : Boolean((existingSnap as any)?.exists);

        const progress = await getTodayProgress();

        if (!alreadyJoined) {
          await setDoc(participantRef, {
            uid,
            displayName,
            steps: progress.steps,
            distanceKm: progress.distanceKm,
            updatedAt: serverTimestamp(),
            joinedAt: serverTimestamp(),
          });

          const challengeRef = doc(db, 'challenges', challengeId);
          const challengeSnap = await getDoc(challengeRef);
          const challengeData =
            typeof challengeSnap?.data === 'function' ? challengeSnap.data() : undefined;
          const currentCount = Number(challengeData?.participantCount ?? 0);
          await updateDoc(challengeRef, {
            participantCount: Math.min(10000, currentCount + 1),
          });
          return { joinedNew: true, steps: progress.steps };
        }

        // Only update mutable score fields so joinedAt & uid stay immutable per firestore.rules
        await updateDoc(participantRef, {
          displayName,
          steps: progress.steps,
          distanceKm: progress.distanceKm,
          updatedAt: serverTimestamp(),
        });
        return { joinedNew: false, steps: progress.steps };
      },
      { challenge_id: challengeId },
    );
  },
};
