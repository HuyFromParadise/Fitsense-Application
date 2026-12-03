package com.example.fitsense.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

import com.example.fitsense.activity.dto.DailyActivityResponse;
import com.example.fitsense.activity.service.ActivityService;
import com.example.fitsense.ai.dto.AiChatRequest;
import com.example.fitsense.ai.dto.AiChatResponse;
import com.example.fitsense.ai.dto.AiInsightsResponse;
import com.example.fitsense.ai.service.AiService;
import com.example.fitsense.ai.service.GeminiClient;
import com.example.fitsense.analytics.dto.PeriodAnalyticsResponse;
import com.example.fitsense.analytics.service.AnalyticsService;
import com.example.fitsense.common.response.PageResponse;
import com.example.fitsense.common.security.CurrentUser;
import com.example.fitsense.exercise.dto.ExerciseMetricsDto;
import com.example.fitsense.exercise.dto.ExerciseSummaryResponse;
import com.example.fitsense.exercise.entity.ExerciseStatus;
import com.example.fitsense.exercise.entity.ExerciseType;
import com.example.fitsense.exercise.service.ExerciseService;
import com.example.fitsense.goal.dto.GoalResponse;
import com.example.fitsense.goal.entity.GoalType;
import com.example.fitsense.goal.service.GoalService;
import com.example.fitsense.user.dto.UserResponse;
import com.example.fitsense.user.service.UserService;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import tools.jackson.databind.json.JsonMapper;

@ExtendWith(MockitoExtension.class)
class AiServiceTest {

    @Mock
    private UserService userService;
    @Mock
    private ActivityService activityService;
    @Mock
    private GoalService goalService;
    @Mock
    private AnalyticsService analyticsService;
    @Mock
    private ExerciseService exerciseService;
    @Mock
    private GeminiClient geminiClient;

    private AiService aiService;
    private CurrentUser authUser;
    private UserResponse userProfile;

    @BeforeEach
    void setUp() {
        Clock clock = Clock.fixed(Instant.parse("2026-12-02T08:00:00Z"), ZoneOffset.UTC);
        aiService = new AiService(
                userService,
                activityService,
                goalService,
                analyticsService,
                exerciseService,
                geminiClient,
                JsonMapper.builder().build(),
                clock
        );
        authUser = new CurrentUser("uid-ai-1", "ai@fitsense.app");
        userProfile = UserResponse.builder()
                .id(UUID.randomUUID())
                .email("ai@fitsense.app")
                .displayName("Kiet")
                .bmi(23.2)
                .fitnessLevel("intermediate")
                .build();
    }

    @Test
    void chat_usesSmartFallbackWhenGeminiUnconfigured() {
        when(userService.getOrCreateCurrentUser(authUser)).thenReturn(userProfile);
        when(activityService.getDaily(authUser, null, "Asia/Ho_Chi_Minh"))
                .thenReturn(new DailyActivityResponse(UUID.randomUUID(), LocalDate.of(2026, 12, 2),
                        "Asia/Ho_Chi_Minh", 5200, 3900.0, 210.0, 42, Instant.now()));
        when(goalService.listActive(authUser)).thenReturn(List.of(
                GoalResponse.builder().id(UUID.randomUUID()).type(GoalType.DAILY_STEPS).targetValue(8000).enabled(true).build()
        ));
        when(exerciseService.listSessions(any(), any(), any()))
                .thenReturn(new PageResponse<>(List.of(), 0, 3, 0, 0, false));
        when(geminiClient.generateText(anyString())).thenReturn(Optional.empty());

        AiChatResponse res = aiService.chat(authUser,
                new AiChatRequest("Hôm nay tôi cần đi thêm bao nhiêu bước?", "Asia/Ho_Chi_Minh"));

        assertThat(res.source()).isEqualTo("smart-engine");
        assertThat(res.reply()).contains("5200").contains("2800");
        assertThat(res.metricsSnapshot().todaySteps()).isEqualTo(5200);
        assertThat(res.suggestions()).hasSize(3);
    }

