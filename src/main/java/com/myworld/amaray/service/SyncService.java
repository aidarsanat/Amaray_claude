package com.myworld.amaray.service;

import com.myworld.amaray.exception.BadRequestException;
import jakarta.annotation.PreDestroy;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Properties;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

/**
 * Синхронизация между компьютерами через общую папку (её передаёт Syncthing или другое облако).
 *
 * Сама база не синхронизируется: пока приложение работает, файл базы открыт, и копировать его опасно.
 * Вместо этого через несколько секунд после любой правки в папку кладётся свежая резервная копия:
 *   amaray-latest.zip   — копия всех данных (как кнопка «Скачать резервную копию»);
 *   amaray-latest.info  — кто и когда её сделал, и контрольная сумма zip.
 *
 * Другой компьютер видит, что копия в папке не та, которую он сам последний раз выгружал или загружал,
 * и предлагает её загрузить. Пока выбор не сделан, этот компьютер ничего в папку не выгружает,
 * чтобы не затереть чужие правки.
 */
@Service
public class SyncService {

    private static final String ZIP = "amaray-latest.zip";
    private static final String INFO = "amaray-latest.info";
    private static final long DELAY_SECONDS = 5;

    private final BackupService backup;
    private final boolean enabled;
    private final Path dir;
    private final Path stateFile;
    private final String device;

    private final ScheduledExecutorService executor = Executors.newSingleThreadScheduledExecutor(r -> {
        Thread t = new Thread(r, "amaray-sync");
        t.setDaemon(true);
        return t;
    });
    private ScheduledFuture<?> pending;
    private volatile Instant lastExportAt;
    private volatile String lastError;

    public SyncService(BackupService backup,
                       @Value("${app.sync.enabled:true}") boolean enabled,
                       @Value("${app.sync.dir:${user.home}/Amaray-sync}") String dir,
                       @Value("${app.sync.state-file:./data/sync-state.properties}") String stateFile,
                       @Value("${app.sync.device:}") String device) {
        this.backup = backup;
        this.enabled = enabled;
        this.dir = Path.of(dir).toAbsolutePath().normalize();
        this.stateFile = Path.of(stateFile).toAbsolutePath().normalize();
        this.device = device.isBlank() ? hostName() : device;
    }

    // ───────────────────────── Состояние ─────────────────────────

    /** Что лежит в папке синхронизации. */
    public record Remote(String id, Instant savedAt, String device, String sha256, boolean ready) {}

    /**
     * Ответ для плашки во фронтенде.
     * remoteNewer — в папке копия, которой этот компьютер ещё не видел (её стоит загрузить);
     * пока remoteNewer = true, выгрузка с этого компьютера приостановлена.
     */
    public record Status(boolean enabled, String dir, String device, Remote remote, boolean remoteNewer,
                         Instant lastExportAt, boolean exportPending, String lastError) {}

    public synchronized Status status() {
        if (!enabled) return new Status(false, dir.toString(), device, null, false, null, false, null);
        Remote remote = readRemote();
        return new Status(true, dir.toString(), device, remote, isRemoteNewer(remote), lastExportAt,
                pending != null && !pending.isDone(), lastError);
    }

    /** В папке копия, которую этот компьютер не делал и не загружал. */
    private boolean isRemoteNewer(Remote remote) {
        return remote != null && !remote.id().equals(readState().getProperty("lastSyncedId"));
    }

    // ───────────────────────── Выгрузка ─────────────────────────

    /** Вызывается после каждого изменения данных: выгрузка через несколько секунд тишины. */
    public synchronized void scheduleExport() {
        if (!enabled) return;
        if (pending != null) pending.cancel(false);
        pending = executor.schedule(this::exportIfAllowed, DELAY_SECONDS, TimeUnit.SECONDS);
    }

    private void exportIfAllowed() {
        synchronized (this) {
            if (isRemoteNewer(readRemote())) {
                // на другом компьютере есть правки, которых здесь нет: ждём решения в плашке
                lastError = null;
                return;
            }
        }
        exportNow();
    }

