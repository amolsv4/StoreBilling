package com.retailpos.common.util;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.util.StringUtils;

/**
 * The client address recorded in audit entries: the first {@code X-Forwarded-For} entry when the
 * request came through a reverse proxy, otherwise the socket's remote address. The header is only
 * trustworthy if the proxy overwrites it, so treat the value as informational.
 */
public final class ClientIpResolver {

    private ClientIpResolver() {
    }

    public static String resolve(HttpServletRequest request) {
        String forwardedFor = request.getHeader("X-Forwarded-For");
        if (StringUtils.hasText(forwardedFor)) {
            return forwardedFor.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
