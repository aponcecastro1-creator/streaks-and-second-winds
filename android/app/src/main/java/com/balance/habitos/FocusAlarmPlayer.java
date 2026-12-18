package com.balance.habitos;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.media.ToneGenerator;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.provider.Settings;
import android.view.View;
import android.widget.RemoteViews;
import androidx.core.app.NotificationCompat;
import java.io.File;
import java.io.FileInputStream;
import java.lang.ref.WeakReference;
import java.text.DateFormat;
import java.util.Date;

public final class FocusAlarmPlayer {
    public static final String CHANNEL_ID = "balance_focus_alarm_v3";
    public static final String CHANNEL_VIBRATE_ID = "balance_focus_alarm_vibrate_v2";
    public static final String FALLBACK_CHANNEL_ID = "balance_focus_alarm_fallback_v1";
    public static final String LIVE_FOCUS_CHANNEL_ID = "balance_focus_live_v2";
    public static final String HABIT_REMINDER_CHANNEL_ID = "balance_habit_reminders_v1";

    public static final int NOTIFICATION_ID = 4109;
    public static final int COUNTDOWN_NOTIFICATION_ID = 4108;
    public static final String CUSTOM_AUDIO_FILENAME = "focus_custom_alarm.dat";

    private static final String PREFS_NAME = "balance_focus_alarm";
    private static final String KEY_RINGING = "ringing";
    private static final String KEY_ACTIVE_TRIGGER = "active_trigger";
    private static final String KEY_STOPPED_TRIGGER = "stopped_trigger";
    private static final String KEY_PENDING_TRIGGER = "pending_trigger";
    private static final long AUTO_STOP_MS = 120_000L;
    private static final long VIBRATE_PULSE_MS = 550L;
    private static final long VIBRATE_INTERVAL_MS = 950L;

    public interface StateListener {
        void onAlarmStateChanged(boolean ringing, long activeTriggerAtMs, long stoppedTriggerAtMs);
    }

    private static final Object LOCK = new Object();
    private static final Handler MAIN_HANDLER = new Handler(Looper.getMainLooper());

    private static MediaPlayer activePlayer;
    private static Ringtone activeRingtone;
    private static ToneGenerator activeToneGenerator;
    private static Runnable toneRunnable;
    private static Runnable vibrateRunnable;
    private static Vibrator activeVibrator;
    private static boolean activeVibrating = false;
    private static AudioFocusRequest activeAudioFocusRequest;
    private static PowerManager.WakeLock activeWakeLock;
    private static Runnable autoStopRunnable;
    private static StateListener stateListener;
    private static WeakReference<Activity> activeUiActivity = new WeakReference<>(null);

    private FocusAlarmPlayer() {}

    public static void setUiActivity(Activity activity) {
        synchronized (LOCK) {
            activeUiActivity = new WeakReference<>(activity);
        }
    }

    public static void clearUiActivity(Activity activity) {
        synchronized (LOCK) {
            if (activeUiActivity.get() == activity) {
                activeUiActivity = new WeakReference<>(null);
            }
        }
    }

    public static void setListener(StateListener listener) {
        synchronized (LOCK) {
            stateListener = listener;
        }
    }

    public static void clearListener(StateListener listener) {
        synchronized (LOCK) {
            if (stateListener == listener) {
                stateListener = null;
            }
        }
    }

    private static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public static void setPendingTriggerAtMs(Context context, long triggerAtMs) {
        SharedPreferences.Editor editor = prefs(context).edit();
        editor.putLong(KEY_PENDING_TRIGGER, triggerAtMs);
        if (triggerAtMs > 0 && prefs(context).getLong(KEY_STOPPED_TRIGGER, 0L) != triggerAtMs) {
            editor.putLong(KEY_STOPPED_TRIGGER, 0L);
        }
        editor.apply();
    }

    public static boolean isPlaying(Context context) {
        synchronized (LOCK) {
            return activePlayer != null
                || activeRingtone != null
                || activeToneGenerator != null
                || activeVibrating
                || activeVibrator != null
                || prefs(context).getBoolean(KEY_RINGING, false);
        }
    }

    public static long getActiveTriggerAtMs(Context context) {
        return prefs(context).getLong(KEY_ACTIVE_TRIGGER, 0L);
    }

    public static long getStoppedTriggerAtMs(Context context) {
        return prefs(context).getLong(KEY_STOPPED_TRIGGER, 0L);
    }