    /** Выгрузить копию в папку прямо сейчас (и при «Оставить данные этого компьютера»). */
    public synchronized void exportNow() {
        if (!enabled) return;
        try {
            Files.createDirectories(dir);
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            backup.writeBackup(bytes);
            byte[] zip = bytes.toByteArray();

            String id = UUID.randomUUID().toString();
            Instant now = Instant.now();
            // Сначала zip, потом info: другой компьютер считает копию готовой, только когда сумма совпала
            writeAtomically(dir.resolve(ZIP), zip);
            Properties info = new Properties();
            info.setProperty("id", id);
            info.setProperty("savedAt", now.toString());
            info.setProperty("device", device);
            info.setProperty("sha256", sha256(zip));
            writeAtomically(dir.resolve(INFO), toBytes(info));

            Properties state = readState();
            state.setProperty("lastSyncedId", id);
            writeState(state);
            lastExportAt = now;
            lastError = null;
        } catch (IOException | RuntimeException e) {
            lastError = "Не удалось выгрузить в папку синхронизации: " + e.getMessage();
        }
    }

    // ───────────────────────── Загрузка ─────────────────────────

    /** Загрузить копию из папки (заменяет все данные, прежние сохраняются в data/backups). */
    public synchronized String loadRemote() throws IOException {
        if (!enabled) throw new BadRequestException("Синхронизация выключена");
        Remote remote = readRemote();
        if (remote == null) throw new BadRequestException("В папке синхронизации нет копии");
        if (!remote.ready()) {
            throw new BadRequestException("Копия ещё передаётся с другого компьютера. Подождите немного и попробуйте снова");
        }
        byte[] zip = Files.readAllBytes(dir.resolve(ZIP));
        String saved = backup.restore(zip);
        if (pending != null) pending.cancel(false); // правки до загрузки больше не актуальны
        Properties state = readState();
        state.setProperty("lastSyncedId", remote.id());
        writeState(state);
        lastError = null;
        return saved;
    }

    // ───────────────────────── Запуск и остановка ─────────────────────────

    /** Первый запуск с пустой папкой: сразу выгрузить, чтобы другому компьютеру было что загрузить. */
    @EventListener(ApplicationReadyEvent.class)
    public void onStart() {
        if (enabled && readRemote() == null) executor.execute(this::exportNow);
    }

    /** При остановке (Ctrl+C) выгрузить последние правки, если выгрузка ещё ждала своей очереди. */
    @PreDestroy
    public void onStop() {
        boolean flush;
        synchronized (this) {
            flush = pending != null && !pending.isDone() && pending.cancel(false);
        }
        if (flush) exportIfAllowed();
        executor.shutdown();
    }

    // ───────────────────────── Файлы ─────────────────────────

    private Remote readRemote() {
        Path infoFile = dir.resolve(INFO);
        Path zipFile = dir.resolve(ZIP);
        if (!Files.isRegularFile(infoFile)) return null;
        try {
            Properties p = new Properties();
            try (InputStream in = Files.newInputStream(infoFile)) {
                p.load(in);
            }
            String id = p.getProperty("id");
            if (id == null) return null;
            String sum = p.getProperty("sha256", "");
            // zip и info передаются по отдельности: копия готова, когда сумма zip совпала с записанной
            boolean ready = Files.isRegularFile(zipFile) && sum.equals(sha256(Files.readAllBytes(zipFile)));
            Instant savedAt = parseInstant(p.getProperty("savedAt"));
            return new Remote(id, savedAt, p.getProperty("device", "?"), sum, ready);
        } catch (IOException e) {
            return null;
        }
    }

    private Properties readState() {
        Properties p = new Properties();
        if (Files.isRegularFile(stateFile)) {
            try (InputStream in = Files.newInputStream(stateFile)) {
                p.load(in);
            } catch (IOException ignored) {
                // повреждённый файл состояния: считаем, что синхронизаций ещё не было
            }
        }
        return p;
    }

    private void writeState(Properties p) throws IOException {
        Files.createDirectories(stateFile.getParent());
        writeAtomically(stateFile, toBytes(p));
    }

    /** Записать во временный файл рядом и переименовать: читатель никогда не видит файл наполовину. */
    private static void writeAtomically(Path target, byte[] data) throws IOException {
        Path tmp = target.resolveSibling(target.getFileName() + ".tmp");
        Files.write(tmp, data);
        try {
            Files.move(tmp, target, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        } catch (AtomicMoveNotSupportedException e) {
            Files.move(tmp, target, StandardCopyOption.REPLACE_EXISTING);
        }
    }

    private static byte[] toBytes(Properties p) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (OutputStream o = out) {
            p.store(o, "Amaray sync");
        }
        return out.toByteArray();
    }

    private static String sha256(byte[] data) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(data));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static Instant parseInstant(String s) {
        try {
            return s == null ? null : Instant.parse(s);
        } catch (RuntimeException e) {
            return null;
        }
    }

    private static String hostName() {
        try {
            return InetAddress.getLocalHost().getHostName();
        } catch (IOException e) {
            return "компьютер";
        }
    }
}
