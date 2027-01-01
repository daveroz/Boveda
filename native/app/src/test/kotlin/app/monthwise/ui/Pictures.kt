package app.monthwise.ui

import android.app.Activity
import android.graphics.Bitmap
import android.graphics.Canvas
import android.view.View
import android.view.ViewGroup
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import app.monthwise.light.Light
import app.monthwise.model.Store
import app.monthwise.model.Words
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowLooper
import java.io.File
import java.time.LocalDate
import java.util.Locale
import java.util.concurrent.TimeUnit

/** A phone that isn't there. */
open class NoPhone : Phone {
    var state = Backup(true, "someone@example.com", "weekly", true, System.currentTimeMillis() - 7_200_000, 48_000); var lock = "on"; var saved: String? = null
    override fun feel(kind: String) {}
    override fun pickDay(at: LocalDate?, on: (LocalDate?) -> Unit) {}
    override fun save(name: String, text: String) { saved = text }
    override fun pickFile() {}
    override fun backup() = state
    override fun connect() {}
    override fun disconnect() {}
    override fun schedule(frequency: String, wifiOnly: Boolean) {}
    override fun backupNow() {}
    override fun fetchBackup() {}
    override fun lock() = lock
    override fun setLock(on: Boolean) { lock = if (on) "on" else "off" }
}

/** Draws the app into pictures, to look at: -Dboveda.out=<folder> -Dboveda.private=<cases.json>. */
@RunWith(RobolectricTestRunner::class) @Config(sdk = [34], qualifiers = "w390dp-h844dp-xhdpi", application = android.app.Application::class) @GraphicsMode(GraphicsMode.Mode.NATIVE)
class Pictures {
    private fun idle(ms: Long) = ShadowLooper.idleMainLooper(ms, TimeUnit.MILLISECONDS)
    private fun shot(a: Activity, name: String) {
        val v = a.window.decorView; val b = Bitmap.createBitmap(v.width, v.height, Bitmap.Config.ARGB_8888); v.draw(Canvas(b)) // laid out as it is drawn: what starts then shows the second time
        idle(50); Thread.sleep(if (name.endsWith("salary")) 250 else 0); idle(50); v.draw(Canvas(b))
        File(System.getProperty("boveda.out")!!, "$name.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }
    @Test fun pages() {
        assumeTrue(System.getProperty("boveda.out") != null)
        Words.speak(Locale(System.getProperty("boveda.lang") ?: "en"))
        val text = System.getProperty("boveda.backup")?.let { File(it).readText() }
        val a = Robolectric.buildActivity(ComponentActivity::class.java).setup().get()
        Type.load(a.assets)
        val app = App(Store(text, {}), NoPhone()); val light = Light(a)
        a.setContent { Home(app, light, calm = true, moves = false) }
        idle(300)
        for (t in Tab.entries) { app.go(t); idle(100); shot(a, t.name.lowercase()) }
        app.go(Tab.BALANCE); for (s in Section.entries.drop(1)) { app.show(s); idle(100); shot(a, "balance-${s.name.lowercase()}") }
        app.go(Tab.PLANNER); for (g in app.store.active.lines.map { it.group }.distinct()) { app.show(g); idle(300); shot(a, "planner-${g.name.lowercase()}") }
        fun dialog(name: String, d: Dlg) { app.open(d); idle(300); shot(a, "dialog-$name"); while (app.dialog != null) app.close(); idle(100) }
        val p = app.store.active; val b = app.store.balance
        p.lines.distinctBy { it.kind }.forEach { dialog("line-${it.kind.key}", Dlg.OfLine(it.id)) }
        dialog("new-year", Dlg.NewYear(2031, p.id)); dialog("year", Dlg.Year()); dialog("weeks", Dlg.Weeks()); dialog("free", Dlg.Free()); dialog("capacity", Dlg.Capacity())
        app.store.spending.tracked.firstOrNull()?.let { dialog("envelope", Dlg.Envelope(it)) }; dialog("track", Dlg.Track())
        b.accounts.firstOrNull()?.let { dialog("account", Dlg.OfAccount(it.id)) }; b.pots.firstOrNull()?.let { dialog("pot", Dlg.OfPot(it.id)); dialog("extra", Dlg.AddExtra(it.id)) }
        b.funds.firstOrNull()?.let { dialog("fund", Dlg.OfFund(it.id)) }; b.salaries.lastOrNull()?.let { dialog("salary", Dlg.OfSalary(it.id)) }
        dialog("payday", Dlg.Payday()); dialog("auto", Dlg.AutoBackup()); dialog("restore", Dlg.RestoreFrom()); dialog("failed", Dlg.BackupFailed("No network."))
    }
}
