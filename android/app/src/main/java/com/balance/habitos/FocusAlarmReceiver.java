package com.balance.habitos;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.PowerManager;
import androidx.core.content.ContextCompat;

public class FocusAlarmReceiver extends BroadcastReceiver {
    public static final String ACTION_TRIGGER_ALARM = "com.balance.habitos.ACTION_TRIGGER_ALARM";
    public static final String ACTION_STOP_ALARM = "com.balance.habitos.ACTION_STOP_ALARM";

    public static final String ACTION_FOCUS_PAUSE = "com.balance.habitos.ACTION_FOCUS_PAUSE";
    public static final String ACTION_FOCUS_RESUME = "com.balance.habitos.ACTION_FOCUS_RESUME";
    public static final String ACTION_FOCUS_FINISH = "com.balance.habitos.ACTION_FOCUS_FINISH";
    public static final String ACTION_FOCUS_RESET = "com.balance.habitos.ACTION_FOCUS_RESET";
    public static final String ACTION_REPOST_LIVE = "com.balance.habitos.ACTION_REPOST_LIVE";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        Context appContext = context.getApplicationContext();
        String action = intent.getAction();

        if (ACTION_STOP_ALARM.equals(action)) {
            FocusAlarmPlayer.stop(appContext);
            return;
        }

        if (ACTION_FOCUS_PAUSE.equals(action)) {
            FocusSessionStore.pauseNow(appContext);
            FocusAlarmScheduler.cancelTimerAlarm(appContext, false);
            FocusAlarmScheduler.startOrUpdateLiveService(appContext);
            return;
        }

        if (ACTION_FOCUS_RESUME.equals(action)) {
            FocusSessionStore.Snapshot resumed = FocusSessionStore.resumeNow(appContext);
            if (resumed.isTimer() && resumed.triggerAtMs > System.currentTimeMillis()) {
                FocusAlarmScheduler.scheduleTimerAlarm(
                    appContext,
                    resumed.triggerAtMs,
                    resumed.sound,
                    resumed.vibrate,
                    resumed.alarmTitle,
                    resumed.alarmBody
                );
            }
            FocusAlarmScheduler.startOrUpdateLiveService(appContext);
            return;
        }

        if (ACTION_FOCUS_RESET.equals(action)) {
            FocusSessionStore.resetNow(appContext);
            FocusAlarmScheduler.cancelTimerAlarm(appContext, true);
            FocusAlarmScheduler.stopLiveService(appContext);
            return;
        }

        if (ACTION_FOCUS_FINISH.equals(action)) {
            FocusSessionStore.finishStopwatchNow(appContext);
            FocusAlarmScheduler.cancelTimerAlarm(appContext, true);
            FocusAlarmScheduler.stopLiveService(appContext);
            return;
        }

        if (ACTION_REPOST_LIVE.equals(action)) {
            FocusSessionStore.Snapshot snap = FocusSessionStore.load(appContext);
            if (!snap.isIdle()) {
                FocusAlarmScheduler.startOrUpdateLiveService(appContext);
            }
            return;
        }

        if (!ACTION_TRIGGER_ALARM.equals(action)) {
            return;
        }

        long triggerAtMs = intent.getLongExtra("triggerAtMs", 0L);
        if (FocusAlarmPlayer.wasTriggerStopped(appContext, triggerAtMs)) {
            return;
        }

        String sound = intent.getStringExtra("sound");
        boolean vibrate = intent.getBooleanExtra("vibrate", true);
        String title = intent.getStringExtra("title");
        String body = intent.getStringExtra("body");

        PowerManager pm = (PowerManager) appContext.getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            try {
                PowerManager.WakeLock wakeLock = pm.newWakeLock(
                    PowerManager.PARTIAL_WAKE_LOCK,
                    "Balance:FocusAlarmWakeLock"
                );
                wakeLock.acquire(5000L);
            } catch (Exception ignored) {
                // Ignore wake lock errors
            }
        }

        Intent serviceIntent = new Intent(appContext, FocusAlarmService.class);
        serviceIntent.setAction(FocusAlarmService.ACTION_START_ALARM);
        serviceIntent.putExtra("sound", sound);
        serviceIntent.putExtra("vibrate", vibrate);
        serviceIntent.putExtra("title", title);
        serviceIntent.putExtra("body", body);
        serviceIntent.putExtra("triggerAtMs", triggerAtMs);

        try {
            if (FocusAlarmService.isRunning()) {
                appContext.startService(serviceIntent);
            } else {
                ContextCompat.startForegroundService(appContext, serviceIntent);
            }
        } catch (Throwable ignored) {
            FocusAlarmPlayer.start(appContext, sound, vibrate, title, body, triggerAtMs);
        }
    }
}