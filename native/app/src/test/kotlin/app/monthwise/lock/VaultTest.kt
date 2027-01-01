package app.monthwise.lock

import android.graphics.Bitmap
import java.io.File
import java.nio.Buffer
import java.nio.ByteBuffer
import java.nio.ByteOrder
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.lwjgl.egl.EGL
import org.lwjgl.egl.EGL15
import org.lwjgl.opengles.GLES
import org.lwjgl.opengles.GLES30 as G

/** The vault stands and moves as the web app's does (js/door.js; tools/door.js wrote down where its parts are). */
@RunWith(RobolectricTestRunner::class) @Config(sdk = [34], application = android.app.Application::class) @GraphicsMode(GraphicsMode.Mode.NATIVE)
class VaultTest {
    private val told = JSONObject(javaClass.getResource("/poses.json")!!.readText())
    private fun file(name: String) = File("build/generated/door/door/$name")

    @Test fun parts() {
        val b = ByteBuffer.wrap(file("solids.bin").readBytes()).order(ByteOrder.LITTLE_ENDIAN); val runs = IntArray(22) { b.getInt() }
        val poses = told.getJSONArray("poses")
        for (i in 0 until poses.length()) {
            val o = poses.getJSONObject(i); val p = o.getJSONObject("pose"); fun f(k: String) = p.optDouble(k, 0.0).toFloat()
            val want = o.getJSONArray("draws"); val got = Parts.of(Pose(f("turn"), f("swing"), f("back"), f("red"), f("green")))
            assertEquals(want.length(), got.size)
            got.forEachIndexed { k, d -> val w = want.getJSONObject(k)
                assertEquals(w.getInt("from"), runs[d.part * 2]); assertEquals(w.getInt("n"), runs[d.part * 2 + 1]); assertEquals(w.getDouble("group").toFloat(), d.group)
                val m = w.getJSONArray("place"); d.place.forEachIndexed { j, x -> assertEquals("pose $i, part $k, $j", m.getDouble(j).toFloat(), x, .003f) } }
        }
        val folds = told.getJSONArray("folds")
        for (i in 0 until folds.length()) { val w = folds.getJSONArray(i); Parts.folds(w.getDouble(0).toFloat()).forEachIndexed { k, x -> assertEquals(w.getDouble(k + 1).toFloat(), x, .01f) } }
    }
    @Test fun opens() {
        val m = Moves(false); m.go(Moves.Kind.OPEN, 0.0); var t = 0.0; var came = 0.0
        assertEquals(0f, m.pose.green)
        while (!m.done) { t += 16; m.tick(t); if (m.comes && came == 0.0) came = t; assertTrue(t < 2000) }
        assertTrue(came in 440.0..456.0); assertTrue(t in 780.0..796.0); assertEquals(0f, m.pose.all); assertEquals(18f, m.pose.back)
        m.go(Moves.Kind.OPEN, 0.0); m.tick(100.0); m.tick(400.0); assertTrue("a late picture holds it up", !m.comes)
    }
    @Test fun blinks() {
        val m = Moves(false); m.go(Moves.Kind.RED, 0.0); val seen = (0..1300 step 10).map { m.tick(it.toDouble()); m.pose.red }
        assertEquals(3, seen.zipWithNext().count { (a, b) -> a < .5f && b >= .5f }); assertEquals(0f, seen.last()); assertTrue(!m.moving)
        m.go(Moves.Kind.RED, 0.0, true); (0..1300 step 10).forEach { m.tick(it.toDouble()) }; assertEquals(1f, m.pose.red)
    }