    public static boolean wasTriggerStopped(Context context, long triggerAtMs) {
        if (triggerAtMs <= 0L) return false;
        return getStoppedTriggerAtMs(context) == triggerAtMs;
    }

    public static boolean hasCustomAudioFile(Context context) {
        File file = new File(context.getApplicationContext().getFilesDir(), CUSTOM_AUDIO_FILENAME);
        return file.exists() && file.length() > 0L;
    }

    public static void createNotificationChannel(Context context) {
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        NotificationChannel alarmChannel = new NotificationChannel(
            CHANNEL_ID,
            "Alarma de enfoque",
            NotificationManager.IMPORTANCE_HIGH
        );
        alarmChannel.setDescription("Alarma continua al finalizar el temporizador hasta que la detengas.");
        alarmChannel.setSound(null, null);
        alarmChannel.enableVibration(false);
        alarmChannel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        alarmChannel.setBypassDnd(true);
        nm.createNotificationChannel(alarmChannel);

        NotificationChannel alarmVibrateChannel = new NotificationChannel(
            CHANNEL_VIBRATE_ID,
            "Alarma de enfoque con vibración",
            NotificationManager.IMPORTANCE_HIGH
        );
        alarmVibrateChannel.setDescription("Alarma continua con vibración al finalizar el temporizador.");
        AudioAttributes vibrateChannelAttrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
        alarmVibrateChannel.setSound(null, vibrateChannelAttrs);
        alarmVibrateChannel.enableVibration(true);
        alarmVibrateChannel.setVibrationPattern(new long[] { 0, 550, 350 });
        alarmVibrateChannel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        alarmVibrateChannel.setBypassDnd(true);
        nm.createNotificationChannel(alarmVibrateChannel);

        NotificationChannel fallbackChannel = new NotificationChannel(
            FALLBACK_CHANNEL_ID,
            "Alarma de respaldo",
            NotificationManager.IMPORTANCE_HIGH
        );
        fallbackChannel.setDescription("Respaldo sonoro de alarma cuando el sistema cierra la app.");
        Uri defaultAlarm = resolveDefaultAlarmUri();
        if (defaultAlarm != null) {
            fallbackChannel.setSound(
                defaultAlarm,
                new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
            );
        }
        fallbackChannel.enableVibration(true);
        fallbackChannel.setVibrationPattern(new long[] { 0, 550, 350, 550, 350 });
        fallbackChannel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        fallbackChannel.setBypassDnd(true);
        nm.createNotificationChannel(fallbackChannel);

        NotificationChannel liveFocusChannel = new NotificationChannel(
            LIVE_FOCUS_CHANNEL_ID,
            "Enfoque en tiempo real",
            NotificationManager.IMPORTANCE_DEFAULT
        );
        liveFocusChannel.setDescription(
            "Muestra el temporizador o cronómetro en vivo en la barra y pantalla de bloqueo."
        );
        liveFocusChannel.setSound(null, null);
        liveFocusChannel.enableVibration(false);
        liveFocusChannel.setShowBadge(false);
        liveFocusChannel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(liveFocusChannel);

        NotificationChannel habitReminderChannel = new NotificationChannel(
            HABIT_REMINDER_CHANNEL_ID,
            "Recordatorios de hábitos",
            NotificationManager.IMPORTANCE_HIGH
        );
        habitReminderChannel.setDescription(
            "Recordatorios diarios por hábito y alerta nocturna de las 10 PM."
        );
        habitReminderChannel.enableVibration(true);
        habitReminderChannel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(habitReminderChannel);
    }

    private static void populateLiveRemoteViews(
        RemoteViews views,
        FocusSessionStore.Snapshot snap,
        String safeLabel,
        String detailText,
        long nowWall,
        long nowElapsed
    ) {
        views.setTextViewText(R.id.focus_notif_title, safeLabel);
        views.setTextViewText(R.id.focus_notif_subtitle, detailText);

        if (snap.isRunning()) {
            long baseElapsed = snap.isTimer()
                ? (nowElapsed + snap.getRemainingMs(nowWall))
                : (nowElapsed - snap.getElapsedMs(nowWall));
            views.setChronometerCountDown(R.id.focus_notif_chronometer, snap.isTimer());
            views.setChronometer(R.id.focus_notif_chronometer, baseElapsed, null, true);
            views.setViewVisibility(R.id.focus_notif_chronometer, View.VISIBLE);
            views.setViewVisibility(R.id.focus_notif_paused_time, View.GONE);
        } else {
            String frozenClock = FocusSessionStore.formatClock(snap.getDisplaySeconds(nowWall));
            views.setChronometer(R.id.focus_notif_chronometer, nowElapsed, null, false);
            views.setViewVisibility(R.id.focus_notif_chronometer, View.GONE);
            views.setTextViewText(R.id.focus_notif_paused_time, frozenClock);
            views.setViewVisibility(R.id.focus_notif_paused_time, View.VISIBLE);
        }
    }

