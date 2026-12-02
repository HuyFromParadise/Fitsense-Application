package com.example.fitsense.admin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.example.fitsense.admin.controller.AdminController;
import com.example.fitsense.admin.dto.AdminOverviewResponse;
import com.example.fitsense.admin.service.AdminService;
import com.example.fitsense.common.exception.ApiException;
import com.example.fitsense.common.exception.ErrorCode;
import com.example.fitsense.common.response.ApiResponse;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

@ExtendWith(MockitoExtension.class)
class AdminControllerTest {

    @Mock
    private AdminService adminService;

    @InjectMocks
    private AdminController controller;

    @Test
    void overview_rejectsMissingOrInvalidAdminKey() {
        ReflectionTestUtils.setField(controller, "adminTriggerKey", "secret-admin");

        assertThatThrownBy(() -> controller.overview(null))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getCode())
                .isEqualTo(ErrorCode.FORBIDDEN);

        assertThatThrownBy(() -> controller.overview("wrong"))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getCode())
                .isEqualTo(ErrorCode.FORBIDDEN);

        verify(adminService, never()).getOverview();
    }

    @Test
    void overview_returnsOverviewWhenKeyValid() {
        ReflectionTestUtils.setField(controller, "adminTriggerKey", "secret-admin");
        AdminOverviewResponse mockOverview = AdminOverviewResponse.builder()
                .totalUsers(12)
                .totalDailyActivities(80)
                .totalExerciseSessions(34)
                .totalGoals(18)
                .activeGoals(14)
                .firebaseActive(false)
                .aiMode("smart-engine")
                .serverTime(Instant.now())
                .build();
        when(adminService.getOverview()).thenReturn(mockOverview);

        ApiResponse<AdminOverviewResponse> res = controller.overview("secret-admin");

        assertThat(res.success()).isTrue();
        assertThat(res.data().totalUsers()).isEqualTo(12);
        assertThat(res.data().aiMode()).isEqualTo("smart-engine");
    }
}
