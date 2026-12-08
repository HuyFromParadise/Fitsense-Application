import { useHeaderHeight } from '@react-navigation/elements';
import { FlashList } from '@shopify/flash-list';
import type { FlashListRef } from '@shopify/flash-list';
import { Bot, Send, Sparkles, Trash2, User } from 'lucide-react-native';
import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '../../../app/providers/ThemeProvider';
import { Card } from '../../../components/common';
import { formatDistanceByUnit, useSettingsStore } from '../../../stores/useSettingsStore';
import { useAuthStore } from '../../../stores/useAuthStore';
import { tabularNums } from '../../../theme';
import { formatCount } from '../../../utils';
import { aiApi } from '../aiApi';
import type { AiChatMessage, AiMetricsSnapshot } from '../types';

const DEFAULT_SUGGESTIONS = [
  'Hôm nay tôi cần đi thêm bao nhiêu bước?',
  'Đánh giá chỉ số BMI và gợi ý tập luyện',
  'Lên kế hoạch chạy bộ 3 ngày tới',
];

const WELCOME_MSG: AiChatMessage = {
  id: 'welcome-msg',
  role: 'assistant',
  text: 'Xin chào! Tôi là FitSense AI Coach. Hãy hỏi tôi về số bước hôm nay, chỉ số BMI, hoặc lộ trình tập luyện phù hợp cho bạn.',
  source: 'system',
  createdAtMs: Date.now(),
};

const ChatBubble = memo(function ChatBubble({ item }: { item: AiChatMessage }) {
  const { colors, radius, spacing, typography } = useTheme();
  const isUser = item.role === 'user';

  return (
    <View
      style={[
        styles.bubbleRow,
        {
          justifyContent: isUser ? 'flex-end' : 'flex-start',
          marginBottom: spacing.sm,
        },
      ]}>
      {!isUser ? (
        <View
          style={[
            styles.avatarSmall,
            { backgroundColor: colors.primaryMuted, borderRadius: radius.pill },
          ]}>
          <Bot size={16} color={colors.primary} strokeWidth={2.2} />
        </View>
      ) : null}

      <View
        style={[
          styles.bubble,
          {
            backgroundColor: isUser ? colors.primary : colors.surface,
            borderColor: isUser ? colors.primary : colors.border,
            borderWidth: isUser ? 0 : 1,
            borderRadius: radius.lg,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm,
          },
        ]}>
        <Text
          style={[
            typography.body,
            { color: isUser ? colors.onPrimary : colors.text },
          ]}>
          {item.text}
        </Text>
        {!isUser && item.source && item.source !== 'system' ? (
          <Text
            style={[
              typography.caption,
              { color: colors.textMuted, marginTop: 4, fontSize: 11 },
            ]}>
            Nguồn: {item.source === 'gemini' ? 'Gemini AI' : 'FitSense Smart Engine'}
          </Text>
        ) : null}
      </View>

      {isUser ? (
        <View
          style={[
            styles.avatarSmall,
            { backgroundColor: colors.surfaceAlt, borderRadius: radius.pill },
          ]}>
          <User size={16} color={colors.text} strokeWidth={2.2} />
        </View>
      ) : null}
    </View>
  );
});

