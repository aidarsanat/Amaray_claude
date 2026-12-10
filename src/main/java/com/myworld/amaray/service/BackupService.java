package com.myworld.amaray.service;

import com.myworld.amaray.exception.BadRequestException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.sql.DataSource;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.List;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

/**
 * Резервная копия всех данных одним zip-файлом:
 *   amaray.sql  — вся база H2 (таблицы, связи, теги, документы, год мира), сделанная командой SCRIPT;
 *   images/...  — картинки из app.images.dir.
 * Загрузка копии заменяет базу и картинки целиком. Перед этим текущее состояние
 * сохраняется в app.backups.dir (before-restore-<дата>.zip), а если загрузка сломалась на середине,
 * база сразу возвращается к прежнему виду.
 * Копия переносится между компьютерами с той же версией приложения (база H2).
 */
@Service
public class BackupService {

    private static final String SQL_ENTRY = "amaray.sql";
    private static final String IMAGES_PREFIX = "images/";
    /** Имя картинки в архиве: без папок и «..», как их создаёт ImageController. */
    private static final Pattern SAFE_NAME = Pattern.compile("[A-Za-z0-9._-]+");

    private final DataSource dataSource;
    private final Path imagesRoot;
    private final Path backupsRoot;

    public BackupService(DataSource dataSource,
                         @Value("${app.images.dir:./data/images}") String imagesDir,
                         @Value("${app.backups.dir:./data/backups}") String backupsDir) {
        this.dataSource = dataSource;
        this.imagesRoot = Path.of(imagesDir).toAbsolutePath().normalize();
        this.backupsRoot = Path.of(backupsDir).toAbsolutePath().normalize();
    }

    // ───────────────────────── Выгрузка ─────────────────────────

    /** Записать копию всех данных в поток (zip). */
    public synchronized void writeBackup(OutputStream out) throws IOException {
        Path sql = Files.createTempFile("amaray-", ".sql");
        try {
            dumpDatabase(sql);
            writeZip(sql, out);
        } finally {
            Files.deleteIfExists(sql);
        }
    }

    private void writeZip(Path sql, OutputStream out) throws IOException {
        ZipOutputStream zip = new ZipOutputStream(out);
        zip.putNextEntry(new ZipEntry(SQL_ENTRY));
        Files.copy(sql, zip);
        zip.closeEntry();
        for (Path image : listImages()) {
            zip.putNextEntry(new ZipEntry(IMAGES_PREFIX + image.getFileName()));
            Files.copy(image, zip);
            zip.closeEntry();
        }
        zip.finish(); // сам поток закрывает тот, кто его открыл
    }

    // ───────────────────────── Загрузка ─────────────────────────

    /**
     * Заменить все данные копией из zip. Возвращает путь, куда сохранено прежнее состояние.
     */
    public synchronized String restore(byte[] zipBytes) throws IOException {
        Path tmp = Files.createTempDirectory("amaray-restore-");
        try {
            // 1. Распаковать и проверить, что это наша копия
            Path newSql = tmp.resolve(SQL_ENTRY);
            Path newImages = tmp.resolve("images");
            Files.createDirectories(newImages);
            unzip(zipBytes, newSql, newImages);
            if (!Files.isRegularFile(newSql)) {
                throw new BadRequestException("Это не резервная копия Amaray: в архиве нет " + SQL_ENTRY);
            }

            // 2. Сохранить текущее состояние: и в папку копий, и рядом для отката
            Path currentSql = tmp.resolve("current.sql");
            dumpDatabase(currentSql);
            Files.createDirectories(backupsRoot);
            String stamp = LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyy-MM-dd_HH-mm-ss"));
            Path saved = backupsRoot.resolve("before-restore-" + stamp + ".zip");
            try (OutputStream o = Files.newOutputStream(saved)) {
                writeZip(currentSql, o);
            }

            // 3. Заменить базу. Если скрипт не прошёл, вернуть прежнюю
            try {
                loadDatabase(newSql);
            } catch (SQLException e) {
                try {
                    loadDatabase(currentSql);
                } catch (SQLException rollback) {
                    throw new IOException("Копия не загрузилась, и вернуть прежнюю базу не удалось. "
                            + "Прежнее состояние сохранено в " + saved, rollback);
                }
                throw new BadRequestException("Копия не загрузилась, база осталась прежней: " + e.getMessage());
            }

            // 4. Заменить картинки
            Files.createDirectories(imagesRoot);
            for (Path old : listImages()) Files.delete(old);
            try (Stream<Path> files = Files.list(newImages)) {
                for (Path f : files.toList()) {
                    Files.copy(f, imagesRoot.resolve(f.getFileName()), StandardCopyOption.REPLACE_EXISTING);
                }
            }
            return saved.toString();
        } finally {
            deleteRecursively(tmp);
        }
    }

    private void unzip(byte[] zipBytes, Path sqlTarget, Path imagesTarget) throws IOException {
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(zipBytes))) {
            ZipEntry e;
            while ((e = zip.getNextEntry()) != null) {
                if (e.isDirectory()) continue;
                String name = e.getName();
                if (name.equals(SQL_ENTRY)) {
                    Files.copy(zip, sqlTarget, StandardCopyOption.REPLACE_EXISTING);
                } else if (name.startsWith(IMAGES_PREFIX)) {
                    String file = name.substring(IMAGES_PREFIX.length());
                    // только простые имена файлов: архив не может записать что-то за пределами папки
                    if (SAFE_NAME.matcher(file).matches() && !file.equals("..") && !file.equals(".")) {
                        Files.copy(zip, imagesTarget.resolve(file), StandardCopyOption.REPLACE_EXISTING);
                    }
                }
            }
        } catch (java.util.zip.ZipException e) {
            throw new BadRequestException("Файл повреждён или это не zip-архив");
        }
    }

    // ───────────────────────── База H2 ─────────────────────────

    /** Вся база в SQL-скрипт (встроенная команда H2). */
    private void dumpDatabase(Path target) throws IOException {
        exec("SCRIPT TO " + literal(target) + " CHARSET 'UTF-8'");
    }

    /** Стереть базу и выполнить скрипт копии. */
    private void loadDatabase(Path script) throws SQLException {
        try (Connection c = dataSource.getConnection(); Statement st = c.createStatement()) {
            st.execute("DROP ALL OBJECTS");
            st.execute("RUNSCRIPT FROM " + literal(script) + " CHARSET 'UTF-8'");
        }
    }

    private void exec(String sql) throws IOException {
        try (Connection c = dataSource.getConnection(); Statement st = c.createStatement()) {
            st.execute(sql);
        } catch (SQLException e) {
            throw new IOException("Ошибка базы данных: " + e.getMessage(), e);
        }
    }

    /** Путь к файлу как строка SQL в одинарных кавычках. */
    private static String literal(Path p) {
        return "'" + p.toAbsolutePath().toString().replace("'", "''") + "'";
    }

    // ───────────────────────── Файлы ─────────────────────────

    private List<Path> listImages() throws IOException {
        if (!Files.isDirectory(imagesRoot)) return List.of();
        try (Stream<Path> files = Files.list(imagesRoot)) {
            return files.filter(Files::isRegularFile).sorted().toList();
        }
    }

    private static void deleteRecursively(Path dir) {
        try (Stream<Path> walk = Files.walk(dir)) {
            walk.sorted(Comparator.reverseOrder()).forEach(p -> p.toFile().delete());
        } catch (IOException ignored) {
            // временная папка: если не удалилась, её уберёт система
        }
    }
}
