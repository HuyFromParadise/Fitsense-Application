import { ChevronDown, ChevronUp, Cpu, HelpCircle, ShieldCheck } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '../../../app/providers/ThemeProvider';
import { Card } from '../../../components/common';

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'steps',
    question: 'Ứng dụng đếm bước như thế nào khi tắt màn hình?',
    answer:
      'FitSense sử dụng cảm biến TYPE_STEP_COUNTER phần cứng của Android thông qua Foreground Service và Room SQLite, giúp tiết kiệm pin tối đa và tự xử lý khi thiết bị khởi động lại.',
  },
  {
    id: 'offline-sync',
    question: 'Dữ liệu bước chân & bài tập có bị mất khi mất mạng không?',
    answer:
      'Không. Mọi bản ghi hàng ngày và tọa độ GPS đều lưu cục bộ trên Room trước, sau đó SyncManager và WorkManager tự đồng bộ theo lô lên Spring Boot & PostgreSQL khi có kết nối mạng.',
  },
  {
    id: 'ai-coach',
    question: 'AI Coach hoạt động ra sao nếu không có kết nối Gemini Cloud?',
    answer:
      'Backend ưu tiên gọi Gemini REST API khi có GEMINI_API_KEY. Nếu khóa chưa cấu hình hoặc ngoại tuyến, FitSense tự chuyển sang Smart Engine đọc trực tiếp số bước, BMI và lịch sử bài tập thực tế của bạn.',
  },
  {
    id: 'challenges',
    question: 'Thử thách cộng đồng và Hộp thư thông báo cập nhật bằng cách nào?',
    answer:
      'Cả hai sử dụng Cloud Firestore với lắng nghe thời gian thực (onSnapshot), được bảo vệ bởi Firestore Security Rules xác thực UID và giới hạn dữ liệu hợp lệ.',
  },
];

export function HelpAboutScreen() {
  const { colors, spacing, typography } = useTheme();
  const [openId, setOpenId] = useState<string | null>('steps');

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl }}>
        {/* App Banner */}
        <Card>
          <Text style={[typography.title, { color: colors.primary }]}>FitSense</Text>
          <Text style={[typography.body, { color: colors.text, marginTop: 4 }]}>
            Nền tảng theo dõi vận động, phân tích chỉ số cơ thể, huấn luyện viên AI và thử thách cộng đồng theo thời gian thực.
          </Text>
          <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.xs }]}>
            Phiên bản ứng dụng: 1.0.0 · Nền tảng Android 8.0+
          </Text>
        </Card>

        {/* Architecture Stack */}
        <Card style={{ gap: spacing.xs }}>
          <View style={[styles.titleRow, { gap: spacing.xs, marginBottom: 4 }]}>
            <Cpu size={18} color={colors.primary} strokeWidth={2.2} />
            <Text style={[typography.heading, { color: colors.text }]}>Kiến trúc Công nghệ</Text>
          </View>
          <Text style={[typography.body, { color: colors.textMuted }]}>
            • Mobile: React Native 0.87, TypeScript, Native Kotlin Sensors + Room + WorkManager
          </Text>
          <Text style={[typography.body, { color: colors.textMuted }]}>
            • Backend: Spring Boot 4.1.2 (Java 21), MySQL 8.4, Flyway Migrations, Gemini AI Proxy
          </Text>
          <Text style={[typography.body, { color: colors.textMuted }]}>
            • Cloud & Realtime: Firebase Auth, Cloud Firestore, FCM Push, Performance Monitoring
          </Text>
        </Card>

        {/* FAQ Accordions */}
        <Card style={{ gap: spacing.sm }}>
          <View style={[styles.titleRow, { gap: spacing.xs }]}>
            <HelpCircle size={18} color={colors.primary} strokeWidth={2.2} />
            <Text style={[typography.heading, { color: colors.text }]}>Câu hỏi thường gặp (FAQ)</Text>
          </View>

          {FAQ_ITEMS.map(item => {
            const expanded = openId === item.id;
            return (
              <View
                key={item.id}
                style={[styles.faqItem, { borderColor: colors.border, paddingTop: spacing.sm }]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                  onPress={() => setOpenId(expanded ? null : item.id)}
                  style={styles.faqQuestionRow}>
                  <Text style={[typography.label, { color: colors.text, flex: 1, paddingRight: 8 }]}>
                    {item.question}
                  </Text>
                  {expanded ? (
                    <ChevronUp size={18} color={colors.primary} />
                  ) : (
                    <ChevronDown size={18} color={colors.textMuted} />
                  )}
                </Pressable>
                {expanded ? (
                  <Text style={[typography.body, { color: colors.textMuted, marginTop: 6 }]}>
                    {item.answer}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </Card>

        {/* Privacy Note */}
        <Card>
          <View style={[styles.titleRow, { gap: spacing.xs, marginBottom: 4 }]}>
            <ShieldCheck size={18} color={colors.success} strokeWidth={2.2} />
            <Text style={[typography.heading, { color: colors.text }]}>Bảo mật & Quyền riêng tư</Text>
          </View>
          <Text style={[typography.body, { color: colors.textMuted }]}>
            Mọi yêu cầu API đều mang Firebase ID Token Bearer. Dữ liệu Firestore được kiểm soát theo từng tài khoản bằng Firestore Security Rules.
          </Text>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  faqItem: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  faqQuestionRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
