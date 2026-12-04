package com.example.fitsense.exercise;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.example.fitsense.common.exception.ApiException;
import com.example.fitsense.common.exception.ErrorCode;
import com.example.fitsense.common.security.CurrentUser;
import com.example.fitsense.exercise.dto.ExerciseCreateRequest;
import com.example.fitsense.exercise.dto.GpsPointDto;
import com.example.fitsense.exercise.entity.ExerciseMetricEntity;
import com.example.fitsense.exercise.entity.ExerciseSessionEntity;
import com.example.fitsense.exercise.entity.ExerciseStatus;
import com.example.fitsense.exercise.entity.ExerciseType;
import com.example.fitsense.exercise.repository.ExerciseSessionRepository;
import com.example.fitsense.exercise.repository.GpsPointRepository;
import com.example.fitsense.exercise.service.ExerciseService;
import com.example.fitsense.exercise.service.ExerciseService.CreateSessionResult;
import com.example.fitsense.goal.repository.GoalRepository;
import com.example.fitsense.notification.service.NotificationService;
import com.example.fitsense.user.dto.UserResponse;
import com.example.fitsense.user.service.UserService;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class ExerciseServiceTest {

    @Mock
    private ExerciseSessionRepository sessionRepository;

    @Mock
    private GpsPointRepository gpsPointRepository;

    @Mock
    private UserService userService;

    @Mock
    private GoalRepository goalRepository;

    @Mock
    private NotificationService notificationService;

    @InjectMocks
    private ExerciseService exerciseService;

    @Test
    void createSession_newSession_createsAndComputesFallbackMetrics() {
        UUID userId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();
        CurrentUser authUser = new CurrentUser("uid-1", "a@fitsense.app");

        when(userService.getOrCreateCurrentUser(authUser)).thenReturn(
                UserResponse.builder().id(userId).email("a@fitsense.app").weightKg(new BigDecimal("70.0")).build()
        );
        when(sessionRepository.findWithMetricsById(sessionId)).thenReturn(Optional.empty());
        when(sessionRepository.save(any(ExerciseSessionEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        Instant start = Instant.parse("2026-11-11T06:00:00Z");
        Instant end = Instant.parse("2026-11-11T06:30:00Z");

        ExerciseCreateRequest req = new ExerciseCreateRequest(
                sessionId,
                ExerciseType.RUNNING,
                ExerciseStatus.FINISHED,
                start,
                end,
                0,
                List.of(
                        new GpsPointDto(0, 10.776889, 106.700806, 10.0, 2.5, 5.0, start),
                        new GpsPointDto(1, 10.785889, 106.700806, 10.0, 2.5, 5.0, end)
                ),
                null
        );

        CreateSessionResult result = exerciseService.createSession(authUser, req);

        assertThat(result.created()).isTrue();
        assertThat(result.summary().id()).isEqualTo(sessionId);
        assertThat(result.summary().metrics().durationSeconds()).isEqualTo(1800);
        assertThat(result.summary().metrics().distanceM()).isGreaterThan(900.0);
        verify(gpsPointRepository).saveAll(anyList());
    }

    @Test
    void createSession_duplicateUuidSameUser_isIdempotent() {
        UUID userId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();
        CurrentUser authUser = new CurrentUser("uid-1", "a@fitsense.app");

        when(userService.getOrCreateCurrentUser(authUser)).thenReturn(
                UserResponse.builder().id(userId).email("a@fitsense.app").build()
        );

        ExerciseSessionEntity existing = ExerciseSessionEntity.builder()
                .userId(userId)
                .exerciseType(ExerciseType.WALKING)
                .status(ExerciseStatus.FINISHED)
                .startedAt(Instant.now())
                .metrics(ExerciseMetricEntity.builder().distanceM(500).durationSeconds(400).calories(30).build())
                .build();
        existing.setId(sessionId);

        when(sessionRepository.findWithMetricsById(sessionId)).thenReturn(Optional.of(existing));

        ExerciseCreateRequest req = new ExerciseCreateRequest(
                sessionId, ExerciseType.WALKING, ExerciseStatus.FINISHED, Instant.now(), null, 0, null, null
        );

        CreateSessionResult result = exerciseService.createSession(authUser, req);

        assertThat(result.created()).isFalse();
        assertThat(result.summary().id()).isEqualTo(sessionId);
        verify(sessionRepository, never()).save(any());
    }

    @Test
    void getSessionDetail_anotherUser_throwsForbidden() {
        UUID ownerId = UUID.randomUUID();
        UUID attackerId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();
        CurrentUser attacker = new CurrentUser("uid-attacker", "attacker@fitsense.app");

        when(userService.getOrCreateCurrentUser(attacker)).thenReturn(
                UserResponse.builder().id(attackerId).email("attacker@fitsense.app").build()
        );

        ExerciseSessionEntity existing = ExerciseSessionEntity.builder()
                .userId(ownerId)
                .exerciseType(ExerciseType.RUNNING)
                .status(ExerciseStatus.FINISHED)
                .startedAt(Instant.now())
                .build();
        existing.setId(sessionId);

        when(sessionRepository.findWithMetricsById(sessionId)).thenReturn(Optional.of(existing));

        assertThatThrownBy(() -> exerciseService.getSessionDetail(attacker, sessionId))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo(ErrorCode.FORBIDDEN));
    }

    @Test
    void createSession_stationarySession_returnsZeroCalories() {
        UUID userId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();
        CurrentUser authUser = new CurrentUser("uid-still", "still@fitsense.app");

        when(userService.getOrCreateCurrentUser(authUser)).thenReturn(
                UserResponse.builder().id(userId).email("still@fitsense.app").weightKg(new BigDecimal("70.0")).build()
        );
        when(sessionRepository.findWithMetricsById(sessionId)).thenReturn(Optional.empty());
        when(sessionRepository.save(any(ExerciseSessionEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        Instant start = Instant.parse("2026-12-02T10:00:00Z");
        Instant end = Instant.parse("2026-12-02T10:15:00Z");

        ExerciseCreateRequest req = new ExerciseCreateRequest(
                sessionId,
                ExerciseType.RUNNING,
                ExerciseStatus.FINISHED,
                start,
                end,
                0,
                List.of(
                        new GpsPointDto(0, 10.776889, 106.700806, 10.0, 0.0, 8.0, start),
                        new GpsPointDto(1, 10.776895, 106.700810, 10.0, 0.0, 8.0, end)
                ),
                null
        );

        CreateSessionResult result = exerciseService.createSession(authUser, req);

        assertThat(result.created()).isTrue();
        assertThat(result.summary().metrics().distanceM()).isLessThan(10.0);
        assertThat(result.summary().metrics().calories()).isZero();
    }

    @Test
    void computeCalories_distinguishesStillVsActiveRun() {
        assertThat(ExerciseService.computeCalories(ExerciseType.RUNNING, 900, 0.0, 70.0)).isZero();
        // 5km in 25 min (3.33 m/s -> 1.08 kcal/kg/km): 5 * 70 * 1.08 = 378.0
        assertThat(ExerciseService.computeCalories(ExerciseType.RUNNING, 1500, 5000.0, 70.0)).isEqualTo(378.0);
        // 5km fast tempo in 20 min (4.17 m/s -> 1.16 kcal/kg/km): 5 * 70 * 1.16 = 406.0
        assertThat(ExerciseService.computeCalories(ExerciseType.RUNNING, 1200, 5000.0, 70.0)).isEqualTo(406.0);
        // 2km walking in 30 min (1.11 m/s -> 0.55 kcal/kg/km): 2 * 70 * 0.55 = 77.0
        assertThat(ExerciseService.computeCalories(ExerciseType.WALKING, 1800, 2000.0, 70.0)).isEqualTo(77.0);
        // 2km brisk walking in 20 min (1.67 m/s -> 0.78 kcal/kg/km): 2 * 70 * 0.78 = 109.2
        assertThat(ExerciseService.computeCalories(ExerciseType.WALKING, 1200, 2000.0, 70.0)).isEqualTo(109.2);
        // 15km fast cycling in 30 min (8.33 m/s -> 0.58 kcal/kg/km): 15 * 70 * 0.58 = 609.0
        assertThat(ExerciseService.computeCalories(ExerciseType.CYCLING, 1800, 15000.0, 70.0)).isEqualTo(609.0);
    }
}
