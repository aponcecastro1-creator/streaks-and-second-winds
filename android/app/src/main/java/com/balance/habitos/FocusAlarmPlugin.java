package com.balance.habitos;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import android.util.Base64;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileOutputStream;
import java.util.Set;
import org.json.JSONArray;

@CapacitorPlugin(
    name = "FocusAlarm",
    permissions = {
        @Permission(strings = { Manifest.permission.POST_NOTIFICATIONS }, alias = "notifications")
    }
)
public class FocusAlarmPlugin extends Plugin {
    private static final String PERM_PREFS = "balance_notif_perm_prefs";
    private static final String KEY_ASKED_BEFORE = "asked_post_notifications";

    private final FocusAlarmPlayer.StateListener playerListener =
        (ringing, activeTriggerAtMs, stoppedTriggerAtMs) -> {
            JSObject payload = new JSObject();
            payload.put("ringing", ringing);
            payload.put("activeTriggerAtMs", activeTriggerAtMs);
            payload.put("stoppedTriggerAtMs", stoppedTriggerAtMs);
            notifyListeners("alarmStateChanged", payload);
        };

    private final FocusSessionStore.SessionChangeListener sessionChangeListener =
        (snapshot, pendingFinished) -> {
            JSObject payload = new JSObject();
            payload.put("session", snapshot.toJson());
            payload.put("pendingFinished", pendingFinished);
            notifyListeners("focusSessionChanged", payload);
        };

    @Override
    public void load() {
        FocusAlarmPlayer.createNotificationChannel(getContext());
        FocusAlarmPlayer.setUiActivity(getActivity());
        FocusAlarmPlayer.setListener(playerListener);
        FocusSessionStore.setListener(sessionChangeListener);
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        FocusAlarmPlayer.setUiActivity(getActivity());
    }

    @Override
    protected void handleOnPause() {
        FocusAlarmPlayer.clearUiActivity(getActivity());
        super.handleOnPause();
    }

    @Override
    protected void handleOnDestroy() {
        FocusAlarmPlayer.clearUiActivity(getActivity());
        FocusAlarmPlayer.clearListener(playerListener);
        FocusSessionStore.clearListener(sessionChangeListener);
        super.handleOnDestroy();
    }

    private long readLongField(PluginCall call, String key) {
        Object raw = call.getData().opt(key);
        if (raw instanceof Number) {
            return ((Number) raw).longValue();
        }
        if (raw instanceof String) {
            try {
                return Long.parseLong((String) raw);
            } catch (NumberFormatException ignored) {
                return 0L;
            }
        }
        return 0L;
    }

    private boolean isBatteryUnrestricted(Context context) {
        PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        return pm != null && pm.isIgnoringBatteryOptimizations(context.getPackageName());
    }

