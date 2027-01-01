package app.monthwise.lock

import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.acos
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

/**
 * The vault in its room, drawn with OpenGL: the web app's (js/door.js), whose solids and shaders it takes as they are
 * (tools/door.js puts them in assets/door). The door stands on a picture of its own, which the floor mirrors; the room is drawn
 * beside it, thirty times a second; then both are laid over one another on the screen.
 */
/** How the door stands: the wheel's turn and the door's swing (radians), how far the rods are drawn back (units), and how red or green its gap is; then how much there is of the dark behind it, of its shadow on the wall, and of it all. */
data class Pose(val turn: Float = 0f, val swing: Float = 0f, val back: Float = 0f, val red: Float = 0f, val green: Float = 0f, val dark: Float = 1f, val cast: Float = 1f, val all: Float = 1f)
/** Where it stands, in px: the screen, a dp, the square around the door, and the door's middle from the top left. */
data class Place(val w: Int, val h: Int, val dot: Float, val side: Float, val x: Float, val y: Float) { val wide = 2 * (side * ACROSS / SIDE / 2).roundToInt() }

const val SIDE = 420f; const val ACROSS = 620f // the square around the door, and the door's own picture, with room to swing, in its units
private const val FAR = 1250f; private const val HINGE = -158f; private const val AXIS = 12f
private val RODS = intArrayOf(-45, 45, 180)
private const val BOLTS = 24; private const val PIN = 86f; private const val CRANK = 56f; private const val LEAN = .55f; private const val PULL = .45f
private val LINK = hypot(PIN - CRANK * cos(LEAN), CRANK * sin(LEAN))
private const val TAU = (2 * PI).toFloat()
private const val MIRROR_W = 248; private const val MIRROR_H = 140

/** A part of the door, and where it is. */
class Drawn(val part: Int, val group: Float, val place: FloatArray)
object Parts {
    const val FRAME = 0; const val HINGES = 1; const val DOOR = 2; const val BACK = 3; const val CRANKS = 4; const val BOLT = 5; const val LINKS = 6; const val ROD = 7; const val WHEEL = 10
    private fun shift(x: Float, y: Float, z: Float) = floatArrayOf(1f, 0f, 0f, 0f, 0f, 1f, 0f, 0f, 0f, 0f, 1f, 0f, x, y, z, 1f)
    private fun turnZ(t: Float): FloatArray { val c = cos(t); val s = sin(t); return floatArrayOf(c, s, 0f, 0f, -s, c, 0f, 0f, 0f, 0f, 1f, 0f, 0f, 0f, 0f, 1f) }
    private fun times(a: FloatArray, b: FloatArray) = FloatArray(16) { i -> (0..3).sumOf { k -> (a[k * 4 + i % 4] * b[(i shr 2) * 4 + k]).toDouble() }.toFloat() }
    private fun swung(t: Float): FloatArray { val c = cos(t); val s = sin(t); return times(times(shift(HINGE, 0f, AXIS), floatArrayOf(c, 0f, s, 0f, 0f, 1f, 0f, 0f, -s, 0f, c, 0f, 0f, 0f, 0f, 1f)), shift(-HINGE, 0f, -AXIS)) }
    /** Every part of it, from what stands on the wall to the wheel. */
    fun of(p: Pose): List<Drawn> {
        val out = ArrayList<Drawn>(); val door = swung(p.swing); val none = shift(0f, 0f, 0f)
        out += Drawn(FRAME, 2f, none); out += Drawn(HINGES, 0f, none); out += Drawn(DOOR, 1f, door)
        if (p.swing != 0f) { // the bolts, once the door is off its frame, and what moves them, if the eye can see behind the door
            val side = times(door, floatArrayOf(-1f, 0f, 0f, 0f, 0f, 1f, 0f, 0f, 0f, 0f, -1f, 0f, 0f, 0f, 0f, 1f)); val r = PIN - p.back * PULL
            val seen = side[8] * -side[12] + side[9] * -side[13] + side[10] * (FAR - side[14]) > 0; val lean = acos((CRANK * CRANK + r * r - LINK * LINK) / (2 * CRANK * r))
            if (seen) { out += Drawn(BACK, -2f, side); out += Drawn(CRANKS, -2f, times(side, turnZ(-lean))) }
            for (i in 0 until BOLTS) {
                val a = times(side, turnZ(i * TAU / BOLTS)); out += Drawn(BOLT, -1f, times(a, shift(r - PIN, 0f, 0f)))
                if (seen) { val x = CRANK * cos(lean); val y = -CRANK * sin(lean); out += Drawn(LINKS, -1f, times(a, times(shift(x, y, 0f), turnZ(atan2(-y, r - x))))) }
            }
        }
        RODS.forEachIndexed { i, t -> val a = (-t * PI / 180).toFloat(); out += Drawn(ROD + i, -1f, times(door, shift(-p.back * cos(a), -p.back * sin(a), 0f))) }
        out += Drawn(WHEEL, 0f, times(door, turnZ(p.turn)))
        return out
    }
    /** What of the shafts' light in the room reaches the door from its left and from its right: how high each comes from, then how strong each is. */
    fun folds(t: Float): FloatArray {
        fun swing(a: Float, w: Float) = sin(a + t * w) - sin(a)
        fun side(x: Float, atX: Float, atY: Float, steep: Float, tall: Float, middle: Float, reach: Float, n: Float): Pair<Float, Float> {
            val y = atY + (steep + .035f * swing(n * 1.7f, .31f)) * (x - atX) + 20 * swing(n * 2.3f, .37f) - tall * .4f; val along = (x - middle - 60 * swing(n * 3.1f, .27f)) / reach
            return (518 - y) / 1.245f to exp(-along * along)
        }
        val a = side(110f, 0f, 520f, .56f, 95f, 55f, 135f, 5f); val b = side(800f, 803f, 615f, .44f, 58f, 835f, 120f, 7f)
        return floatArrayOf(a.first, b.first, a.second * .95f, b.second * .85f)
    }
}

