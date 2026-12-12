package com.balance.habitos;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "MissionReminder")
public class MissionReminderPlugin extends Plugin {
    public static final String CHANNEL_ID = "balance_mission_reminders_v1";
    private static final String PREFS_NAME = "balance_mission_reminders";
    private static final String KEY_SCHEDULED = "scheduled_reminders_json";
    private static final int NOTIF_PERM_REQUEST_CODE = 42010;
    private static boolean askedNotificationThisSession = false;

    private static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public static void ensureNotificationChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID,
            "Recordatorios de misiones",
            NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("Notificaciones programadas para tus misiones y objetivos.");
        channel.enableVibration(true);
        channel.setVibrationPattern(new long[] { 0, 250, 150, 250 });
        channel.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(channel);
    }

    private static boolean canScheduleExact(AlarmManager am) {
        if (am == null) return false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return am.canScheduleExactAlarms();
        }
        return true;
    }

    private static int requestCodeForKey(String key) {
        int hash = key != null ? key.hashCode() : 0;
        return 900_000 + Math.abs(hash % 90_000);
    }

    private static PendingIntent buildReminderPendingIntent(
        Context context,
        int requestCode,
        String reminderId,
        String title,
        String body,
        int flags
    ) {
        Intent intent = new Intent(context.getApplicationContext(), MissionReminderReceiver.class);
        intent.setAction(MissionReminderReceiver.ACTION_SHOW_REMINDER);
        intent.putExtra("reminderId", reminderId);
        intent.putExtra("requestCode", requestCode);
        intent.putExtra("title", title);
        intent.putExtra("body", body);
        return PendingIntent.getBroadcast(
            context.getApplicationContext(),
            requestCode,
            intent,
            flags | PendingIntent.FLAG_IMMUTABLE
        );
    }

    public static synchronized void cancelAllStored(Context context) {
        Context appContext = context.getApplicationContext();
        AlarmManager am = (AlarmManager) appContext.getSystemService(Context.ALARM_SERVICE);
        String raw = prefs(appContext).getString(KEY_SCHEDULED, "[]");
        try {
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject item = arr.optJSONObject(i);
                if (item == null) continue;
                int reqCode = item.optInt("requestCode", -1);
                if (reqCode <= 0 || am == null) continue;
                PendingIntent pi = buildReminderPendingIntent(
                    appContext,
                    reqCode,
                    item.optString("id", ""),
                    "",
                    "",
                    PendingIntent.FLAG_NO_CREATE
                );
                if (pi != null) {
                    am.cancel(pi);
                    pi.cancel();
                }
            }
        } catch (Exception ignored) {
            // Ignore malformed prefs
        }
        prefs(appContext).edit().putString(KEY_SCHEDULED, "[]").apply();
    }

    public static synchronized void rescheduleFromStorage(Context context) {
        Context appContext = context.getApplicationContext();
        AlarmManager am = (AlarmManager) appContext.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;

        ensureNotificationChannel(appContext);
        long now = System.currentTimeMillis();
        String raw = prefs(appContext).getString(KEY_SCHEDULED, "[]");
        JSONArray kept = new JSONArray();
        boolean exact = canScheduleExact(am);

        try {
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject item = arr.optJSONObject(i);
                if (item == null) continue;
                long triggerAtMs = item.optLong("triggerAtMs", 0L);
                if (triggerAtMs <= now + 1000L) continue;
                String id = item.optString("id", "");
                String title = item.optString("title", "Misión pendiente");
                String body = item.optString("body", "");
                int reqCode = item.optInt("requestCode", requestCodeForKey(id));
                PendingIntent pi = buildReminderPendingIntent(
                    appContext,
                    reqCode,
                    id,
                    title,
                    body,
                    PendingIntent.FLAG_UPDATE_CURRENT
                );
                if (exact) {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
                } else {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
                }
                kept.put(item);
            }
        } catch (Exception ignored) {
            // Ignore malformed prefs
        }
        prefs(appContext).edit().putString(KEY_SCHEDULED, kept.toString()).apply();
    }

    @PluginMethod
    public void syncReminders(PluginCall call) {
        Context appContext = getContext().getApplicationContext();
        ensureNotificationChannel(appContext);
        cancelAllStored(appContext);

        JSArray list = call.getArray("reminders");
        AlarmManager am = (AlarmManager) appContext.getSystemService(Context.ALARM_SERVICE);
        if (list == null || am == null) {
            JSObject res = new JSObject();
            res.put("scheduledCount", 0);
            call.resolve(res);
            return;
        }

        long now = System.currentTimeMillis();
        boolean exact = canScheduleExact(am);
        JSONArray stored = new JSONArray();
        int scheduledCount = 0;

        for (int i = 0; i < list.length() && scheduledCount < 32; i++) {
            JSONObject obj = list.optJSONObject(i);
            if (obj == null) continue;
            String id = obj.optString("id", "");
            long triggerAtMs = obj.optLong("triggerAtMs", 0L);
            String title = obj.optString("title", "Misión pendiente");
            String body = obj.optString("body", "Revisa tu misión en Balance.");
            if (id.isEmpty() || triggerAtMs <= now + 1000L) continue;

            int reqCode = requestCodeForKey(id);
            PendingIntent pi = buildReminderPendingIntent(
                appContext,
                reqCode,
                id,
                title,
                body,
                PendingIntent.FLAG_UPDATE_CURRENT
            );

            try {
                if (exact) {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
                } else {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
                }
                JSONObject saved = new JSONObject();
                saved.put("id", id);
                saved.put("requestCode", reqCode);
                saved.put("triggerAtMs", triggerAtMs);
                saved.put("title", title);
                saved.put("body", body);
                stored.put(saved);
                scheduledCount++;
            } catch (Exception ignored) {
                // Ignore per-item schedule errors
            }
        }

        prefs(appContext).edit().putString(KEY_SCHEDULED, stored.toString()).apply();

        JSObject res = new JSObject();
        res.put("scheduledCount", scheduledCount);
        res.put("exact", exact);
        call.resolve(res);
    }

    @PluginMethod
    public void cancelAllReminders(PluginCall call) {
        cancelAllStored(getContext());
        JSObject res = new JSObject();
        res.put("canceled", true);
        call.resolve(res);
    }

    @PluginMethod
    public void getReminderPermissionStatus(PluginCall call) {
        Context context = getContext();
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        JSObject res = new JSObject();
        res.put("notificationsAllowed", NotificationManagerCompat.from(context).areNotificationsEnabled());
        res.put("exactAlarmAllowed", canScheduleExact(am));
        call.resolve(res);
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        Context context = getContext();
        if (NotificationManagerCompat.from(context).areNotificationsEnabled()) {
            JSObject res = new JSObject();
            res.put("granted", true);
            call.resolve(res);
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && getActivity() != null && !askedNotificationThisSession) {
            askedNotificationThisSession = true;
            ActivityCompat.requestPermissions(
                getActivity(),
                new String[] { Manifest.permission.POST_NOTIFICATIONS },
                NOTIF_PERM_REQUEST_CODE
            );
        } else {
            Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            intent.putExtra(Settings.EXTRA_APP_PACKAGE, context.getPackageName());
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
        }
        JSObject res = new JSObject();
        res.put("granted", NotificationManagerCompat.from(context).areNotificationsEnabled());
        call.resolve(res);
    }

    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            Intent intent = new Intent(
                Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                Uri.parse("package:" + getContext().getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
        }
        JSObject res = new JSObject();
        res.put("opened", true);
        call.resolve(res);
    }
}