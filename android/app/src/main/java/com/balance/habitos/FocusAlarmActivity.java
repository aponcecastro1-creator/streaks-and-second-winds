package com.balance.habitos;

import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;
import java.lang.ref.WeakReference;

public class FocusAlarmActivity extends AppCompatActivity {

    private static WeakReference<FocusAlarmActivity> activeActivity = new WeakReference<>(null);

    public static void finishIfOpen() {
        FocusAlarmActivity activity = activeActivity.get();
        if (activity != null && !activity.isFinishing()) {
            activity.runOnUiThread(activity::finish);
        }
    }

    private int dp(int value) {
        return Math.round(
            TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP,
                value,
                getResources().getDisplayMetrics()
            )
        );
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        activeActivity = new WeakReference<>(this);
        FocusAlarmPlayer.setUiActivity(this);

        String title = getIntent().getStringExtra("title");
        String body = getIntent().getStringExtra("body");
        if (title == null || title.trim().isEmpty()) {
            title = "¡Tiempo completado!";
        }
        if (body == null || body.trim().isEmpty()) {
            body = "Tu temporizador de enfoque terminó.";
        }

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Color.parseColor("#0B0F14"));
        root.setPadding(dp(28), dp(36), dp(28), dp(36));

        TextView badge = new TextView(this);
        badge.setText("BALANCE · ALARMA");
        badge.setTextColor(Color.parseColor("#F59E0B"));
        badge.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        badge.setTypeface(Typeface.DEFAULT_BOLD);
        badge.setLetterSpacing(0.15f);
        badge.setGravity(Gravity.CENTER);
        root.addView(badge);

        TextView titleView = new TextView(this);
        titleView.setText(title);
        titleView.setTextColor(Color.WHITE);
        titleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 28);
        titleView.setTypeface(Typeface.DEFAULT_BOLD);
        titleView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams titleLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        titleLp.topMargin = dp(16);
        root.addView(titleView, titleLp);

        TextView bodyView = new TextView(this);
        bodyView.setText(body);
        bodyView.setTextColor(Color.parseColor("#9CA3AF"));
        bodyView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        bodyView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams bodyLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        bodyLp.topMargin = dp(12);
        root.addView(bodyView, bodyLp);

        Button stopBtn = new Button(this);
        stopBtn.setText("DETENER ALARMA");
        stopBtn.setTextColor(Color.WHITE);
        stopBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        stopBtn.setTypeface(Typeface.DEFAULT_BOLD);
        stopBtn.setAllCaps(false);

        GradientDrawable btnBg = new GradientDrawable();
        btnBg.setColor(Color.parseColor("#EF4444"));
        btnBg.setCornerRadius(dp(18));
        stopBtn.setBackground(btnBg);
        stopBtn.setPadding(dp(24), dp(18), dp(24), dp(18));

        LinearLayout.LayoutParams btnLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        btnLp.topMargin = dp(40);
        stopBtn.setOnClickListener(v -> {
            FocusAlarmPlayer.stop(this);
            finish();
        });
        root.addView(stopBtn, btnLp);

        setContentView(root);
    }

    @Override
    protected void onResume() {
        super.onResume();
        FocusAlarmPlayer.setUiActivity(this);
    }

    @Override
    protected void onPause() {
        FocusAlarmPlayer.clearUiActivity(this);
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        FocusAlarmPlayer.clearUiActivity(this);
        if (activeActivity.get() == this) {
            activeActivity.clear();
        }
        super.onDestroy();
    }
}