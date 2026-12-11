package com.myworld.amaray.controller;

import com.myworld.amaray.service.SyncService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.util.Map;

/** Синхронизация через общую папку (см. SyncService). */
@RestController
@RequestMapping("/api/sync")
@RequiredArgsConstructor
public class SyncController {

    private final SyncService service;

    // GET /api/sync/status: есть ли в папке данные новее, когда была последняя выгрузка
    @GetMapping("/status")
    public SyncService.Status status() {
        return service.status();
    }

    // POST /api/sync/load: заменить данные этого компьютера копией из папки
    @PostMapping("/load")
    public ResponseEntity<Map<String, String>> load() throws IOException {
        return ResponseEntity.ok(Map.of("savedCopy", service.loadRemote()));
    }

    // POST /api/sync/push: оставить данные этого компьютера и выгрузить их в папку поверх
    @PostMapping("/push")
    public SyncService.Status push() {
        service.exportNow();
        return service.status();
    }
}
