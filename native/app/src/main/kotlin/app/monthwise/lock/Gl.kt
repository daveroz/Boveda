package app.monthwise.lock

import android.opengl.GLES30
import java.nio.Buffer

/** As much of OpenGL ES 3 as the vault needs, so that a test can draw it on a computer too. */
interface Gl {
    fun program(vertex: String, fragment: String): Int
    fun use(program: Int)
    fun at(program: Int, name: String): Int
    fun set(at: Int, v: Int)
    fun set(at: Int, v: Float)
    fun set(at: Int, a: Float, b: Float)
    fun set(at: Int, a: Float, b: Float, c: Float)
    fun set(at: Int, a: Float, b: Float, c: Float, d: Float)
    fun pairs(at: Int, v: FloatArray)
    fun matrix4(at: Int, m: FloatArray)
    fun matrix3(at: Int, m: FloatArray)
    /** The solids' corners, 20 bytes each: where (3 floats), which way (3 shorts, as -1 to 1) and of what (a short). */
    fun solids(data: Buffer, bytes: Int): Int
    fun noSolids()
    fun bindSolids(array: Int)
    fun triangles(from: Int, n: Int)
    fun viewport(w: Int, h: Int)
    fun clear()
    fun depth(on: Boolean)
    /** An empty picture, drawn from sharp, or smoothly and with smaller copies of itself. */
    fun texture(w: Int, h: Int, smooth: Boolean, copies: Boolean): Int
    fun bind(unit: Int, texture: Int)
    fun shrink(unit: Int, texture: Int)
    fun onto(texture: Int): Int
    /** What a solid is drawn on: with a depth and, where it can, four samples to a dot. */
    fun sampled(w: Int, h: Int): Int
    fun frame(buffer: Int)
    /** What is drawn on one goes to the other. */
    fun settle(from: Int, to: Int, w: Int, h: Int)
    fun delete(textures: IntArray, frames: IntArray)
}

