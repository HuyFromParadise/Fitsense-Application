export type ChallengeStatus = 'ACTIVE' | 'COMPLETED';
export type ChallengeStatusFilter = 'ALL' | ChallengeStatus;

export interface ChallengeItem {
  id: string;
  title: string;
  description: string;
  targetSteps: number;
  status: ChallengeStatus;
  startDate: string;
  endDate: string;
  creatorUid: string;
  creatorName: string;
  participantCount: number;
  createdAtMs: number;
}

export interface ChallengeParticipant {
  uid: string;
  displayName: string;
  steps: number;
  distanceKm: number;
  updatedAtMs: number;
  joinedAtMs?: number;
}

export interface CreateChallengeInput {
  title: string;
  description: string;
  targetSteps: number;
  endDate: string;
}
