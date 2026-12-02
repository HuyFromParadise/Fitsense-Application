import { addDoc, getDoc, setDoc, updateDoc } from '@react-native-firebase/firestore';

import { useAuthStore } from '../../../stores/useAuthStore';
import { useTodayActivity } from '../../../stores/useTodayActivity';
import { challengesApi } from '../challengesApi';

jest.mock('../../../services/native', () => ({
  LocalDb: {
    getTodayActivity: jest.fn(async () => ({
      date: '2026-12-02',
      timezoneId: 'Asia/Ho_Chi_Minh',
      steps: 5200,
      distanceM: 3744,
      calories: 208,
      activeMinutes: 35,
      updatedAtMs: Date.now(),
      syncState: 'PENDING',
    })),
  },
}));

describe('challengesApi', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAuthStore.setState({
      isAuthenticated: true,
      initializing: false,
      token: 'mock-token',
      user: { uid: 'uid-runner-1', email: 'runner@fitsense.app', displayName: 'Kiet Runner' },
    });
    useTodayActivity.setState({ steps: 5200, distanceM: 3744 });
  });

  it('creates challenge with required Firestore fields and auto-joins creator', async () => {
    const newId = await challengesApi.createChallenge({
      title: 'Thử thách 50K tuần này',
      description: 'Cùng đi bộ 7 ngày liên tiếp',
      targetSteps: 50000,
      endDate: '2026-12-10',
    });

    expect(newId).toBe('new-id');
    expect(addDoc).toHaveBeenCalledTimes(1);
    const challengePayload = (addDoc as jest.Mock).mock.calls[0][1];
    expect(challengePayload).toMatchObject({
      title: 'Thử thách 50K tuần này',
      targetSteps: 50000,
      status: 'ACTIVE',
      creatorUid: 'uid-runner-1',
      participantCount: 1,
    });

    expect(setDoc).toHaveBeenCalledTimes(1);
    const participantPayload = (setDoc as jest.Mock).mock.calls[0][1];
    expect(participantPayload).toMatchObject({
      uid: 'uid-runner-1',
      displayName: 'Kiet Runner',
      steps: 5200,
    });
  });

  it('creates participant doc & increments participantCount by 1 on first join', async () => {
    (getDoc as jest.Mock)
      .mockResolvedValueOnce({ exists: () => false, data: () => undefined })
      .mockResolvedValueOnce({ exists: () => true, data: () => ({ participantCount: 4 }) });

    const res = await challengesApi.joinOrSyncChallenge('chal-1');
    expect(res).toEqual({ joinedNew: true, steps: 5200 });
    expect(setDoc).toHaveBeenCalledTimes(1);
    expect(updateDoc).toHaveBeenCalledWith(expect.anything(), { participantCount: 5 });
  });

  it('updates steps cleanly on repeat sync without resetting joinedAt', async () => {
    (getDoc as jest.Mock).mockResolvedValueOnce({
      exists: () => true,
      data: () => ({ uid: 'uid-runner-1', steps: 3000 }),
    });

    const res = await challengesApi.joinOrSyncChallenge('chal-1');
    expect(res).toEqual({ joinedNew: false, steps: 5200 });
    expect(setDoc).not.toHaveBeenCalled();
    expect(updateDoc).toHaveBeenCalledTimes(1);
    const updatePayload = (updateDoc as jest.Mock).mock.calls[0][1];
    expect(updatePayload.joinedAt).toBeUndefined();
    expect(updatePayload.steps).toBe(5200);
  });
});
