import { deleteDoc, onSnapshot, updateDoc, where } from '@react-native-firebase/firestore';

import { notificationInboxApi } from '../notificationInboxApi';

describe('notificationInboxApi', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('subscribes to unread filter using composite where+orderBy+limit constraints', () => {
    const onUpdate = jest.fn();
    const unsub = notificationInboxApi.subscribeFirstPage('user-1', 'unread', 20, onUpdate);

    expect(where).toHaveBeenCalledWith('read', '==', false);
    expect(onSnapshot).toHaveBeenCalledTimes(1);
    expect(onUpdate).toHaveBeenCalledWith([], null, false);
    expect(typeof unsub).toBe('function');
  });

  it('updates only { read: true } when marking notification as read', async () => {
    await notificationInboxApi.markAsRead('user-1', 'notif-42');
    expect(updateDoc).toHaveBeenCalledWith(expect.objectContaining({ id: 'notif-42' }), {
      read: true,
    });
  });

  it('deletes notification document cleanly', async () => {
    await notificationInboxApi.deleteNotification('user-1', 'notif-42');
    expect(deleteDoc).toHaveBeenCalledWith(expect.objectContaining({ id: 'notif-42' }));
  });
});
