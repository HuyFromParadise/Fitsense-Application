import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  startAfter,
  updateDoc,
  where,
  type QueryConstraint,
} from '@react-native-firebase/firestore';

import { traceAsync } from '../../services/perf';

export interface NotificationInboxItem {
  id: string;
  title: string;
  body: string;
  type: string;
  read: boolean;
  createdAtMs: number;
  _rawDoc?: any;
}

export type InboxFilter = 'all' | 'unread';

function toMillis(raw: any): number {
  if (!raw) return Date.now();
  if (typeof raw?.toMillis === 'function') return raw.toMillis();
  if (typeof raw === 'number') return raw;
  return Date.now();
}

function mapDoc(d: any): NotificationInboxItem {
  const data = typeof d.data === 'function' ? d.data() : d.data || {};
  return {
    id: d.id,
    title: data.title ?? 'Thông báo FitSense',
    body: data.body ?? '',
    type: data.type ?? 'GENERAL',
    read: Boolean(data.read),
    createdAtMs: toMillis(data.createdAt),
    _rawDoc: d,
  };
}

function buildQuery(uid: string, filter: InboxFilter, pageSize: number, cursorDoc?: any) {
  const db = getFirestore();
  const ref = collection(db, 'users', uid, 'notifications');
  const constraints: QueryConstraint[] = [];
  if (filter === 'unread') {
    constraints.push(where('read', '==', false));
  }
  constraints.push(orderBy('createdAt', 'desc'));
  if (cursorDoc) {
    constraints.push(startAfter(cursorDoc));
  }
  constraints.push(limit(pageSize));
  return query(ref, ...constraints);
}

export const notificationInboxApi = {
  subscribeFirstPage: (
    uid: string,
    filter: InboxFilter,
    pageSize: number,
    onUpdate: (items: NotificationInboxItem[], lastDoc: any | null, hasMore: boolean) => void,
    onError?: (err: Error) => void,
  ): (() => void) => {
    const q = buildQuery(uid, filter, pageSize);
    return onSnapshot(
      q,
      snapshot => {
        const docs = snapshot?.docs ?? [];
        const items = docs.map(mapDoc);
        const lastDoc = docs.length > 0 ? docs[docs.length - 1] : null;
        onUpdate(items, lastDoc, docs.length >= pageSize);
      },
      error => {
        onError?.(error);
      },
    );
  },

  fetchOlderPage: async (
    uid: string,
    filter: InboxFilter,
    cursorDoc: any,
    pageSize = 20,
  ): Promise<{ items: NotificationInboxItem[]; lastDoc: any | null; hasMore: boolean }> => {
    return traceAsync(
      'notifications_inbox_paginate_trace',
      async () => {
        const q = buildQuery(uid, filter, pageSize, cursorDoc);
        const snap = await getDocs(q);
        const docs = snap?.docs ?? [];
        return {
          items: docs.map(mapDoc),
          lastDoc: docs.length > 0 ? docs[docs.length - 1] : null,
          hasMore: docs.length >= pageSize,
        };
      },
      { filter },
    );
  },

  markAsRead: async (uid: string, notificationId: string): Promise<void> => {
    const db = getFirestore();
    await updateDoc(doc(db, 'users', uid, 'notifications', notificationId), {
      read: true,
    });
  },

  markAllAsRead: async (uid: string, items: NotificationInboxItem[]): Promise<void> => {
    const unread = items.filter(item => !item.read);
    await Promise.all(
      unread.map(item => notificationInboxApi.markAsRead(uid, item.id)),
    );
  },

  deleteNotification: async (uid: string, notificationId: string): Promise<void> => {
    const db = getFirestore();
    await deleteDoc(doc(db, 'users', uid, 'notifications', notificationId));
  },
};
