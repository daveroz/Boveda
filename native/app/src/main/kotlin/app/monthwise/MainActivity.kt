@file:Suppress("DEPRECATION") // the sensor itself is listened to, and screens answer by number: older ways that work on every phone

package app.monthwise

import android.accounts.AccountManager
import android.app.DatePickerDialog
import android.app.KeyguardManager
import android.content.ActivityNotFoundException
import android.content.DialogInterface
import android.content.Intent
import android.graphics.Color
import android.hardware.biometrics.BiometricManager.Authenticators
import android.hardware.biometrics.BiometricPrompt
import android.hardware.fingerprint.FingerprintManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.OpenableColumns
import android.provider.Settings
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.addCallback
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.semantics.clearAndSetSemantics
import app.monthwise.light.Light
import app.monthwise.lock.Door
import app.monthwise.lock.Forge
import app.monthwise.lock.Lock
import app.monthwise.model.Store
import app.monthwise.model.Words
import app.monthwise.model.Words.T
import app.monthwise.ui.App
import app.monthwise.ui.Backup
import app.monthwise.ui.Home
import app.monthwise.ui.Phone
import app.monthwise.ui.Type
import java.io.IOException
import java.time.LocalDate
import java.util.concurrent.Executors
import org.json.JSONObject

/**
 * The app on the phone: its one screen, and everything it asks of the phone. The lock: a fingerprint, or the phone's own PIN, each time
 * it opens and after a minute away. The files: a backup saved to or read from anywhere. Google Drive: DriveBackup does the work, this
 * shows Google's own screens when it needs the owner's yes.
 */
class MainActivity : ComponentActivity(), Phone {
    private lateinit var store: Store
    internal lateinit var app: App; private set
    internal lateinit var lock: Lock; private set
    private var forge: Forge? = null
    /** Over everything while the app is out of sight and the lock is on, until the door is on the screen on coming back. */
    internal lateinit var cover: View; private set
    private lateinit var page: ComposeView
    private val main = Handler(Looper.getMainLooper())
    private val work = Executors.newSingleThreadExecutor()
    private var locked = false; private var asking = false
    /** Stops listening to the sensor; null while the app isn't listening itself. */
    private var listening: CancellationSignal? = null
    private var left = 0L; private var answered = -10_000L
    private var saving: String? = null
    /** What to do again once Google's own screen (an account's consent) comes back: connect, restore or now. */
    private var waiting: Pair<String, String?>? = null

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        Words.speak(resources.configuration.locales[0]); Type.load(assets)
        val calm = Settings.Global.getFloat(contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
        store = Store(DriveBackup.kept(this), { json -> try { DriveBackup.keep(this, json) } catch (e: IOException) { /* the next save tries again */ } }, { f -> main.postDelayed(f, 250) })
        app = App(store, this); app.later = { ms, f -> main.postDelayed(f, ms) }
        locked = lockOn()
        forge = Forge(assets, calm)
        lock = Lock(forge).also { l ->
            l.ask = ::ask; l.pin = ::askByPin; l.onDrawn = { if (locked) uncover() }
            l.onCome = { app.scene?.arrive(SystemClock.uptimeMillis().toDouble(), moves = true, there = true) }
            if (locked) l.show()
        }
        val light = Light(this)
        page = ComposeView(this).apply { setContent {
            var built by remember { mutableStateOf(false) }; if (!lock.shut || lock.drawn) built = true // the door first, then the page behind it
            Box(Modifier.fillMaxSize()) {
                val hides = !lock.seen
                if (built) Box(if (hides) Modifier.fillMaxSize().graphicsLayer { alpha = 0f }.clearAndSetSemantics {} else Modifier.fillMaxSize()) { Home(app, light, calm, moves = lock.seen) }
                if (lock.shut) Door(lock)
            }
        } }
        cover = View(this).apply { setBackgroundColor(Color.parseColor("#010504")); visibility = View.GONE }
        setContentView(FrameLayout(this).apply { addView(page); addView(cover) })
        // from the very top of the screen to the very bottom, under both bars
        if (Build.VERSION.SDK_INT >= 30) window.setDecorFitsSystemWindows(false)
        else window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_LAYOUT_STABLE or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
        window.navigationBarColor = Color.TRANSPARENT
        if (Build.VERSION.SDK_INT >= 29) window.isNavigationBarContrastEnforced = false
        hideInRecents()
        DriveBackup.onChange = Runnable { runOnUiThread { app.backupChanged() } }
        // back closes the open dialog, then returns to the planner, then leaves the app
        onBackPressedDispatcher.addCallback(this) { if (locked || lock.opens) moveTaskToBack(true) else if (!app.back()) { isEnabled = false; onBackPressedDispatcher.onBackPressed(); isEnabled = true } }
    }
    override fun dispatchTouchEvent(e: MotionEvent): Boolean { if (e.actionMasked == MotionEvent.ACTION_DOWN) app.touched = e.eventTime.toDouble(); return super.dispatchTouchEvent(e) }

