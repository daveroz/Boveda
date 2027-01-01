package app.monthwise.light

import android.annotation.TargetApi
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.RuntimeShader
import android.graphics.Shader
import android.os.Build
import android.util.Log
import app.monthwise.R
import kotlin.math.exp
import kotlin.math.min
import kotlin.math.pow

/**
 * The app's light, alive (js/light.js, whose sums these are). Behind the top of every page it is silk: long folds falling side
 * by side, a banknote's green, then a line of soft yellow, then gold in their heart, swaying where they are, each at its own
 * pace, so it never repeats. The planner's bars have the same grain and softer colours, lit from the foot, and hold still. On
 * the open section's total two soft swirls in its money's colour sway where they are, quieter behind the words. The grain over
 * them (tools/grain.py) gives the light a little more or less, as spray does, and holds still while the light moves under it.
 * The graphics chip draws them on Android 13 and later; before that, they are the web app's still pictures of them.
 */
class Light(private val c: Context, private val said: (String) -> String = { it }) {
    private val alive = Build.VERSION.SDK_INT >= 33
    private val grain by lazy { load(R.drawable.grain) }
    private val stills = HashMap<String, Bitmap>()
    private fun load(id: Int) = BitmapFactory.decodeResource(c.resources, id, BitmapFactory.Options().apply { inScaled = false })
    private fun still(name: String) = stills.getOrPut(name) { c.assets.open("light/$name.webp").use(BitmapFactory::decodeStream) }
    private val paint = Paint(Paint.FILTER_BITMAP_FLAG)
    private val from = Math.random() * 900 // it begins at some other moment each time
    private val silk by lazy { if (alive) make(SILK, 0) else null }
    private val veils = arrayOfNulls<RuntimeShader>(6)
    private val bars = arrayOfNulls<RuntimeShader>(3)

    @TargetApi(33)
    private fun make(text: String, row: Int): RuntimeShader? = try {
        RuntimeShader(said(FILM + text)).apply {
            setInputShader("ramp", BitmapShader(Bitmap.createBitmap(blend(row), 256, 1, Bitmap.Config.ARGB_8888), Shader.TileMode.CLAMP, Shader.TileMode.CLAMP).apply { filterMode = BitmapShader.FILTER_MODE_LINEAR })
            setInputShader("grain", BitmapShader(grain, Shader.TileMode.REPEAT, Shader.TileMode.REPEAT).apply { filterMode = BitmapShader.FILTER_MODE_NEAREST })
        }
    } catch (e: RuntimeException) { Log.w("Light", e); null } // a phone that won't have it: the still picture

    internal fun works() = alive && silk != null && make(VEIL, 1) != null && make(LIT, 6) != null

    /** The silk, from the canvas's origin, `w` wide, down to `h`, at a moment (seconds). */
    fun silk(canvas: Canvas, w: Float, h: Float, t: Float) {
        val s = silk
        if (alive && s != null) { s.setFloatUniform("unit", w / 390); s.setFloatUniform("t", (from + t).toFloat()); draw(canvas, s, 0f, 0f, w, h) }
        else still("ground").let { b -> canvas.save(); canvas.clipRect(0f, 0f, w, h); canvas.drawBitmap(b, null, RectF(0f, 0f, w, w * b.height / b.width), paint); canvas.restore() }
    }
    /** A total's light: `row` 1 to 5, silver, emerald, burgundy, heather, sand. */
    fun veil(canvas: Canvas, row: Int, w: Float, h: Float, t: Float) {
        val s = if (alive) veils[row] ?: make(VEIL, row).also { veils[row] = it } else null
        if (alive && s != null) { s.setFloatUniform("unit", w / 346); s.setFloatUniform("tall", h); s.setFloatUniform("t", t); draw(canvas, s, 0f, 0f, w, h) }
        else canvas.drawBitmap(still("veil-" + listOf("silver", "emerald", "burgundy", "heather", "sand")[row - 1]), null, RectF(0f, 0f, w, h), paint)
    }
    /**
     * A part of a bar: `kind` 0 spent, 1 saved, 2 owed, from `top` to `foot` (px) in a plot so wide and tall. Each kind is brightest at its foot and dark
     * toward its head (`span`, px up from the ground: where it starts and ends in the year), the same at the same height in every month; `grown`: how far its month has grown.
     */
    fun bar(canvas: Canvas, kind: Int, x: Float, top: Float, to: Float, foot: Float, w: Float, h: Float, span: ClosedFloatingPointRange<Float>, grown: Float, unit: Float, line: Int) {
        val s = if (alive) bars[kind] ?: make(LIT, 6 + kind).also { bars[kind] = it } else null
        if (alive && s != null) {
            s.setFloatUniform("unit", w / 318); s.setFloatUniform("tall", h); s.setFloatUniform("span", span.start, span.endInclusive); s.setFloatUniform("grown", maxOf(grown, .001f)); s.setFloatUniform("top", top)
            return draw(canvas, s, x, maxOf(0f, top), to, foot)
        }
        canvas.save(); canvas.clipRect(x, maxOf(0f, top), to, foot)
        canvas.drawBitmap(still("bars-" + listOf("expense", "saving", "debt")[kind]), null, RectF(0f, h - span.endInclusive * grown, w, h - span.start * grown), paint)
        paint.color = line; canvas.drawRect(x, top, to, top + 1.5f * unit, paint); paint.color = -1
        if (top >= 0) { paint.color = 0x4D000000; canvas.drawRect(x, 0f, to, h * .2f, paint); paint.color = -1 }
        canvas.restore()
    }
    private val live = Paint()
    private fun draw(canvas: Canvas, s: Shader, x: Float, y: Float, to: Float, foot: Float) { live.shader = s; canvas.drawRect(x, y, to, foot, live) }

