package com.example.fitsense.admin.controller;

import com.example.fitsense.admin.dto.AdminOverviewResponse;
import com.example.fitsense.admin.service.AdminService;
import com.example.fitsense.common.response.ApiResponse;
import com.example.fitsense.common.security.AdminKeyVerifier;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
@Tag(name = "Admin", description = "Protected system monitoring overview")
@SecurityRequirement(name = "bearerAuth")
public class AdminController {

    private final AdminService adminService;

    @Value("${fitsense.notifications.admin-trigger-key:}")
    private String adminTriggerKey;

    @GetMapping("/overview")
    @Operation(summary = "System overview counts & service status (requires X-Admin-Key)")
    public ApiResponse<AdminOverviewResponse> overview(
            @RequestHeader(value = "X-Admin-Key", required = false) String providedKey
    ) {
        AdminKeyVerifier.requireValid(adminTriggerKey, providedKey);
        return ApiResponse.ok(adminService.getOverview());
    }
}
