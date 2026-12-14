import {
  Button,
  Center,
  Modal,
  Overlay,
  Portal,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { useState } from "react";
import { shutdownApp } from "../api/client";

/**
 * Кнопка «Выключить» в шапке. После подтверждения бэкенд выгружает последние правки
 * в папку синхронизации и закрывается, скрипт запуска выключает фронтенд, окно терминала закрывается само.
 */
export function ShutdownButton() {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await shutdownApp();
      setAsking(false);
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    // Portal: шапка — отдельный слой, без него заставка не перекрыла бы боковое меню
    return (
      <Portal>
        <Overlay
          fixed
          blur={4}
          backgroundOpacity={0.85}
          color="#000"
          zIndex={1000}
        >
          <Center h="100%">
            <Stack align="center" gap="xs">
              <Title order={2} c="white">
                Amaray выключен
              </Title>
              <Text c="dimmed">
                Правки сохранены. Эту вкладку можно закрыть.
              </Text>
            </Stack>
          </Center>
        </Overlay>
      </Portal>
    );
  }

  return (
    <>
      <Button
        variant="subtle"
        color="gray"
        size="compact-sm"
        onClick={() => setAsking(true)}
        title="Выключить Amaray"
      >
        ⏻ Выключить
      </Button>
      <Modal
        opened={asking}
        onClose={() => setAsking(false)}
        title="Выключить Amaray?"
        centered
        size="sm"
      >
        <Stack>
          <Text size="sm">
            Последние правки сохранятся и уйдут в папку синхронизации, затем
            бэкенд и фронтенд выключатся, а окно терминала закроется само.
          </Text>
          {error && (
            <Text size="sm" c="red">
              Не получилось: {error}
            </Text>
          )}
          <Button color="red" loading={busy} onClick={run}>
            Выключить
          </Button>
        </Stack>
      </Modal>
    </>
  );
}