    companion object {
        /** What each light is, from none to the most: the page's silk; each kind of money's, through its colour in the charts and back; the bars'. */
        private val HEAT = listOf(0f to 0x020B07, .20f to 0x07271E, .31f to 0x337360, .395f to 0x95CCB0, .47f to 0xF6E6B4, .55f to 0xE6C068, .635f to 0xA87C28, .74f to 0x523B10, .85f to 0x120D04)
        private val MONEY = listOf(
            listOf(0x181C20, 0x252C32, 0x515C67, 0xBAC3CB, 0x7B8792, 0x323B42, 0x181C20), listOf(0x131E1A, 0x22382F, 0x4A7564, 0x9FD9C2, 0x6AAA91, 0x345448, 0x131E1A),
            listOf(0x1D0B0F, 0x33151C, 0x7C3746, 0xD196A0, 0xA65063, 0x5A2732, 0x1D0B0F), listOf(0x1B1820, 0x2E2935, 0x665B72, 0xA296AD, 0x847790, 0x483F51, 0x1B1820),
            listOf(0x1F180F, 0x322A1E, 0x6F5D44, 0xB5A18A, 0x8D7A61, 0x4E4130, 0x1F180F)).map { row -> listOf(HEAT[0]) + listOf(.18f, .34f, .50f, .62f, .75f, .90f, 1f).zip(row) }
        private val BARS = listOf(
            listOf(0x0D1012, 0x181C20, 0x323B42, 0x646F7A, 0x7B8792, 0xddd2ad, 0xFFE08E, 0xFFE9B4), listOf(0x0A120F, 0x131E1A, 0x345448, 0x598D79, 0x6AAA91, 0xcfdda4, 0xFFE08E, 0xFFE9B4),
            listOf(0x0F0608, 0x1D0B0F, 0x5A2732, 0x8E4253, 0xA65063, 0xe8bb97, 0xFFE08E, 0xFFE9B4)).map { row -> row.mapIndexed { i, c -> i / 14f to c } }
        /** A row of them as one continuous blend, 256 steps, smoothed so that no colour leaves a ring. */
        fun blend(row: Int): IntArray {
            val stops = if (row == 0) HEAT else if (row < 6) MONEY[row - 1] else BARS[row - 6]; val soft = if (row >= 6) .02 else if (row > 0) .0356 else .0309
            fun part(c: Int, k: Int) = (c shr (16 - 8 * k) and 255).toDouble()
            fun at(x: Double, k: Int): Double {
                val n = stops.indexOfFirst { it.first >= x }
                if (n == 0) return part(stops[0].second, k); if (n < 0) return part(stops.last().second, k)
                val a = stops[n - 1]; val b = stops[n]
                return part(a.second, k) + (part(b.second, k) - part(a.second, k)) * (x - a.first) / (b.first - a.first)
            }
            val weights = List(61) { val d = -3 + it * .1; d to exp(-d * d / 2) }; val all = weights.sumOf { it.second }
            return IntArray(256) { i -> (0..2).fold(0xFF) { out, k -> out shl 8 or Math.round(weights.sumOf { (d, w) -> w * at(i / 255.0 + d * soft, k) } / all).toInt() } }
        }

        private const val FILM = """
            uniform shader ramp; uniform shader grain; uniform float unit; // unit: one of the picture's units, in pixels
            half3 film(float v, float2 at) { // the light's colour, where the grain gives it a little more or less light, or a speck of the next colour
              v += (grain.eval(floor(at * 3. / unit) + .5).r - .5) * .30;
              return ramp.eval(float2(clamp(v, 0., 1.) * 255. + .5, .5)).rgb;
            }
"""
        // long folds falling side by side, each with its own sway, width and light: softly ended under it, melting longer over it
        private const val SILK = """
            uniform float t;
            float hash(float3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
            half4 main(float2 xy) {
              float2 at = floor(xy) + .5, q = at / unit;
              float2 r = float2(q.x * .921 + q.y * .389, q.y * .921 - q.x * .389); // x along the folds, y across them
              float v = 0., first = floor(r.y / 118.);
              for (int n = -1; n < 4; n++) { // the ones near enough to be seen here
                float i = first + float(n), h = hash(float3(i + 20., 3., 7.)), g = hash(float3(i + 20., 9., 2.));
                float a = r.x * (.0085 + .003 * h) + 6.28 * g + t * (.29 + .14 * h), b = r.x * .0047 + 2.6 * i - t * .24;
                float lean = 20. * (.0085 * cos(a) + .0037 * cos(b));
                float d = (r.y - (i + .35 * (h - .5)) * 118. - 20. * (sin(a) + .8 * sin(b))) / sqrt(1. + lean * lean);
                float on = .42 + .58 * (.5 + .5 * sin(r.x * .0105 + 4. * g + 1.9 * i + t * .31));
                v = max(v, (.5 + .16 * g) * on * exp(-pow(abs(d) / (d > 0. ? 30. * (.8 + .5 * h) : 62. * (.8 + .5 * g)), d > 0. ? 1.7 : 1.4)));
              }
              return half4(film(.10 + .92 * v, at) * half(.66 + .34 * smoothstep(14., 50., q.y)), 1.); // quieter behind the clock
            }"""
        // two soft swirls over the whole card; its units are 346 across and 101 down
        private const val VEIL = """
            uniform float t, tall;
            float swirl(float2 q, float4 a, float4 s) { // from a.xy to a.zw, rising as an S; s: its peak, its soft edge, its longer melt, how far it curls
              float u = (q.x - a.x) / (a.z - a.x), k = clamp(u, 0., 1.), lean = ((a.w - a.y) * 6. * k * (1. - k) + 6.2832 * s.w * cos(6.2832 * k)) / (a.z - a.x);
              float d = (q.y - mix(a.y, a.w, k * k * (3. - 2. * k)) - s.w * sin(6.2832 * k)) / sqrt(1. + lean * lean);
              float on = smoothstep(-.05, .35, u) * (1. - smoothstep(.7, 1.08, u)), w = 1. + .8 * (1. - on);
              return s.x * on * exp(-pow(abs(d) / ((d > 0. ? s.y : s.z) * w), d > 0. ? 1.7 : 1.4));
            }
            half4 main(float2 xy) {
              float2 at = floor(xy) + .5, q = at / unit; q.y *= 101. / (tall / unit);
              float2 a = q + float2(12. * sin(t * .31 + q.y * .02), 7. * sin(t * .43 + q.x * .013) + 3. * sin(t * .29 - q.x * .021));
              float2 b = q + float2(12. * sin(t * .27 + 2. - q.y * .02), 7. * sin(t * .37 + 1.7 + q.x * .012) + 3. * sin(t * .33 + q.x * .023));
              float v = max(swirl(a, float4(20., -10., 450., 66.), float4(.61, 24., 42., -20.)), swirl(b, float4(-110., 34., 330., 112.), float4(.58, 23., 42., 18.)));
              v *= mix(.68, 1., smoothstep(215., 320., q.x)) * (1. - .45 * smoothstep(52., 70., at.y / unit)); // quieter behind the words and the bar
              return half4(film(v, at), 1.);
            }"""
        // a bar: brightest at its foot and dark toward its head, with a line where it ends; darker past the income
        private const val LIT = """
            uniform float tall, grown, top; uniform float2 span;
            half4 main(float2 xy) {
              float2 at = floor(xy) + .5; float up = clamp(((tall - at.y) / grown - span.x) / (span.y - span.x), 0., 1.);
              half3 c = film(.05 + .265 * pow(1. - up, 1.25), at);
              if (at.y < top + floor(1.5 * unit + .5)) c = ramp.eval(float2(4. / 14. * 256., .5)).rgb;
              if (top >= 0. && at.y < tall * .2) c *= .7;
              return half4(c, 1.);
            }"""
    }
}

