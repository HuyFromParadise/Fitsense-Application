package com.example.fitsense.ai.service;

import com.example.fitsense.activity.dto.DailyActivityResponse;
import com.example.fitsense.activity.service.ActivityService;
import com.example.fitsense.ai.dto.AiChatRequest;
import com.example.fitsense.ai.dto.AiChatResponse;
import com.example.fitsense.ai.dto.AiInsightsResponse;
import com.example.fitsense.analytics.dto.PeriodAnalyticsResponse;
import com.example.fitsense.analytics.service.AnalyticsService;
import com.example.fitsense.common.security.CurrentUser;
import com.example.fitsense.exercise.dto.ExerciseSummaryResponse;
import com.example.fitsense.exercise.service.ExerciseService;
import com.example.fitsense.goal.dto.GoalResponse;
import com.example.fitsense.goal.entity.GoalType;
import com.example.fitsense.goal.service.GoalService;
import com.example.fitsense.user.dto.UserResponse;
import com.example.fitsense.user.service.UserService;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Provides personalized AI fitness coaching and predictive analytics insights
 * grounded in live user telemetry (steps, BMI, goals, and recent exercises).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AiService {

    private static final int DEFAULT_STEP_GOAL = 8000;

    private final UserService userService;
    private final ActivityService activityService;
    private final GoalService goalService;
    private final AnalyticsService analyticsService;
    private final ExerciseService exerciseService;
    private final GeminiClient geminiClient;
    private final JsonMapper jsonMapper;
    private final Clock clock;

    public AiChatResponse chat(CurrentUser authUser, AiChatRequest request) {
        UserResponse user = userService.getOrCreateCurrentUser(authUser);
        DailyActivityResponse today = activityService.getDaily(authUser, null, request.timezoneId());
        List<GoalResponse> activeGoals = goalService.listActive(authUser);
        List<ExerciseSummaryResponse> recentExercises = exerciseService
                .listSessions(authUser, null, PageRequest.of(0, 3))
                .items();

        int stepTarget = activeStepTarget(activeGoals);
        AiChatResponse.MetricsSnapshot snapshot = AiChatResponse.MetricsSnapshot.builder()
                .todaySteps(today.steps())
                .todayDistanceKm(round2(today.distanceM() / 1000.0))
                .todayCalories(Math.round(today.calories()))
                .bmi(user.bmi())
                .fitnessLevel(user.fitnessLevel())
                .build();

        String prompt = buildChatPrompt(user, today, stepTarget, recentExercises, request.message());
        Optional<String> aiText = geminiClient.generateText(prompt);

        String reply = aiText.orElseGet(
                () -> buildFallbackChatReply(user, today, stepTarget, recentExercises, request.message()));
        String source = aiText.isPresent() ? "gemini" : "smart-engine";

        List<String> suggestions = List.of(
                "Hôm nay tôi cần đi thêm bao nhiêu bước?",
                "Đánh giá chỉ số BMI và gợi ý tập luyện",
                "Lên kế hoạch chạy bộ 3 ngày tới"
        );

        return AiChatResponse.builder()
                .reply(reply)
                .suggestions(suggestions)
                .source(source)
                .metricsSnapshot(snapshot)
                .generatedAt(Instant.now(clock))
                .build();
    }

    public AiInsightsResponse getInsights(CurrentUser authUser, String period, String timezoneId) {
        boolean monthly = "monthly".equalsIgnoreCase(period);
        PeriodAnalyticsResponse analytics = monthly
                ? analyticsService.getMonthlyAnalytics(authUser, null, timezoneId)
                : analyticsService.getWeeklyAnalytics(authUser, null, timezoneId);
        List<GoalResponse> activeGoals = goalService.listActive(authUser);
        UserResponse user = userService.getOrCreateCurrentUser(authUser);

        int dailyTarget = activeStepTarget(activeGoals);
        long totalPeriodDays = ChronoUnit.DAYS.between(analytics.periodStart(), analytics.periodEnd()) + 1;
        LocalDate today = LocalDate.now(clock);
        long elapsedDays = Math.max(1L, Math.min(totalPeriodDays,
                ChronoUnit.DAYS.between(analytics.periodStart(), today) + 1));

        double currentPace = analytics.totalSteps() > 0
                ? (double) analytics.totalSteps() / elapsedDays
                : analytics.averageStepsPerDay();
        long projectedTotalSteps = Math.round(currentPace * totalPeriodDays);
        long targetTotalSteps = (long) dailyTarget * totalPeriodDays;
        int predictionPct = targetTotalSteps > 0
                ? (int) Math.min(100, Math.round((projectedTotalSteps * 100.0) / targetTotalSteps))
                : 0;

        GoalType recType = GoalType.DAILY_STEPS;
        double recTarget = computeRecommendedDailySteps(currentPace, dailyTarget);
        String recReason = currentPace >= dailyTarget
                ? "Bạn đang vượt mục tiêu đều đặn; tăng nhẹ ~10% giúp cải thiện sức bền tim mạch."
                : "Điều chỉnh mục tiêu vừa sức theo nhịp thực tế hiện tại để duy trì thói quen 7 ngày liên tiếp.";

        String prompt = buildInsightsPrompt(user, monthly ? "monthly" : "weekly",
                analytics, dailyTarget, predictionPct, projectedTotalSteps, recTarget);
        Optional<String> aiJsonText = geminiClient.generateText(prompt);

        if (aiJsonText.isPresent()) {
            AiInsightsResponse parsed = parseGeminiInsights(
                    aiJsonText.get(), monthly ? "monthly" : "weekly",
                    predictionPct, projectedTotalSteps, recType, recTarget, recReason);
            if (parsed != null) {
                return parsed;
            }
        }

        return buildFallbackInsights(
                monthly ? "monthly" : "weekly",
                analytics,
                dailyTarget,
                predictionPct,
                projectedTotalSteps,
                recType,
                recTarget,
                recReason
        );
    }

    private String buildChatPrompt(
            UserResponse user,
            DailyActivityResponse today,
            int stepTarget,
            List<ExerciseSummaryResponse> recentExercises,
            String userMessage
    ) {
        StringBuilder exSummary = new StringBuilder();
        for (ExerciseSummaryResponse ex : recentExercises) {
            double km = ex.metrics() != null ? ex.metrics().distanceM() / 1000.0 : 0.0;
            double kcal = ex.metrics() != null ? ex.metrics().calories() : 0.0;
            exSummary.append(String.format(Locale.US, "- %s (%.2f km, %.0f kcal)\n",
                    ex.type(), km, kcal));
        }

        return """
                Bạn là FitSense AI Coach — huấn luyện viên sức khỏe cá nhân thân thiện, ngắn gọn (tối đa 5 câu tiếng Việt).
                Dữ liệu thật của người dùng:
                - Tên: %s | BMI: %s | Mức độ: %s
                - Hôm nay: %d bước / mục tiêu %d bước (%.2f km, %.0f kcal, %d phút vận động)
                - Buổi tập gần đây:
                %s
                Câu hỏi người dùng: "%s"
                Hãy trả lời thực tế, bám sát đúng các con số trên, không bịa số liệu khác.
                """.formatted(
                user.displayName() != null ? user.displayName() : "Bạn",
                user.bmi() != null ? user.bmi() : "chưa có",
                user.fitnessLevel() != null ? user.fitnessLevel() : "chưa rõ",
                today.steps(),
                stepTarget,
                today.distanceM() / 1000.0,
                today.calories(),
                today.activeMinutes(),
                exSummary.isEmpty() ? "- Chưa có buổi tập GPS nào gần đây" : exSummary.toString(),
                userMessage
        );
    }

    private String buildFallbackChatReply(
            UserResponse user,
            DailyActivityResponse today,
            int stepTarget,
            List<ExerciseSummaryResponse> recentExercises,
            String question
    ) {
        String lower = question.toLowerCase(Locale.ROOT);
        int remaining = Math.max(0, stepTarget - today.steps());

        if (lower.contains("bmi") || lower.contains("cân nặng") || lower.contains("chiều cao")) {
            if (user.bmi() == null) {
                return "Hiện hồ sơ của bạn chưa có đủ chiều cao và cân nặng để tính BMI. Bạn hãy vào tab Cá nhân cập nhật hai chỉ số này, đồng thời duy trì mục tiêu "
                        + stepTarget + " bước mỗi ngày (hôm nay bạn đã đạt " + today.steps() + " bước).";
            }
            String category = user.bmi() < 18.5 ? "thiếu cân"
                    : user.bmi() < 25.0 ? "bình thường"
                    : user.bmi() < 30.0 ? "thừa cân" : "cần giảm cân tích cực";
            return String.format(Locale.US,
                    "Chỉ số BMI hiện tại của bạn là %.1f (%s). Hôm nay bạn đã đi %d/%d bước (%.0f kcal). "
                            + "Gợi ý: kết hợp 30 phút đi bộ nhanh hoặc chạy nhẹ %s.",
                    user.bmi(), category, today.steps(), stepTarget, today.calories(),
                    remaining > 0 ? "để hoàn thành " + remaining + " bước còn lại" : "để duy trì phong độ");
        }

        if (lower.contains("bước") || lower.contains("hôm nay") || lower.contains("mục tiêu")) {
            if (remaining == 0) {
                return String.format(Locale.US,
                        "Tuyệt vời! Hôm nay bạn đã đạt %d bước (vượt mục tiêu %d bước) và đốt %.0f kcal. Hãy giãn cơ nhẹ 5–10 phút để phục hồi nhé.",
                        today.steps(), stepTarget, today.calories());
            }
            int estimatedMin = Math.max(5, (int) Math.ceil(remaining / 100.0));
            return String.format(Locale.US,
                    "Hôm nay bạn đã ghi nhận %d / %d bước (%.2f km). Bạn chỉ cần thêm %d bước nữa — tương đương khoảng %d phút đi bộ nhanh!",
                    today.steps(), stepTarget, today.distanceM() / 1000.0, remaining, estimatedMin);
        }

        String recentLine = recentExercises.isEmpty()
                ? "Bạn chưa ghi buổi tập GPS nào gần đây — thử mở tab Tập luyện cho một buổi đi bộ 20 phút."
                : String.format(Locale.US, "Buổi gần nhất của bạn là %s (%.2f km).",
                recentExercises.get(0).type(),
                recentExercises.get(0).metrics() != null ? recentExercises.get(0).metrics().distanceM() / 1000.0 : 0.0);

        return String.format(Locale.US,
                "Tổng quan hôm nay: %d/%d bước (%.0f kcal). %s Gợi ý 3 ngày tới: xen kẽ 1 ngày đi bộ nhanh 30 phút, 1 ngày chạy nhẹ hoặc đạp xe, và 1 ngày vận động phục hồi.",
                today.steps(), stepTarget, today.calories(), recentLine);
    }

    private String buildInsightsPrompt(
            UserResponse user,
            String period,
            PeriodAnalyticsResponse analytics,
            int dailyTarget,
            int predictionPct,
            long projectedTotalSteps,
            double recommendedDailySteps
    ) {
        long prevSteps = analytics.previous() != null ? analytics.previous().totalSteps() : 0L;
        return """
                Hãy phân tích dữ liệu vận động (%s) của người dùng FitSense và trả về ĐÚNG JSON hợp lệ (không markdown ```):
                {
                  "summary": "2 câu tiếng Việt tóm tắt tiến độ hiện tại",
                  "trendAssessment": "1 câu so sánh với kỳ trước",
                  "actionTips": ["Mẹo 1 ngắn gọn", "Mẹo 2 ngắn gọn", "Mẹo 3 ngắn gọn"],
                  "goalReason": "1 câu giải thích vì sao nên chọn mục tiêu mới"
                }
                Số liệu thật:
                - Tổng bước kỳ này: %d | Trung bình/ngày: %.1f | Quãng đường: %.2f km | Calo: %.0f | Số buổi tập: %d
                - Tổng bước kỳ trước: %d
                - Mục tiêu ngày hiện tại: %d bước | Dự đoán đạt mục tiêu kỳ này: %d%% (~%d bước)
                - Mức vận động: %s | BMI: %s | Đề xuất bước mới: %.0f
                """.formatted(
                period,
                analytics.totalSteps(),
                analytics.averageStepsPerDay(),
                analytics.totalDistanceM() / 1000.0,
                analytics.totalCalories(),
                analytics.totalExerciseCount(),
                prevSteps,
                dailyTarget,
                predictionPct,
                projectedTotalSteps,
                user.fitnessLevel() != null ? user.fitnessLevel() : "intermediate",
                user.bmi() != null ? user.bmi() : "N/A",
                recommendedDailySteps
        );
    }

    private AiInsightsResponse parseGeminiInsights(
            String rawText,
            String period,
            int predictionPct,
            long projectedTotalSteps,
            GoalType recType,
            double recTarget,
            String defaultReason
    ) {
        try {
            String cleaned = rawText.trim();
            if (cleaned.startsWith("```")) {
                int firstNewline = cleaned.indexOf('\n');
                int lastFence = cleaned.lastIndexOf("```");
                if (firstNewline > 0 && lastFence > firstNewline) {
                    cleaned = cleaned.substring(firstNewline + 1, lastFence).trim();
                }
            }
            JsonNode node = jsonMapper.readTree(cleaned);
            String summary = node.path("summary").asString("").trim();
            String trend = node.path("trendAssessment").asString("").trim();
            String goalReason = node.path("goalReason").asString(defaultReason).trim();
            List<String> tips = new java.util.ArrayList<>();
            if (node.path("actionTips").isArray()) {
                for (JsonNode t : node.path("actionTips")) {
                    String s = t.asString("").trim();
                    if (!s.isEmpty()) tips.add(s);
                }
            }
            if (summary.isEmpty() || trend.isEmpty()) {
                return null;
            }
            if (tips.isEmpty()) {
                tips = defaultTips(recTarget);
            }
            return AiInsightsResponse.builder()
                    .period(period)
                    .summary(summary)
                    .trendAssessment(trend)
                    .goalPredictionPercent(predictionPct)
                    .projectedTotalSteps(projectedTotalSteps)
                    .recommendedGoal(AiInsightsResponse.RecommendedGoal.builder()
                            .type(recType)
                            .targetValue(recTarget)
                            .reason(goalReason.isEmpty() ? defaultReason : goalReason)
                            .build())
                    .actionTips(tips)
                    .source("gemini")
                    .generatedAt(Instant.now(clock))
                    .build();
        } catch (Exception ex) {
            log.debug("Failed parsing Gemini JSON insights, falling back: {}", ex.getMessage());
            return null;
        }
    }

    private AiInsightsResponse buildFallbackInsights(
            String period,
            PeriodAnalyticsResponse analytics,
            int dailyTarget,
            int predictionPct,
            long projectedTotalSteps,
            GoalType recType,
            double recTarget,
            String recReason
    ) {
        String periodVi = "monthly".equals(period) ? "tháng này" : "tuần này";
        String prevVi = "monthly".equals(period) ? "tháng trước" : "tuần trước";
        long prevSteps = analytics.previous() != null ? analytics.previous().totalSteps() : 0L;

        String trend;
        if (prevSteps == 0 && analytics.totalSteps() == 0) {
            trend = "Chưa có dữ liệu bước chân so sánh với " + prevVi + "; hãy bắt đầu ghi nhận hoạt động hôm nay.";
        } else if (prevSteps == 0) {
            trend = String.format(Locale.US, "Khởi đầu tích cực: bạn đã tạo mốc %d bước mới so với %s.",
                    analytics.totalSteps(), prevVi);
        } else {
            long pctChange = Math.round(((analytics.totalSteps() - prevSteps) * 100.0) / prevSteps);
            trend = pctChange >= 0
                    ? String.format(Locale.US, "Tăng %d%% tổng số bước so với %s (%d vs %d bước).",
                            pctChange, prevVi, analytics.totalSteps(), prevSteps)
                    : String.format(Locale.US, "Giảm %d%% so với %s (%d vs %d bước) — nên chia nhỏ quãng đi bộ trong ngày.",
                            Math.abs(pctChange), prevVi, analytics.totalSteps(), prevSteps);
        }

        String summary = String.format(Locale.US,
                "Trong %s bạn đạt %d bước (trung bình %.0f bước/ngày, %.2f km, %.0f kcal) qua %d buổi tập. "
                        + "Theo nhịp hiện tại, dự đoán bạn sẽ hoàn thành khoảng %d%% mục tiêu kỳ (%d bước).",
                periodVi, analytics.totalSteps(), analytics.averageStepsPerDay(),
                analytics.totalDistanceM() / 1000.0, analytics.totalCalories(),
                analytics.totalExerciseCount(), predictionPct, projectedTotalSteps);

        return AiInsightsResponse.builder()
                .period(period)
                .summary(summary)
                .trendAssessment(trend)
                .goalPredictionPercent(predictionPct)
                .projectedTotalSteps(projectedTotalSteps)
                .recommendedGoal(AiInsightsResponse.RecommendedGoal.builder()
                        .type(recType)
                        .targetValue(recTarget)
                        .reason(recReason)
                        .build())
                .actionTips(defaultTips(recTarget))
                .source("smart-engine")
                .generatedAt(Instant.now(clock))
                .build();
    }

    private List<String> defaultTips(double recTarget) {
        return List.of(
                "Chia nhỏ mục tiêu: đi bộ 10–15 phút sau bữa trưa và buổi tối.",
                String.format(Locale.US, "Giữ nhịp ổn định %.0f bước/ngày để tối ưu sức bền.", recTarget),
                "Bật nhắc nhở ít vận động trong Cài đặt thông báo để không bỏ lỡ chuỗi ngày tập."
        );
    }

    private int activeStepTarget(List<GoalResponse> activeGoals) {
        return activeGoals.stream()
                .filter(g -> g.enabled() && g.type() == GoalType.DAILY_STEPS && g.targetValue() > 0)
                .mapToInt(g -> (int) Math.round(g.targetValue()))
                .findFirst()
                .orElse(DEFAULT_STEP_GOAL);
    }

    private double computeRecommendedDailySteps(double currentPace, int currentTarget) {
        if (currentPace <= 0) {
            return Math.max(4000, currentTarget);
        }
        double raw = currentPace >= currentTarget ? currentTarget * 1.1 : Math.max(4000, currentPace * 1.15);
        return Math.min(20000, Math.round(raw / 500.0) * 500.0);
    }

    private double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }
}
