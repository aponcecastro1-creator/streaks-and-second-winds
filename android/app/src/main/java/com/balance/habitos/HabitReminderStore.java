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
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public final class HabitReminderStore {
    private static final String PREFS_NAME = "balance_habit_reminders";
    private static final String KEY_REMINDERS = "reminders_json";
    private static final String KEY_REQUEST_CODES = "scheduled_request_codes";
    private static final String KEY_LAST_SYNC_DATE = "last_sync_date";
    private static final String KEY_PENDING_COUNT = "pending_count";
    private static final String KEY_TOTAL_HABITS = "total_habits_count";

    public static final int NIGHTLY_REQUEST_CODE = 4901;
    public static final int NIGHTLY_NOTIFICATION_ID = 4902;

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
        JSONArray reminders
    ) {
        Context appContext = context.getApplicationContext();
        SharedPreferences p = prefs(appContext);
        p.edit()
            .putString(KEY_LAST_SYNC_DATE, today != null ? today : todayIso())
            .putInt(KEY_PENDING_COUNT, Math.max(0, pendingCount))
            .putInt(KEY_TOTAL_HABITS, Math.max(0, totalHabitsCount))
            .putString(KEY_REMINDERS, reminders != null ? reminders.toString() : "[]")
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

        // Schedule or cancel nightly 10 PM anti-regression check
        int totalHabits = p.getInt(KEY_TOTAL_HABITS, 0);
        if (totalHabits > 0) {
            scheduleNextNightlyAlert(appContext, false);
        } else {
            cancelNightlyAlert(appContext);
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
        AlarmManager am = (AlarmManager) appContext.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        if (prefs(appContext).getInt(KEY_TOTAL_HABITS, 0) <= 0) {
            cancelNightlyAlert(appContext);
            return;
        }
        long triggerAtMs = nextTriggerAt(22, 0, forceTomorrow);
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

    public static int evaluateNightlyPendingCount(Context context) {
        SharedPreferences p = prefs(context);
        String currentToday = todayIso();
        String lastSyncDate = p.getString(KEY_LAST_SYNC_DATE, "");
        if (currentToday.equals(lastSyncDate)) {
            return Math.max(0, p.getInt(KEY_PENDING_COUNT, 0));
        }
        // Si no se abrió la app hoy todavía, todos los hábitos siguen pendientes de marcar.
        return Math.max(0, p.getInt(KEY_TOTAL_HABITS, 0));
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