/**
 * The light under the salary's line: sand specks, thick at each salary's top and scattering until only the card is left, the
 * brightest toward soft yellow. It gathers at the salary picked. Its specks are worked out once, at its very size; to another
 * salary picked, only the brightness glides.
 */
class Spray(val quiet: Bitmap, val bright: Bitmap) {
    private val pen = Paint(); private val near = Paint(); private val add = Paint().apply { xfermode = PorterDuffXfermode(PorterDuff.Mode.ADD) }
    /** Shows the bright light around `x` and the quiet one elsewhere, each as much as the other isn't: the specks stay where they are. */
    fun draw(c: Canvas, left: Float, x: Float, wide: Float) {
        val w = quiet.width.toFloat(); val h = quiet.height.toFloat()
        c.save(); c.translate(left, 0f)
        near.shader = android.graphics.LinearGradient(x - 2.6f * wide, 0f, x + 2.6f * wide, 0f, IntArray(27) { i -> (255 * (if (i % 26 == 0) 0f else exp(-(i / 5f - 2.6f).pow(2)))).toInt() shl 24 }, null, Shader.TileMode.CLAMP)
        c.saveLayer(0f, 0f, w, h, null); c.drawBitmap(quiet, 0f, 0f, pen); near.xfermode = PorterDuffXfermode(PorterDuff.Mode.DST_OUT); c.drawRect(0f, 0f, w, h, near)
        c.saveLayer(0f, 0f, w, h, add); c.drawBitmap(bright, 0f, 0f, pen); near.xfermode = PorterDuffXfermode(PorterDuff.Mode.DST_IN); c.drawRect(0f, 0f, w, h, near)
        c.restore(); c.restore(); c.restore()
    }
    companion object {
        private const val REACH = 130f
        /** `steps`: each salary's side to side and top, in the chart's units from its light's left edge; `k`: px to a unit; within `shape` (px). */
        fun make(w: Int, h: Int, k: Float, tall: Float, steps: List<FloatArray>, shape: android.graphics.Path) = Spray(specks(w, h, k, tall, steps, shape, 0f), specks(w, h, k, tall, steps, shape, 1f))
        private fun specks(w: Int, h: Int, k: Float, tall: Float, steps: List<FloatArray>, shape: android.graphics.Path, glow: Float): Bitmap {
            val out = IntArray(w * h); val own = intArrayOf(0xA8, 0x7F, 0x4F); val yellow = intArrayOf(0xFF, 0xE0, 0x8E)
            val step = Array(w) { x -> steps.find { x / k >= it[0] && x / k < it[1] } }
            for (y in 0 until h) {
                var seed = (y + 1) * 7919; var bright = 0f // so it is the same each time
                fun chance(): Float { seed += 0x6D2B79F5; var n = (seed xor (seed ushr 15)) * (1 or seed); n = (n + (n xor (n ushr 7)) * (61 or n)) xor n; return ((n xor (n ushr 14)).toLong() and 0xFFFFFFFFL) / 4294967296f }
                for (x in 0 until w) {
                    bright = if (chance() < .05f) chance() else bright * .45f
                    val speck = chance(); val s = step[x]
                    if (s == null || y / k < s[2] - 3) continue
                    val left = 1 - ((y / k - s[2]) / min(REACH, tall - s[2])).coerceIn(0f, 1f); val much = (.62f + .75f * glow) * left.pow(2.4f - .2f * glow); val glint = (bright * .5f + glow * .3f * left) * left
                    val a = (255 * (min(.95f, much * (.35f + .25f * glow)) + (if (speck < much * .8f) (.6f - .25f * glow) * (.45f + .55f * left) else 0f))).toInt().coerceIn(0, 255)
                    out[y * w + x] = (0..2).fold(a) { c, i -> c shl 8 or (own[i] + (yellow[i] - own[i]) * glint).toInt().coerceIn(0, 255) }
                }
            }
            val all = Bitmap.createBitmap(out, w, h, Bitmap.Config.ARGB_8888); val cut = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
            Canvas(cut).apply { drawPath(shape, Paint(Paint.ANTI_ALIAS_FLAG)); drawBitmap(all, 0f, 0f, Paint().apply { xfermode = PorterDuffXfermode(PorterDuff.Mode.SRC_IN) }) }
            return cut
        }
    }
}