    private boolean canUseFullScreen(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            return nm == null || nm.canUseFullScreenIntent();
        }
        return true;
    }

    private void maybeAskNotificationPermissionSilently() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return;
        if (getActivity() == null) return;
        int granted = ContextCompat.checkSelfPermission(
            getContext(),
            Manifest.permission.POST_NOTIFICATIONS
        );
        if (granted == PackageManager.PERMISSION_GRANTED) return;
        SharedPreferences prefs = getContext().getSharedPreferences(PERM_PREFS, Context.MODE_PRIVATE);
        if (prefs.getBoolean(KEY_ASKED_BEFORE, false)) return;
        prefs.edit().putBoolean(KEY_ASKED_BEFORE, true).apply();
        ActivityCompat.requestPermissions(
            getActivity(),
            new String[] { Manifest.permission.POST_NOTIFICATIONS },
            4102
        );
    }

    @PluginMethod
    public void scheduleAlarm(PluginCall call) {
        Context context = getContext();
        long triggerAtMs = readLongField(call, "triggerAtMs");
        String sound = call.getString("sound", "native");
        boolean vibrate = Boolean.TRUE.equals(call.getBoolean("vibrate", true));
        String title = call.getString("title", "¡Tiempo completado!");
        String body = call.getString("body", "Tu sesión de enfoque terminó. Toca para detener.");

        if (("none".equals(sound) && !vibrate) || triggerAtMs <= System.currentTimeMillis()) {
            FocusAlarmScheduler.cancelTimerAlarm(context, false);
            JSObject res = new JSObject();
            res.put("scheduled", false);
            call.resolve(res);
            return;
        }

        maybeAskNotificationPermissionSilently();
        boolean scheduled = FocusAlarmScheduler.scheduleTimerAlarm(
            context,
            triggerAtMs,
            sound,
            vibrate,
            title,
            body
        );
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        JSObject res = new JSObject();
        res.put("scheduled", scheduled);
        res.put("exact", FocusAlarmScheduler.canScheduleExact(am));
        res.put("triggerAtMs", triggerAtMs);
        call.resolve(res);
    }

    @PluginMethod
    public void cancelScheduledAlarm(PluginCall call) {
        FocusAlarmScheduler.cancelTimerAlarm(getContext(), false);
        JSObject res = new JSObject();
        res.put("canceled", true);
        call.resolve(res);
    }

    @PluginMethod
    public void syncLiveFocusSession(PluginCall call) {
        Context context = getContext();
        String mode = call.getString("mode", "timer");
        String status = call.getString("status", "idle");
        long targetMs = readLongField(call, "targetMs");
        long accumulatedMs = readLongField(call, "accumulatedMs");
        long startedAt = readLongField(call, "startedAt");
        String habitId = call.getString("habitId", "");
        String displayTitle = call.getString("displayTitle", "Sesión libre");
        String label = call.getString("label", "");
        boolean autoCheckHabit = Boolean.TRUE.equals(call.getBoolean("autoCheckHabit", true));
        long triggerAtMs = readLongField(call, "triggerAtMs");
        String sound = call.getString("sound", "native");
        boolean vibrate = Boolean.TRUE.equals(call.getBoolean("vibrate", true));
        String alarmTitle = call.getString("alarmTitle", "¡Tiempo completado!");
        String alarmBody = call.getString("alarmBody", "Tu sesión de enfoque terminó. Toca para detener.");

        FocusSessionStore.Snapshot snapshot = new FocusSessionStore.Snapshot(
            mode,
            status,
            targetMs,
            accumulatedMs,
            startedAt,
            habitId,
            displayTitle,
            label,
            autoCheckHabit,
            triggerAtMs,
            sound,
            vibrate,
            alarmTitle,
            alarmBody,
            System.currentTimeMillis()
        );
        FocusSessionStore.saveFromJs(context, snapshot);

        if (snapshot.isIdle()) {
            FocusAlarmScheduler.stopLiveService(context);
        } else {
            maybeAskNotificationPermissionSilently();
            FocusAlarmScheduler.startOrUpdateLiveService(context);
        }

        JSObject res = new JSObject();
        res.put("synced", true);
        call.resolve(res);
    }

    @PluginMethod
    public void getLiveFocusSyncState(PluginCall call) {
        Context context = getContext();
        FocusSessionStore.Snapshot snap = FocusSessionStore.load(context);
        JSONArray pending = FocusSessionStore.readPendingFinished(context);
        JSObject res = new JSObject();
        res.put("session", snap.toJson());
        res.put("pendingFinished", pending);
        call.resolve(res);
    }

    @PluginMethod
    public void ackPendingFinishedSessions(PluginCall call) {
        JSArray idsArr = call.getArray("ids");
        Set<String> ids = FocusSessionStore.parseIdSet(idsArr);
        FocusSessionStore.ackPendingFinished(getContext(), ids);
        JSObject res = new JSObject();
        res.put("acked", true);
        call.resolve(res);
    }

    @PluginMethod
    public void syncHabitNotifications(PluginCall call) {
        String today = call.getString("today", HabitReminderStore.todayIso());
        Integer pendingCount = call.getInt("pendingCount", 0);
        Integer totalHabitsCount = call.getInt("totalHabitsCount", 0);
        boolean nightlyEnabled = Boolean.TRUE.equals(call.getBoolean("nightlyEnabled", true));
        Integer nightlyHour = call.getInt("nightlyHour", 22);
        Integer nightlyMinute = call.getInt("nightlyMinute", 0);
        boolean dangerEnabled = Boolean.TRUE.equals(call.getBoolean("dangerEnabled", true));
        Integer dangerHour = call.getInt("dangerHour", 19);
        Integer dangerMinute = call.getInt("dangerMinute", 0);
        Integer dangerMinDays = call.getInt("dangerMinDays", 2);
        JSArray reminders = call.getArray("reminders");
        JSArray habitStates = call.getArray("habitStates");
        HabitReminderStore.syncFromJs(
            getContext(),
            today,
            pendingCount != null ? Math.max(0, pendingCount) : 0,
            totalHabitsCount != null ? Math.max(0, totalHabitsCount) : 0,
            nightlyEnabled,
            nightlyHour != null ? nightlyHour : 22,
            nightlyMinute != null ? nightlyMinute : 0,
            dangerEnabled,
            dangerHour != null ? dangerHour : 19,
            dangerMinute != null ? dangerMinute : 0,
            dangerMinDays != null ? dangerMinDays : 2,
            reminders,
            habitStates
        );
        JSObject res = new JSObject();
        res.put("synced", true);
        call.resolve(res);
    }

    @PluginMethod
    public void startAlarm(PluginCall call) {
        Context context = getContext();
        FocusAlarmPlayer.setUiActivity(getActivity());
        long triggerAtMs = readLongField(call, "triggerAtMs");
        String sound = call.getString("sound", "native");
        boolean vibrate = Boolean.TRUE.equals(call.getBoolean("vibrate", true));
        String title = call.getString("title", "¡Tiempo completado!");
        String body = call.getString("body", "Toca «Detener alarma» para silenciar.");
        boolean isTest = Boolean.TRUE.equals(call.getBoolean("isTest", false));

        if ("none".equals(sound) && !vibrate) {
            JSObject res = new JSObject();
            res.put("ringing", false);
            call.resolve(res);
            return;
        }
        if (!isTest && triggerAtMs > 0L && FocusAlarmPlayer.wasTriggerStopped(context, triggerAtMs)) {
            JSObject res = new JSObject();
            res.put("ringing", false);
            res.put("alreadyHandled", true);
            call.resolve(res);
            return;
        }
        if (
            !isTest &&
            triggerAtMs > 0L &&
            FocusAlarmPlayer.isPlaying(context) &&
            FocusAlarmPlayer.getActiveTriggerAtMs(context) == triggerAtMs
        ) {
            JSObject res = new JSObject();
            res.put("ringing", true);
            res.put("alreadyRinging", true);
            call.resolve(res);
            return;
        }

        maybeAskNotificationPermissionSilently();
        FocusAlarmScheduler.cancelTimerAlarm(context, false);

        Intent serviceIntent = new Intent(context, FocusAlarmService.class);
        serviceIntent.setAction(FocusAlarmService.ACTION_START_ALARM);
        serviceIntent.putExtra("sound", sound);
        serviceIntent.putExtra("vibrate", vibrate);
        serviceIntent.putExtra("title", title);
        serviceIntent.putExtra("body", body);
        serviceIntent.putExtra("triggerAtMs", triggerAtMs);

        try {
            if (FocusAlarmService.isRunning()) {
                context.startService(serviceIntent);
            } else {
                ContextCompat.startForegroundService(context, serviceIntent);
            }
        } catch (Throwable ignored) {
            FocusAlarmPlayer.start(context, sound, vibrate, title, body, triggerAtMs);
        }

        JSObject res = new JSObject();
        res.put("ringing", true);
        call.resolve(res);
    }

    @PluginMethod
    public void stopAlarm(PluginCall call) {
        FocusAlarmPlayer.stop(getContext());
        JSObject res = new JSObject();
        res.put("ringing", false);
        call.resolve(res);
    }

    @PluginMethod
    public void getAlarmState(PluginCall call) {
        Context context = getContext();
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        JSObject res = new JSObject();
        res.put("ringing", FocusAlarmPlayer.isPlaying(context));
        res.put("activeTriggerAtMs", FocusAlarmPlayer.getActiveTriggerAtMs(context));
        res.put("stoppedTriggerAtMs", FocusAlarmPlayer.getStoppedTriggerAtMs(context));
        res.put("exactAlarmAllowed", FocusAlarmScheduler.canScheduleExact(am));
        res.put("batteryUnrestricted", isBatteryUnrestricted(context));
        res.put("fullScreenAllowed", canUseFullScreen(context));
        res.put("hasNativeCustomAudio", FocusAlarmPlayer.hasCustomAudioFile(context));
        res.put("notificationsAllowed", NotificationManagerCompat.from(context).areNotificationsEnabled());
        call.resolve(res);
    }

    @PluginMethod
    public void saveCustomAudio(PluginCall call) {
        String raw = call.getString("base64");
        if (raw == null || raw.trim().isEmpty()) {
            call.reject("Falta el contenido de audio.");
            return;
        }
        try {
            int commaIdx = raw.indexOf(',');
            String cleanBase64 = commaIdx >= 0 ? raw.substring(commaIdx + 1) : raw;
            byte[] data = Base64.decode(cleanBase64, Base64.DEFAULT);
            File target = new File(getContext().getFilesDir(), FocusAlarmPlayer.CUSTOM_AUDIO_FILENAME);
            try (FileOutputStream fos = new FileOutputStream(target, false)) {
                fos.write(data);
                fos.flush();
            }
            JSObject res = new JSObject();
            res.put("saved", true);
            res.put("size", data.length);
            call.resolve(res);
        } catch (Exception e) {
            call.reject("No se pudo guardar el audio en el dispositivo.", e);
        }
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

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && getActivity() != null) {
            SharedPreferences prefs = context.getSharedPreferences(PERM_PREFS, Context.MODE_PRIVATE);
            boolean askedBefore = prefs.getBoolean(KEY_ASKED_BEFORE, false);
            boolean showRationale = ActivityCompat.shouldShowRequestPermissionRationale(
                getActivity(),
                Manifest.permission.POST_NOTIFICATIONS
            );
            if (
                getPermissionState("notifications") != PermissionState.GRANTED
                    && (!askedBefore || showRationale)
            ) {
                prefs.edit().putBoolean(KEY_ASKED_BEFORE, true).apply();
                requestPermissionForAlias("notifications", call, "notificationsPermsCallback");
                return;
            }
        }

        Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
        intent.putExtra(Settings.EXTRA_APP_PACKAGE, context.getPackageName());
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        context.startActivity(intent);
        JSObject res = new JSObject();
        res.put("granted", NotificationManagerCompat.from(context).areNotificationsEnabled());
        call.resolve(res);
    }

    @SuppressWarnings("unused")
    @PermissionCallback
    private void notificationsPermsCallback(PluginCall call) {
        boolean granted = NotificationManagerCompat.from(getContext()).areNotificationsEnabled();
        JSObject res = new JSObject();
        res.put("granted", granted);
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

    @PluginMethod
    public void openBatteryOptimizationSettings(PluginCall call) {
        Context context = getContext();
        try {
            Intent intent = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
        } catch (Exception ignored) {
            Intent fallback = new Intent(
                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:" + context.getPackageName())
            );
            fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(fallback);
        }
        JSObject res = new JSObject();
        res.put("opened", true);
        call.resolve(res);
    }

    @PluginMethod
    public void openFullScreenIntentSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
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