package app.monthwise.lock

import android.content.res.AssetManager
import android.graphics.SurfaceTexture
import android.opengl.EGL14
import android.opengl.EGLConfig
import android.opengl.EGLContext
import android.opengl.EGLDisplay
import android.opengl.EGLExt
import android.opengl.EGLSurface
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.os.Process
import android.util.Log
import android.view.Choreographer
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * Where the vault is drawn: a thread of its own, so that whatever the app is busy with behind the door, the door moves at the
 * screen's own pace. It keeps what it has made for the next time the app locks.
 */
class Forge(private val assets: AssetManager, private val calm: Boolean) {
    /** Told on the app's own thread: its picture is on the screen; the page may come in; the door is open and gone; this phone can't draw it. */
    var shown = {}; var comes = {}; var done = {}; var fails = {}
    private val main = Handler(Looper.getMainLooper())
    private val thread = HandlerThread("vault", Process.THREAD_PRIORITY_DISPLAY).apply { start() }
    private val own = Handler(thread.looper)
    private val eyes by lazy { Choreographer.getInstance() }

    private var display: EGLDisplay? = null; private var context: EGLContext? = null; private var config: EGLConfig? = null
    private var surface: EGLSurface? = null
    private var vault: Vault? = null; private var place: Place? = null; private var texture: SurfaceTexture? = null
    private val moves = Moves(calm)
    private var awake = false; private var waits = false; private var fresh = true; private var told = false; private var came = false; private var tries = 0
    private var clock = 0f; private var last = 0.0

    fun start(on: SurfaceTexture, at: Place) = own.post { texture = on; place = at; tries = 0; open(); wake() }
    /** Before the phone takes the screen's piece back, nothing may be drawing on it. */
    fun stop() { val gone = CountDownLatch(1); if (own.post { shut(); texture = null; gone.countDown() }) gone.await(500, TimeUnit.MILLISECONDS) }
    fun awake(on: Boolean) = own.post { awake = on; told = false; last = 0.0; wake() }
    fun still() = go(Moves.Kind.STILL)
    fun red(stays: Boolean) = go(Moves.Kind.RED, stays)
    fun unlock() = go(Moves.Kind.OPEN)
    private fun go(k: Moves.Kind, stays: Boolean = false) = own.post { moves.go(k, System.nanoTime() / 1e6, stays); came = false; wake() }
    fun end() { own.post { shut(); drop() }; thread.quitSafely() }

    private fun wake() { fresh = true; if (!waits && awake && vault != null && surface != null) { waits = true; eyes.postFrameCallback(frame) } }
    private val frame = Choreographer.FrameCallback { nanos -> waits = false; if (awake) try { picture(nanos / 1e6) } catch (e: RuntimeException) { lost(e) } }
    private fun picture(now: Double) {
        val v = vault ?: return; if (surface == null) return
        moves.tick(now); val moving = moves.moving; val around = fresh || now - last >= 29
        if (moving || around) {
            if (around) { if (last > 0 && !calm) clock += ((now - last).coerceAtMost(66.0) / 1000).toFloat(); last = now }
            v.draw(moves.pose, clock, around, moving || fresh); fresh = false
            if (!EGL14.eglSwapBuffers(display, surface)) return lost(IllegalStateException("swap " + EGL14.eglGetError()))
            if (!told) { told = true; main.post { shown() } }
        }
        if (moves.comes && !came) { came = true; main.post { comes() } }
        if (moves.done) { moves.go(Moves.Kind.STILL, now); awake = false; main.post { done() }; return }
        if (!calm || moving) { waits = true; eyes.postFrameCallback(frame) }
    }
    /** The phone took the graphics back: once more from nothing, then without them. */
    private fun lost(e: RuntimeException) { Log.w("Vault", e); shut(); drop(); if (tries++ < 1) { open(); wake() } else main.post { fails() } }

    private fun open() {
        val at = place ?: return; val on = texture ?: return
        try {
            if (display == null) {
                display = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY); val v = IntArray(2); check(EGL14.eglInitialize(display, v, 0, v, 1)) { "no display" }
                val found = arrayOfNulls<EGLConfig>(1); val n = IntArray(1)
                EGL14.eglChooseConfig(display, intArrayOf(EGL14.EGL_RENDERABLE_TYPE, EGLExt.EGL_OPENGL_ES3_BIT_KHR, EGL14.EGL_SURFACE_TYPE, EGL14.EGL_WINDOW_BIT, EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8, EGL14.EGL_ALPHA_SIZE, 8, EGL14.EGL_NONE), 0, found, 0, 1, n, 0)
                config = checkNotNull(found[0]) { "no config" }
                context = EGL14.eglCreateContext(display, config, EGL14.EGL_NO_CONTEXT, intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 3, EGL14.EGL_NONE), 0); check(context != EGL14.EGL_NO_CONTEXT) { "no OpenGL ES 3" }
            }
            if (surface != null) EGL14.eglDestroySurface(display, surface)
            surface = EGL14.eglCreateWindowSurface(display, config, on, intArrayOf(EGL14.EGL_NONE), 0)
            check(surface != null && surface != EGL14.EGL_NO_SURFACE && EGL14.eglMakeCurrent(display, surface, surface, context)) { "no surface " + EGL14.eglGetError() }
            val v = vault ?: Vault(Es, { name -> assets.open("door/$name.glsl").use { it.reader().readText() } }, assets.open("door/solids.bin").use { it.readBytes() }).also { vault = it }
            v.place(at)
        } catch (e: RuntimeException) { Log.w("Vault", e); drop(); main.post { fails() } }
    }
    private fun shut() {
        if (waits) { eyes.removeFrameCallback(frame); waits = false }
        if (surface != null) { vault?.forget(); letGo() }
    }
    private fun letGo() { EGL14.eglMakeCurrent(display, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT); if (surface != null) EGL14.eglDestroySurface(display, surface); surface = null }
    private fun drop() {
        vault = null; if (display == null) return
        letGo(); if (context != null) EGL14.eglDestroyContext(display, context)
        context = null; EGL14.eglTerminate(display); display = null
    }
}
