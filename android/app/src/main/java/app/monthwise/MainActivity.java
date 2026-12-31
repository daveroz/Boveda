package app.monthwise;

import android.accounts.AccountManager;
import android.app.Activity;
import android.app.KeyguardManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.hardware.fingerprint.FingerprintManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.SystemClock;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Budgetwise, full screen. The web app at the root of the repository is bundled in the APK's assets and served from
 * https://appassets.androidplatform.net (the host Android sets aside for an app's own files), so it has a proper
 * origin for its saved figures and works offline. It never goes online itself: only the Google Drive backups do,
 * from here (DriveBackup).
 */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/index.html";
    private static final int PICK_FILE = 1, SAVE_FILE = 2, PICK_ACCOUNT = 3, GOOGLE_ASKS = 4, UNLOCK = 5;
    /** How long the app can be left before it locks again: a glance at another app, or a file picker, doesn't. */
    private static final long AWAY = 60_000;

    private WebView web;
    /** The status bar's height in the page's pixels: the page is drawn under it (its picture) and keeps its words below. */
    private volatile int insetTop;
    /** Over the page while the app is out of sight and the lock is on, until the page has drawn its door on coming back. */
    private View cover;
    /** Whether the vault's door is shut (js/lock.js draws it), and whether the phone is asking for the finger now. */
    private volatile boolean locked;
    private boolean asking;
    /** Stops listening to the sensor; null while the app isn't listening itself. */
    private CancellationSignal listening;
    private long left, answered;
    private ValueCallback<Uri[]> picking;
    private String saving;
    /** What to do again once Google's own screen (an account's consent) comes back: connect, restore or now. */
    private String waiting;
    private String waitingAccount;
    private final ExecutorService work = Executors.newSingleThreadExecutor();

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        locked = lockOn();
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#010504"));
        setContentView(underStatusBar(web));

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true); // the figures (localStorage)
        s.setAllowFileAccess(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setTextZoom(100); // Nova's type is set to the pixel; the phone's font size would break its layout

        web.addJavascriptInterface(new Bridge(), "MonthAndroid");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        web.loadUrl(HOME);
        DriveBackup.onChange = () -> runOnUiThread(this::tellPage);
    }

    @Override
    protected void onPause() {
        // save the figures now, not a moment later, in case Android closes the app while it's in the background
        web.evaluateJavascript("window.MonthStore && MonthStore.saveNow()", null);
        if (!asking) web.onPause(); // the phone's own window for the finger may pause the app: the door behind it still has to move
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        if (locked && !asking && SystemClock.elapsedRealtime() - answered > 1000) {
            // the page shuts its door and asks for the finger; the cover goes once that is on the screen
            web.evaluateJavascript("window.Lock ? Lock.show() : false", (done) -> uncover());
        } else {
            uncover();
        }
        tellPage(); // a scheduled backup may have run meanwhile
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (left > 0 && !asking && SystemClock.elapsedRealtime() - left > AWAY && lockOn()) locked = true;
        left = 0;
    }

    @Override
    protected void onStop() {
        super.onStop();
        stopListening();
        web.onPause();
        left = SystemClock.elapsedRealtime();
        if (lockOn()) cover.setVisibility(View.VISIBLE);
    }

    @Override
    protected void onDestroy() {
        DriveBackup.onChange = null;
        work.shutdown();
        web.destroy();
        super.onDestroy();
    }

    /** Back closes the open dialog, then returns to the planner, then leaves the app. */
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (locked) {
            moveTaskToBack(true);
            return;
        }
        web.evaluateJavascript("window.MonthApp && MonthApp.back ? MonthApp.back() : false", (handled) -> {
            if (!"true".equals(handled)) super.onBackPressed();
        });
    }

    /**
     * The page, from the very top of the screen, under the clear status bar; the navigation bar, the keyboard and a
     * cutout at the side still push it in. The insets stop here, so the page counts the status bar once.
     */
    @SuppressWarnings("deprecation")
    private View underStatusBar(WebView page) {
        FrameLayout frame = new FrameLayout(this);
        frame.addView(page);
        cover = new View(this);
        cover.setBackgroundColor(Color.parseColor("#010504"));
        cover.setVisibility(View.GONE);
        frame.addView(cover);
        hideInRecents();
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
        } else {
            frame.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
        frame.setOnApplyWindowInsetsListener((v, insets) -> {
            int left, top, right, bottom;
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets in = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                left = in.left; top = in.top; right = in.right; bottom = in.bottom;
            } else {
                left = insets.getSystemWindowInsetLeft();
                top = insets.getSystemWindowInsetTop();
                right = insets.getSystemWindowInsetRight();
                bottom = insets.getSystemWindowInsetBottom(); // the keyboard too
            }
            v.setPadding(left, 0, right, bottom);
            insetTop = Math.round(top / getResources().getDisplayMetrics().density);
            page.evaluateJavascript("window.MonthApp && MonthApp.insetTop && MonthApp.insetTop(" + insetTop + ")", null);
            return Build.VERSION.SDK_INT >= 30 ? WindowInsets.CONSUMED : insets.consumeSystemWindowInsets();
        });
        return frame;
    }

    // ---------------------------------------------------------------- the lock
    private SharedPreferences lockPrefs() {
        return getSharedPreferences("lock", MODE_PRIVATE);
    }

    /** A phone without a screen lock has no finger or PIN to ask for, so there the app just opens. */
    private boolean phoneIsSecure() {
        KeyguardManager guard = getSystemService(KeyguardManager.class);
        return guard != null && guard.isDeviceSecure();
    }

    private boolean lockOn() {
        return lockPrefs().getBoolean("on", true) && phoneIsSecure();
    }

    /** With the lock on, the list of recent apps shows no figures either (Android 13 and later). */
    private void hideInRecents() {
        if (Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(!lockOn());
    }

    private void uncover() {
        if (cover.getVisibility() != View.VISIBLE) return;
        web.postVisualStateCallback(0, new WebView.VisualStateCallback() {
            @Override
            public void onComplete(long id) {
                cover.setVisibility(View.GONE);
            }
        });
    }

    /** opened(), finger(), wrong(why), pin(why) or closed(why) on the page's door. */
    private void tellLock(String what, CharSequence why) {
        web.evaluateJavascript("window.Lock && Lock." + what + "(" + (why == null ? "" : JSONObject.quote(why.toString())) + ")", null);
    }

    private void unlocked() {
        locked = false;
        tellLock("opened", null);
    }

    /**
     * Asks for the finger; the phone's PIN, pattern or password is always the other way in, so
     * a wet finger or a broken sensor never keeps the owner out.
     */
    @SuppressWarnings("deprecation")
    private void ask() {
        if (asking) return;
        if (!locked || !phoneIsSecure()) {
            unlocked();
            return;
        }
        if (listen()) return;
        asking = true;
        if (Build.VERSION.SDK_INT < 28) {
            askForPin();
            return;
        }
        sheet(false);
    }

    /**
     * Listens to the sensor itself, so there is only the vault and the finger: some phones (Samsung's) make a window of
     * their own out of the system's sheet, over the door. A phone may still show one. False where there is no finger to ask for.
     */
    @SuppressWarnings("deprecation")
    private boolean listen() {
        CancellationSignal stop = new CancellationSignal();
        try {
            FingerprintManager sensor = getSystemService(FingerprintManager.class);
            if (sensor == null || !sensor.isHardwareDetected() || !sensor.hasEnrolledFingerprints()) return false;
            asking = true;
            listening = stop;
            tellLock("finger", null);
            sensor.authenticate(null, stop, 0, new FingerprintManager.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(FingerprintManager.AuthenticationResult result) {
                    if (listening != stop) return;
                    heard();
                    unlocked();
                }

                @Override
                public void onAuthenticationFailed() { // a finger it doesn't know; it keeps listening
                    if (listening == stop) tellLock("wrong", null);
                }

                @Override
                public void onAuthenticationHelp(int code, CharSequence why) { // too quick, too light, a wet finger: not read
                    boolean unread = code >= FingerprintManager.FINGERPRINT_ACQUIRED_PARTIAL && code <= FingerprintManager.FINGERPRINT_ACQUIRED_TOO_FAST;
                    if (listening == stop && unread && why != null && why.length() > 0) tellLock("wrong", why);
                }

                @Override
                public void onAuthenticationError(int code, CharSequence why) {
                    if (listening != stop) return; // stopped by the app
                    heard();
                    if (code == FingerprintManager.FINGERPRINT_ERROR_LOCKOUT || code == FingerprintManager.FINGERPRINT_ERROR_LOCKOUT_PERMANENT) {
                        tellLock("pin", why); // too many tries: the phone's PIN is left
                        return;
                    }
                    boolean left = code == FingerprintManager.FINGERPRINT_ERROR_USER_CANCELED || code == FingerprintManager.FINGERPRINT_ERROR_CANCELED
                            || code == FingerprintManager.FINGERPRINT_ERROR_TIMEOUT;
                    tellLock("closed", left ? null : why);
                }
            }, null);
            return true;
        } catch (RuntimeException e) { // a phone that won't be listened to: its own sheet
            listening = null;
            asking = false;
            return false;
        }
    }

    private void heard() {
        listening = null;
        asking = false;
        answered = SystemClock.elapsedRealtime();
    }

    private void stopListening() {
        if (listening == null) return;
        CancellationSignal stop = listening;
        listening = null;
        asking = false;
        stop.cancel();
    }

    /** The phone's PIN, pattern or password in place of the finger. */
    private void askByPin() {
        if (!locked) return;
        stopListening();
        if (asking) return;
        asking = true;
        if (Build.VERSION.SDK_INT >= 30) sheet(true);
        else askForPin();
    }

    /** The system's own sheet: a finger or a face, with the PIN as the other way; or the PIN alone. */
    @SuppressWarnings("deprecation")
    private void sheet(boolean pinOnly) {
        BiometricPrompt.Builder sheet = new BiometricPrompt.Builder(this).setTitle(getString(R.string.lock_title));
        if (Build.VERSION.SDK_INT >= 30) {
            sheet.setAllowedAuthenticators(BiometricManager.Authenticators.DEVICE_CREDENTIAL | (pinOnly ? 0 : BiometricManager.Authenticators.BIOMETRIC_STRONG));
        } else if (Build.VERSION.SDK_INT == 29) {
            sheet.setDeviceCredentialAllowed(true);
        } else {
            sheet.setNegativeButton(getString(R.string.lock_pin), getMainExecutor(), (d, w) -> askForPin());
        }
        if (Build.VERSION.SDK_INT >= 29) sheet.setConfirmationRequired(false);
        try {
            sheet.build().authenticate(new CancellationSignal(), getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                    asking = false;
                    answered = SystemClock.elapsedRealtime();
                    unlocked();
                }

                @Override
                public void onAuthenticationFailed() { // a finger it doesn't know; the sheet stays for another try
                    tellLock("wrong", null);
                }

                @Override
                public void onAuthenticationError(int code, CharSequence why) {
                    if (Build.VERSION.SDK_INT == 28 && code != BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED && code != BiometricPrompt.BIOMETRIC_ERROR_CANCELED) {
                        askForPin(); // no finger set up, no sensor, or too many tries: that version leaves the PIN to the app
                        return;
                    }
                    asking = false;
                    answered = SystemClock.elapsedRealtime();
                    boolean left = code == BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED || code == BiometricPrompt.BIOMETRIC_ERROR_CANCELED;
                    tellLock("closed", left ? null : why);
                }
            });
        } catch (RuntimeException e) {
            askForPin();
        }
    }

    @SuppressWarnings("deprecation")
    private void askForPin() {
        KeyguardManager guard = getSystemService(KeyguardManager.class);
        Intent pin = guard == null ? null : guard.createConfirmDeviceCredentialIntent(getString(R.string.lock_title), null);
        if (pin != null) {
            startActivityForResult(pin, UNLOCK);
        } else { // the phone has no screen lock any more
            asking = false;
            unlocked();
        }
    }

    private void tellPage() {
        if (web != null) web.evaluateJavascript("window.MonthApp && MonthApp.backupChanged()", null);
    }

    private void toast(int text) {
        runOnUiThread(() -> Toast.makeText(this, text, Toast.LENGTH_LONG).show());
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == PICK_FILE) {
            if (picking != null) picking.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            picking = null;
        } else if (request == SAVE_FILE) {
            String text = saving;
            saving = null;
            if (result != RESULT_OK || data == null || data.getData() == null || text == null) return;
            try (OutputStream out = getContentResolver().openOutputStream(data.getData(), "wt")) {
                if (out == null) throw new IOException("no stream");
                out.write(text.getBytes(StandardCharsets.UTF_8));
                Toast.makeText(this, R.string.saved, Toast.LENGTH_SHORT).show();
            } catch (IOException e) {
                Toast.makeText(this, R.string.save_failed, Toast.LENGTH_LONG).show();
            }
        } else if (request == PICK_ACCOUNT) {
            String name = result == RESULT_OK && data != null ? data.getStringExtra(AccountManager.KEY_ACCOUNT_NAME) : null;
            if (name != null) drive("connect", name);
        } else if (request == UNLOCK) {
            asking = false;
            answered = SystemClock.elapsedRealtime();
            if (result == RESULT_OK) unlocked();
            else tellLock("closed", null);
        } else if (request == GOOGLE_ASKS) {
            String what = waiting, account = waitingAccount;
            waiting = null;
            waitingAccount = null;
            if (result == RESULT_OK && what != null) drive(what, account);
            else if (what != null) {
                // Google's screen closed without a yes: cancelled, or, when it closes on its own, Google Cloud has no
                // client for this package and signing key yet. Said on the card, with the two values to register.
                DriveBackup.failed(this, getString(R.string.err_consent), "connect".equals(what));
                if (!"now".equals(what)) toast(R.string.not_connected);
            }
        }
    }

    /**
     * Connects Drive, restores from it or backs up now, away from the screen's thread; when Google first wants the
     * user's say (which account, and that Budgetwise may keep its own files in it), shows its screen and carries on
     * after it.
     */
    private void drive(String what, String account) {
        DriveBackup.busy = true;
        tellPage();
        work.execute(() -> {
            try {
                DriveBackup.token(this, account); // Google's yes, asked for once
                if ("connect".equals(what)) {
                    DriveBackup.prefs(this).edit().putString("account", account).remove("error").putBoolean("setup", false).apply();
                    DriveBackup.schedule(this);
                    // a new phone: what's in Drive comes first, before anything replaces it
                    String found = DriveBackup.download(this, account);
                    DriveBackup.busy = false;
                    if (found != null) offer(found);
                    else DriveBackup.run(this, true);
                } else if ("restore".equals(what)) {
                    String found = DriveBackup.download(this, account);
                    if (found != null) offer(found);
                    else toast(R.string.no_backup_found);
                } else {
                    DriveBackup.run(this, true);
                }
            } catch (DriveBackup.NeedsUser e) {
                runOnUiThread(() -> {
                    waiting = what;
                    waitingAccount = account;
                    try {
                        startActivityForResult(e.intent, GOOGLE_ASKS);
                    } catch (ActivityNotFoundException x) {
                        toast(R.string.not_connected);
                    }
                });
            } catch (DriveBackup.Failed e) {
                DriveBackup.failed(this, e.getMessage(), e.setup);
                if ("connect".equals(what) || "restore".equals(what)) toast(e.setup ? R.string.setup_needed : R.string.not_connected);
            } catch (Exception e) {
                // neither Google's nor Drive's own answer (those arrive as Failed): name it, so it can be looked into
                String m = e.getMessage();
                DriveBackup.failed(this, getString(R.string.err_other, e.getClass().getSimpleName() + (m == null ? "" : ": " + m)), false);
                if (!"now".equals(what)) toast(R.string.not_connected);
            } finally {
                DriveBackup.busy = false;
                DriveBackup.changed();
            }
        });
    }

    /** A backup from Drive: the page asks before it replaces what is on the phone. */
    private void offer(String text) {
        String quoted = JSONObject.quote(text);
        runOnUiThread(() -> web.evaluateJavascript("window.MonthApp && MonthApp.restoreFrom(" + quoted + ")", null));
    }

    /** What the page can ask of the app: window.MonthAndroid. */
    private class Bridge {
        /** The app's language, first choice first (e.g. "es-CO,en-US"): the phone's, or the one picked for this app
         *  in Settings, Apps, Budgetwise, Language. The page shows Spanish when it starts with "es". */
        @JavascriptInterface
        public String locale() {
            return getResources().getConfiguration().getLocales().toLanguageTags();
        }

        /** Whether the page starts behind the vault's door. */
        @JavascriptInterface
        public boolean locked() {
            return locked;
        }

        /** The door is on the screen: ask for the finger. */
        @JavascriptInterface
        public void lockAsk() {
            runOnUiThread(MainActivity.this::ask);
        }

        /** The button under the door: the phone's PIN instead. */
        @JavascriptInterface
        public void lockPin() {
            runOnUiThread(MainActivity.this::askByPin);
        }

        /** "on", "off", or "none" on a phone without a screen lock. */
        @JavascriptInterface
        public String lockState() {
            return !phoneIsSecure() ? "none" : lockOn() ? "on" : "off";
        }

        @JavascriptInterface
        public void lockSet(boolean on) {
            if (locked) return;
            lockPrefs().edit().putBoolean("on", on).commit(); // before the page asks lockState again
            runOnUiThread(MainActivity.this::hideInRecents);
        }

        /** The status bar's height, in the page's pixels. */
        @JavascriptInterface
        public int insetTop() {
            return insetTop;
        }

        /** How tall the tab bar is, in the page's pixels: the scroll bar ends where it begins. The page itself ignores padding. */
        @JavascriptInterface
        public void tabs(int tall) {
            runOnUiThread(() -> web.setPadding(0, 0, 0, Math.round(tall * getResources().getDisplayMetrics().density)));
        }

        /** A light tick as a button or a switch answers: the phone's own touch feedback, so it follows Settings,
         *  Sound and vibration, and asks for no permission. "tap", "switch", or "step" for a held stepper. */
        @JavascriptInterface
        public void feel(String kind) {
            final int tick;
            if ("switch".equals(kind)) {
                tick = Build.VERSION.SDK_INT >= 34 ? HapticFeedbackConstants.SEGMENT_TICK : HapticFeedbackConstants.CONTEXT_CLICK;
            } else if ("step".equals(kind)) {
                tick = Build.VERSION.SDK_INT >= 34 ? HapticFeedbackConstants.SEGMENT_FREQUENT_TICK : HapticFeedbackConstants.CLOCK_TICK;
            } else {
                tick = HapticFeedbackConstants.CONTEXT_CLICK;
            }
            web.post(() -> web.performHapticFeedback(tick));
        }

        /** Save a backup: the system's "save as" screen, then the file is written where the user chose. */
        @JavascriptInterface
        public void save(String name, String text) {
            runOnUiThread(() -> {
                saving = text;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/json")
                        .putExtra(Intent.EXTRA_TITLE, name);
                try {
                    startActivityForResult(i, SAVE_FILE);
                } catch (ActivityNotFoundException e) {
                    saving = null;
                    Toast.makeText(MainActivity.this, R.string.no_saver, Toast.LENGTH_LONG).show();
                }
            });
        }

        /** Every save: the figures, for the Drive backups and Android's own backup. */
        @JavascriptInterface
        public void snapshot(String json) {
            try {
                DriveBackup.keep(MainActivity.this, json);
            } catch (IOException e) {
                // the browser storage still has them; the next save tries again
            }
        }

        /** The figures Android's own backup brought back to a new phone (or after a reinstall), or "". */
        @JavascriptInterface
        public String restored() {
            String s = DriveBackup.kept(MainActivity.this);
            return s == null ? "" : s;
        }

        @JavascriptInterface
        public String backupState() {
            return DriveBackup.state(MainActivity.this);
        }

        /** Connect Google Drive: the system's account picker, then Google's consent, then a first backup. */
        @JavascriptInterface
        public void backupConnect() {
            runOnUiThread(() -> {
                Intent pick = AccountManager.newChooseAccountIntent(null, null, new String[] {"com.google"},
                        null, null, null, null);
                try {
                    startActivityForResult(pick, PICK_ACCOUNT);
                } catch (ActivityNotFoundException e) {
                    toast(R.string.not_connected);
                }
            });
        }

        /** How often ("off", "daily", "weekly", "monthly") and on which networks. */
        @JavascriptInterface
        public void backupSet(String frequency, boolean wifiOnly) {
            String f = frequency == null ? "daily" : frequency.toLowerCase(Locale.ROOT);
            if (!f.matches("off|daily|weekly|monthly")) f = "daily";
            DriveBackup.prefs(MainActivity.this).edit().putString("frequency", f).putBoolean("wifiOnly", wifiOnly).apply();
            DriveBackup.schedule(MainActivity.this);
            DriveBackup.changed();
        }

        @JavascriptInterface
        public void backupNow() {
            String account = DriveBackup.account(MainActivity.this);
            if (account != null && !DriveBackup.busy) runOnUiThread(() -> drive("now", account));
        }

        @JavascriptInterface
        public void backupRestore() {
            String account = DriveBackup.account(MainActivity.this);
            if (account != null && !DriveBackup.busy) runOnUiThread(() -> drive("restore", account));
        }

        /** Stops the backups and forgets the account here; what is already in Drive stays there. */
        @JavascriptInterface
        public void backupDisconnect() {
            DriveBackup.prefs(MainActivity.this).edit().remove("account").remove("error").putBoolean("setup", false)
                    .putLong("last", 0).putLong("lastSize", 0).apply();
            DriveBackup.schedule(MainActivity.this);
            DriveBackup.changed();
        }
    }

    private class Chrome extends WebChromeClient {
        /** Restore from a file: the page's file input opens the system's file picker. */
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (picking != null) picking.onReceiveValue(null);
            picking = callback;
            Intent i = new Intent(Intent.ACTION_GET_CONTENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("*/*"); // backups often come back from cloud drives without a JSON type
            try {
                startActivityForResult(i, PICK_FILE);
                return true;
            } catch (ActivityNotFoundException e) {
                picking = null;
                return false;
            }
        }
    }

    private class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            Uri u = req.getUrl();
            if (HOST.equals(u.getHost())) return asset(u.getPath());
            return null;
        }

        /** Links out of the app open in the browser. */
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            Uri u = req.getUrl();
            if (HOST.equals(u.getHost())) return false;
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, u));
            } catch (ActivityNotFoundException e) { /* nothing can open it */ }
            return true;
        }
    }

    /** One of the app's own files, from the APK's assets. */
    private WebResourceResponse asset(String path) {
        String p = path == null || path.equals("/") ? "index.html" : path.replaceFirst("^/+", "");
        String type = typeOf(p);
        String enc = type.startsWith("text/") || type.contains("json") || type.contains("svg") ? "UTF-8" : null;
        try {
            InputStream in = getAssets().open(p);
            return new WebResourceResponse(type, enc, in);
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", new HashMap<>(),
                    new ByteArrayInputStream(new byte[0]));
        }
    }

    private static String typeOf(String path) {
        String p = path.toLowerCase(Locale.ROOT);
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".js")) return "text/javascript";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".webmanifest")) return "application/manifest+json";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".txt")) return "text/plain";
        return "application/octet-stream";
    }
}
