package com.myworld.amaray.controller;

import com.myworld.amaray.exception.BadRequestException;
import com.myworld.amaray.service.BackupService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;

import java.io.IOException;
import java.time.LocalDate;
import java.util.Map;

/** Резервная копия всех данных: скачать (GET) и загрузить обратно (POST, заменяет всё). */
@RestController
@RequestMapping("/api/backup")
@RequiredArgsConstructor
public class BackupController {

    private final BackupService service;

    // GET /api/backup: zip со всей базой и картинками
    @GetMapping
    public ResponseEntity<StreamingResponseBody> download() {
        String name = "amaray-" + LocalDate.now() + ".zip";
        StreamingResponseBody body = service::writeBackup;
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + name + "\"")
                .contentType(MediaType.parseMediaType("application/zip"))
                .body(body);
    }

    // POST /api/backup, multipart-поле file: заменить все данные копией.
    // В ответе savedCopy: куда сохранено прежнее состояние
    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, String>> restore(@RequestParam("file") MultipartFile file) throws IOException {
        if (file.isEmpty()) throw new BadRequestException("Файл пуст");
        return ResponseEntity.ok(Map.of("savedCopy", service.restore(file.getBytes())));
    }
}
