package com.myworld.amaray.controller;

import jakarta.servlet.http.HttpServletRequest;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.SpringApplication;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Управление самим приложением: кнопка «Выключить» в шапке и скрипт запуска. */
@RestController
@RequestMapping("/api/system")
@RequiredArgsConstructor
public class SystemController {

    private static final Logger log = LoggerFactory.getLogger(SystemController.class);

    private final ConfigurableApplicationContext context;

    // POST /api/system/shutdown: аккуратно выключить бэкенд.
    // Закрытие контекста вызывает SyncService.onStop (выгрузка последних правок в папку синхронизации)
    // и закрывает базу. Скрипт запуска видит, что бэкенд завершился, и выключает фронтенд.
    // Разрешено только с этого компьютера: фронтенд (Vite) ходит сюда с localhost,
    // а прямой запрос по сети к порту 8080 с другого устройства получит отказ.
    @PostMapping("/shutdown")
    public ResponseEntity<Map<String, String>> shutdown(HttpServletRequest request) {
        if (!isLocal(request.getRemoteAddr())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "Выключить Amaray можно только с этого компьютера"));
        }
        log.info("Выключение по запросу из приложения");
        // Отдельный поток с паузой: сначала ответ успевает уйти в браузер, потом всё закрывается
        Thread stopper = new Thread(() -> {
            try {
                Thread.sleep(300);
            } catch (InterruptedException ignored) {
                Thread.currentThread().interrupt();
            }
            int code = SpringApplication.exit(context, () -> 0);
            System.exit(code);
        }, "amaray-shutdown");
        stopper.setDaemon(false);
        stopper.start();
        return ResponseEntity.ok(Map.of("status", "stopping"));
    }

    private static boolean isLocal(String address) {
        try {
            return InetAddress.getByName(address).isLoopbackAddress();
        } catch (UnknownHostException e) {
            return false;
        }
    }
}
