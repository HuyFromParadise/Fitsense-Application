package com.example.fitsense.admin.service;

import com.example.fitsense.activity.repository.DailyActivityRepository;
import com.example.fitsense.admin.dto.AdminOverviewResponse;
import com.example.fitsense.ai.service.GeminiClient;
import com.example.fitsense.exercise.repository.ExerciseSessionRepository;
import com.example.fitsense.goal.repository.GoalRepository;
import com.example.fitsense.user.repository.UserRepository;
import com.google.firebase.FirebaseApp;
import java.time.Clock;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AdminService {

    private final UserRepository userRepository;
    private final DailyActivityRepository activityRepository;
    private final ExerciseSessionRepository exerciseRepository;
    private final GoalRepository goalRepository;
    private final GeminiClient geminiClient;
    private final Clock clock;

    @Transactional(readOnly = true)
    public AdminOverviewResponse getOverview() {
        long activeGoals = goalRepository.findAll().stream()
                .filter(g -> g.isEnabled())
                .count();
        return AdminOverviewResponse.builder()
                .totalUsers(userRepository.count())
                .totalDailyActivities(activityRepository.count())
                .totalExerciseSessions(exerciseRepository.count())
                .totalGoals(goalRepository.count())
                .activeGoals(activeGoals)
                .firebaseActive(!FirebaseApp.getApps().isEmpty())
                .aiMode(geminiClient.isConfigured() ? "gemini" : "smart-engine")
                .serverTime(Instant.now(clock))
                .build();
    }
}