class Vault(private val gl: Gl, text: (String) -> String, solids: ByteArray) {
    private val runs: IntArray; private val array: Int; private val corners: FloatArray
    private val full = text("full")
    private val door = gl.program(text("vertex"), text("fragment")); private val noise = gl.program(full, text("noise")); private val room = gl.program(full, text("room"))
    private val turned = gl.program(full, text("mirror")); private val lay = gl.program(full, LAY)
    private val names = HashMap<Pair<Int, String>, Int>()
    private fun at(p: Int, name: String) = names.getOrPut(p to name) { gl.at(p, name) }
    private var place: Place? = null
    private var made = IntArray(0); private var frames = IntArray(0) // textures: grain, room, door, mirror; what each is drawn on, then the door's own
    private var beat = 0

    init {
        val b = ByteBuffer.wrap(solids).order(ByteOrder.LITTLE_ENDIAN)
        runs = IntArray(22) { b.getInt() }; corners = FloatArray(b.getInt() * 2) { b.getFloat() }; val n = b.getInt()
        val data = ByteBuffer.allocateDirect(n * 20).order(ByteOrder.nativeOrder()); data.put(b); data.position(0)
        array = gl.solids(data, n * 20); gl.noSolids()
    }
    /** Puts it on a screen; the grain, which holds still, is worked out once. */
    fun place(p: Place) {
        if (p == place) return
        forget(); place = p; beat = 0
        val grain = gl.texture(p.w, p.h, false, false); val wall = gl.texture(p.w, p.h, false, false); val own = gl.texture(p.wide, p.wide, true, true); val mirror = gl.texture(MIRROR_W, MIRROR_H, true, false)
        made = intArrayOf(grain, wall, own, mirror); frames = made.map { gl.onto(it) }.toIntArray() + gl.sampled(p.wide, p.wide)
        gl.depth(false)
        gl.frame(frames[3]); gl.clear()
        gl.frame(frames[0]); gl.viewport(p.w, p.h); gl.use(noise); gl.set(at(noise, "size"), p.w.toFloat(), p.h.toFloat()); gl.set(at(noise, "dot1"), p.dot); gl.triangles(0, 3)
    }
    /** Lets go of its pictures. */
    fun forget() { if (made.isNotEmpty()) gl.delete(made, frames); made = IntArray(0); frames = IntArray(0); place = null }

