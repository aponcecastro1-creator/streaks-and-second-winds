package com.balance.habitos;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.PowerManager;
import androidx.core.content.ContextCompat;

public class FocusAlarmReceiver extends BroadcastReceiver {
    public static final String ACTION_TRIGGER_ALARM = "com.balance.habitos.ACTION_TRIGGER_ALARM";
    public static final String ACTION_STOP_ALARM = "com.balance.habitos.ACTION_STOP_ALARM";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();

        if (ACTION_STOP_ALARM.equals(action)) {
            FocusAlarmPlayer.stop(context);
            return;
        }

        if (!ACTION_TRIGGER_ALARM.equals(action)) {
            return;
        }

        long triggerAtMs = intent.getLongExtra("triggerAtMs", 0L);
        if (FocusAlarmPlayer.wasTriggerStopped(context, triggerAtMs)) {
            return;
        }

        String sound = intent.getStringExtra("sound");
        boolean vibrate = intent.getBooleanExtra("vibrate", true);
        String title = intent.getStringExtra("title");
        String body = intent.getStringExtra("body");

        PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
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
    }
}