package com.balance.habitos;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import android.util.Base64;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;

@CapacitorPlugin(name = "FocusAlarm")
public class FocusAlarmPlugin extends Plugin {

    private static final int ALARM_REQUEST_CODE = 4105;
    private static final int NOTIF_PERM_REQUEST_CODE = 4102;
    private static boolean askedNotificationThisSession = false;

    private final FocusAlarmPlayer.StateListener playerListener =
        (ringing, activeTriggerAtMs, stoppedTriggerAtMs) -> {
            JSObject payload = new JSObject();
            payload.put("ringing", ringing);
            payload.put("activeTriggerAtMs", activeTriggerAtMs);
            payload.put("stoppedTriggerAtMs", stoppedTriggerAtMs);
            notifyListeners("alarmStateChanged", payload);
        };

    @Override
    public void load() {
        FocusAlarmPlayer.createNotificationChannel(getContext());
        FocusAlarmPlayer.setUiActivity(getActivity());
        FocusAlarmPlayer.setListener(playerListener);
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
        super.handleOnDestroy();
    }

    private long readTriggerAtMs(PluginCall call) {
        Object raw = call.getData().opt("triggerAtMs");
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

    private PendingIntent buildTriggerServicePendingIntent(
        Context context,
        String sound,
        boolean vibrate,
        String title,
        String body,
        long triggerAtMs,
        int flags
    ) {
        Intent serviceIntent = new Intent(context, FocusAlarmService.class);
        serviceIntent.setAction(FocusAlarmService.ACTION_START_ALARM);
        serviceIntent.putExtra("sound", sound);
        serviceIntent.putExtra("vibrate", vibrate);
        serviceIntent.putExtra("title", title);
        serviceIntent.putExtra("body", body);
        serviceIntent.putExtra("triggerAtMs", triggerAtMs);
        return PendingIntent.getForegroundService(context, ALARM_REQUEST_CODE, serviceIntent, flags);
    }

    private void cancelPendingAlarmInternal(Context context, boolean stopCountdownService) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am != null) {
            PendingIntent existing = buildTriggerServicePendingIntent(
                context,
                "native",
                true,
                "",
                "",
                0L,
                PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
            );
            if (existing != null) {
                am.cancel(existing);
                existing.cancel();
            }
        }
        FocusAlarmPlayer.setPendingTriggerAtMs(context, 0L);
        if (stopCountdownService && !FocusAlarmPlayer.isPlaying(context)) {
            FocusAlarmPlayer.cancelCountdownNotification(context);
            try {
                context.stopService(new Intent(context, FocusAlarmService.class));
            } catch (Exception ignored) {
                // Ignore if service was not running
            }
        }
    }

    private boolean canScheduleExact(AlarmManager am) {
        if (am == null) return false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return am.canScheduleExactAlarms();
        }
        return true;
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

    private void maybeAskNotificationPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return;
        if (askedNotificationThisSession) return;
        if (getActivity() == null) return;
        int granted = ContextCompat.checkSelfPermission(
            getContext(),
            Manifest.permission.POST_NOTIFICATIONS
        );
        if (granted != PackageManager.PERMISSION_GRANTED) {
            askedNotificationThisSession = true;
            ActivityCompat.requestPermissions(
                getActivity(),
                new String[] { Manifest.permission.POST_NOTIFICATIONS },
                NOTIF_PERM_REQUEST_CODE
            );
        }
    }

    @PluginMethod
    public void scheduleAlarm(PluginCall call) {
        Context context = getContext();
        long triggerAtMs = readTriggerAtMs(call);
        String sound = call.getString("sound", "native");
        boolean vibrate = call.getBoolean("vibrate", true);
        String title = call.getString("title", "¡Tiempo completado!");
        String body = call.getString("body", "Tu sesión de enfoque terminó. Toca para detener.");

        cancelPendingAlarmInternal(context, false);

        if (("none".equals(sound) && !vibrate) || triggerAtMs <= System.currentTimeMillis()) {
            cancelPendingAlarmInternal(context, true);
            JSObject res = new JSObject();
            res.put("scheduled", false);
            call.resolve(res);
            return;
        }

        maybeAskNotificationPermission();

        Intent countdownIntent = new Intent(context, FocusAlarmService.class);
        countdownIntent.setAction(FocusAlarmService.ACTION_START_COUNTDOWN);
        countdownIntent.putExtra("triggerAtMs", triggerAtMs);
        countdownIntent.putExtra("title", "Temporizador activo");
        try {
            ContextCompat.startForegroundService(context, countdownIntent);
        } catch (Throwable ignored) {
            // AlarmManager still remains scheduled
        }

        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            JSObject res = new JSObject();
            res.put("scheduled", false);
            call.resolve(res);
            return;
        }

        FocusAlarmPlayer.setPendingTriggerAtMs(context, triggerAtMs);
        PendingIntent triggerPi = buildTriggerServicePendingIntent(
            context,
            sound,
            vibrate,
            title,
            body,
            triggerAtMs,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        boolean exact = canScheduleExact(am);
        if (exact) {
            Intent showIntent = new Intent(context, MainActivity.class);
            PendingIntent showPi = PendingIntent.getActivity(
                context,
                4106,
                showIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(triggerAtMs, showPi), triggerPi);
        } else {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, triggerPi);
        }

        JSObject res = new JSObject();
        res.put("scheduled", true);
        res.put("exact", exact);
        res.put("triggerAtMs", triggerAtMs);
        call.resolve(res);
    }

    @PluginMethod
    public void cancelScheduledAlarm(PluginCall call) {
        cancelPendingAlarmInternal(getContext(), true);
        JSObject res = new JSObject();
        res.put("canceled", true);
        call.resolve(res);
    }

    @PluginMethod
    public void startAlarm(PluginCall call) {
        Context context = getContext();
        FocusAlarmPlayer.setUiActivity(getActivity());
        long triggerAtMs = readTriggerAtMs(call);
        String sound = call.getString("sound", "native");
        boolean vibrate = call.getBoolean("vibrate", true);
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

        maybeAskNotificationPermission();
        cancelPendingAlarmInternal(context, false);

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
        res.put("exactAlarmAllowed", canScheduleExact(am));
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

    @PluginMethod
    public void openBatteryOptimizationSettings(PluginCall call) {
        Context context = getContext();
        try {
            Intent intent = new Intent(
                Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                Uri.parse("package:" + context.getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
        } catch (Exception ignored) {
            Intent fallback = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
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