package com.balance.habitos;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import androidx.core.content.ContextCompat;

public final class FocusAlarmScheduler {
    private static final int ALARM_REQUEST_CODE = 4105;
    private static final int SHOW_REQUEST_CODE = 4106;

    private FocusAlarmScheduler() {}

    public static boolean canScheduleExact(AlarmManager am) {
        if (am == null) return false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return am.canScheduleExactAlarms();
        }
        return true;
    }

    private static PendingIntent buildTriggerServicePendingIntent(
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

    public static boolean scheduleTimerAlarm(
        Context context,
        long triggerAtMs,
        String sound,
        boolean vibrate,
        String title,
        String body
    ) {
        cancelTimerAlarm(context, false);
        if (("none".equals(sound) && !vibrate) || triggerAtMs <= System.currentTimeMillis()) {
            return false;
        }
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return false;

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
                SHOW_REQUEST_CODE,
                showIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(triggerAtMs, showPi), triggerPi);
        } else {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, triggerPi);
        }
        return true;
    }

    public static void cancelTimerAlarm(Context context, boolean stopLiveService) {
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
        if (stopLiveService && !FocusAlarmPlayer.isPlaying(context)) {
            FocusAlarmPlayer.cancelCountdownNotification(context);
            try {
                context.stopService(new Intent(context, FocusAlarmService.class));
            } catch (Exception ignored) {
                // Ignore if service was not running
            }
        }
    }

    public static void startOrUpdateLiveService(Context context) {
        FocusSessionStore.Snapshot snap = FocusSessionStore.load(context);
        if (snap.isIdle()) {
            stopLiveService(context);
            return;
        }
        Intent intent = new Intent(context, FocusAlarmService.class);
        intent.setAction(FocusAlarmService.ACTION_UPDATE_LIVE_FOCUS);
        try {
            if (FocusAlarmService.isRunning()) {
                context.startService(intent);
            } else {
                ContextCompat.startForegroundService(context, intent);
            }
        } catch (Throwable ignored) {
            FocusAlarmPlayer.postLiveFocusNotification(context, snap);
        }
    }

    public static void stopLiveService(Context context) {
        if (FocusAlarmPlayer.isPlaying(context)) {
            FocusAlarmPlayer.cancelCountdownNotification(context);
            return;
        }
        FocusAlarmPlayer.cancelCountdownNotification(context);
        try {
            Intent stopIntent = new Intent(context, FocusAlarmService.class);
            stopIntent.setAction(FocusAlarmService.ACTION_STOP_LIVE_FOCUS);
            if (FocusAlarmService.isRunning()) {
                context.startService(stopIntent);
            } else {
                context.stopService(stopIntent);
            }
        } catch (Exception ignored) {
            // Ignore
        }
    }
}