@file:Suppress("DEPRECATION")

package app.monthwise

import android.app.Application
import android.app.KeyguardManager
import android.content.Context
import android.hardware.fingerprint.FingerprintManager
import android.os.Looper
import android.os.SystemClock
import android.view.View
import java.io.ByteArrayInputStream
import java.time.Duration
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** The app on a pretend phone with a fingerprint sensor: who gets in, and when. */
@RunWith(RobolectricTestRunner::class) @Config(sdk = [34], application = Application::class) @GraphicsMode(GraphicsMode.Mode.NATIVE)
class MainActivityTest {
    private val phone get() = RuntimeEnvironment.getApplication()
    private val finger get() = shadowOf(phone.getSystemService(FingerprintManager::class.java))
    private fun guard(on: Boolean) = shadowOf(phone.getSystemService(KeyguardManager::class.java)).setIsDeviceSecure(on)
    private fun idle(ms: Long = 0) = shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(ms))
    private fun start() = Robolectric.buildActivity(MainActivity::class.java).setup().also { idle() }
    /** What the vault's own thread would tell. */
    private fun MainActivity.drawn() { lock.forge!!.shown(); idle() }
    private fun MainActivity.ends() { lock.forge!!.comes(); idle(); lock.forge!!.done(); idle() }

    @Before fun sensor() { guard(true); finger.setIsHardwareDetected(true); finger.setDefaultFingerprints(1) }

    @Test fun finger() {
        val a = start().get(); assertTrue(a.lock.shut); assertFalse(a.lock.seen); assertTrue("a door first, no page", !a.lock.drawn)
        a.drawn(); assertEquals(View.GONE, a.cover.visibility); assertFalse("the page is built, not seen", a.lock.seen)
        finger.authenticationFails(); idle(); assertTrue(a.lock.shut); assertFalse(a.lock.opens)
        finger.authenticationSucceeds(); idle(); assertTrue(a.lock.opens); assertFalse(a.lock.seen)
        a.lock.forge!!.comes(); idle(); assertTrue(a.lock.seen); assertTrue(a.lock.shut)
        a.lock.forge!!.done(); idle(); assertFalse(a.lock.shut)
    }
    @Test fun away() {
        val c = start(); val a = c.get(); a.drawn(); finger.authenticationSucceeds(); idle(); a.ends()
        c.pause().stop(); assertEquals("covered out of sight", View.VISIBLE, a.cover.visibility); SystemClock.sleep(20_000); c.restart().resume(); idle()
        assertFalse("a moment away", a.lock.shut); assertEquals(View.GONE, a.cover.visibility)
        c.pause().stop(); SystemClock.sleep(61_000); c.restart(); assertTrue(a.lock.shut); assertFalse(a.lock.seen); assertEquals(View.VISIBLE, a.cover.visibility)
        c.resume(); a.drawn(); assertEquals(View.GONE, a.cover.visibility); finger.authenticationSucceeds(); idle(); assertTrue(a.lock.opens)
        // asked for again while it still opens, or left in the middle of it
        c.pause().stop(); SystemClock.sleep(5_000); c.restart().resume(); idle(); a.ends(); assertFalse(a.lock.shut); assertTrue(a.lock.seen)
    }
    @Test fun pin() {
        val a = start().get(); a.drawn(); a.lock.pin(); idle(); assertTrue("not in yet", a.lock.shut && !a.lock.opens)
        assertFalse("the sensor is let go of", runCatching { finger.authenticationSucceeds(); idle(); a.lock.opens }.getOrDefault(false))
    }
    @Test @Config(sdk = [28]) fun pinOnOldPhones() {
        val c = start(); val a = c.get(); a.drawn(); a.lock.pin(); idle(); val asked = shadowOf(a).nextStartedActivityForResult; assertNotNull(asked)
        shadowOf(a).receiveResult(asked.intent, android.app.Activity.RESULT_CANCELED, null); idle(); assertFalse(a.lock.opens)
        a.lock.pin(); idle(); shadowOf(a).receiveResult(shadowOf(a).nextStartedActivityForResult.intent, android.app.Activity.RESULT_OK, null); idle(); assertTrue(a.lock.opens)
    }
    @Test fun withoutTheVault() { // a phone that can't draw it: its picture, and straight in
        val a = start().get(); a.lock.forge!!.fails(); idle(); assertTrue(a.lock.flat); assertEquals(View.GONE, a.cover.visibility)
        finger.authenticationSucceeds(); idle(); assertFalse(a.lock.shut); assertTrue(a.lock.seen)
    }
    @Test fun noLock() {
        guard(false); val a = start().get(); assertFalse(a.lock.shut); assertTrue(a.lock.seen); assertEquals("none", a.lock())
    }
    @Test fun off() {
        phone.getSharedPreferences("lock", Context.MODE_PRIVATE).edit().putBoolean("on", false).commit()
        val c = start(); val a = c.get(); assertFalse(a.lock.shut); assertEquals("off", a.lock())
        a.setLock(true); c.pause().stop(); SystemClock.sleep(61_000); c.restart().resume(); idle(); assertTrue(a.lock.shut)
    }
    @Test fun back() {
        val a = start().get(); a.drawn(); a.onBackPressedDispatcher.onBackPressed(); idle(); assertTrue(a.lock.shut)
        finger.authenticationSucceeds(); idle(); a.ends(); a.app.go(app.monthwise.ui.Tab.BALANCE); a.onBackPressedDispatcher.onBackPressed(); idle(); assertEquals(app.monthwise.ui.Tab.PLANNER, a.app.tab); assertFalse(a.isFinishing)
        a.onBackPressedDispatcher.onBackPressed(); idle(); assertTrue(a.isFinishing)
    }
    /** Installed over version 1.0: what that one left on the phone, by its own names. */
    @Test fun updates() {
        java.io.File(phone.filesDir, "backup").mkdirs(); java.io.File(phone.filesDir, "backup/snapshot.json").writeText(javaClass.getResource("/version-1.json")!!.readText())
        phone.getSharedPreferences("lock", Context.MODE_PRIVATE).edit().putBoolean("on", false).commit()
        phone.getSharedPreferences("drive_backup", Context.MODE_PRIVATE).edit().putString("account", "someone@example.com").putString("frequency", "weekly").commit()
        val c = start(); val a = c.get(); assertFalse(a.lock.shut)
        assertEquals(1234.0, a.app.store.balance.accounts.single { it.name == "From before" }.amount, 0.0); assertTrue(a.backup().connected); assertEquals("weekly", a.backup().frequency)
        c.pause(); assertTrue("it is still there", "From before" in DriveBackup.kept(phone)!!)
    }
    @Test fun keeps() { // figures outlive the app, and a file is read back in
        guard(false); val c = start(); val a = c.get(); c.pause().stop().destroy()
        val b = start().get(); assertEquals(a.app.store.active.id, b.app.store.active.id)
        b.pickFile(); val asked = shadowOf(b).nextStartedActivityForResult; val from = android.net.Uri.parse("content://files/1")
        shadowOf(b.contentResolver).registerInputStream(from, ByteArrayInputStream("not a backup".toByteArray()))
        shadowOf(b).receiveResult(asked.intent, android.app.Activity.RESULT_OK, android.content.Intent().setData(from)); Thread.sleep(300); idle(); assertNotNull("says it can't be read", b.app)
    }
}
