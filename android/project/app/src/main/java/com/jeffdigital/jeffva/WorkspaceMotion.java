package com.jeffdigital.jeffva;

import android.content.Context;
import android.os.Build;
import android.provider.Settings;

/** Small, system-aware transitions. Data reconciliation never replays a page reveal. */
final class WorkspaceMotion {
    private WorkspaceMotion() { }
    static void enter(android.view.View view, int offset) {
        if (!enabled(view.getContext())) return;
        view.setAlpha(0f);
        view.setScaleX(.96f);
        view.setScaleY(.96f);
        view.setTranslationY(offset);
        view.animate().alpha(1f).translationY(0f).scaleX(1f).scaleY(1f).setDuration(300)
            .setInterpolator(new android.view.animation.DecelerateInterpolator()).start();
    }
    static boolean enabled(Context context) {
        if (Build.VERSION.SDK_INT >= 26) return android.animation.ValueAnimator.areAnimatorsEnabled();
        return Settings.Global.getFloat(context.getContentResolver(), Settings.Global.ANIMATOR_DURATION_SCALE, 1f) > 0f;
    }
}