object Es : Gl {
    private val buffers = HashMap<Int, IntArray>()
    override fun program(vertex: String, fragment: String): Int {
        val p = GLES30.glCreateProgram()
        for ((type, text) in listOf(GLES30.GL_VERTEX_SHADER to vertex, GLES30.GL_FRAGMENT_SHADER to fragment)) { val s = GLES30.glCreateShader(type); GLES30.glShaderSource(s, text); GLES30.glCompileShader(s); GLES30.glAttachShader(p, s); GLES30.glDeleteShader(s) }
        listOf("at", "no", "metal").forEachIndexed { i, n -> GLES30.glBindAttribLocation(p, i, n) }
        GLES30.glLinkProgram(p); val ok = IntArray(1); GLES30.glGetProgramiv(p, GLES30.GL_LINK_STATUS, ok, 0)
        check(ok[0] != 0) { GLES30.glGetProgramInfoLog(p) }
        return p
    }
    override fun use(program: Int) = GLES30.glUseProgram(program)
    override fun at(program: Int, name: String) = GLES30.glGetUniformLocation(program, name)
    override fun set(at: Int, v: Int) = GLES30.glUniform1i(at, v)
    override fun set(at: Int, v: Float) = GLES30.glUniform1f(at, v)
    override fun set(at: Int, a: Float, b: Float) = GLES30.glUniform2f(at, a, b)
    override fun set(at: Int, a: Float, b: Float, c: Float) = GLES30.glUniform3f(at, a, b, c)
    override fun set(at: Int, a: Float, b: Float, c: Float, d: Float) = GLES30.glUniform4f(at, a, b, c, d)
    override fun pairs(at: Int, v: FloatArray) = GLES30.glUniform2fv(at, v.size / 2, v, 0)
    override fun matrix4(at: Int, m: FloatArray) = GLES30.glUniformMatrix4fv(at, 1, false, m, 0)
    override fun matrix3(at: Int, m: FloatArray) = GLES30.glUniformMatrix3fv(at, 1, false, m, 0)
    override fun solids(data: Buffer, bytes: Int): Int {
        val a = IntArray(1); val b = IntArray(1); GLES30.glGenVertexArrays(1, a, 0); GLES30.glBindVertexArray(a[0])
        GLES30.glGenBuffers(1, b, 0); GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, b[0]); GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, bytes, data, GLES30.GL_STATIC_DRAW)
        GLES30.glVertexAttribPointer(0, 3, GLES30.GL_FLOAT, false, 20, 0); GLES30.glVertexAttribPointer(1, 3, GLES30.GL_SHORT, true, 20, 12); GLES30.glVertexAttribPointer(2, 1, GLES30.GL_SHORT, false, 20, 18)
        for (i in 0..2) GLES30.glEnableVertexAttribArray(i)
        return a[0]
    }
    override fun noSolids() = GLES30.glBindVertexArray(0)
    override fun bindSolids(array: Int) = GLES30.glBindVertexArray(array)
    override fun triangles(from: Int, n: Int) = GLES30.glDrawArrays(GLES30.GL_TRIANGLES, from, n)
    override fun viewport(w: Int, h: Int) = GLES30.glViewport(0, 0, w, h)
    override fun clear() { GLES30.glClearColor(0f, 0f, 0f, 0f); GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT or GLES30.GL_DEPTH_BUFFER_BIT) }
    override fun depth(on: Boolean) = if (on) GLES30.glEnable(GLES30.GL_DEPTH_TEST) else GLES30.glDisable(GLES30.GL_DEPTH_TEST)
    override fun texture(w: Int, h: Int, smooth: Boolean, copies: Boolean): Int {
        val t = IntArray(1); GLES30.glGenTextures(1, t, 0); GLES30.glActiveTexture(GLES30.GL_TEXTURE7); GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, t[0])
        GLES30.glTexStorage2D(GLES30.GL_TEXTURE_2D, if (copies) 32 - Integer.numberOfLeadingZeros(maxOf(w, h)) else 1, GLES30.GL_RGBA8, w, h)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, if (smooth) GLES30.GL_LINEAR else GLES30.GL_NEAREST)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, if (copies) GLES30.GL_LINEAR_MIPMAP_LINEAR else if (smooth) GLES30.GL_LINEAR else GLES30.GL_NEAREST)
        for (k in listOf(GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_TEXTURE_WRAP_T)) GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, k, GLES30.GL_CLAMP_TO_EDGE)
        return t[0]
    }
    override fun bind(unit: Int, texture: Int) { GLES30.glActiveTexture(GLES30.GL_TEXTURE0 + unit); GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texture) }
    override fun shrink(unit: Int, texture: Int) { bind(unit, texture); GLES30.glGenerateMipmap(GLES30.GL_TEXTURE_2D) }
    override fun onto(texture: Int): Int {
        val f = IntArray(1); GLES30.glGenFramebuffers(1, f, 0); frame(f[0])
        GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0, GLES30.GL_TEXTURE_2D, texture, 0)
        return f[0]
    }
    override fun sampled(w: Int, h: Int): Int {
        val f = IntArray(1); val r = IntArray(2); GLES30.glGenFramebuffers(1, f, 0); GLES30.glGenRenderbuffers(2, r, 0); frame(f[0])
        listOf(GLES30.GL_RGBA8 to GLES30.GL_COLOR_ATTACHMENT0, GLES30.GL_DEPTH_COMPONENT24 to GLES30.GL_DEPTH_ATTACHMENT).forEachIndexed { i, (kind, to) ->
            GLES30.glBindRenderbuffer(GLES30.GL_RENDERBUFFER, r[i]); GLES30.glRenderbufferStorageMultisample(GLES30.GL_RENDERBUFFER, 4, kind, w, h)
            GLES30.glFramebufferRenderbuffer(GLES30.GL_FRAMEBUFFER, to, GLES30.GL_RENDERBUFFER, r[i])
        }
        check(GLES30.glCheckFramebufferStatus(GLES30.GL_FRAMEBUFFER) == GLES30.GL_FRAMEBUFFER_COMPLETE) { "no smooth edges" }
        buffers[f[0]] = r
        return f[0]
    }
    override fun frame(buffer: Int) = GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, buffer)
    override fun settle(from: Int, to: Int, w: Int, h: Int) {
        GLES30.glBindFramebuffer(GLES30.GL_READ_FRAMEBUFFER, from); GLES30.glBindFramebuffer(GLES30.GL_DRAW_FRAMEBUFFER, to)
        GLES30.glBlitFramebuffer(0, 0, w, h, 0, 0, w, h, GLES30.GL_COLOR_BUFFER_BIT, GLES30.GL_NEAREST)
        GLES30.glInvalidateFramebuffer(GLES30.GL_READ_FRAMEBUFFER, 2, intArrayOf(GLES30.GL_COLOR_ATTACHMENT0, GLES30.GL_DEPTH_ATTACHMENT), 0)
    }
    override fun delete(textures: IntArray, frames: IntArray) {
        GLES30.glDeleteTextures(textures.size, textures, 0); GLES30.glDeleteFramebuffers(frames.size, frames, 0)
        frames.forEach { f -> buffers.remove(f)?.let { GLES30.glDeleteRenderbuffers(it.size, it, 0) } }
    }
}
