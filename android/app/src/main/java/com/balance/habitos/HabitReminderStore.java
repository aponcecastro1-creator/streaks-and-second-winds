package com.balance.habitos;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import java.util.Calendar;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public final class HabitReminderStore {
    private static final String PREFS_NAME = "balance_habit_reminders";
    private static final String KEY_REMINDERS = "reminders_json";
    private static final String KEY_HABIT_STATES = "habit_states_json";
    private static final String KEY_REQUEST_CODES = "scheduled_request_codes";
    private static final String KEY_LAST_SYNC_DATE = "last_sync_date";
    private static final String KEY_PENDING_COUNT = "pending_count";
    private static final String KEY_TOTAL_HABITS = "total_habits_count";

    private static final String KEY_NIGHTLY_ENABLED = "nightly_enabled";
    private static final String KEY_NIGHTLY_HOUR = "nightly_hour";
    private static final String KEY_NIGHTLY_MINUTE = "nightly_minute";

    private static final String KEY_DANGER_ENABLED = "danger_enabled";
    private static final String KEY_DANGER_HOUR = "danger_hour";
    private static final String KEY_DANGER_MINUTE = "danger_minute";
    private static final String KEY_DANGER_MIN_DAYS = "danger_min_days";

    public static final int NIGHTLY_REQUEST_CODE = 4901;
    public static final int NIGHTLY_NOTIFICATION_ID = 4902;
    public static final int DANGER_REQUEST_CODE = 4903;
    public static final int DANGER_NOTIFICATION_ID = 4904;

    public static final class DangerEvaluation {
        public final int count;
        public final String singleName;
        public final int singleDays;
        public final int minDays;

        public DangerEvaluation(int count, String singleName, int singleDays, int minDays) {
            this.count = count;
            this.singleName = singleName;
            this.singleDays = singleDays;
            this.minDays = minDays;
        }
    }

    private HabitReminderStore() {}

    private static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public static String todayIso() {
        Calendar cal = Calendar.getInstance();
        return String.format(
            Locale.US,
            "%04d-%02d-%02d",
            cal.get(Calendar.YEAR),
            cal.get(Calendar.MONTH) + 1,
            cal.get(Calendar.DAY_OF_MONTH)
        );
    }

    public static int requestCodeForHabit(String habitId) {
        return 5000 + Math.abs(habitId.hashCode() % 50000);
    }

    public static void syncFromJs(
        Context context,
        String today,
        int pendingCount,
        int totalHabitsCount,
        boolean nightlyEnabled,
        int nightlyHour,
        int nightlyMinute,
        boolean dangerEnabled,
        int dangerHour,
        int dangerMinute,
        int dangerMinDays,
        JSONArray reminders,
        JSONArray habitStates
    ) {
        Context appContext = context.getApplicationContext();
        SharedPreferences p = prefs(appContext);
        p.edit()
            .putString(KEY_LAST_SYNC_DATE, today != null ? today : todayIso())
            .putInt(KEY_PENDING_COUNT, Math.max(0, pendingCount))
            .putInt(KEY_TOTAL_HABITS, Math.max(0, totalHabitsCount))
            .putBoolean(KEY_NIGHTLY_ENABLED, nightlyEnabled)
            .putInt(KEY_NIGHTLY_HOUR, clamp(nightlyHour, 0, 23))
            .putInt(KEY_NIGHTLY_MINUTE, clamp(nightlyMinute, 0, 59))
            .putBoolean(KEY_DANGER_ENABLED, dangerEnabled)
            .putInt(KEY_DANGER_HOUR, clamp(dangerHour, 0, 23))
            .putInt(KEY_DANGER_MINUTE, clamp(dangerMinute, 0, 59))
            .putInt(KEY_DANGER_MIN_DAYS, clamp(dangerMinDays, 2, 7))
            .putString(KEY_REMINDERS, reminders != null ? reminders.toString() : "[]")
            .putString(KEY_HABIT_STATES, habitStates != null ? habitStates.toString() : "[]")
            .apply();

        rescheduleAllFromStorage(appContext);
    }

    public static void rescheduleAllFromStorage(Context context) {
        Context appContext = context.getApplicationContext();
        SharedPreferences p = prefs(appContext);
        AlarmManager am = (AlarmManager) appContext.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;

        // Cancel previous individual habit alarms
        Set<String> oldCodes = p.getStringSet(KEY_REQUEST_CODES, new HashSet<>());
        if (oldCodes != null) {
            for (String codeStr : oldCodes) {
                try {
                    int code = Integer.parseInt(codeStr);
                    PendingIntent oldPi = PendingIntent.getBroadcast(
                        appContext,
                        code,
                        new Intent(appContext, HabitReminderReceiver.class)
                            .setAction(HabitReminderReceiver.ACTION_HABIT_REMINDER),
                        PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
                    );
                    if (oldPi != null) {
                        am.cancel(oldPi);
                        oldPi.cancel();
                    }
                } catch (Exception ignored) {
                    // Ignore malformed code
                }
            }
        }

        Set<String> nextCodes = new HashSet<>();
        String raw = p.getString(KEY_REMINDERS, "[]");
        try {
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject item = arr.optJSONObject(i);
                if (item == null) continue;
                String habitId = item.optString("habitId", "");
                String name = item.optString("name", "");
                String identityLabel = item.optString("identityLabel", "");
                int hour = item.optInt("hour", -1);
                int minute = item.optInt("minute", -1);
                if (habitId.isEmpty() || name.isEmpty() || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
                    continue;
                }
                int code = requestCodeForHabit(habitId);
                nextCodes.add(String.valueOf(code));
                long triggerAtMs = nextTriggerAt(hour, minute, false);
                scheduleSingleHabitAlarm(appContext, am, code, habitId, name, identityLabel, hour, minute, triggerAtMs);
            }
        } catch (JSONException ignored) {
            // Ignore malformed array
        }

        p.edit().putStringSet(KEY_REQUEST_CODES, nextCodes).apply();

        int totalHabits = p.getInt(KEY_TOTAL_HABITS, 0);
        boolean nightlyEnabled = p.getBoolean(KEY_NIGHTLY_ENABLED, true);
        boolean dangerEnabled = p.getBoolean(KEY_DANGER_ENABLED, true);

        if (totalHabits > 0 && nightlyEnabled) {
            scheduleNextNightlyAlert(appContext, false);
        } else {
            cancelNightlyAlert(appContext);
        }

        if (totalHabits > 0 && dangerEnabled) {
            scheduleNextDangerAlert(appContext, false);
        } else {
            cancelDangerAlert(appContext);
        }
    }

    public static void rescheduleSingleHabitForTomorrow(
        Context context,
        String habitId,
        String name,
        String identityLabel,
        int hour,
        int minute
    ) {
        Context appContext = context.getApplicationContext();
        AlarmManager am = (AlarmManager) appContext.getSystemService(Context.ALARM_SERVICE);
        if (am == null || habitId == null || habitId.isEmpty()) return;
        int code = requestCodeForHabit(habitId);
        long triggerAtMs = nextTriggerAt(hour, minute, true);
        scheduleSingleHabitAlarm(appContext, am, code, habitId, name, identityLabel, hour, minute, triggerAtMs);
    }

    private static void scheduleSingleHabitAlarm(
        Context context,
        AlarmManager am,
        int requestCode,
        String habitId,
        String name,
        String identityLabel,
        int hour,
        int minute,
        long triggerAtMs
    ) {
        Intent intent = new Intent(context, HabitReminderReceiver.class);
        intent.setAction(HabitReminderReceiver.ACTION_HABIT_REMINDER);
        intent.putExtra("habitId", habitId);
        intent.putExtra("name", name);
        intent.putExtra("identityLabel", identityLabel);
        intent.putExtra("hour", hour);
        intent.putExtra("minute", minute);
        intent.putExtra("notificationId", requestCode);

        PendingIntent pi = PendingIntent.getBroadcast(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        scheduleExactOrFallback(am, triggerAtMs, pi);
    }

    public static void scheduleNextNightlyAlert(Context context, boolean forceTomorrow) {
        Context appContext = context.getApplicationContext();
        SharedPreferences p = prefs(appContext);
        AlarmManager am = (AlarmManager) appContext.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        if (p.getInt(KEY_TOTAL_HABITS, 0) <= 0 || !p.getBoolean(KEY_NIGHTLY_ENABLED, true)) {
            cancelNightlyAlert(appContext);
            return;
        }
        int hour = clamp(p.getInt(KEY_NIGHTLY_HOUR, 22), 0, 23);
        int minute = clamp(p.getInt(KEY_NIGHTLY_MINUTE, 0), 0, 59);
        long triggerAtMs = nextTriggerAt(hour, minute, forceTomorrow);
        Intent intent = new Intent(appContext, HabitReminderReceiver.class);
        intent.setAction(HabitReminderReceiver.ACTION_NIGHTLY_REMINDER);
        PendingIntent pi = PendingIntent.getBroadcast(
            appContext,
            NIGHTLY_REQUEST_CODE,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        scheduleExactOrFallback(am, triggerAtMs, pi);
    }

    public static void cancelNightlyAlert(Context context) {
        Context appContext = context.getApplicationContext();
        AlarmManager am = (AlarmManager) appContext.getSystemService(Context.ALARM_SERVICE);
        if (am != null) {
            PendingIntent pi = PendingIntent.getBroadcast(
                appContext,
                NIGHTLY_REQUEST_CODE,
                new Intent(appContext, HabitReminderReceiver.class)
                    .setAction(HabitReminderReceiver.ACTION_NIGHTLY_REMINDER),
                PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
            );
            if (pi != null) {
                am.cancel(pi);
                pi.cancel();
            }
        }
        NotificationManager nm = (NotificationManager) appContext.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.cancel(NIGHTLY_NOTIFICATION_ID);
        }
    }

    public static void scheduleNextDangerAlert(Context context, boolean forceTomorrow) {
        Context appContext = context.getApplicationContext();
        SharedPreferences p = prefs(appContext);
        AlarmManager am = (AlarmManager) appContext.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        if (p.getInt(KEY_TOTAL_HABITS, 0) <= 0 || !p.getBoolean(KEY_DANGER_ENABLED, true)) {
            cancelDangerAlert(appContext);
            return;
        }
        int hour = clamp(p.getInt(KEY_DANGER_HOUR, 19), 0, 23);
        int minute = clamp(p.getInt(KEY_DANGER_MINUTE, 0), 0, 59);
        long triggerAtMs = nextTriggerAt(hour, minute, forceTomorrow);
        Intent intent = new Intent(appContext, HabitReminderReceiver.class);
        intent.setAction(HabitReminderReceiver.ACTION_DANGER_REMINDER);
        PendingIntent pi = PendingIntent.getBroadcast(
            appContext,
            DANGER_REQUEST_CODE,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        scheduleExactOrFallback(am, triggerAtMs, pi);
    }

    public static void cancelDangerAlert(Context context) {
        Context appContext = context.getApplicationContext();
        AlarmManager am = (AlarmManager) appContext.getSystemService(Context.ALARM_SERVICE);
        if (am != null) {
            PendingIntent pi = PendingIntent.getBroadcast(
                appContext,
                DANGER_REQUEST_CODE,
                new Intent(appContext, HabitReminderReceiver.class)
                    .setAction(HabitReminderReceiver.ACTION_DANGER_REMINDER),
                PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
            );
            if (pi != null) {
                am.cancel(pi);
                pi.cancel();
            }
        }
        NotificationManager nm = (NotificationManager) appContext.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.cancel(DANGER_NOTIFICATION_ID);
        }
    }

    public static int evaluateNightlyPendingCount(Context context) {
        SharedPreferences p = prefs(context);
        if (!p.getBoolean(KEY_NIGHTLY_ENABLED, true)) return 0;
        String currentToday = todayIso();
        String lastSyncDate = p.getString(KEY_LAST_SYNC_DATE, "");
        if (currentToday.equals(lastSyncDate)) {
            return Math.max(0, p.getInt(KEY_PENDING_COUNT, 0));
        }
        return Math.max(0, p.getInt(KEY_TOTAL_HABITS, 0));
    }

    public static DangerEvaluation evaluateDangerHabits(Context context) {
        SharedPreferences p = prefs(context);
        int minDays = clamp(p.getInt(KEY_DANGER_MIN_DAYS, 2), 2, 7);
        if (!p.getBoolean(KEY_DANGER_ENABLED, true)) {
            return new DangerEvaluation(0, "", 0, minDays);
        }
        int daysElapsed = daysBetweenIso(p.getString(KEY_LAST_SYNC_DATE, ""), todayIso());
        String raw = p.getString(KEY_HABIT_STATES, "[]");
        int count = 0;
        String singleName = "";
        int singleDays = 0;

        try {
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject item = arr.optJSONObject(i);
                if (item == null) continue;
                String name = item.optString("name", "");
                boolean checkedToday = item.optBoolean("checkedToday", false);
                int missedStreak = Math.max(0, item.optInt("missedStreak", 0));

                int effectiveMissed;
                if (daysElapsed <= 0) {
                    effectiveMissed = checkedToday ? 0 : missedStreak;
                } else {
                    effectiveMissed = checkedToday
                        ? Math.max(0, daysElapsed - 1)
                        : missedStreak + daysElapsed;
                }

                if (effectiveMissed >= minDays) {
                    count++;
                    singleName = name;
                    singleDays = effectiveMissed;
                }
            }
        } catch (JSONException ignored) {
            return new DangerEvaluation(0, "", 0, minDays);
        }

        return new DangerEvaluation(count, singleName, singleDays, minDays);
    }

    private static int daysBetweenIso(String fromIso, String toIso) {
        if (fromIso == null || toIso == null || fromIso.isEmpty() || toIso.isEmpty()) {
            return 0;
        }
        try {
            String[] f = fromIso.split("-");
            String[] t = toIso.split("-");
            if (f.length != 3 || t.length != 3) return 0;

            Calendar calFrom = Calendar.getInstance(TimeZone.getTimeZone("UTC"));
            calFrom.set(
                Integer.parseInt(f[0]),
                Integer.parseInt(f[1]) - 1,
                Integer.parseInt(f[2]),
                12,
                0,
                0
            );
            calFrom.set(Calendar.MILLISECOND, 0);

            Calendar calTo = Calendar.getInstance(TimeZone.getTimeZone("UTC"));
            calTo.set(
                Integer.parseInt(t[0]),
                Integer.parseInt(t[1]) - 1,
                Integer.parseInt(t[2]),
                12,
                0,
                0
            );
            calTo.set(Calendar.MILLISECOND, 0);

            long diffMs = calTo.getTimeInMillis() - calFrom.getTimeInMillis();
            return (int) Math.max(0L, Math.round(diffMs / 86_400_000.0));
        } catch (Exception ignored) {
            return 0;
        }
    }

    private static int clamp(int value, int min, int max) {
        return Math.max(min, Math.min(max, value));
    }

    private static long nextTriggerAt(int hour, int minute, boolean forceTomorrow) {
        Calendar target = Calendar.getInstance();
        target.set(Calendar.HOUR_OF_DAY, hour);
        target.set(Calendar.MINUTE, minute);
        target.set(Calendar.SECOND, 0);
        target.set(Calendar.MILLISECOND, 0);
        if (forceTomorrow || target.getTimeInMillis() <= System.currentTimeMillis() + 1000L) {
            target.add(Calendar.DAY_OF_MONTH, 1);
        }
        return target.getTimeInMillis();
    }

    private static void scheduleExactOrFallback(AlarmManager am, long triggerAtMs, PendingIntent pi) {
        boolean canExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms();
        try {
            if (canExact) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            } else {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            }
        } catch (SecurityException ignored) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
        }
    }
}