    public static Notification buildLiveFocusNotification(
        Context context,
        FocusSessionStore.Snapshot snap
    ) {
        Context appContext = context.getApplicationContext();
        createNotificationChannel(appContext);

        Intent openIntent = new Intent(appContext, MainActivity.class);
        openIntent.setFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        PendingIntent openPending = PendingIntent.getActivity(
            appContext,
            4107,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        long nowWall = System.currentTimeMillis();
        long nowElapsed = SystemClock.elapsedRealtime();
        boolean isRunning = snap.isRunning();
        boolean isTimer = snap.isTimer();
        String statusText = isRunning ? "Enfoque activo" : "En pausa";
        String safeLabel = snap.displayTitle;

        String detailText;
        if (isRunning) {
            if (isTimer) {
                long whenMs = nowWall + snap.getRemainingMs(nowWall);
                String exactAlarmStr = DateFormat.getTimeInstance(DateFormat.SHORT).format(new Date(whenMs));
                detailText = "Temporizador · Alarma a las " + exactAlarmStr;
            } else {
                detailText = "Cronómetro en vivo";
            }
        } else {
            detailText = isTimer
                ? "Temporizador · Toca Reanudar para continuar"
                : "Cronómetro · Toca Reanudar o Terminar";
        }

        RemoteViews compactViews = new RemoteViews(
            appContext.getPackageName(),
            R.layout.notification_focus_live_compact
        );
        RemoteViews expandedViews = new RemoteViews(
            appContext.getPackageName(),
            R.layout.notification_focus_live_expanded
        );
        populateLiveRemoteViews(compactViews, snap, safeLabel, detailText, nowWall, nowElapsed);
        populateLiveRemoteViews(expandedViews, snap, safeLabel, detailText, nowWall, nowElapsed);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(
            appContext,
            LIVE_FOCUS_CHANNEL_ID
        )
            .setSmallIcon(appContext.getApplicationInfo().icon)
            .setSubText(statusText)
            .setContentTitle(safeLabel)
            .setContentText(detailText)
            .setUsesChronometer(false)
            .setShowWhen(false)
            .setStyle(new NotificationCompat.DecoratedCustomViewStyle())
            .setCustomContentView(compactViews)
            .setCustomBigContentView(expandedViews)
            .setCustomHeadsUpContentView(compactViews)
            .setOngoing(true)
            .setAutoCancel(false)
            .setSilent(true)
            .setOnlyAlertOnce(true)
            .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setContentIntent(openPending);

        // Prevent swipe-dismiss on Android 14+ by immediately re-posting if cleared while active
        Intent repostIntent = new Intent(appContext, FocusAlarmReceiver.class);
        repostIntent.setAction(FocusAlarmReceiver.ACTION_REPOST_LIVE);
        repostIntent.addFlags(Intent.FLAG_RECEIVER_FOREGROUND);
        PendingIntent repostPending = PendingIntent.getBroadcast(
            appContext,
            4114,
            repostIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        builder.setDeleteIntent(repostPending);

        // Action 1: Pausar / Reanudar
        Intent toggleIntent = new Intent(appContext, FocusAlarmReceiver.class);
        toggleIntent.setAction(
            isRunning ? FocusAlarmReceiver.ACTION_FOCUS_PAUSE : FocusAlarmReceiver.ACTION_FOCUS_RESUME
        );
        toggleIntent.addFlags(Intent.FLAG_RECEIVER_FOREGROUND);
        PendingIntent togglePending = PendingIntent.getBroadcast(
            appContext,
            isRunning ? 4110 : 4111,
            toggleIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        builder.addAction(0, isRunning ? "Pausar" : "Reanudar", togglePending);

        // Action 2 (Stopwatch only): Terminar y guardar
        if (!isTimer) {
            Intent finishIntent = new Intent(appContext, FocusAlarmReceiver.class);
            finishIntent.setAction(FocusAlarmReceiver.ACTION_FOCUS_FINISH);
            finishIntent.addFlags(Intent.FLAG_RECEIVER_FOREGROUND);
            PendingIntent finishPending = PendingIntent.getBroadcast(
                appContext,
                4112,
                finishIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            builder.addAction(0, "Terminar y guardar", finishPending);
        }

        // Action 2/3: Reiniciar
        Intent resetIntent = new Intent(appContext, FocusAlarmReceiver.class);
        resetIntent.setAction(FocusAlarmReceiver.ACTION_FOCUS_RESET);
        resetIntent.addFlags(Intent.FLAG_RECEIVER_FOREGROUND);
        PendingIntent resetPending = PendingIntent.getBroadcast(
            appContext,
            4113,
            resetIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        builder.addAction(0, "Reiniciar", resetPending);

        Notification notification = builder.build();
        notification.flags |= Notification.FLAG_ONGOING_EVENT | Notification.FLAG_NO_CLEAR;
        return notification;
    }

    public static void postLiveFocusNotification(
        Context context,
        FocusSessionStore.Snapshot snap
    ) {
        Context appContext = context.getApplicationContext();
        NotificationManager nm = (NotificationManager) appContext.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        try {
            nm.notify(COUNTDOWN_NOTIFICATION_ID, buildLiveFocusNotification(appContext, snap));
        } catch (SecurityException ignored) {
            // POST_NOTIFICATIONS might not be granted yet
        }
    }

    public static Notification buildNotification(Context context, String title, String body) {
        return buildNotification(context, title, body, false);
    }

    public static Notification buildNotification(
        Context context,
        String title,
        String body,
        boolean vibrate
    ) {
        return buildNotificationOnChannel(
            context,
            vibrate ? CHANNEL_VIBRATE_ID : CHANNEL_ID,
            title,
            body
        );
    }

    private static Notification buildNotificationOnChannel(
        Context context,
        String channelId,
        String title,
        String body
    ) {
        Context appContext = context.getApplicationContext();
        createNotificationChannel(appContext);

        String safeTitle = (title != null && !title.trim().isEmpty()) ? title : "¡Tiempo completado!";
        String safeBody = (body != null && !body.trim().isEmpty())
            ? body
            : "Toca «Detener alarma» para silenciar.";

        Intent openAppIntent = new Intent(appContext, MainActivity.class);
        openAppIntent.setFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        PendingIntent openAppPending = PendingIntent.getActivity(
            appContext,
            4101,
            openAppIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent alarmActivityIntent = new Intent(appContext, FocusAlarmActivity.class);
        alarmActivityIntent.putExtra("title", safeTitle);
        alarmActivityIntent.putExtra("body", safeBody);
        alarmActivityIntent.setFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_SINGLE_TOP
                | Intent.FLAG_ACTIVITY_NO_USER_ACTION
        );
        PendingIntent fullScreenPending = PendingIntent.getActivity(
            appContext,
            4103,
            alarmActivityIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent stopIntent = new Intent(appContext, FocusAlarmReceiver.class);
        stopIntent.setAction(FocusAlarmReceiver.ACTION_STOP_ALARM);
        PendingIntent stopPending = PendingIntent.getBroadcast(
            appContext,
            4102,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        return new NotificationCompat.Builder(appContext, channelId)
            .setSmallIcon(appContext.getApplicationInfo().icon)
            .setContentTitle(safeTitle)
            .setContentText(safeBody)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setContentIntent(openAppPending)
            .setFullScreenIntent(fullScreenPending, true)
            .addAction(0, "Detener alarma", stopPending)
            .build();
    }

    public static void cancelCountdownNotification(Context context) {
        NotificationManager nm = (NotificationManager) context
            .getApplicationContext()
            .getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.cancel(COUNTDOWN_NOTIFICATION_ID);
        }
    }

    public static void start(
        Context context,
        String soundMode,
        boolean vibrate,
        String title,
        String body,
        long triggerAtMs
    ) {
        Context appContext = context.getApplicationContext();
        cancelCountdownNotification(appContext);
        startAudioAndVibrateOnly(context, soundMode, vibrate, triggerAtMs);
        NotificationManager nm = (NotificationManager) appContext.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            try {
                String channel = !"none".equals(soundMode)
                    ? FALLBACK_CHANNEL_ID
                    : (vibrate ? CHANNEL_VIBRATE_ID : CHANNEL_ID);
                Notification notification = buildNotificationOnChannel(
                    appContext,
                    channel,
                    title,
                    body
                );
                notification.flags |= Notification.FLAG_INSISTENT;
                nm.notify(NOTIFICATION_ID, notification);
            } catch (SecurityException ignored) {
                // POST_NOTIFICATIONS might not be granted yet
            }
        }
    }

    public static void startAudioAndVibrateOnly(
        Context context,
        String soundMode,
        boolean vibrate,
        long triggerAtMs
    ) {
        Context appContext = context.getApplicationContext();
        Context callerContext = context != null ? context : appContext;

        synchronized (LOCK) {
            stopMediaAndVibratorLocked(appContext);
            acquireWakeLockLocked(appContext);

            SharedPreferences.Editor editor = prefs(appContext).edit();
            editor.putBoolean(KEY_RINGING, true);
            editor.putLong(KEY_ACTIVE_TRIGGER, triggerAtMs);
            if (triggerAtMs == 0L) {
                editor.putLong(KEY_STOPPED_TRIGGER, 0L);
            }
            editor.apply();

            AudioAttributes alarmAttrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();

            if (!"none".equals(soundMode)) {
                requestAlarmAudioFocusLocked(appContext, alarmAttrs);
                boolean started = startMediaPlayerLocked(appContext, soundMode, alarmAttrs);
                if (!started) {
                    started = startRingtoneFallbackLocked(appContext, alarmAttrs);
                }
                if (!started) {
                    startToneGeneratorFallbackLocked();
                }
            }

            if (vibrate) {
                startVibratorLocked(callerContext, alarmAttrs);
            }

            scheduleAutoStopLocked(appContext);
            notifyListenerLocked(true, triggerAtMs, getStoppedTriggerAtMs(appContext));
        }
    }

    public static void stop(Context context) {
        Context appContext = context.getApplicationContext();
        long stoppedTrigger;
        synchronized (LOCK) {
            stopMediaAndVibratorLocked(appContext);

            SharedPreferences prefs = prefs(appContext);
            long activeTrigger = prefs.getLong(KEY_ACTIVE_TRIGGER, 0L);
            long pendingTrigger = prefs.getLong(KEY_PENDING_TRIGGER, 0L);
            stoppedTrigger = activeTrigger > 0L ? activeTrigger : pendingTrigger;

            SharedPreferences.Editor editor = prefs.edit();
            editor.putBoolean(KEY_RINGING, false);
            editor.putLong(KEY_ACTIVE_TRIGGER, 0L);
            if (stoppedTrigger > 0L) {
                editor.putLong(KEY_STOPPED_TRIGGER, stoppedTrigger);
            }
            editor.apply();

            notifyListenerLocked(false, 0L, stoppedTrigger);
        }

        NotificationManager nm = (NotificationManager) appContext.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.cancel(NOTIFICATION_ID);
        }
        try {
            appContext.stopService(new Intent(appContext, FocusAlarmService.class));
        } catch (Exception ignored) {
            // Ignore stop service errors
        }
        FocusAlarmActivity.finishIfOpen();
    }

    public static void stopMediaAndVibratorOnly(Context context) {
        Context appContext = context.getApplicationContext();
        synchronized (LOCK) {
            stopMediaAndVibratorLocked(appContext);
        }
    }

    private static Uri resolveDefaultAlarmUri() {
        Uri uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        if (uri == null) {
            uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        }
        if (uri == null) {
            uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        }
        return uri;
    }

    private static void acquireWakeLockLocked(Context appContext) {
        PowerManager pm = (PowerManager) appContext.getSystemService(Context.POWER_SERVICE);
        if (pm == null) return;
        try {
            PowerManager.WakeLock wakeLock = pm.newWakeLock(
                PowerManager.PARTIAL_WAKE_LOCK,
                "Balance:FocusAlarmServiceWakeLock"
            );
            wakeLock.acquire(AUTO_STOP_MS + 5000L);
            activeWakeLock = wakeLock;
        } catch (Exception ignored) {
            // Ignore wake lock failures
        }
    }

    private static void requestAlarmAudioFocusLocked(Context appContext, AudioAttributes alarmAttrs) {
        try {
            AudioManager am = (AudioManager) appContext.getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return;
            AudioFocusRequest req = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                .setAudioAttributes(alarmAttrs)
                .build();
            am.requestAudioFocus(req);
            activeAudioFocusRequest = req;
        } catch (Exception ignored) {
            // Ignore audio focus failure
        }
    }

    private static boolean startMediaPlayerLocked(
        Context appContext,
        String soundMode,
        AudioAttributes alarmAttrs
    ) {
        MediaPlayer mp = new MediaPlayer();
        try {
            mp.setAudioAttributes(alarmAttrs);
            mp.setLooping(true);
            if ("custom".equals(soundMode) && hasCustomAudioFile(appContext)) {
                File customFile = new File(appContext.getFilesDir(), CUSTOM_AUDIO_FILENAME);
                try (FileInputStream fis = new FileInputStream(customFile)) {
                    mp.setDataSource(fis.getFD());
                }
            } else {
                Uri alarmUri = resolveDefaultAlarmUri();
                if (alarmUri == null) {
                    mp.release();
                    return false;
                }
                mp.setDataSource(appContext, alarmUri);
            }
            mp.prepare();
            mp.start();
            activePlayer = mp;
            return true;
        } catch (Exception ignored) {
            try {
                mp.release();
            } catch (Exception ignored2) {
                // Ignore
            }
            return false;
        }
    }

    private static boolean startRingtoneFallbackLocked(Context appContext, AudioAttributes alarmAttrs) {
        try {
            Uri uri = resolveDefaultAlarmUri();
            if (uri == null) return false;
            Ringtone ringtone = RingtoneManager.getRingtone(appContext, uri);
            if (ringtone == null) return false;
            ringtone.setAudioAttributes(alarmAttrs);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                ringtone.setLooping(true);
            }
            ringtone.play();
            activeRingtone = ringtone;
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private static void startToneGeneratorFallbackLocked() {
        try {
            ToneGenerator tg = new ToneGenerator(AudioManager.STREAM_ALARM, 100);
            activeToneGenerator = tg;
            toneRunnable = new Runnable() {
                @Override
                public void run() {
                    synchronized (LOCK) {
                        if (activeToneGenerator == null) return;
                        try {
                            activeToneGenerator.startTone(ToneGenerator.TONE_CDMA_ALERT_CALL_GUARD, 500);
                        } catch (Exception ignored) {
                            // Ignore tone play error
                        }
                        MAIN_HANDLER.postDelayed(this, 1000L);
                    }
                }
            };
            MAIN_HANDLER.post(toneRunnable);
        } catch (Exception ignored) {
            // Ignore ToneGenerator failure
        }
    }

    private static int readSystemIntSafe(ContentResolver cr, String key, int fallback) {
        try {
            return Settings.System.getInt(cr, key, fallback);
        } catch (Exception ignored) {
            return fallback;
        }
    }

    private static int resolveVibrationUsage(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return 0;
        }
        ContentResolver cr = context.getContentResolver();
        int alarmIntensity = readSystemIntSafe(cr, "alarm_vibration_intensity", -1);
        int ringIntensity = readSystemIntSafe(cr, "ring_vibration_intensity", -1);
        int notifIntensity = readSystemIntSafe(cr, "notification_vibration_intensity", -1);
        if (alarmIntensity > 0) {
            return VibrationAttributes.USAGE_ALARM;
        }
        if (ringIntensity > 0) {
            return VibrationAttributes.USAGE_RINGTONE;
        }
        if (notifIntensity > 0) {
            return VibrationAttributes.USAGE_NOTIFICATION;
        }
        return alarmIntensity == 0
            ? VibrationAttributes.USAGE_RINGTONE
            : VibrationAttributes.USAGE_ALARM;
    }

    private static Context resolveBestVibrationContext(Context fallbackContext) {
        Activity ui = activeUiActivity.get();
        if (ui != null && !ui.isFinishing() && !ui.isDestroyed()) {
            return ui;
        }
        return fallbackContext;
    }

    private static Vibrator obtainVibrator(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            VibratorManager vm = (VibratorManager) context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            if (vm != null) {
                Vibrator defaultVib = vm.getDefaultVibrator();
                if (defaultVib != null && defaultVib.hasVibrator()) {
                    return defaultVib;
                }
            }
        }
        Vibrator legacy = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
        if (legacy != null && legacy.hasVibrator()) {
            return legacy;
        }
        return null;
    }

    private static void triggerSingleVibrationPulseLocked(Context fallbackContext, AudioAttributes alarmAttrs) {
        try {
            Context vibContext = resolveBestVibrationContext(fallbackContext);
            Vibrator vib = obtainVibrator(vibContext);
            if (vib == null && vibContext != fallbackContext) {
                vibContext = fallbackContext;
                vib = obtainVibrator(vibContext);
            }
            if (vib == null) return;
            activeVibrator = vib;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                VibrationEffect pulse = VibrationEffect.createOneShot(
                    VIBRATE_PULSE_MS,
                    VibrationEffect.DEFAULT_AMPLITUDE
                );
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    int usage = resolveVibrationUsage(vibContext);
                    VibrationAttributes vibAttrs = VibrationAttributes.createForUsage(usage);
                    vib.vibrate(pulse, vibAttrs);
                } else {
                    vib.vibrate(pulse, alarmAttrs);
                }
            } else {
                vib.vibrate(VIBRATE_PULSE_MS);
            }
        } catch (Exception ignored) {
            // Ignore vibration failures
        }
    }

    private static void startVibratorLocked(Context vibContext, AudioAttributes alarmAttrs) {
        activeVibrating = true;
        vibrateRunnable = new Runnable() {
            @Override
            public void run() {
                synchronized (LOCK) {
                    if (!activeVibrating) return;
                    triggerSingleVibrationPulseLocked(vibContext, alarmAttrs);
                    MAIN_HANDLER.postDelayed(this, VIBRATE_INTERVAL_MS);
                }
            }
        };
        MAIN_HANDLER.post(vibrateRunnable);
    }

    private static void scheduleAutoStopLocked(Context appContext) {
        if (autoStopRunnable != null) {
            MAIN_HANDLER.removeCallbacks(autoStopRunnable);
        }
        autoStopRunnable = () -> stop(appContext);
        MAIN_HANDLER.postDelayed(autoStopRunnable, AUTO_STOP_MS);
    }

    private static void stopMediaAndVibratorLocked(Context appContext) {
        if (autoStopRunnable != null) {
            MAIN_HANDLER.removeCallbacks(autoStopRunnable);
            autoStopRunnable = null;
        }
        if (toneRunnable != null) {
            MAIN_HANDLER.removeCallbacks(toneRunnable);
            toneRunnable = null;
        }
        activeVibrating = false;
        if (vibrateRunnable != null) {
            MAIN_HANDLER.removeCallbacks(vibrateRunnable);
            vibrateRunnable = null;
        }
        if (activeToneGenerator != null) {
            try {
                activeToneGenerator.stopTone();
            } catch (Exception ignored) {
                // Ignore
            }
            try {
                activeToneGenerator.release();
            } catch (Exception ignored) {
                // Ignore
            }
            activeToneGenerator = null;
        }
        if (activeRingtone != null) {
            try {
                activeRingtone.stop();
            } catch (Exception ignored) {
                // Ignore
            }
            activeRingtone = null;
        }
        if (activePlayer != null) {
            try {
                if (activePlayer.isPlaying()) {
                    activePlayer.stop();
                }
            } catch (Exception ignored) {
                // Ignore stop errors
            }
            try {
                activePlayer.release();
            } catch (Exception ignored) {
                // Ignore release errors
            }
            activePlayer = null;
        }
        if (activeVibrator != null) {
            try {
                activeVibrator.cancel();
            } catch (Exception ignored) {
                // Ignore cancel errors
            }
            activeVibrator = null;
        }
        if (activeAudioFocusRequest != null) {
            try {
                AudioManager am = (AudioManager) appContext.getSystemService(Context.AUDIO_SERVICE);
                if (am != null) {
                    am.abandonAudioFocusRequest(activeAudioFocusRequest);
                }
            } catch (Exception ignored) {
                // Ignore focus release errors
            }
            activeAudioFocusRequest = null;
        }
        if (activeWakeLock != null) {
            try {
                if (activeWakeLock.isHeld()) {
                    activeWakeLock.release();
                }
            } catch (Exception ignored) {
                // Ignore wake lock release errors
            }
            activeWakeLock = null;
        }
    }

    private static void notifyListenerLocked(
        boolean ringing,
        long activeTriggerAtMs,
        long stoppedTriggerAtMs
    ) {
        final StateListener listener = stateListener;
        if (listener == null) return;
        MAIN_HANDLER.post(() -> listener.onAlarmStateChanged(ringing, activeTriggerAtMs, stoppedTriggerAtMs));
    }
}