package com.example.fitsense.common.security;

import com.example.fitsense.common.exception.ApiException;
import com.example.fitsense.common.exception.ErrorCode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.springframework.util.StringUtils;

/**
 * Constant-time X-Admin-Key validator shared by administrative endpoints.
 */
public final class AdminKeyVerifier {

    private AdminKeyVerifier() {}

    public static void requireValid(String expectedKey, String providedKey) {
        if (!StringUtils.hasText(expectedKey)
                || !StringUtils.hasText(providedKey)
                || !MessageDigest.isEqual(
                        expectedKey.getBytes(StandardCharsets.UTF_8),
                        providedKey.getBytes(StandardCharsets.UTF_8))) {
            throw new ApiException(ErrorCode.FORBIDDEN, "Admin trigger key required");
        }
    }
}
