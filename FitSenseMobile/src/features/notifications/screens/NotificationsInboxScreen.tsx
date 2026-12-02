import { FlashList } from '@shopify/flash-list';
import { Bell, CheckCheck, CircleDot, Trash2 } from 'lucide-react-native';
import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '../../../app/providers/ThemeProvider';
import { Button, Card, EmptyState, Loading } from '../../../components/common';
import { useAuthStore } from '../../../stores/useAuthStore';
import {
  notificationInboxApi,
  type InboxFilter,
  type NotificationInboxItem,
} from '../notificationInboxApi';

const PAGE_SIZE = 20;

const NotificationRow = memo(function NotificationRow({
  item,
  onMarkRead,
  onDelete,
}: {
  item: NotificationInboxItem;
  onMarkRead: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const { colors, radius, spacing, typography } = useTheme();
  const dateLabel = new Date(item.createdAtMs).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <Pressable onPress={() => (!item.read ? onMarkRead(item.id) : undefined)}>
      <Card
        style={{
          marginBottom: spacing.sm,
          borderColor: item.read ? colors.border : colors.primary,
          backgroundColor: item.read ? colors.surface : colors.surfaceAlt,
        }}>
        <View style={styles.rowHeader}>
          <View style={[styles.titleWrap, { gap: spacing.xs }]}>
            {!item.read ? (
              <CircleDot size={14} color={colors.primary} strokeWidth={2.5} />
            ) : (
              <Bell size={14} color={colors.textMuted} strokeWidth={2} />
            )}
            <Text style={[typography.label, { color: colors.text, flex: 1 }]}>
              {item.title}
            </Text>
          </View>
          <Pressable
            accessibilityLabel="Xóa thông báo"
            hitSlop={8}
            onPress={() => onDelete(item.id)}
            style={[styles.iconBtn, { borderRadius: radius.sm }]}>
            <Trash2 size={16} color={colors.textMuted} />
          </Pressable>
        </View>

        <Text style={[typography.body, { color: colors.textMuted, marginTop: 4 }]}>
          {item.body}
        </Text>

        <View style={[styles.footerRow, { marginTop: spacing.xs }]}>
          <Text style={[typography.caption, { color: colors.textMuted }]}>
            {dateLabel} · {item.type}
          </Text>
          {!item.read ? (
            <Text style={[typography.caption, { color: colors.primary, fontWeight: '600' }]}>
              Chạm để đánh dấu đã đọc
            </Text>
          ) : null}
        </View>
      </Card>
    </Pressable>
  );
});

export function NotificationsInboxScreen() {
  const { colors, radius, spacing, typography } = useTheme();
  const uid = useAuthStore(s => s.user?.uid);
  const [filter, setFilter] = useState<InboxFilter>('all');
  const [liveItems, setLiveItems] = useState<NotificationInboxItem[]>([]);
  const [olderItems, setOlderItems] = useState<NotificationInboxItem[]>([]);
  const [lastCursor, setLastCursor] = useState<any | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!uid) {
      setLiveItems([]);
      setOlderItems([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setOlderItems([]);
    setLastCursor(null);

    const unsubscribe = notificationInboxApi.subscribeFirstPage(
      uid,
      filter,
      PAGE_SIZE,
      (items, cursor, more) => {
        setLiveItems(items);
        setLastCursor(cursor);
        setHasMore(more);
        setLoading(false);
      },
      err => {
        setErrorMsg(err?.message ?? 'Không thể tải hộp thư thông báo.');
        setLoading(false);
      },
    );

    return () => unsubscribe();
  }, [uid, filter]);

  const combinedItems = useMemo(() => {
    const seen = new Set(liveItems.map(i => i.id));
    return [...liveItems, ...olderItems.filter(i => !seen.has(i.id))];
  }, [liveItems, olderItems]);

  const unreadCount = useMemo(
    () => combinedItems.filter(i => !i.read).length,
    [combinedItems],
  );

  const handleLoadMore = useCallback(async () => {
    if (!uid || !lastCursor || !hasMore || loadingMore) return;
    setLoadingMore(true);
    try {
      const next = await notificationInboxApi.fetchOlderPage(uid, filter, lastCursor, PAGE_SIZE);
      setOlderItems(prev => [...prev, ...next.items]);
      setLastCursor(next.lastDoc);
      setHasMore(next.hasMore);
    } finally {
      setLoadingMore(false);
    }
  }, [uid, lastCursor, hasMore, loadingMore, filter]);

  const handleMarkRead = useCallback(
    (id: string) => {
      if (!uid) return;
      notificationInboxApi.markAsRead(uid, id).catch(() => {});
    },
    [uid],
  );

  const handleDelete = useCallback(
    (id: string) => {
      if (!uid) return;
      notificationInboxApi.deleteNotification(uid, id).catch(() => {});
    },
    [uid],
  );

  const handleMarkAll = useCallback(() => {
    if (!uid) return;
    notificationInboxApi.markAllAsRead(uid, combinedItems).catch(() => {});
  }, [uid, combinedItems]);

  if (loading) {
    return <Loading message="Đang đồng bộ hộp thư thông báo..." />;
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]} edges={['bottom']}>
      <View style={[styles.topBar, { paddingHorizontal: spacing.md, paddingTop: spacing.sm, gap: spacing.sm }]}>
        <View style={[styles.filterRow, { gap: spacing.xs }]}>
          {(
            [
              { key: 'all', label: 'Tất cả' },
              { key: 'unread', label: `Chưa đọc (${unreadCount})` },
            ] as const
          ).map(opt => {
            const active = filter === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => setFilter(opt.key)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.primary : colors.surface,
                    borderColor: active ? colors.primary : colors.border,
                    borderRadius: radius.pill,
                  },
                ]}>
                <Text
                  style={[
                    typography.label,
                    { color: active ? colors.onPrimary : colors.textMuted },
                  ]}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {unreadCount > 0 ? (
          <Pressable
            onPress={handleMarkAll}
            style={[styles.markAllBtn, { gap: 4 }]}>
            <CheckCheck size={16} color={colors.primary} />
            <Text style={[typography.label, { color: colors.primary }]}>Đọc tất cả</Text>
          </Pressable>
        ) : null}
      </View>

      {errorMsg ? (
        <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.xs }}>
          <Text style={[typography.caption, { color: colors.danger }]}>{errorMsg}</Text>
        </View>
      ) : null}

      <FlashList
        data={combinedItems}
        keyExtractor={item => item.id}
        contentContainerStyle={{
          padding: spacing.md,
          paddingBottom: spacing.xl,
        }}
        renderItem={({ item }) => (
          <NotificationRow item={item} onMarkRead={handleMarkRead} onDelete={handleDelete} />
        )}
        ListEmptyComponent={
          <EmptyState
            title="Hộp thư trống"
            message="Thông báo thành tích mục tiêu, báo cáo tuần và nhắc nhở sẽ hiển thị theo thời gian thực tại đây."
          />
        }
        ListFooterComponent={
          hasMore ? (
            loadingMore ? (
              <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.md }} />
            ) : (
              <Button
                title="Tải thông báo cũ hơn"
                variant="secondary"
                onPress={handleLoadMore}
                style={{ marginTop: spacing.sm }}
              />
            )
          ) : null
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
  },
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  titleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  iconBtn: {
    padding: 4,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
