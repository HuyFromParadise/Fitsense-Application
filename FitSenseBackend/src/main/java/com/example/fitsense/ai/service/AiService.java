package com.example.fitsense.ai.service;

import com.example.fitsense.activity.dto.DailyActivityResponse;
import com.example.fitsense.activity.service.ActivityService;
import com.example.fitsense.ai.dto.AiChatRequest;
import com.example.fitsense.ai.dto.AiChatResponse;
import com.example.fitsense.ai.dto.AiInsightsResponse;
import com.example.fitsense.analytics.dto.PeriodAnalyticsResponse;
import com.example.fitsense.analytics.service.AnalyticsService;
import com.example.fitsense.common.response.PageResponse;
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

        int stepTarget = activeStepTarget(activeGoals, user.fitnessLevel());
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
        PageResponse<ExerciseSummaryResponse> exPage = exerciseService.listSessions(authUser, null, PageRequest.of(0, 5));
        List<ExerciseSummaryResponse> recentExercises = exPage != null && exPage.items() != null
                ? exPage.items()
                : List.of();

        int dailyTarget = activeStepTarget(activeGoals, user.fitnessLevel());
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

        RecommendationPlan plan = buildPersonalizedRecommendation(
                user, analytics, activeGoals, recentExercises, dailyTarget, currentPace, predictionPct);

        String prompt = buildInsightsPrompt(user, monthly ? "monthly" : "weekly",
                analytics, activeGoals, recentExercises, dailyTarget, predictionPct, projectedTotalSteps, plan);
        Optional<String> aiJsonText = geminiClient.generateText(prompt);

        if (aiJsonText.isPresent()) {
            AiInsightsResponse parsed = parseGeminiInsights(
                    aiJsonText.get(), monthly ? "monthly" : "weekly",
                    predictionPct, projectedTotalSteps,
                    plan.type(), plan.targetValue(), plan.reason(),
                    defaultTips(user, analytics, recentExercises, plan.type(), plan.targetValue()));
            if (parsed != null) {
                return parsed;
            }
        }

        return buildFallbackInsights(
                monthly ? "monthly" : "weekly",
                user,
                analytics,
                recentExercises,
                predictionPct,
                projectedTotalSteps,
                plan.type(),
                plan.targetValue(),
                plan.reason()
        );
    }

    private record RecommendationPlan(GoalType type, double targetValue, String reason) {}

    private RecommendationPlan buildPersonalizedRecommendation(
            UserResponse user,
            PeriodAnalyticsResponse analytics,
            List<GoalResponse> activeGoals,
            List<ExerciseSummaryResponse> recentExercises,
            int dailyTarget,
            double currentPace,
            int predictionPct
    ) {
        String dominantSport = resolveDominantSport(recentExercises);
        boolean hasEnoughWorkouts = recentExercises.size() >= 2;

        // Tailor goal type per user profile & training pattern when daily step habit is already strong
        if (hasEnoughWorkouts && predictionPct >= 95 && user.bmi() != null && user.bmi() >= 25.0) {
            double avgDailyCal = analytics.dailyBreakdown() != null && !analytics.dailyBreakdown().isEmpty()
                    ? analytics.totalCalories() / Math.max(1, analytics.dailyBreakdown().stream().filter(d -> d.calories() > 0).count())
                    : 300.0;
            double calTarget = Math.min(800.0, Math.max(350.0, Math.round((avgDailyCal * 1.15) / 50.0) * 50.0));
            return new RecommendationPlan(
                    GoalType.DAILY_CALORIES,
                    calTarget,
                    String.format(Locale.US,
                            "BMI hiện tại của bạn là %.1f và bạn đã duy trì tốt thói quen bước chân; nâng mục tiêu tiêu hao %.0f kcal/ngày kết hợp %s sẽ giúp tối ưu đốt mỡ.",
                            user.bmi(), calTarget, dominantSportVi(dominantSport)));
        }

        if (hasEnoughWorkouts && predictionPct >= 95 && analytics.totalExerciseSeconds() > 0) {
            double currentExMinutes = analytics.totalExerciseSeconds() / 60.0;
            double minTarget = Math.min(300.0, Math.max(90.0, Math.round((currentExMinutes * 1.15) / 15.0) * 15.0));
            return new RecommendationPlan(
                    GoalType.WEEKLY_EXERCISE_DURATION,
                    minTarget,
                    String.format(Locale.US,
                            "Bạn đạt nhịp bước rất tốt (%d%%) và đang tập %s đều đặn; tăng thời lượng tập GPS lên %.0f phút/tuần giúp nâng ngưỡng tim mạch.",
                            predictionPct, dominantSportVi(dominantSport), minTarget));
        }

        double recTarget = computeRecommendedDailySteps(currentPace, dailyTarget, user.fitnessLevel());
        String levelVi = fitnessLevelLabelVi(user.fitnessLevel());
        String reason;
        if (currentPace >= dailyTarget) {
            reason = String.format(Locale.US,
                    "Với mức %s, nhịp %.0f bước/ngày đang vượt mốc %d; nâng lên %.0f bước/ngày để tối ưu tiến bộ.",
                    levelVi, currentPace, dailyTarget, recTarget);
        } else if (recentExercises.isEmpty()) {
            reason = String.format(Locale.US,
                    "Phù hợp mức %s: chưa có buổi GPS gần đây — duy trì %.0f bước/ngày kèm %s.",
                    levelVi, recTarget, fitnessLevelWorkoutPlanVi(user.fitnessLevel()));
        } else {
            reason = String.format(Locale.US,
                    "Mức %s kết hợp %s cùng mục tiêu %.0f bước/ngày phù hợp nhịp thực tế (%.0f bước/ngày).",
                    levelVi, dominantSportVi(dominantSport), recTarget, currentPace);
        }
        return new RecommendationPlan(GoalType.DAILY_STEPS, recTarget, reason);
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
                - Tên: %s | BMI: %s | Mức độ: %s (%s)
                - Hôm nay: %d bước / mục tiêu %d bước (%.2f km, %.0f kcal, %d phút vận động)
                - Buổi tập gần đây:
                %s
                Câu hỏi người dùng: "%s"
                Hãy trả lời thực tế, đúng cấp độ vận động của người tập và bám sát đúng các con số trên, không bịa số liệu khác.
                """.formatted(
                user.displayName() != null ? user.displayName() : "Bạn",
                user.bmi() != null ? user.bmi() : "chưa có",
                fitnessLevelLabelVi(user.fitnessLevel()),
                fitnessLevelWorkoutPlanVi(user.fitnessLevel()),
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
                ? "Bạn chưa ghi buổi tập GPS nào gần đây — thử mở tab Tập luyện theo chế độ: " + fitnessLevelWorkoutPlanVi(user.fitnessLevel()) + "."
                : String.format(Locale.US, "Buổi gần nhất của bạn là %s (%.2f km).",
                recentExercises.get(0).type(),
                recentExercises.get(0).metrics() != null ? recentExercises.get(0).metrics().distanceM() / 1000.0 : 0.0);

        return String.format(Locale.US,
                "Tổng quan hôm nay (%s): %d/%d bước (%.0f kcal). %s Chế độ khuyến nghị cho cấp độ của bạn: %s.",
                fitnessLevelLabelVi(user.fitnessLevel()), today.steps(), stepTarget, today.calories(),
                recentLine, fitnessLevelWorkoutPlanVi(user.fitnessLevel()));
    }

    private String buildInsightsPrompt(
            UserResponse user,
            String period,
            PeriodAnalyticsResponse analytics,
            List<GoalResponse> activeGoals,
            List<ExerciseSummaryResponse> recentExercises,
            int dailyTarget,
            int predictionPct,
            long projectedTotalSteps,
            RecommendationPlan plan
    ) {
        long prevSteps = analytics.previous() != null ? analytics.previous().totalSteps() : 0L;
        long activeDays = analytics.dailyBreakdown() == null ? 0L : analytics.dailyBreakdown().stream()
                .filter(d -> d.steps() > 0 || d.exerciseCount() > 0)
                .count();

        StringBuilder workoutsSb = new StringBuilder();
        for (ExerciseSummaryResponse ex : recentExercises) {
            double km = ex.metrics() != null ? ex.metrics().distanceM() / 1000.0 : 0.0;
            double kcal = ex.metrics() != null ? ex.metrics().calories() : 0.0;
            long min = ex.metrics() != null ? Math.round(ex.metrics().durationSeconds() / 60.0) : 0L;
            workoutsSb.append(String.format(Locale.US, "- %s: %.2f km, %d phút, %.0f kcal\n",
                    dominantSportVi(ex.type().name()), km, min, kcal));
        }

        StringBuilder goalsSb = new StringBuilder();
        for (GoalResponse g : activeGoals) {
            if (g.enabled()) {
                String sportScope = g.exerciseType() != null ? " (" + dominantSportVi(g.exerciseType().name()) + ")" : "";
                goalsSb.append(String.format(Locale.US, "%s%s=%.0f; ", g.type().name(), sportScope, g.targetValue()));
            }
        }

        return """
                Hãy đóng vai huấn luyện viên FitSense AI phân tích dữ liệu vận động (%s) cho riêng người dùng dưới đây và trả về ĐÚNG 1 JSON hợp lệ (không thêm chữ ngoài JSON, không markdown ```):
                {
                  "summary": "2-3 câu tiếng Việt cá nhân hóa, nhắc trực tiếp tên người dùng, các môn tập gần đây/số km/calo và mức BMI/cân nặng thực tế",
                  "trendAssessment": "1-2 câu so sánh cụ thể với kỳ trước và ngày nổi bật nhất",
                  "actionTips": ["Mẹo cá nhân hóa 1 gắn đúng môn tập & BMI", "Mẹo cá nhân hóa 2 gắn với ngày yếu/mục tiêu đang thiếu", "Mẹo cá nhân hóa 3 thực tế, có con số cụ thể"],
                  "goalReason": "1 câu giải thích vì sao nên chọn mục tiêu %s = %.0f"
                }
                Hồ sơ & số liệu THỰC TẾ của người tập:
                - Tên: %s | Mức độ: %s | BMI: %s | Cân nặng: %s kg
                - Kỳ này (%s -> %s): Tổng %d bước | TB %.0f bước/ngày | Số ngày hoạt động: %d | Ngày cao nhất: %s
                - Tổng quãng đường: %.2f km | Calo: %.0f kcal | Số buổi GPS: %d (%d phút)
                - Tổng bước kỳ trước: %d | Tỷ lệ hoàn thành mục tiêu: %.0f%%
                - Mục tiêu đang mở: %s
                - Mục tiêu ngày chính: %d bước | Dự đoán đạt cuối kỳ: %d%% (~%d bước)
                - Mục tiêu đề xuất mới: %s = %.0f
                - Chi tiết các buổi tập GPS gần đây:
                %s
                Lưu ý: Nội dung PHẢI phản ánh đúng đặc điểm riêng của người dùng này (nếu có chạy bộ/đạp xe hãy phân tích đúng môn đó; nếu BMI cao hoặc thấp hãy nhắc phù hợp; nếu chưa có buổi tập GPS hãy khuyên bắt đầu nhẹ nhàng).
                """.formatted(
                period,
                plan.type().name(),
                plan.targetValue(),
                user.displayName() != null ? user.displayName() : "Bạn",
                user.fitnessLevel() != null ? user.fitnessLevel() : "intermediate",
                user.bmi() != null ? user.bmi() : "chưa cập nhật",
                user.weightKg() != null ? user.weightKg() : "chưa rõ",
                analytics.periodStart(),
                analytics.periodEnd(),
                analytics.totalSteps(),
                analytics.averageStepsPerDay(),
                activeDays,
                analytics.bestDay() != null ? analytics.bestDay() : "chưa xác định",
                analytics.totalDistanceM() / 1000.0,
                analytics.totalCalories(),
                analytics.totalExerciseCount(),
                Math.round(analytics.totalExerciseSeconds() / 60.0),
                prevSteps,
                analytics.goalCompletionRate() * 100.0,
                goalsSb.isEmpty() ? "Chưa đặt" : goalsSb.toString(),
                dailyTarget,
                predictionPct,
                projectedTotalSteps,
                plan.type().name(),
                plan.targetValue(),
                workoutsSb.isEmpty() ? "- Chưa ghi nhận buổi tập GPS nào gần đây" : workoutsSb.toString()
        );
    }

    private AiInsightsResponse parseGeminiInsights(
            String rawText,
            String period,
            int predictionPct,
            long projectedTotalSteps,
            GoalType recType,
            double recTarget,
            String defaultReason,
            List<String> fallbackTips
    ) {
        try {
            String cleaned = rawText.trim();
            int firstBrace = cleaned.indexOf('{');
            int lastBrace = cleaned.lastIndexOf('}');
            if (firstBrace >= 0 && lastBrace > firstBrace) {
                cleaned = cleaned.substring(firstBrace, lastBrace + 1).trim();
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
                tips = fallbackTips;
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
            UserResponse user,
            PeriodAnalyticsResponse analytics,
            List<ExerciseSummaryResponse> recentExercises,
            int predictionPct,
            long projectedTotalSteps,
            GoalType recType,
            double recTarget,
            String recReason
    ) {
        String periodVi = "monthly".equals(period) ? "tháng này" : "tuần này";
        String prevVi = "monthly".equals(period) ? "tháng trước" : "tuần trước";
        long prevSteps = analytics.previous() != null ? analytics.previous().totalSteps() : 0L;
        String displayName = user.displayName() != null ? user.displayName() : "Bạn";
        String dominantSport = resolveDominantSport(recentExercises);

        String trend;
        if (prevSteps == 0 && analytics.totalSteps() == 0) {
            trend = "Chưa có dữ liệu bước chân so sánh với " + prevVi + "; hãy bắt đầu ghi nhận hoạt động hôm nay.";
        } else if (prevSteps == 0) {
            trend = String.format(Locale.US, "Khởi đầu tích cực: %s đã tạo mốc %d bước mới so với %s.",
                    displayName, analytics.totalSteps(), prevVi);
        } else {
            long pctChange = Math.round(((analytics.totalSteps() - prevSteps) * 100.0) / prevSteps);
            trend = pctChange >= 0
                    ? String.format(Locale.US, "Tăng %d%% tổng số bước so với %s (%d vs %d bước).",
                            pctChange, prevVi, analytics.totalSteps(), prevSteps)
                    : String.format(Locale.US, "Giảm %d%% so với %s (%d vs %d bước) — nên chia nhỏ quãng đi bộ trong ngày.",
                            Math.abs(pctChange), prevVi, analytics.totalSteps(), prevSteps);
        }

        String bestDayNote = analytics.bestDay() != null
                ? " Ngày sung sức nhất: " + analytics.bestDay() + "."
                : "";
        String workoutNote = recentExercises.isEmpty()
                ? " Bạn chưa ghi buổi tập GPS nào gần đây."
                : String.format(Locale.US, " Môn tập chủ lực gần đây là %s (%d buổi GPS).",
                        dominantSportVi(dominantSport), analytics.totalExerciseCount());

        String summary = String.format(Locale.US,
                "%s đã đạt %d bước trong %s (TB %.0f bước/ngày, %.2f km, %.0f kcal).%s%s Dự đoán đạt %d%% mục tiêu kỳ (~%d bước).",
                displayName, analytics.totalSteps(), periodVi, analytics.averageStepsPerDay(),
                analytics.totalDistanceM() / 1000.0, analytics.totalCalories(),
                workoutNote, bestDayNote, predictionPct, projectedTotalSteps);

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
                .actionTips(defaultTips(user, analytics, recentExercises, recType, recTarget))
                .source("smart-engine")
                .generatedAt(Instant.now(clock))
                .build();
    }

    private List<String> defaultTips(
            UserResponse user,
            PeriodAnalyticsResponse analytics,
            List<ExerciseSummaryResponse> recentExercises,
            GoalType recType,
            double recTarget
    ) {
        List<String> tips = new java.util.ArrayList<>();
        String level = normalizeFitnessLevel(user.fitnessLevel());
        if (recentExercises.isEmpty()) {
            tips.add("Chế độ " + fitnessLevelLabelVi(level) + ": thử bắt đầu với " + fitnessLevelWorkoutPlanVi(level) + " ở tab Tập luyện.");
        } else {
            String sport = resolveDominantSport(recentExercises);
            tips.add(switch (level) {
                case "beginner" -> String.format(Locale.US,
                        "Cấp 1 (Mới bắt đầu): giữ đều %d buổi %s nhẹ nhàng 20–25 phút, ưu tiên bảo vệ khớp.",
                        recentExercises.size(), dominantSportVi(sport));
                case "advanced" -> String.format(Locale.US,
                        "Cấp 3 (Nâng cao): từ nền %d buổi %s, có thể xen 1 buổi chạy tempo hoặc đạp xe 45–60 phút để tăng ngưỡng tim mạch.",
                        recentExercises.size(), dominantSportVi(sport));
                default -> String.format(Locale.US,
                        "Cấp 2 (Trung bình): duy trì %d buổi %s 30–40 phút/buổi và giãn cơ 5 phút sau khi kết thúc.",
                        recentExercises.size(), dominantSportVi(sport));
            });
        }

        if (user.bmi() != null && user.bmi() >= 25.0) {
            tips.add(String.format(Locale.US,
                    "Với BMI %.1f, ưu tiên nhịp đi bộ/chạy Zone 2 kéo dài 30–40 phút để tối ưu đốt mỡ an toàn.",
                    user.bmi()));
        } else if (user.bmi() != null && user.bmi() < 18.5) {
            tips.add(String.format(Locale.US,
                    "Với BMI %.1f, tránh tập sức bền quá sức; bổ sung đủ đạm và giữ buổi tập vừa phải.",
                    user.bmi()));
        } else {
            tips.add(switch (level) {
                case "beginner" -> String.format(Locale.US,
                        "Nhịp %.0f bước/ngày đang khởi đầu tốt; đi bộ thêm 10 phút sau bữa ăn để chạm mốc 6.000 bước nhẹ nhàng.",
                        analytics.averageStepsPerDay());
                case "advanced" -> String.format(Locale.US,
                        "Nhịp %.0f bước/ngày: giữ cường độ cao 5–6 buổi/tuần và dành 1 ngày phục hồi chủ động.",
                        analytics.averageStepsPerDay());
                default -> String.format(Locale.US,
                        "Nhịp trung bình %.0f bước/ngày rất ổn; thêm 10–15 phút đi bộ nhanh giúp đạt chuẩn 8.500 bước đều đặn.",
                        analytics.averageStepsPerDay());
            });
        }

        tips.add(switch (recType) {
            case DAILY_CALORIES -> String.format(Locale.US, "Hướng tới tiêu hao %.0f kcal/ngày theo lộ trình đề xuất.", recTarget);
            case WEEKLY_EXERCISE_DURATION -> String.format(Locale.US, "Tích lũy đủ %.0f phút tập GPS trong tuần này.", recTarget);
            default -> String.format(Locale.US, "Giữ nhịp ổn định %.0f bước/ngày theo cấp độ %s.", recTarget, fitnessLevelLabelVi(level));
        });
        return tips;
    }

    private String resolveDominantSport(List<ExerciseSummaryResponse> recentExercises) {
        if (recentExercises == null || recentExercises.isEmpty()) {
            return "WALKING";
        }
        return recentExercises.stream()
                .collect(java.util.stream.Collectors.groupingBy(e -> e.type().name(), java.util.stream.Collectors.counting()))
                .entrySet().stream()
                .max(java.util.Map.Entry.comparingByValue())
                .map(java.util.Map.Entry::getKey)
                .orElse("WALKING");
    }

    private String dominantSportVi(String sport) {
        return switch (sport) {
            case "RUNNING" -> "chạy bộ";
            case "CYCLING" -> "đạp xe";
            default -> "đi bộ";
        };
    }

    private String normalizeFitnessLevel(String level) {
        if (level == null) return "intermediate";
        return switch (level.toLowerCase(Locale.ROOT)) {
            case "beginner", "advanced" -> level.toLowerCase(Locale.ROOT);
            default -> "intermediate";
        };
    }

    private String fitnessLevelLabelVi(String level) {
        return switch (normalizeFitnessLevel(level)) {
            case "beginner" -> "Cấp 1 – Mới bắt đầu";
            case "advanced" -> "Cấp 3 – Nâng cao";
            default -> "Cấp 2 – Trung bình";
        };
    }

    private String fitnessLevelWorkoutPlanVi(String level) {
        return switch (normalizeFitnessLevel(level)) {
            case "beginner" -> "3 buổi/tuần đi bộ nhẹ 20–25 phút (pace 9'00\"–11'00\"/km)";
            case "advanced" -> "5 buổi/tuần chạy tốc độ / đạp xe 45–60 phút (pace 4'30\"–6'15\"/km)";
            default -> "4 buổi/tuần đi bộ nhanh hoặc chạy Zone 2 35 phút (pace 6'30\"–8'00\"/km)";
        };
    }

    private int defaultStepGoalForLevel(String fitnessLevel) {
        if (fitnessLevel == null) {
            return DEFAULT_STEP_GOAL;
        }
        return switch (fitnessLevel.toLowerCase(Locale.ROOT)) {
            case "beginner" -> 6000;
            case "intermediate" -> 8500;
            case "advanced" -> 12000;
            default -> DEFAULT_STEP_GOAL;
        };
    }

    private int activeStepTarget(List<GoalResponse> activeGoals, String fitnessLevel) {
        return activeGoals.stream()
                .filter(g -> g.enabled() && g.type() == GoalType.DAILY_STEPS && g.targetValue() > 0)
                .mapToInt(g -> (int) Math.round(g.targetValue()))
                .findFirst()
                .orElse(defaultStepGoalForLevel(fitnessLevel));
    }

    private double computeRecommendedDailySteps(double currentPace, int currentTarget, String fitnessLevel) {
        int floor = switch (normalizeFitnessLevel(fitnessLevel)) {
            case "beginner" -> 4500;
            case "advanced" -> 9000;
            default -> 6000;
        };
        if (currentPace <= 0) {
            return Math.max(floor, currentTarget);
        }
        double growth = "advanced".equals(normalizeFitnessLevel(fitnessLevel)) ? 1.12 : 1.08;
        double raw = currentPace >= currentTarget ? currentTarget * 1.1 : Math.max(floor, currentPace * growth);
        return Math.min(20000, Math.round(raw / 500.0) * 500.0);
    }

    private double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }
}