    @Test
    void chat_returnsGeminiResponseWhenAvailable() {
        when(userService.getOrCreateCurrentUser(authUser)).thenReturn(userProfile);
        when(activityService.getDaily(authUser, null, null))
                .thenReturn(DailyActivityResponse.empty(LocalDate.of(2026, 12, 2), "UTC"));
        when(goalService.listActive(authUser)).thenReturn(List.of());
        when(exerciseService.listSessions(any(), any(), any()))
                .thenReturn(new PageResponse<>(List.of(), 0, 3, 0, 0, false));
        when(geminiClient.generateText(anyString()))
                .thenReturn(Optional.of("Hãy đi bộ 25 phút chiều nay để khởi động nhịp vận động nhé!"));

        AiChatResponse res = aiService.chat(authUser, new AiChatRequest("Tư vấn tập hôm nay", null));

        assertThat(res.source()).isEqualTo("gemini");
        assertThat(res.reply()).contains("25 phút");
    }

    @Test
    void getInsights_parsesStructuredGeminiJsonAndComputesPrediction() {
        PeriodAnalyticsResponse prev = PeriodAnalyticsResponse.builder()
                .periodStart(LocalDate.of(2026, 11, 23))
                .periodEnd(LocalDate.of(2026, 11, 29))
                .totalSteps(42000)
                .averageStepsPerDay(6000)
                .build();
        PeriodAnalyticsResponse current = PeriodAnalyticsResponse.builder()
                .periodStart(LocalDate.of(2026, 11, 30))
                .periodEnd(LocalDate.of(2026, 12, 6))
                .totalSteps(27000)
                .averageStepsPerDay(9000)
                .totalDistanceM(20500)
                .totalCalories(1100)
                .totalExerciseCount(3)
                .previous(prev)
                .build();

        when(analyticsService.getWeeklyAnalytics(authUser, null, null)).thenReturn(current);
        when(goalService.listActive(authUser)).thenReturn(List.of(
                GoalResponse.builder().id(UUID.randomUUID()).type(GoalType.DAILY_STEPS).targetValue(8000).enabled(true).build()
        ));
        when(exerciseService.listSessions(any(), any(), any()))
                .thenReturn(new PageResponse<>(List.of(), 0, 5, 0, 0, false));
        when(userService.getOrCreateCurrentUser(authUser)).thenReturn(userProfile);
        when(geminiClient.generateText(anyString())).thenReturn(Optional.of("""
                ```json
                {
                  "summary": "Tuần này nhịp bước tăng ổn định.",
                  "trendAssessment": "Tăng mạnh so với tuần trước.",
                  "actionTips": ["Duy trì 9000 bước/ngày", "Uống đủ nước"],
                  "goalReason": "Bạn đã vượt ngưỡng 8000 đều đặn."
                }
                ```
                """));

        AiInsightsResponse res = aiService.getInsights(authUser, "weekly", null);

        assertThat(res.source()).isEqualTo("gemini");
        assertThat(res.goalPredictionPercent()).isEqualTo(100);
        assertThat(res.recommendedGoal().type()).isEqualTo(GoalType.DAILY_STEPS);
        assertThat(res.recommendedGoal().targetValue()).isEqualTo(9000.0);
        assertThat(res.actionTips()).containsExactly("Duy trì 9000 bước/ngày", "Uống đủ nước");
    }