export function AiCoachChatScreen() {
  const { colors, radius, spacing, typography } = useTheme();
  const headerHeight = useHeaderHeight();
  const user = useAuthStore(state => state.user);
  const distanceUnit = useSettingsStore(state => state.distanceUnit);

  const listRef = useRef<FlashListRef<AiChatMessage>>(null);

  const [messages, setMessages] = useState<AiChatMessage[]>([WELCOME_MSG]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>(DEFAULT_SUGGESTIONS);
  const [snapshot, setSnapshot] = useState<AiMetricsSnapshot | null>(null);

  // Wait for FlashList to measure the newly appended row before scrolling.
  const scrollToBottom = useCallback((animated: boolean) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        listRef.current?.scrollToEnd({ animated });
      });
    });
  }, []);

  useEffect(() => {
    if (!user?.uid) return;
    return aiApi.subscribeChatMessages(user.uid, remoteMsgs => {
      if (remoteMsgs.length > 0) {
        setMessages(remoteMsgs);
      }
    });
  }, [user?.uid]);

  const lastMessageId = messages[messages.length - 1]?.id;

  useEffect(() => {
    if (messages.length <= 1) return;
    scrollToBottom(messages.length > 2);
  }, [lastMessageId, messages.length, scrollToBottom]);

  // Keep the latest message visible when the keyboard opens and resizes the list.
  useEffect(() => {
    const eventName = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    let timer: ReturnType<typeof setTimeout> | undefined;
    const subscription = Keyboard.addListener(eventName, () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(
        () => scrollToBottom(true),
        Platform.OS === 'ios' ? 280 : 60,
      );
    });
    return () => {
      if (timer) clearTimeout(timer);
      subscription.remove();
    };
  }, [scrollToBottom]);

  const sendMessage = useCallback(
    async (textToSend?: string) => {
      const content = (textToSend ?? input).trim();
      if (!content || sending) return;

      if (!textToSend) {
        setInput('');
      }

      const localUserMsg: AiChatMessage = {
        id: `local-u-${Date.now()}`,
        role: 'user',
        text: content,
        createdAtMs: Date.now(),
      };
      setMessages(prev => [...prev, localUserMsg]);
      setSending(true);

      if (user?.uid) {
        void aiApi.persistChatMessage(user.uid, 'user', content);
      }

      try {
        const res = await aiApi.chat(content);
        setSnapshot(res.metricsSnapshot);
        if (res.suggestions?.length) {
          setSuggestions(res.suggestions);
        }

        const localBotMsg: AiChatMessage = {
          id: `local-a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          source: res.source,
          createdAtMs: Date.now(),
        };
        setMessages(prev => [...prev, localBotMsg]);

        if (user?.uid) {
          void aiApi.persistChatMessage(user.uid, 'assistant', res.reply, res.source);
        }
      } finally {
        setSending(false);
      }
    },
    [input, sending, user?.uid],
  );

  const handleClear = useCallback(async () => {
    setMessages([WELCOME_MSG]);
    if (user?.uid) {
      await aiApi.clearChatHistory(user.uid);
    }
  }, [user?.uid]);

  return (
    <SafeAreaView
      edges={['bottom']}
      style={[styles.container, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior="padding"
        keyboardVerticalOffset={headerHeight}>
        {/* Live Metrics Context Strip */}
        <View
          style={[
            styles.contextBar,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
            },
          ]}>
          <View style={[styles.contextLeft, { gap: spacing.xs }]}>
            <Sparkles size={16} color={colors.primary} strokeWidth={2.2} />
            <Text style={[typography.caption, tabularNums, { color: colors.text }]}>
              {snapshot
                ? `Hôm nay: ${formatCount(snapshot.todaySteps)} bước · ${formatDistanceByUnit(snapshot.todayDistanceKm * 1000, distanceUnit)} · ${formatCount(snapshot.todayCalories)} kcal`
                : 'Trợ lý AI kết nối trực tiếp dữ liệu sức khỏe & Firestore Realtime'}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Xóa lịch sử trò chuyện"
            onPress={handleClear}
            style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, padding: 6 })}>
            <Trash2 size={18} color={colors.textMuted} strokeWidth={2} />
          </Pressable>
        </View>

        <View style={styles.listWrap}>
          <FlashList
            ref={listRef}
            data={messages}
            keyExtractor={item => item.id}
            renderItem={({ item }) => <ChatBubble item={item} />}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            onLoad={() => scrollToBottom(false)}
            contentContainerStyle={{
              padding: spacing.md,
              paddingBottom: spacing.lg,
            }}
          />
        </View>

        {/* Quick Prompt Chips */}
        <View
          style={[
            styles.suggestionsRow,
            { paddingHorizontal: spacing.md, gap: spacing.xs, marginBottom: spacing.xs },
          ]}>
          {suggestions.slice(0, 2).map(prompt => (
            <Pressable
              key={prompt}
              accessibilityRole="button"
              disabled={sending}
              onPress={() => sendMessage(prompt)}
              style={({ pressed }) => [
                styles.suggestionChip,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderRadius: radius.pill,
                  paddingHorizontal: spacing.sm,
                  paddingVertical: 6,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}>
              <Text numberOfLines={1} style={[typography.caption, { color: colors.primary }]}>
                {prompt}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* Input Composer */}
        <Card
          style={[
            styles.composerCard,
            {
              marginHorizontal: spacing.md,
              marginBottom: spacing.sm,
              padding: spacing.xs,
              gap: spacing.xs,
            },
          ]}>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder={sending ? 'AI Coach đang phân tích...' : 'Hỏi AI Coach về tập luyện, BMI...'}
            placeholderTextColor={colors.textMuted}
            editable={!sending}
            multiline
            style={[
              typography.body,
              styles.textInput,
              {
                color: colors.text,
                paddingHorizontal: spacing.sm,
                paddingVertical: spacing.xs,
              },
            ]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Gửi tin nhắn"
            disabled={sending || !input.trim()}
            onPress={() => sendMessage()}
            style={({ pressed }) => [
              styles.sendBtn,
              {
                backgroundColor:
                  sending || !input.trim() ? colors.surfaceAlt : colors.primary,
                borderRadius: radius.pill,
                opacity: pressed ? 0.8 : 1,
              },
            ]}>
            <Send
              size={18}
              color={sending || !input.trim() ? colors.textMuted : colors.onPrimary}
              strokeWidth={2.2}
            />
          </Pressable>
        </Card>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  contextBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  contextLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  listWrap: {
    flex: 1,
  },
  bubbleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  avatarSmall: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubble: {
    maxWidth: '78%',
  },
  suggestionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  suggestionChip: {
    borderWidth: 1,
    maxWidth: '48%',
  },
  composerCard: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  textInput: {
    flex: 1,
    maxHeight: 96,
    minHeight: 40,
  },
  sendBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
