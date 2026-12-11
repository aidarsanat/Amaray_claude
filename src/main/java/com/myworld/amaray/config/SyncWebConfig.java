package com.myworld.amaray.config;

import com.myworld.amaray.service.SyncService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.util.Set;

/**
 * После каждого успешного изменения данных (POST, PUT, PATCH, DELETE в /api) просит SyncService
 * выгрузить свежую копию в папку синхронизации. Запросы самой синхронизации не считаются.
 */
@Configuration
@RequiredArgsConstructor
public class SyncWebConfig implements WebMvcConfigurer {

    private static final Set<String> CHANGES = Set.of("POST", "PUT", "PATCH", "DELETE");

    private final SyncService sync;

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override
            public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, Exception ex) {
                if (ex == null && response.getStatus() < 400 && CHANGES.contains(request.getMethod())) {
                    sync.scheduleExport();
                }
            }
        }).addPathPatterns("/api/**").excludePathPatterns("/api/sync/**");
    }
}