    @Test
    void getInsights_personalizesRecommendationByUserWorkoutsAndBmi() {
        UserResponse runnerWithHigherBmi = UserResponse.builder()
                .id(UUID.randomUUID())
                .email("runner@fitsense.app")
                .displayName("Minh Chạy Bộ")
                .bmi(26.4)
                .fitnessLevel("intermediate")
                .build();
        PeriodAnalyticsResponse current = PeriodAnalyticsResponse.builder()
                .periodStart(LocalDate.of(2026, 11, 30))
                .periodEnd(LocalDate.of(2026, 12, 6))
                .totalSteps(30000)
                .averageStepsPerDay(10000)
                .totalDistanceM(22000)
                .totalCalories(1200)
                .totalExerciseCount(2)
                .totalExerciseSeconds(3600)
                .bestDay(LocalDate.of(2026, 12, 1))
                .build();

        List<ExerciseSummaryResponse> runs = List.of(
                new ExerciseSummaryResponse(UUID.randomUUID(), ExerciseType.RUNNING, ExerciseStatus.FINISHED,
                        Instant.now(), Instant.now(), 0, new ExerciseMetricsDto(5000, 1800, 360.0, 2.77, 360)),
                new ExerciseSummaryResponse(UUID.randomUUID(), ExerciseType.RUNNING, ExerciseStatus.FINISHED,
                        Instant.now(), Instant.now(), 0, new ExerciseMetricsDto(4000, 1800, 450.0, 2.22, 290))
        );

        when(analyticsService.getWeeklyAnalytics(authUser, null, null)).thenReturn(current);
        when(goalService.listActive(authUser)).thenReturn(List.of());
        when(userService.getOrCreateCurrentUser(authUser)).thenReturn(runnerWithHigherBmi);
        when(exerciseService.listSessions(any(), any(), any()))
                .thenReturn(new PageResponse<>(runs, 0, 5, 2, 1, false));
        when(geminiClient.generateText(anyString())).thenReturn(Optional.empty());

        AiInsightsResponse res = aiService.getInsights(authUser, "weekly", null);

        assertThat(res.source()).isEqualTo("smart-engine");
        assertThat(res.summary()).contains("Minh Chạy Bộ").contains("chạy bộ");
        assertThat(res.recommendedGoal().type()).isEqualTo(GoalType.DAILY_CALORIES);
        assertThat(res.actionTips()).anyMatch(tip -> tip.contains("BMI 26.4"));
    }

    @Test
    void getInsights_andChat_differentiateByFitnessLevel() {
        UserResponse beginner = UserResponse.builder()
                .id(UUID.randomUUID())
                .email("b@fitsense.app")
                .displayName("An")
                .fitnessLevel("beginner")
                .build();
        UserResponse advanced = UserResponse.builder()
                .id(UUID.randomUUID())
                .email("a@fitsense.app")
                .displayName("Huy")
                .fitnessLevel("advanced")
                .build();
        PeriodAnalyticsResponse lightWeek = PeriodAnalyticsResponse.builder()
                .periodStart(LocalDate.of(2026, 11, 30))
                .periodEnd(LocalDate.of(2026, 12, 6))
                .totalSteps(15000)
                .averageStepsPerDay(5000)
                .totalDistanceM(10500)
                .totalCalories(500)
                .totalExerciseCount(0)
                .totalExerciseSeconds(0)
                .build();

        when(analyticsService.getWeeklyAnalytics(authUser, null, null)).thenReturn(lightWeek);
        when(goalService.listActive(authUser)).thenReturn(List.of());
        when(exerciseService.listSessions(any(), any(), any()))
                .thenReturn(new PageResponse<>(List.of(), 0, 5, 0, 0, false));
        when(geminiClient.generateText(anyString())).thenReturn(Optional.empty());
        when(activityService.getDaily(authUser, null, null))
                .thenReturn(DailyActivityResponse.empty(LocalDate.of(2026, 12, 2), "UTC"));

        when(userService.getOrCreateCurrentUser(authUser)).thenReturn(beginner);
        AiInsightsResponse beginnerInsights = aiService.getInsights(authUser, "weekly", null);
        AiChatResponse beginnerChat = aiService.chat(authUser, new AiChatRequest("Lên lịch tập giúp tôi", null));

        when(userService.getOrCreateCurrentUser(authUser)).thenReturn(advanced);
        AiInsightsResponse advancedInsights = aiService.getInsights(authUser, "weekly", null);
        AiChatResponse advancedChat = aiService.chat(authUser, new AiChatRequest("Lên lịch tập giúp tôi", null));

        assertThat(beginnerInsights.recommendedGoal().targetValue())
                .isLessThan(advancedInsights.recommendedGoal().targetValue());
        assertThat(beginnerInsights.actionTips().get(0)).contains("Mới bắt đầu");
        assertThat(advancedInsights.actionTips().get(0)).contains("Nâng cao");
        assertThat(beginnerChat.reply()).contains("3 buổi/tuần");
        assertThat(advancedChat.reply()).contains("5 buổi/tuần");
    }
}