    /** Pictures of it, to look at: -Dboveda.gl=<the folder with libEGL.so.1 and libGLESv2.so.2, as Mesa's> -Dboveda.out=<folder>. */
    @Test fun pictures() {
        val libs = System.getProperty("boveda.gl"); val out = System.getProperty("boveda.out"); assumeTrue(libs != null && out != null)
        System.setProperty("org.lwjgl.egl.libname", "$libs/libEGL.so.1"); System.setProperty("org.lwjgl.opengles.libname", "$libs/libGLESv2.so.2")
        val w = 780; val h = 1688
        val display = EGL15.eglGetDisplay(0) // with EGL_PLATFORM=surfaceless
        assertTrue(EGL15.eglInitialize(display, IntArray(1), IntArray(1))); EGL.createDisplayCapabilities(display)
        val config = org.lwjgl.PointerBuffer.allocateDirect(1)
        EGL15.eglChooseConfig(display, intArrayOf(0x3040, 0x40, 0x3033, 1, 0x3024, 8, 0x3023, 8, 0x3022, 8, 0x3021, 8, 0x3038), config, IntArray(1))
        val context = EGL15.eglCreateContext(display, config[0], 0, intArrayOf(0x3098, 3, 0x3038)); val surface = EGL15.eglCreatePbufferSurface(display, config[0], intArrayOf(0x3057, w, 0x3056, h, 0x3038))
        assertTrue(EGL15.eglMakeCurrent(display, surface, surface, context)); GLES.createCapabilities()
        val v = Vault(Pc, { file("$it.glsl").readText() }, file("solids.bin").readBytes()); val side = 2f * Math.round(minOf(390 * .58f, 844 * .29f, 240f))
        v.place(Place(w, h, 2f, side, w / 2f, Math.round(maxOf(8 + side / 4, 844 * .26f) * 2).toFloat()))
        fun shot(name: String, p: Pose, clock: Float = 0f) {
            v.draw(p, clock, true, true); assertEquals(0, G.glGetError())
            val b = ByteBuffer.allocateDirect(w * h * 4); G.glReadPixels(0, 0, w, h, G.GL_RGBA, G.GL_UNSIGNED_BYTE, b)
            val colors = IntArray(w * h) { k -> val at = ((h - 1 - k / w) * w + k % w) * 4; val a = b.get(at + 3).toInt() and 255; (2 downTo 0).fold(a shl 24) { all, n -> all or (((b.get(at + n).toInt() and 255) * 255 / maxOf(1, a)).coerceAtMost(255) shl (16 - 8 * n)) } }
            File(out, "$name.png").outputStream().use { Bitmap.createBitmap(colors, w, h, Bitmap.Config.ARGB_8888).compress(Bitmap.CompressFormat.PNG, 100, it) }
        }
        shot("lock", Pose()); shot("lock-red", Pose(red = 1f))
        val m = Moves(false); m.go(Moves.Kind.OPEN, 0.0); var t = 0.0
        for (at in listOf(100, 300, 420, 540, 660)) { while (t < at) { t += 10; m.tick(t) }; shot("lock-$at", m.pose) }
    }
}
private object Pc : Gl {
    override fun program(vertex: String, fragment: String): Int {
        val p = G.glCreateProgram()
        for ((type, text) in listOf(G.GL_VERTEX_SHADER to vertex, G.GL_FRAGMENT_SHADER to fragment)) { val s = G.glCreateShader(type); G.glShaderSource(s, text); G.glCompileShader(s); check(G.glGetShaderi(s, G.GL_COMPILE_STATUS) != 0) { G.glGetShaderInfoLog(s) }; G.glAttachShader(p, s) }
        listOf("at", "no", "metal").forEachIndexed { i, n -> G.glBindAttribLocation(p, i, n) }
        G.glLinkProgram(p); check(G.glGetProgrami(p, G.GL_LINK_STATUS) != 0) { G.glGetProgramInfoLog(p) }; return p
    }
    override fun use(program: Int) = G.glUseProgram(program)
    override fun at(program: Int, name: String) = G.glGetUniformLocation(program, name)
    override fun set(at: Int, v: Int) = G.glUniform1i(at, v)
    override fun set(at: Int, v: Float) = G.glUniform1f(at, v)
    override fun set(at: Int, a: Float, b: Float) = G.glUniform2f(at, a, b)
    override fun set(at: Int, a: Float, b: Float, c: Float) = G.glUniform3f(at, a, b, c)
    override fun set(at: Int, a: Float, b: Float, c: Float, d: Float) = G.glUniform4f(at, a, b, c, d)
    override fun pairs(at: Int, v: FloatArray) = G.glUniform2fv(at, v)
    override fun matrix4(at: Int, m: FloatArray) = G.glUniformMatrix4fv(at, false, m)
    override fun matrix3(at: Int, m: FloatArray) = G.glUniformMatrix3fv(at, false, m)
    override fun solids(data: Buffer, bytes: Int): Int {
        val a = G.glGenVertexArrays(); G.glBindVertexArray(a); G.glBindBuffer(G.GL_ARRAY_BUFFER, G.glGenBuffers()); G.glBufferData(G.GL_ARRAY_BUFFER, data as ByteBuffer, G.GL_STATIC_DRAW)
        G.glVertexAttribPointer(0, 3, G.GL_FLOAT, false, 20, 0L); G.glVertexAttribPointer(1, 3, G.GL_SHORT, true, 20, 12L); G.glVertexAttribPointer(2, 1, G.GL_SHORT, false, 20, 18L)
        for (i in 0..2) G.glEnableVertexAttribArray(i); return a
    }
    override fun noSolids() = G.glBindVertexArray(0)
    override fun bindSolids(array: Int) = G.glBindVertexArray(array)
    override fun triangles(from: Int, n: Int) = G.glDrawArrays(G.GL_TRIANGLES, from, n)
    override fun viewport(w: Int, h: Int) = G.glViewport(0, 0, w, h)
    override fun clear() { G.glClearColor(0f, 0f, 0f, 0f); G.glClear(G.GL_COLOR_BUFFER_BIT or G.GL_DEPTH_BUFFER_BIT) }
    override fun depth(on: Boolean) = if (on) G.glEnable(G.GL_DEPTH_TEST) else G.glDisable(G.GL_DEPTH_TEST)
    override fun texture(w: Int, h: Int, smooth: Boolean, copies: Boolean): Int {
        val t = G.glGenTextures(); G.glActiveTexture(G.GL_TEXTURE7); G.glBindTexture(G.GL_TEXTURE_2D, t); G.glTexStorage2D(G.GL_TEXTURE_2D, if (copies) 32 - Integer.numberOfLeadingZeros(maxOf(w, h)) else 1, G.GL_RGBA8, w, h)
        G.glTexParameteri(G.GL_TEXTURE_2D, G.GL_TEXTURE_MAG_FILTER, if (smooth) G.GL_LINEAR else G.GL_NEAREST); G.glTexParameteri(G.GL_TEXTURE_2D, G.GL_TEXTURE_MIN_FILTER, if (copies) G.GL_LINEAR_MIPMAP_LINEAR else if (smooth) G.GL_LINEAR else G.GL_NEAREST)
        for (k in listOf(G.GL_TEXTURE_WRAP_S, G.GL_TEXTURE_WRAP_T)) G.glTexParameteri(G.GL_TEXTURE_2D, k, G.GL_CLAMP_TO_EDGE); return t
    }
    override fun bind(unit: Int, texture: Int) { G.glActiveTexture(G.GL_TEXTURE0 + unit); G.glBindTexture(G.GL_TEXTURE_2D, texture) }
    override fun shrink(unit: Int, texture: Int) { bind(unit, texture); G.glGenerateMipmap(G.GL_TEXTURE_2D) }
    override fun onto(texture: Int): Int { val f = G.glGenFramebuffers(); frame(f); G.glFramebufferTexture2D(G.GL_FRAMEBUFFER, G.GL_COLOR_ATTACHMENT0, G.GL_TEXTURE_2D, texture, 0); return f }
    override fun sampled(w: Int, h: Int): Int {
        val f = G.glGenFramebuffers(); frame(f)
        for ((kind, to) in listOf(G.GL_RGBA8 to G.GL_COLOR_ATTACHMENT0, G.GL_DEPTH_COMPONENT24 to G.GL_DEPTH_ATTACHMENT)) { val r = G.glGenRenderbuffers(); G.glBindRenderbuffer(G.GL_RENDERBUFFER, r); G.glRenderbufferStorageMultisample(G.GL_RENDERBUFFER, 4, kind, w, h); G.glFramebufferRenderbuffer(G.GL_FRAMEBUFFER, to, G.GL_RENDERBUFFER, r) }
        check(G.glCheckFramebufferStatus(G.GL_FRAMEBUFFER) == G.GL_FRAMEBUFFER_COMPLETE); return f
    }
    override fun frame(buffer: Int) = G.glBindFramebuffer(G.GL_FRAMEBUFFER, buffer)
    override fun settle(from: Int, to: Int, w: Int, h: Int) { G.glBindFramebuffer(G.GL_READ_FRAMEBUFFER, from); G.glBindFramebuffer(G.GL_DRAW_FRAMEBUFFER, to); G.glBlitFramebuffer(0, 0, w, h, 0, 0, w, h, G.GL_COLOR_BUFFER_BIT, G.GL_NEAREST); G.glInvalidateFramebuffer(G.GL_READ_FRAMEBUFFER, intArrayOf(G.GL_COLOR_ATTACHMENT0, G.GL_DEPTH_ATTACHMENT)) }
    override fun delete(textures: IntArray, frames: IntArray) { G.glDeleteTextures(textures); G.glDeleteFramebuffers(frames) }
}
