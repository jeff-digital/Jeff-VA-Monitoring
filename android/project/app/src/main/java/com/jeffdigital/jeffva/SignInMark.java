package com.jeffdigital.jeffva;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.view.Gravity;
import android.view.animation.LinearInterpolator;
import android.widget.FrameLayout;
import android.widget.ImageView;

/** Indeterminate connection indicator. The logo stays upright as the arc moves. */
final class SignInMark extends FrameLayout {
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final int accent, track;
    private final ValueAnimator spin = ValueAnimator.ofFloat(0f, 360f);
    private float angle;

    SignInMark(Context context, int accent, int track) {
        super(context);
        this.accent = accent;
        this.track = track;
        setWillNotDraw(false);
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setStyle(Paint.Style.STROKE);
        ImageView logo = new ImageView(context);
        logo.setImageResource(R.mipmap.ic_launcher);
        int size = Math.round(68 * getResources().getDisplayMetrics().density);
        android.graphics.drawable.GradientDrawable mask = new android.graphics.drawable.GradientDrawable();
        mask.setColor(0xFF1A2340);
        mask.setCornerRadius(size * .26f);
        logo.setBackground(mask);
        logo.setClipToOutline(true);
        addView(logo, new LayoutParams(size, size, Gravity.CENTER));
        spin.setDuration(1450);
        spin.setRepeatCount(ValueAnimator.INFINITE);
        spin.setInterpolator(new LinearInterpolator());
        spin.addUpdateListener(animation -> {
            angle = (float) animation.getAnimatedValue();
            invalidate();
        });
    }

    @Override protected void onWindowVisibilityChanged(int visibility) {
        super.onWindowVisibilityChanged(visibility);
        if (visibility == VISIBLE && WorkspaceMotion.enabled(getContext())) spin.start();
        else spin.cancel();
    }

    @Override protected void onDetachedFromWindow() {
        spin.cancel();
        super.onDetachedFromWindow();
    }

    @Override protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        float center = getWidth() / 2f;
        float inset = center * .12f;
        paint.setStrokeWidth(center * .064f);
        paint.setColor(track);
        canvas.drawCircle(center, center, center - inset, paint);
        paint.setColor(accent);
        float sweep = 106f + 52f * (float) Math.sin(Math.toRadians(angle));
        canvas.drawArc(inset, inset, getWidth() - inset, getHeight() - inset, angle - 90, sweep, false, paint);
    }
}