    override fun onStart() {
        super.onStart()
        if (left > 0 && !asking && SystemClock.elapsedRealtime() - left > AWAY && lockOn()) locked = true
        left = 0
        if (locked && !lock.shut) lock.show()
        forge?.awake(lock.shut)
    }
    override fun onResume() {
        super.onResume()
        if (locked) { if (!asking && SystemClock.elapsedRealtime() - answered > 1000) { lock.show(); ask() } else if (asking) uncover() } else uncover()
        app.backupChanged() // a scheduled backup may have run meanwhile, and the day may have changed
    }
    /** Saves the figures now, not a moment later, in case Android closes the app while it's in the background. */
    override fun onPause() { store.saveNow(); super.onPause() }
    override fun onStop() {
        super.onStop(); stopListening(); forge?.awake(false)
        left = SystemClock.elapsedRealtime(); if (lockOn()) cover.visibility = View.VISIBLE
    }
    override fun onDestroy() { DriveBackup.onChange = null; work.shutdown(); page.disposeComposition(); forge?.end(); super.onDestroy() }

    // ---------------------------------------------------------------- the lock
    private val lockPrefs get() = getSharedPreferences("lock", MODE_PRIVATE)
    private val guard get() = getSystemService(KeyguardManager::class.java)
    /** A phone without a screen lock has no finger or PIN to ask for, so there the app just opens. */
    private fun secure() = guard?.isDeviceSecure == true
    private fun lockOn() = lockPrefs.getBoolean("on", true) && secure()
    override fun lock() = if (!secure()) "none" else if (lockOn()) "on" else "off"
    override fun setLock(on: Boolean) { if (!locked) { lockPrefs.edit().putBoolean("on", on).apply(); hideInRecents() } }
    /** With the lock on, the list of recent apps shows no figures either (Android 13 and later). */
    private fun hideInRecents() { if (Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(!lockOn()) }
    private fun uncover() { cover.visibility = View.GONE }

    private fun unlocked() { locked = false; if (lock.shut) { feel("switch"); lock.opened() }; uncover() }
    /**
     * Asks for the finger; the phone's PIN, pattern or password is always the other way in, so a wet finger or a broken sensor
     * never keeps the owner out.
     */
    private fun ask() {
        if (asking) return
        if (!locked || !secure()) return unlocked()
        if (listen()) return
        asking = true
        if (Build.VERSION.SDK_INT < 28) askForPin() else sheet(false)
    }
    /**
     * Listens to the sensor itself, so there is only the vault and the finger: some phones (Samsung's) make a window of
     * their own out of the system's sheet, over the door. A phone may still show one. False where there is no finger to ask for.
     */
    private fun listen(): Boolean {
        val stop = CancellationSignal()
        try {
            val sensor = getSystemService(FingerprintManager::class.java)
            if (sensor == null || !sensor.isHardwareDetected || !sensor.hasEnrolledFingerprints()) return false
            asking = true; listening = stop; lock.finger()
            sensor.authenticate(null, stop, 0, object : FingerprintManager.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: FingerprintManager.AuthenticationResult) { if (listening === stop) { heard(); unlocked() } }
                override fun onAuthenticationFailed() { if (listening === stop) lock.wrong(null) } // a finger it doesn't know; it keeps listening
                override fun onAuthenticationHelp(code: Int, why: CharSequence?) { // too quick, too light, a wet finger: not read
                    if (listening === stop && code in FingerprintManager.FINGERPRINT_ACQUIRED_PARTIAL..FingerprintManager.FINGERPRINT_ACQUIRED_TOO_FAST && !why.isNullOrEmpty()) lock.wrong("$why")
                }
                override fun onAuthenticationError(code: Int, why: CharSequence?) {
                    if (listening !== stop) return // stopped by the app
                    heard()
                    when (code) {
                        FingerprintManager.FINGERPRINT_ERROR_LOCKOUT, FingerprintManager.FINGERPRINT_ERROR_LOCKOUT_PERMANENT -> lock.closed(why?.toString(), true) // too many tries: the phone's PIN is left
                        FingerprintManager.FINGERPRINT_ERROR_USER_CANCELED, FingerprintManager.FINGERPRINT_ERROR_CANCELED, FingerprintManager.FINGERPRINT_ERROR_TIMEOUT -> lock.closed(null)
                        else -> lock.closed(why?.toString())
                    }
                }
            }, null)
            return true
        } catch (e: RuntimeException) { listening = null; asking = false; return false } // a phone that won't be listened to: its own sheet
    }
    private fun heard() { listening = null; asking = false; answered = SystemClock.elapsedRealtime() }
    private fun stopListening() { val stop = listening ?: return; listening = null; asking = false; stop.cancel() }
    /** The phone's PIN, pattern or password in place of the finger. */
    private fun askByPin() {
        if (!locked) return
        stopListening(); if (asking) return
        asking = true; if (Build.VERSION.SDK_INT >= 30) sheet(true) else askForPin()
    }
    /** The system's own sheet: a finger or a face, with the PIN as the other way; or the PIN alone. */
    private fun sheet(pinOnly: Boolean) {
        if (Build.VERSION.SDK_INT < 28) return askForPin()
        val sheet = BiometricPrompt.Builder(this).setTitle(getString(R.string.lock_title))
        if (Build.VERSION.SDK_INT >= 30) sheet.setAllowedAuthenticators(Authenticators.DEVICE_CREDENTIAL or if (pinOnly) 0 else Authenticators.BIOMETRIC_STRONG)
        else if (Build.VERSION.SDK_INT == 29) sheet.setDeviceCredentialAllowed(true)
        else sheet.setNegativeButton(getString(R.string.lock_pin), mainExecutor) { _, _ -> askForPin() }
        if (Build.VERSION.SDK_INT >= 29) sheet.setConfirmationRequired(false)
        try {
            sheet.build().authenticate(CancellationSignal(), mainExecutor, object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult?) { heard(); unlocked() }
                override fun onAuthenticationFailed() = lock.wrong(null) // a finger it doesn't know; the sheet stays for another try
                override fun onAuthenticationError(code: Int, why: CharSequence?) {
                    val left = code == BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED || code == BiometricPrompt.BIOMETRIC_ERROR_CANCELED
                    if (Build.VERSION.SDK_INT == 28 && !left) return askForPin() // no finger set up, no sensor, or too many tries: that version leaves the PIN to the app
                    heard(); lock.closed(if (left) null else why?.toString())
                }
            })
        } catch (e: RuntimeException) { askForPin() }
    }
    private fun askForPin() {
        val pin = guard?.createConfirmDeviceCredentialIntent(getString(R.string.lock_title), null)
        if (pin != null) startActivityForResult(pin, UNLOCK) else { asking = false; unlocked() } // the phone has no screen lock any more
    }

    // ---------------------------------------------------------------- what the app asks of the phone
    /** The phone's own touch feedback, so it follows Settings, Sound and vibration, and asks for no permission. */
    override fun feel(kind: String) {
        window.decorView.performHapticFeedback(when {
            kind == "switch" && Build.VERSION.SDK_INT >= 34 -> HapticFeedbackConstants.SEGMENT_TICK
            kind == "step" -> if (Build.VERSION.SDK_INT >= 34) HapticFeedbackConstants.SEGMENT_FREQUENT_TICK else HapticFeedbackConstants.CLOCK_TICK
            else -> HapticFeedbackConstants.CONTEXT_CLICK
        })
    }
    override fun pickDay(at: LocalDate?, on: (LocalDate?) -> Unit) {
        val d = at ?: LocalDate.now()
        DatePickerDialog(this, { _, y, m, n -> on(LocalDate.of(y, m + 1, n)) }, d.year, d.monthValue - 1, d.dayOfMonth).apply { setButton(DialogInterface.BUTTON_NEUTRAL, T("Clear")) { _, _ -> on(null) } }.show()
    }
    /** Save a backup: the system's "save as" screen, then the file is written where the owner chose. */
    override fun save(name: String, text: String) { saving = text
        ask(Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE, name), SAVE_FILE, R.string.no_saver) }
    override fun pickFile() = ask(Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), PICK_FILE, R.string.no_saver) // backups often come back from cloud drives without a JSON type
    private fun ask(what: Intent, number: Int, else_: Int) { try { startActivityForResult(what, number) } catch (e: ActivityNotFoundException) { toast(else_) } }
    private fun toast(text: Int) = runOnUiThread { Toast.makeText(this, text, Toast.LENGTH_LONG).show() }

    @Deprecated("")
    override fun onActivityResult(request: Int, result: Int, data: Intent?) {
        super.onActivityResult(request, result, data); val ok = result == RESULT_OK
        when (request) {
            PICK_FILE -> data?.data?.takeIf { ok }?.let { read(it) }
            SAVE_FILE -> { val text = saving; saving = null; val to = data?.data
                if (ok && to != null && text != null) toast(try { (contentResolver.openOutputStream(to, "wt") ?: throw IOException("no stream")).use { it.write(text.toByteArray()) }; R.string.saved } catch (e: IOException) { R.string.save_failed }) }
            PICK_ACCOUNT -> data?.getStringExtra(AccountManager.KEY_ACCOUNT_NAME)?.takeIf { ok }?.let { drive("connect", it) }
            UNLOCK -> { heard(); if (ok) unlocked() else lock.closed(null) }
            GOOGLE_ASKS -> waiting?.let { (what, account) -> waiting = null
                if (ok) drive(what, account)
                else { // closed without a yes: cancelled, or, when it closes on its own, Google Cloud has no client for this package and signing key yet
                    DriveBackup.failed(this, getString(R.string.err_consent), what == "connect"); if (what != "now") toast(R.string.not_connected)
                } }
        }
    }
    private fun read(from: Uri) {
        val name = runCatching { contentResolver.query(from, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null } }.getOrNull() ?: ""
        work.execute { val text = runCatching { contentResolver.openInputStream(from)!!.use { it.reader().readText() } }.getOrDefault(""); runOnUiThread { app.offer(text, false, name) } }
    }

    // ---------------------------------------------------------------- Google Drive
    override fun backup(): Backup { val s = JSONObject(DriveBackup.state(this)); fun text(k: String) = if (s.isNull(k)) null else s.optString(k).ifEmpty { null }
        return Backup(s.optBoolean("connected"), text("account"), s.optString("frequency", "off"), s.optBoolean("wifiOnly", true), s.optLong("last"), s.optLong("lastSize"), text("lastError"), s.optBoolean("busy"), s.optBoolean("setupNeeded"), s.optString("package"), s.optString("sha1")) }
    /** The system's account picker, then Google's consent, then a first backup. */
    override fun connect() = ask(AccountManager.newChooseAccountIntent(null, null, arrayOf("com.google"), null, null, null, null), PICK_ACCOUNT, R.string.not_connected)
    /** Stops the backups and forgets the account here; what is already in Drive stays there. */
    override fun disconnect() { DriveBackup.prefs(this).edit().remove("account").remove("error").putBoolean("setup", false).putLong("last", 0).putLong("lastSize", 0).apply(); DriveBackup.schedule(this); DriveBackup.changed() }
    override fun schedule(frequency: String, wifiOnly: Boolean) { DriveBackup.prefs(this).edit().putString("frequency", frequency).putBoolean("wifiOnly", wifiOnly).apply(); DriveBackup.schedule(this); DriveBackup.changed() }
    override fun backupNow() { DriveBackup.account(this)?.let { if (!DriveBackup.busy) drive("now", it) } }
    override fun fetchBackup() { DriveBackup.account(this)?.let { if (!DriveBackup.busy) drive("restore", it) } }
    /** Connects Drive, restores from it or backs up now, away from the screen's thread; when Google first wants the owner's say, shows its screen and carries on after it. */
    private fun drive(what: String, account: String?) {
        DriveBackup.busy = true; app.backupChanged()
        work.execute {
            try {
                DriveBackup.token(this, account) // Google's yes, asked for once
                when (what) {
                    "connect" -> {
                        DriveBackup.prefs(this).edit().putString("account", account).remove("error").putBoolean("setup", false).apply(); DriveBackup.schedule(this)
                        val found = DriveBackup.download(this, account); DriveBackup.busy = false // a new phone: what's in Drive comes first, before anything replaces it
                        if (found != null) runOnUiThread { app.offer(found, true) } else DriveBackup.run(this, true)
                    }
                    "restore" -> { val found = DriveBackup.download(this, account); if (found != null) runOnUiThread { app.offer(found, true) } else toast(R.string.no_backup_found) }
                    else -> DriveBackup.run(this, true)
                }
            } catch (e: DriveBackup.NeedsUser) { runOnUiThread { waiting = what to account; ask(e.intent, GOOGLE_ASKS, R.string.not_connected) }
            } catch (e: DriveBackup.Failed) { DriveBackup.failed(this, e.message, e.setup); if (what != "now") toast(if (e.setup) R.string.setup_needed else R.string.not_connected)
            } catch (e: Exception) { // neither Google's nor Drive's own answer: name it, so it can be looked into
                DriveBackup.failed(this, getString(R.string.err_other, e.javaClass.simpleName + (e.message?.let { ": $it" } ?: "")), false); if (what != "now") toast(R.string.not_connected)
            } finally { DriveBackup.busy = false; DriveBackup.changed() }
        }
    }
    private companion object {
        const val PICK_FILE = 1; const val SAVE_FILE = 2; const val PICK_ACCOUNT = 3; const val GOOGLE_ASKS = 4; const val UNLOCK = 5
        const val AWAY = 60_000L // ms out of sight after which it locks again
    }
}
