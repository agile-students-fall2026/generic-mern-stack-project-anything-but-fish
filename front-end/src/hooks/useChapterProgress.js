import { useCallback, useEffect, useRef, useState } from "react";
import { completeChapter, getChapterProgress, saveChapterProgress } from "../lib/chapter-api";

async function writeWithTimeout(action) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try { return await action({ signal: controller.signal }); }
  catch (error) {
    if (controller.signal.aborted) throw new Error("Saving progress is taking too long. Please retry.");
    throw error;
  } finally { clearTimeout(timer); }
}

export default function useChapterProgress(chapterId, enabled, { readOnly = false } = {}) {
  const [progress, setProgress] = useState(null);
  const [loading, setLoading] = useState(enabled);
  const [firstSavePending, setFirstSavePending] = useState(enabled && !readOnly);
  const [saving, setSaving] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [error, setError] = useState(null);
  const [completion, setCompletion] = useState(null);
  const [rewardNotifications, setRewardNotifications] = useState([]);
  const nextRewardId = useRef(0);

  const showRewards = useCallback(({ awardedItems = [], unlockedCharacters = [] }) => {
    const notifications = unlockedCharacters.map((character) => ({
      id: nextRewardId.current++,
      character,
    }));

    if (awardedItems.length) {
      notifications.push({
        id: nextRewardId.current++,
        items: awardedItems,
      });
    }

    if (notifications.length) {
      setRewardNotifications((current) => [...current, ...notifications]);
    }
  }, []);

  const dismissReward = useCallback(() => {
    setRewardNotifications((current) => current.slice(1));
  }, []);

  const [readAttempt, setReadAttempt] = useState(0);
  const alive = useRef(false);
  const ready = useRef(false);
  const latest = useRef(null);
  const lastRecordedEntry = useRef(null);
  const failure = useRef(null);
  const queue = useRef([]);
  const writing = useRef(false);
  const finishing = useRef(false);

  useEffect(() => {
    alive.current = true;

    return () => {
      alive.current = false;
      queue.current = [];
    };
  }, []);

  useEffect(() => {
    ready.current = false;
    lastRecordedEntry.current = null;
    setFirstSavePending(enabled && !readOnly);

    if (!enabled) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    let active = true;
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 15000);

    setLoading(true);
    setError(null);
    failure.current = null;

    getChapterProgress(chapterId, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;

        latest.current = result;
        setProgress(result);
        ready.current = true;
      })
      .catch((cause) => {
        if (!active) return;

        failure.current = {
          message: timedOut
            ? "Loading progress is taking too long. Please retry."
            : cause.message,
          status: cause.status,
          action: "read",
        };

        setError(failure.current);
      })
      .finally(() => {
        clearTimeout(timer);

        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [chapterId, enabled, readOnly, readAttempt]);

  const flush = useCallback(async () => {
    if (
      !enabled ||
      readOnly ||
      writing.current ||
      failure.current ||
      !ready.current ||
      !queue.current.length
    ) {
      return;
    }

    writing.current = true;
    setSaving(true);

    try {
      while (alive.current && queue.current.length) {
        const entryId = queue.current[0];

        try {
          // Save entries in reading order.
          const result = await writeWithTimeout((options) =>
            saveChapterProgress(chapterId, entryId, options),
          );

          if (!alive.current) return;

          if (result.entryId !== entryId) {
            throw new Error("The saved page did not match. Please retry.");
          }

          queue.current.shift();
          latest.current = result;
          lastRecordedEntry.current = entryId;

          setFirstSavePending(false);
          setProgress(result);
          showRewards(result);
        } catch (cause) {
          if (!alive.current) return;

          failure.current = {
            message: cause.message,
            status: cause.status,
            action: "write",
          };

          setError(failure.current);
          break;
        }
      }
    } finally {
      writing.current = false;

      if (alive.current) {
        setSaving(false);
      }
    }
  }, [chapterId, enabled, readOnly, showRewards]);

  const recordEntry = useCallback((entryId) => {
    if (
      !enabled ||
      readOnly ||
      !ready.current ||
      finishing.current
    ) {
      return;
    }

    // A GET can return this page while Continue still points to another chapter.
    const previous = queue.current.length
      ? queue.current.at(-1)
      : lastRecordedEntry.current;

    if (previous === entryId) return;

    queue.current.push(entryId);
    void flush();
  }, [enabled, readOnly, flush]);

  const finish = useCallback(async () => {
    if (
      !enabled ||
      readOnly ||
      !ready.current ||
      writing.current ||
      queue.current.length ||
      finishing.current
    ) {
      return;
    }

    finishing.current = true;
    setCompleting(true);
    setError(null);
    failure.current = null;

    try {
      const result = await writeWithTimeout((options) =>
        completeChapter(chapterId, options),
      );

      if (!alive.current) return;

      latest.current = result.progress;
      setProgress(result.progress);
      setCompletion(result);
      showRewards(result);
    } catch (cause) {
      if (!alive.current) return;

      failure.current = {
        message: cause.message,
        status: cause.status,
        action: "complete",
      };

      setError(failure.current);
    } finally {
      finishing.current = false;

      if (alive.current) {
        setCompleting(false);
      }
    }
  }, [chapterId, enabled, readOnly, showRewards]);

  const retry = useCallback(() => {
    const action = failure.current?.action;

    failure.current = null;
    setError(null);

    if (action === "read") {
      setReadAttempt((value) => value + 1);
    } else if (action === "complete") {
      void finish();
    } else {
      void flush();
    }
  }, [finish, flush]);

  const resume = useCallback(() => {
    if (writing.current || finishing.current) return;

    queue.current = [];
    failure.current = null;
    setError(null);

    return latest.current;
  }, []);

  return {
    progress,
    loading,
    firstSavePending,
    saving,
    completing,
    error,
    completion,
    rewardNotifications,
    dismissReward,
    recordEntry,
    finish,
    retry,
    resume,
  };
}
