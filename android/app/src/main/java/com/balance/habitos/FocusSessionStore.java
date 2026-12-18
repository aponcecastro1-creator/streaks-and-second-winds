package com.balance.habitos;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public final class FocusSessionStore {
    private static final String PREFS_NAME = "balance_focus_live_session";
    private static final String KEY_STATE = "state_json";
    private static final String KEY_PENDING_FINISHED = "pending_finished_json";
    private static final Handler MAIN_HANDLER = new Handler(Looper.getMainLooper());
    private static final Object LOCK = new Object();

    public interface SessionChangeListener {
        void onSessionChangedFromNative(Snapshot snapshot, JSONArray pendingFinished);
    }

    private static SessionChangeListener changeListener;

    private FocusSessionStore() {}

    public static final class Snapshot {
        public final String mode; // "timer" | "stopwatch"
        public final String status; // "idle" | "running" | "paused"
        public final long targetMs;
        public final long accumulatedMs;
        public final long startedAt;
        public final String habitId;
        public final String displayTitle;
        public final String label;
        public final boolean autoCheckHabit;
        public final long triggerAtMs;
        public final String sound;
        public final boolean vibrate;
        public final String alarmTitle;
        public final String alarmBody;
        public final long updatedAt;

        public Snapshot(
            String mode,
            String status,
            long targetMs,
            long accumulatedMs,
            long startedAt,
            String habitId,
            String displayTitle,
            String label,
            boolean autoCheckHabit,
            long triggerAtMs,
            String sound,
            boolean vibrate,
            String alarmTitle,
            String alarmBody,
            long updatedAt
        ) {
            this.mode = "stopwatch".equals(mode) ? "stopwatch" : "timer";
            this.status = ("running".equals(status) || "paused".equals(status)) ? status : "idle";
            this.targetMs = Math.max(60_000L, targetMs);
            this.accumulatedMs = Math.max(0L, accumulatedMs);
            this.startedAt = Math.max(0L, startedAt);
            this.habitId = habitId != null ? habitId : "";
            this.displayTitle = (displayTitle != null && !displayTitle.trim().isEmpty())
                ? displayTitle.trim()
                : "Sesión libre";
            this.label = label != null ? label : "";
            this.autoCheckHabit = autoCheckHabit;
            this.triggerAtMs = Math.max(0L, triggerAtMs);
            this.sound = (sound != null && !sound.isEmpty()) ? sound : "native";
            this.vibrate = vibrate;
            this.alarmTitle = (alarmTitle != null && !alarmTitle.isEmpty())
                ? alarmTitle
                : "¡Tiempo completado!";
            this.alarmBody = (alarmBody != null && !alarmBody.isEmpty())
                ? alarmBody
                : "Tu sesión de enfoque terminó. Toca para detener.";
            this.updatedAt = Math.max(0L, updatedAt);
        }

        public boolean isTimer() {
            return "timer".equals(mode);
        }

        public boolean isRunning() {
            return "running".equals(status);
        }

        public boolean isPaused() {
            return "paused".equals(status);
        }

        public boolean isIdle() {
            return "idle".equals(status);
        }

        public long getElapsedMs(long nowMs) {
            long runningDelta = (isRunning() && startedAt > 0L) ? Math.max(0L, nowMs - startedAt) : 0L;
            long raw = accumulatedMs + runningDelta;
            return isTimer() ? Math.min(targetMs, raw) : raw;
        }

        public long getRemainingMs(long nowMs) {
            if (!isTimer()) return 0L;
            return Math.max(0L, targetMs - getElapsedMs(nowMs));
        }

        public long getDisplaySeconds(long nowMs) {
            if (isTimer()) {
                return (long) Math.ceil(getRemainingMs(nowMs) / 1000.0);
            }
            return getElapsedMs(nowMs) / 1000L;
        }

        public JSONObject toJson() {
            JSONObject obj = new JSONObject();
            try {
                obj.put("mode", mode);
                obj.put("status", status);
                obj.put("targetMs", targetMs);
                obj.put("accumulatedMs", accumulatedMs);
                obj.put("startedAt", startedAt > 0L ? startedAt : JSONObject.NULL);
                obj.put("habitId", habitId.isEmpty() ? JSONObject.NULL : habitId);
                obj.put("displayTitle", displayTitle);
                obj.put("label", label);
                obj.put("autoCheckHabit", autoCheckHabit);
                obj.put("triggerAtMs", triggerAtMs);
                obj.put("sound", sound);
                obj.put("vibrate", vibrate);
                obj.put("alarmTitle", alarmTitle);
                obj.put("alarmBody", alarmBody);
                obj.put("updatedAt", updatedAt);
            } catch (JSONException ignored) {
                // Ignored
            }
            return obj;
        }

        public static Snapshot empty() {
            return new Snapshot(
                "timer",
                "idle",
                25 * 60_000L,
                0L,
                0L,
                "",
                "Sesión libre",
                "",
                true,
                0L,
                "native",
                true,
                "¡Tiempo completado!",
                "Tu sesión de enfoque terminó. Toca para detener.",
                0L
            );
        }

        public static Snapshot fromJson(JSONObject obj) {
            if (obj == null) return empty();
            long started = obj.isNull("startedAt") ? 0L : obj.optLong("startedAt", 0L);
            String habitId = obj.isNull("habitId") ? "" : obj.optString("habitId", "");
            return new Snapshot(
                obj.optString("mode", "timer"),
                obj.optString("status", "idle"),
                obj.optLong("targetMs", 25 * 60_000L),
                obj.optLong("accumulatedMs", 0L),
                started,
                habitId,
                obj.optString("displayTitle", "Sesión libre"),
                obj.optString("label", ""),
                obj.optBoolean("autoCheckHabit", true),
                obj.optLong("triggerAtMs", 0L),
                obj.optString("sound", "native"),
                obj.optBoolean("vibrate", true),
                obj.optString("alarmTitle", "¡Tiempo completado!"),
                obj.optString("alarmBody", "Tu sesión de enfoque terminó. Toca para detener."),
                obj.optLong("updatedAt", 0L)
            );
        }
    }

    public static void setListener(SessionChangeListener listener) {
        synchronized (LOCK) {
            changeListener = listener;
        }
    }

    public static void clearListener(SessionChangeListener listener) {
        synchronized (LOCK) {
            if (changeListener == listener) {
                changeListener = null;
            }
        }
    }

    private static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public static Snapshot load(Context context) {
        synchronized (LOCK) {
            String raw = prefs(context).getString(KEY_STATE, null);
            if (raw == null || raw.isEmpty()) return Snapshot.empty();
            try {
                return Snapshot.fromJson(new JSONObject(raw));
            } catch (JSONException ignored) {
                return Snapshot.empty();
            }
        }
    }

    public static void saveFromJs(Context context, Snapshot snapshot) {
        synchronized (LOCK) {
            prefs(context).edit().putString(KEY_STATE, snapshot.toJson().toString()).apply();
        }
    }

    public static JSONArray readPendingFinished(Context context) {
        synchronized (LOCK) {
            String raw = prefs(context).getString(KEY_PENDING_FINISHED, "[]");
            try {
                return new JSONArray(raw);
            } catch (JSONException ignored) {
                return new JSONArray();
            }
        }
    }

    public static void ackPendingFinished(Context context, Set<String> idsToRemove) {
        if (idsToRemove == null || idsToRemove.isEmpty()) return;
        synchronized (LOCK) {
            JSONArray current = readPendingFinished(context);
            JSONArray remaining = new JSONArray();
            for (int i = 0; i < current.length(); i++) {
                JSONObject item = current.optJSONObject(i);
                if (item == null) continue;
                String id = item.optString("id", "");
                if (!idsToRemove.contains(id)) {
                    remaining.put(item);
                }
            }
            prefs(context).edit().putString(KEY_PENDING_FINISHED, remaining.toString()).apply();
        }
    }

    public static Snapshot pauseNow(Context context) {
        long now = System.currentTimeMillis();
        Snapshot next;
        JSONArray pending;
        synchronized (LOCK) {
            Snapshot cur = load(context);
            if (cur.isIdle()) return cur;
            long elapsed = cur.getElapsedMs(now);
            next = new Snapshot(
                cur.mode,
                "paused",
                cur.targetMs,
                elapsed,
                0L,
                cur.habitId,
                cur.displayTitle,
                cur.label,
                cur.autoCheckHabit,
                0L,
                cur.sound,
                cur.vibrate,
                cur.alarmTitle,
                cur.alarmBody,
                now
            );
            prefs(context).edit().putString(KEY_STATE, next.toJson().toString()).apply();
            pending = readPendingFinished(context);
        }
        notifyNativeChange(next, pending);
        return next;
    }

    public static Snapshot resumeNow(Context context) {
        long now = System.currentTimeMillis();
        Snapshot next;
        JSONArray pending;
        synchronized (LOCK) {
            Snapshot cur = load(context);
            if (cur.isIdle()) return cur;
            long nextTriggerAtMs = cur.isTimer()
                ? now + Math.max(0L, cur.targetMs - cur.accumulatedMs)
                : 0L;
            next = new Snapshot(
                cur.mode,
                "running",
                cur.targetMs,
                cur.accumulatedMs,
                now,
                cur.habitId,
                cur.displayTitle,
                cur.label,
                cur.autoCheckHabit,
                nextTriggerAtMs,
                cur.sound,
                cur.vibrate,
                cur.alarmTitle,
                cur.alarmBody,
                now
            );
            prefs(context).edit().putString(KEY_STATE, next.toJson().toString()).apply();
            pending = readPendingFinished(context);
        }
        notifyNativeChange(next, pending);
        return next;
    }

    public static Snapshot resetNow(Context context) {
        long now = System.currentTimeMillis();
        Snapshot next;
        JSONArray pending;
        synchronized (LOCK) {
            Snapshot cur = load(context);
            next = new Snapshot(
                cur.mode,
                "idle",
                cur.targetMs,
                0L,
                0L,
                cur.habitId,
                cur.displayTitle,
                cur.label,
                cur.autoCheckHabit,
                0L,
                cur.sound,
                cur.vibrate,
                cur.alarmTitle,
                cur.alarmBody,
                now
            );
            prefs(context).edit().putString(KEY_STATE, next.toJson().toString()).apply();
            pending = readPendingFinished(context);
        }
        notifyNativeChange(next, pending);
        return next;
    }

    public static Snapshot finishStopwatchNow(Context context) {
        long now = System.currentTimeMillis();
        Snapshot next;
        JSONArray pending;
        synchronized (LOCK) {
            Snapshot cur = load(context);
            long elapsedSec = Math.max(1L, cur.getElapsedMs(now) / 1000L);
            pending = readPendingFinished(context);
            if (!cur.isIdle()) {
                JSONObject item = new JSONObject();
                try {
                    item.put("id", UUID.randomUUID().toString());
                    item.put("mode", cur.mode);
                    item.put("durationSeconds", elapsedSec);
                    item.put("habitId", cur.habitId.isEmpty() ? JSONObject.NULL : cur.habitId);
                    item.put("label", cur.label);
                    item.put("autoCheckHabit", cur.autoCheckHabit);
                    item.put("completedAt", now);
                    pending.put(item);
                } catch (JSONException ignored) {
                    // Ignored
                }
            }
            next = new Snapshot(
                cur.mode,
                "idle",
                cur.targetMs,
                0L,
                0L,
                cur.habitId,
                cur.displayTitle,
                cur.label,
                cur.autoCheckHabit,
                0L,
                cur.sound,
                cur.vibrate,
                cur.alarmTitle,
                cur.alarmBody,
                now
            );
            prefs(context)
                .edit()
                .putString(KEY_STATE, next.toJson().toString())
                .putString(KEY_PENDING_FINISHED, pending.toString())
                .apply();
        }
        notifyNativeChange(next, pending);
        return next;
    }

    private static void notifyNativeChange(Snapshot snapshot, JSONArray pendingFinished) {
        final SessionChangeListener listener;
        synchronized (LOCK) {
            listener = changeListener;
        }
        if (listener == null) return;
        MAIN_HANDLER.post(() -> listener.onSessionChangedFromNative(snapshot, pendingFinished));
    }

    public static String formatClock(long totalSeconds) {
        long safe = Math.max(0L, totalSeconds);
        long hours = safe / 3600L;
        long minutes = (safe % 3600L) / 60L;
        long seconds = safe % 60L;
        if (hours > 0L) {
            return String.format(Locale.US, "%02d:%02d:%02d", hours, minutes, seconds);
        }
        return String.format(Locale.US, "%02d:%02d", minutes, seconds);
    }

    public static Set<String> parseIdSet(JSONArray arr) {
        Set<String> set = new HashSet<>();
        if (arr == null) return set;
        for (int i = 0; i < arr.length(); i++) {
            String val = arr.optString(i, "");
            if (!val.isEmpty()) set.add(val);
        }
        return set;
    }
}