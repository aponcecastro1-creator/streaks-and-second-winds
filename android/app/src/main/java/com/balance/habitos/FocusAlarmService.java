package com.balance.habitos;

import android.app.Notification;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

public class FocusAlarmService extends Service {

    public static final String ACTION_START_COUNTDOWN = "com.balance.habitos.ACTION_START_COUNTDOWN_SERVICE";
    public static final String ACTION_START_ALARM = "com.balance.habitos.ACTION_START_ALARM_SERVICE";

    private static volatile boolean running = false;

    public static boolean isRunning() {
        return running;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void enterForeground(int notificationId, Notification notification) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                notificationId,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
            );
        } else {
            startForeground(notificationId, notification);
        }
        running = true;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            enterForeground(
                FocusAlarmPlayer.COUNTDOWN_NOTIFICATION_ID,
                FocusAlarmPlayer.buildCountdownNotification(this, 0L, "Balance")
            );
            stopSelf();
            return START_NOT_STICKY;
        }

        String action = intent.getAction();
        long triggerAtMs = intent.getLongExtra("triggerAtMs", 0L);
        String title = intent.getStringExtra("title");

        if (ACTION_START_COUNTDOWN.equals(action)) {
            Notification countdownNotification = FocusAlarmPlayer.buildCountdownNotification(
                this,
                triggerAtMs,
                title
            );
            enterForeground(FocusAlarmPlayer.COUNTDOWN_NOTIFICATION_ID, countdownNotification);
            return START_NOT_STICKY;
        }

        String sound = intent.getStringExtra("sound");
        boolean vibrate = intent.getBooleanExtra("vibrate", true);
        String body = intent.getStringExtra("body");

        Notification alarmNotification = FocusAlarmPlayer.buildNotification(this, title, body, vibrate);
        enterForeground(FocusAlarmPlayer.NOTIFICATION_ID, alarmNotification);
        FocusAlarmPlayer.cancelCountdownNotification(this);

        if (FocusAlarmPlayer.wasTriggerStopped(this, triggerAtMs)) {
            stopSelf();
            return START_NOT_STICKY;
        }

        FocusAlarmPlayer.startAudioAndVibrateOnly(this, sound, vibrate, triggerAtMs);
        return START_NOT_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        // Si el usuario desliza para cerrar la app mientras solo corre la cuenta regresiva,
        // cerramos el servicio limpio; AlarmManager.setAlarmClock permanece programado en el sistema.
        if (!FocusAlarmPlayer.isPlaying(this)) {
            FocusAlarmPlayer.cancelCountdownNotification(this);
            stopSelf();
        }
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        running = false;
        FocusAlarmPlayer.stopMediaAndVibratorOnly(this);
        FocusAlarmPlayer.cancelCountdownNotification(this);
        super.onDestroy();
    }
}