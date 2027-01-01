@file:Suppress("DEPRECATION")

package app.monthwise

import android.app.Application
import android.app.KeyguardManager
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.hardware.fingerprint.FingerprintManager
import app.monthwise.model.Kind
import app.monthwise.ui.Part
import app.monthwise.ui.Zone
import java.time.Duration
import java.util.concurrent.TimeUnit
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowChoreographer
import org.robolectric.shadows.ShadowLooper

/** The app opening on a pretend phone, frame by frame. Each way in has a class of its own, so a phone of its own (build.gradle). */
abstract class Opening {
    protected val phone get() = RuntimeEnvironment.getApplication()
    protected lateinit var a: MainActivity; private val b = Bitmap.createBitmap(780, 1688, Bitmap.Config.ARGB_8888)
    protected fun frame() { ShadowLooper.idleMainLooper(16, TimeUnit.MILLISECONDS); val v = a.window.decorView
        if (!a.lock.shut) v.draw(Canvas(b)) else try { v.draw(Canvas(b)) } catch (e: IllegalArgumentException) {} } // laid out first; then the vault, which can't be drawn here
    protected fun page() = a.app.scene!!.cues.filter { it.zone != Zone.DIALOG }
    protected fun start() { ShadowChoreographer.setPaused(true); ShadowChoreographer.setFrameDelay(Duration.ofMillis(16)); a = Robolectric.buildActivity(MainActivity::class.java).setup().get(); repeat(2) { frame() } }
}

/** Its first page puts itself together by itself, as any page does when its tab is tapped. */
@RunWith(RobolectricTestRunner::class) @Config(sdk = [34], qualifiers = "w390dp-h844dp-xhdpi", application = Application::class) @GraphicsMode(GraphicsMode.Mode.NATIVE)
class OpensTest : Opening() {
    @Test fun withNoDoor() {
        phone.getSharedPreferences("lock", Context.MODE_PRIVATE).edit().putBoolean("on", false).commit(); start(); assertFalse(a.lock.shut)
        assertTrue(page().size > 8); assertTrue("nothing flashes before it moves", page().none { it.k > 0f })
        val from = System.nanoTime(); while (page().none { it.plays }) { frame(); assertTrue("it starts by itself", System.nanoTime() - from < 10e9) } // by the clock: this phone never says that the app is on the screen, so the page waits its .6 s, however fast the frames come
        val played = HashSet<Part>(); repeat(30) { frame(); page().filter { it.plays }.mapTo(played) { it.part } }
        assertTrue("$played", played.containsAll(listOf(Part.PAGE, Part.BLOCK, Part.FIGURE)))
        // an amount changes while the figures roll: longer, then shorter
        val l = a.app.plan.lines.first { it.kind == Kind.FIXED }; for (v in listOf(123_456_789.0, 1.0)) { a.app.change { l.v = DoubleArray(12) { v } }; repeat(4) { frame() } }
        repeat(120) { frame() }; assertEquals("and it ends", 0, page().count { it.plays || it.waits && !it.held })
    }
}
/** Behind the door nothing starts: the door's opening does that. */
@RunWith(RobolectricTestRunner::class) @Config(sdk = [34], qualifiers = "w390dp-h844dp-xhdpi", application = Application::class) @GraphicsMode(GraphicsMode.Mode.NATIVE)
class OpensBehindTheDoorTest : Opening() {
    @Test fun behindTheDoor() {
        shadowOf(phone.getSystemService(KeyguardManager::class.java)).setIsDeviceSecure(true); shadowOf(phone.getSystemService(FingerprintManager::class.java)).run { setIsHardwareDetected(true); setDefaultFingerprints(1) }
        start(); assertTrue("locked", a.lock.shut); a.lock.forge!!.shown(); repeat(60) { frame(); assertTrue("frame $it: ${page().filter { it.plays || it.waits }.map { it.part }}", page().none { it.plays || it.waits }) }; assertTrue("the page is built", page().isNotEmpty())
        shadowOf(phone.getSystemService(FingerprintManager::class.java)).authenticationSucceeds(); frame(); a.lock.forge!!.comes(); repeat(6) { frame() }; assertTrue("it comes with the door", page().any { it.plays })
    }
}