    /** `clock`: how long the light in the room has moved, in seconds; `around`: the room is drawn again too, and `moves`: the floor mirrors every picture of the door. */
    fun draw(pose: Pose, clock: Float, around: Boolean, moves: Boolean) {
        val p = place ?: return
        solid(pose, Parts.folds(clock), p)
        if (around) {
            if (moves) beat = 0
            if (beat++ % 6 == 0) mirror(p)
            light(pose, clock, p)
        }
        gl.frame(0); gl.viewport(p.w, p.h); gl.clear(); gl.use(lay)
        gl.bind(0, made[1]); gl.bind(1, made[2]); gl.set(at(lay, "room"), 0); gl.set(at(lay, "door"), 1)
        gl.set(at(lay, "size"), p.w.toFloat(), p.h.toFloat()); gl.set(at(lay, "middle"), p.x, p.y); gl.set(at(lay, "side"), p.side, p.wide.toFloat()); gl.set(at(lay, "much"), pose.dark, pose.cast, pose.all)
        gl.triangles(0, 3)
    }
    private fun solid(pose: Pose, folds: FloatArray, p: Place) {
        gl.frame(frames[4]); gl.viewport(p.wide, p.wide); gl.depth(true); gl.clear(); gl.use(door); gl.bindSolids(array)
        gl.set(at(door, "above"), 1f); gl.set(at(door, "corners"), corners.size / 2); gl.pairs(at(door, "arm[0]"), corners)
        gl.set(at(door, "view"), ACROSS / 2, ACROSS / 2); gl.set(at(door, "dot1"), p.dot); gl.set(at(door, "folds"), folds[0], folds[1], folds[2], folds[3]); gl.set(at(door, "red"), pose.red); gl.set(at(door, "green"), pose.green)
        gl.set(at(door, "open"), min(1f, abs(pose.swing) * 4)); gl.set(at(door, "pull"), pose.back); gl.set(at(door, "eye"), FAR)
        for (d in Parts.of(pose)) {
            val m = d.place; gl.matrix4(at(door, "place"), m); gl.matrix3(at(door, "aside"), floatArrayOf(m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]))
            gl.set(at(door, "group"), d.group); gl.triangles(runs[d.part * 2], runs[d.part * 2 + 1])
        }
        gl.noSolids(); gl.depth(false); gl.settle(frames[4], frames[2], p.wide, p.wide)
    }
    private fun mirror(p: Place) {
        gl.shrink(1, made[2]); gl.frame(frames[3]); gl.viewport(MIRROR_W, MIRROR_H); gl.use(turned)
        gl.set(at(turned, "seen"), 1); gl.set(at(turned, "size"), MIRROR_W.toFloat(), MIRROR_H.toFloat()); gl.set(at(turned, "dots"), p.wide / ACROSS); gl.triangles(0, 3)
    }
    private fun light(pose: Pose, clock: Float, p: Place) {
        gl.frame(frames[1]); gl.viewport(p.w, p.h); gl.use(room); gl.bind(0, made[0]); gl.bind(1, made[3])
        gl.set(at(room, "noise"), 0); gl.set(at(room, "mirror"), 1); gl.set(at(room, "size"), p.w.toFloat(), p.h.toFloat()); gl.set(at(room, "door"), p.x, p.y); gl.set(at(room, "side"), p.side); gl.set(at(room, "dot1"), p.dot); gl.set(at(room, "t"), clock)
        val on = if (pose.swing != 0f) 0f else (1 - pose.red) * (1 - pose.green) // red and green are only the gap's, in the mirror
        gl.set(at(room, "inside"), .96f * on, .76f * on, .43f * on); gl.triangles(0, 3)
    }

    private companion object {
        /** From the bottom up: the room, its doorway open; the dark behind the door; its shadow on the wall; the door. */
        const val LAY = """#version 300 es
            precision highp float;
            uniform sampler2D room, door; uniform vec2 size, middle, side; uniform vec3 much; out vec4 o;
            void over(vec3 c, float a) { o = vec4(c * a, a) + o * (1. - a); }
            void main() {
              vec2 p = (vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) - middle) / side.x; float r = length(p);
              o = texelFetch(room, ivec2(gl_FragCoord.xy), 0);
              float t = r / (.35 * 1.41421);
              vec3 dark = mix(mix(vec3(.420, .322, .125), vec3(.165, .129, .063), clamp(t / .45, 0., 1.)), vec3(.016, .039, .031), clamp((t - .45) / .33, 0., 1.));
              over(dark, much.x * clamp((.35 - r) * side.x + .5, 0., 1.));
              t = length(p - vec2(0., .19)) / .61;
              float shadow = t < .7 ? mix(.75, .5, clamp((t - .58) / .12, 0., 1.)) : t < .86 ? mix(.5, .16, (t - .7) / .16) : mix(.16, 0., clamp((t - .86) / .14, 0., 1.));
              over(vec3(0., .031, .016), much.y * shadow * step(p.y, .406));
              vec2 q = vec2(p.x, -p.y) * side.x / side.y + .5;
              if (q == clamp(q, 0., 1.)) { vec4 d = textureLod(door, q, 0.); o = d + o * (1. - d.a); }
              o *= much.z;
            }"""
    }
}

/** What the door does, moment by moment: js/lock.js. */
class Moves(private val calm: Boolean) {
    enum class Kind { STILL, RED, OPEN }
    var kind = Kind.STILL; private set
    private var stays = false; private var t = 0.0; private var last = 0.0; private var spare = 0.0
    val moving get() = kind == Kind.OPEN || kind == Kind.RED && !calm && t < BLINK * TIMES
    /** The page may come in from here; and the door is done. */
    val comes get() = kind == Kind.OPEN && t >= if (calm) 200.0 else COMES
    val done get() = kind == Kind.OPEN && t >= if (calm) 400.0 else COMES + FADE
    fun go(k: Kind, now: Double, stays: Boolean = false) { kind = k; this.stays = stays; t = 0.0; last = now; spare = 400.0 }
    /** One clock for all of it, which a picture that comes late holds up, by 0.4 s in all: nothing jumps when the phone catches its breath. */
    fun tick(now: Double) {
        if (!moving) return
        val late = min(spare, max(0.0, now - last - 50)); spare -= late; t += max(0.0, now - last - late); last = now
    }
    val pose: Pose get() = when (kind) {
        Kind.STILL -> Pose()
        Kind.RED -> Pose(red = if (calm || stays && t >= BLINK * (TIMES - 1) + 60) 1f else if (t >= BLINK * TIMES) 0f else soft(span(t % BLINK, 0.0, 60.0)) * (1 - soft(span(t % BLINK, 200.0, 100.0))))
        Kind.OPEN -> if (calm) Pose(green = 1f, all = 1 - span(t, 200.0, 200.0)) else Pose(
            turn = -ease(span(t, LIT, SPIN)) * TAU, back = soft(span(t, LIT, 220.0)) * 18, swing = soft(span(t, SWING, COMES + FADE - SWING)) * (78 * PI / 180).toFloat(), green = soft(span(t, 0.0, LIT)),
            dark = 1 - span(t, SWING + 40, 200.0), cast = 1 - span(t, SWING, 200.0), all = 1 - FADES.transform(span(t, COMES, FADE)))
    }
    private companion object {
        const val LIT = 90.0; const val SPIN = 370.0; const val SWING = 240.0 // ms: the green light, the wheel, and when the door begins to swing
        const val COMES = 440.0; const val FADE = 340.0 // ms: when the page starts to come in, and how long the vault takes to fade over it
        const val BLINK = 400.0; const val TIMES = 3
        val FADES = androidx.compose.animation.core.CubicBezierEasing(.4f, 0f, .2f, 1f)
        fun span(t: Double, from: Double, ms: Double) = ((t - from) / ms).coerceIn(0.0, 1.0).toFloat()
        fun ease(x: Float) = if (x < .5f) 4 * x * x * x else 1 - (2 - 2 * x).let { it * it * it } / 2 // slow, quick, slow: a heavy thing
        fun soft(x: Float) = x * x * (3 - 2 * x)
    }
}
