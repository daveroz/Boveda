package app.monthwise.ui

import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.runtime.Composable
import androidx.compose.runtime.RememberObserver
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlin.math.max
import kotlin.math.min

/*
 * The app's motion, after a car's lights (js/motion.js): bars lighting up and columns growing, figures rolling digit by
 * digit, pages rising from the bottom, a light opening along the top and gliding along the tab bar; and a screen putting
 * itself together one piece at a time. Every moving piece is a Cue on one clock, whose delays count from the tap itself,
 * so what the phone spends on drawing comes out of the motion and a start-up still ends when it should. What stands below
 * the fold waits, and moves when it is scrolled to. With the phone's animations off nothing moves.
 */
val EASE = CubicBezierEasing(.2f, .8f, .2f, 1f)
/** An ease-out whose end isn't drawn out, so that what ends together is seen to. */
val LAND = CubicBezierEasing(.5f, 1f, .89f, 1f)
val GLIDE = CubicBezierEasing(.3f, .8f, .3f, 1f)
const val SETTLED = 1200.0
/** Figures land this much before what moves beside them, so their last digit is never seen to change after it has stopped. */
private const val EARLY = 40.0

enum class Part { PAGE, BLOCK, ITEM, LABEL, KEY, MONTH, BAR, COLUMN, FIGURE, FOCUS, SHARE, CHART, PICKED, TITLE, PIECE, BUTTON, PILL }
/** Where a cue lives: on the page, in its open section, in what a new pay period changes, in the dialog. */
enum class Zone { PAGE, PANEL, BELOW, DIALOG }

class Cue(val part: Part, val zone: Zone, private val scene: Scene) : RememberObserver {
    var at: LayoutCoordinates? = null
    private var state by mutableIntStateOf(if (scene.expects(this)) WAITS else REST)
    /** Waits for its place on the screen to be scrolled to. */
    var held = false
    var from = 0.0; private set
    var lasts = 1.0; private set
    /** Told when it starts: a figure rolls by itself. */
    var onPlay: ((from: Double, lasts: Double) -> Unit)? = null
    val waits get() = state == WAITS
    val plays get() = state == PLAYS
    /** How far along it is, 0 to 1, on the clock: it stays at its first frame until its turn, and ends where the page already is. */
    val k: Float get() = when (state) { REST -> 1f; WAITS -> 0f; else -> ((scene.now - from) / lasts).coerceIn(0.0, 1.0).toFloat() }
    fun hold() { held = false; state = WAITS }
    fun rest() { held = false; state = REST }
    fun play(from: Double, lasts: Double) {
        held = false; this.from = from; this.lasts = max(1.0, lasts); state = PLAYS
        onPlay?.invoke(from, this.lasts)
        scene.keep(from + this.lasts)
    }
    fun tick(now: Double) { if (state == PLAYS && now >= from + lasts) state = REST }
    val top get() = at?.takeIf { it.isAttached }?.positionInRoot()?.y ?: Float.NaN
    val left get() = at?.takeIf { it.isAttached }?.positionInRoot()?.x ?: 0f
    val high get() = at?.takeIf { it.isAttached }?.size?.height?.toFloat() ?: 0f
    override fun onRemembered() { scene.cues += this }
    override fun onForgotten() { scene.cues -= this }
    override fun onAbandoned() {}
    private companion object { const val REST = 0; const val WAITS = 1; const val PLAYS = 2 }
}

/** `opens`: the app opens on its page, with no door before it. */
class Scene(private val scope: CoroutineScope, var calm: Boolean, opens: Boolean = false) {
    val cues = LinkedHashSet<Cue>()
    /** The clock: the frame being drawn, in ms of the phone's uptime. */
    var now by mutableDoubleStateOf(0.0); private set
    /** Where the page ends and the tab bar begins, in px; a dp in px. */
    var floor = 0f; var px = 1f
    private var until = 0.0
    private var job: Job? = null
    /** As the app opens its page waits from the first, so that it never shows whole before it puts itself together. */
    private var expected: ((Cue) -> Boolean)? = if (opens && !calm) { c -> c.zone != Zone.DIALOG } else null
    private var plan: (() -> Unit)? = null
    private var frames = 0
    private var zero = 0.0
    private val rolls = ArrayList<Roll>()

    fun expects(c: Cue) = expected?.invoke(c) == true
    /** Runs the clock until this moment. */
    fun keep(end: Double) { until = max(until, end); tick() }
    fun roll(r: Roll) { if (r !in rolls) rolls += r; tick() }
    private fun tick() {
        if (job?.isActive == true) return
        job = scope.launch {
            while (true) {
                withFrameNanos { now = it / 1e6 }
                if (plan != null && --frames <= 0) { val p = plan; plan = null; if (zero.isNaN()) zero = now; p!!(); expected = null; cues.forEach { if (it.waits && !it.held) it.rest() } }
                cues.toList().forEach { it.tick(now) }
                rolls.removeAll { it.tick(now) }
                if (plan == null && rolls.isEmpty() && now >= until) break
            }
        }
    }
    /** Holds these cues at their first frame until the page is laid out, then sets them going, timed from `tap` (NaN: from then). */
    private fun bring(tap: Double, which: (Cue) -> Boolean, how: () -> Unit) {
        if (calm) return
        cues.forEach { if (which(it)) it.hold() }
        expected = which; plan = how; zero = tap; frames = 2
        tick()
    }

    private fun of(part: Part, which: (Cue) -> Boolean) = cues.filter { it.part == part && which(it) && !it.top.isNaN() }.sortedWith(compareBy({ it.top }, { it.left }))
    private fun sees(c: Cue, much: Float = 0f) = c.high > 0 && min(c.top + c.high, floor) - max(c.top, 0f) > c.high * much
    private fun seen(c: Cue) = c.high > 0 && min(c.top + c.high, floor) - max(c.top, 0f) >= min(c.high * .3f, 120 * px)

    private fun cascade(all: List<Cue>, delay: Double, step: Double, lasts: Double) = all.filter { sees(it) }.forEachIndexed { i, c -> c.play(zero + delay + i * step, lasts) }
    private fun figures(all: List<Cue>, delay: Double, end: Double) = all.forEach { if (sees(it)) it.play(zero + delay, end - EARLY - delay) else it.held = true }
    private fun bars(all: List<Cue>, delay: Double, end: Double) {
        val gap = min(40.0, 360.0 / max(1, all.size))
        all.forEachIndexed { i, c -> if (seen(c)) c.play(zero + delay + i * gap, end - delay - i * gap) else c.held = true }
    }
    private fun chart(which: (Cue) -> Boolean, delay: Double, end: Double) {
        val c = of(Part.CHART, which).firstOrNull() ?: return
        val picked = of(Part.PICKED, which)
        if (seen(c)) { c.play(zero + delay, end - delay); picked.forEach { it.play(zero + delay - 80, end - EARLY - delay + 80) } } else { c.held = true; picked.forEach { it.held = true } }
    }
    private fun assemble(which: (Cue) -> Boolean) {
        cascade(of(Part.LABEL, which), 200.0, 50.0, 380.0)
        cascade(of(Part.KEY, which), 240.0, 50.0, 360.0)
        cascade(of(Part.MONTH, which), 300.0, 30.0, 380.0)
        of(Part.FOCUS, which).filter { sees(it) }.forEach { it.play(zero + 300, 560.0) }
        val items = of(Part.ITEM, which).filter { sees(it) }
        cascade(items, 380.0, min(55.0, 320.0 / max(1, items.size - 1)), 420.0)
    }
    /** What is held below the fold moves once it has been scrolled to. */
    fun scrolled() {
        if (cues.none { it.held }) return
        for (c in cues.filter { it.held }) {
            if (!c.held || c.top.isNaN()) continue
            when (c.part) {
                Part.FIGURE -> if (sees(c, .49f)) c.play(time(), 700.0)
                Part.BAR -> if (sees(c, .29f)) c.play(time(), 700.0)
                Part.CHART -> if (sees(c, .29f)) { c.play(time(), SETTLED - 380); cues.filter { it.part == Part.PICKED && it.held }.forEach { it.play(time(), SETTLED - 380 - EARLY) } }
                else -> {}
            }
        }
    }
    private fun time() = android.os.SystemClock.uptimeMillis().toDouble()

    /** The app has opened with no door: its page comes in, timed from when it is on the screen, as no finger asked for it. */
    fun opens() = arrive(Double.NaN, true)
    /** A page coming in (`moves`: it rises too; a new year's figures only fill in), or only what a new pay period changes. `there`: its picture shows already, and only what stands on it comes. */
    fun arrive(tap: Double, moves: Boolean, below: Boolean = false, there: Boolean = false) {
        val which = { c: Cue -> c.zone != Zone.DIALOG && (!below || c.zone == Zone.BELOW) && (moves || c.part != Part.BLOCK && c.part != Part.PAGE && c.part != Part.PILL) && !(there && c.part == Part.PAGE) }
        bring(tap, which) {
            of(Part.PAGE, which).forEach { it.play(zero, 520.0) }
            of(Part.BLOCK, which).take(12).forEachIndexed { i, c -> c.play(zero + i * 45, 560.0) }
            of(Part.PILL, which).forEach { it.play(zero + 260, 480.0) }
            figures(of(Part.FIGURE, which), 300.0, SETTLED)
            assemble(which)
            of(Part.COLUMN, which).forEachIndexed { i, c -> c.play(zero + 300 + i * 30, SETTLED - 300 - i * 30) }
            of(Part.SHARE, which).forEach { it.play(zero + SETTLED - 700, 700 - EARLY) }
            bars(of(Part.BAR, which), 380.0, SETTLED)
            chart(which, 380.0, SETTLED)
        }
    }
    /** A section opening under its switch: it rises in, its bars light up and its chart draws itself, done by 0.9 s. */
    fun panelIn(tap: Double) {
        val which = { c: Cue -> c.zone == Zone.PANEL }
        bring(tap, which) {
            of(Part.BLOCK, which).forEach { it.play(zero, 560.0) }
            bars(of(Part.BAR, which), 160.0, 900.0)
            figures(of(Part.FIGURE, which), 100.0, 900.0)
            chart(which, 160.0, 900.0)
            cascade(of(Part.LABEL, which), 40.0, 60.0, 380.0)
            val rows = of(Part.ITEM, which).filter { sees(it) }
            cascade(rows, 140.0, min(50.0, 300.0 / max(1, rows.size - 1)), 380.0)
        }
    }
    fun dialogIn(tap: Double) {
        val which = { c: Cue -> c.zone == Zone.DIALOG }
        bring(tap, which) {
            of(Part.PAGE, which).forEach { it.play(zero, 520.0) }
            of(Part.BLOCK, which).take(12).forEachIndexed { i, c -> c.play(zero + i * 45, 560.0) }
            of(Part.FIGURE, which).forEach { it.play(zero + 120, 720 - EARLY - 120) }
            of(Part.TITLE, which).forEach { it.play(zero + 40, 520.0) }
            val parts = of(Part.PIECE, which)
            parts.forEachIndexed { i, c -> c.play(zero + 90 + i * min(50.0, 300.0 / max(1, parts.size)), 380.0) }
            of(Part.BUTTON, which).forEach { it.play(zero + 320, 420.0) }
        }
    }
    /** The month's name wipes in as another month is picked. */
    fun named(tap: Double) { if (!calm) cues.filter { it.part == Part.TITLE && it.zone != Zone.DIALOG }.forEach { it.play(tap, 460.0) } }

    /** The light along the top and along the tab bar, from one tab to another. */
    class Sweep(val at: Double, val from: Int, val to: Int)
    var sweep by mutableStateOf<Sweep?>(null)
    fun navigate(tap: Double, from: Int, to: Int) { if (!calm) { sweep = Sweep(tap, from, to); keep(tap + 900) } }
}

val LocalScene = staticCompositionLocalOf<Scene> { error("no scene") }
val LocalZone = compositionLocalOf { Zone.PAGE }

@Composable
fun rememberCue(part: Part): Cue { val scene = LocalScene.current; val zone = LocalZone.current; return remember(part, zone) { Cue(part, zone, scene) } }

/** Keyframes between 0 and 1 with a stop on the way. */
private fun by(k: Float, stop: Float, a: Float, b: Float, c: Float) = if (k < stop) a + (b - a) * k / stop else b + (c - b) * (k - stop) / (1 - stop)

/** Gives a piece its part in the page's motion. */
@Composable
fun Modifier.cue(part: Part, cue: Cue = rememberCue(part)): Modifier = this.onPlaced { cue.at = it }.then(when (part) {
    Part.PAGE -> Modifier.graphicsLayer { val k = EASE.transform(cue.k); alpha = k; if (cue.zone == Zone.DIALOG) translationY = 28.dp.toPx() * (1 - k) }
    Part.BLOCK -> Modifier.graphicsLayer { val k = EASE.transform(cue.k); alpha = k; translationY = 14.dp.toPx() * (1 - k) }
    Part.ITEM, Part.KEY, Part.MONTH, Part.PIECE -> Modifier.graphicsLayer { val k = LAND.transform(cue.k); alpha = k; translationY = 10.dp.toPx() * (1 - k) }
    Part.LABEL -> Modifier.graphicsLayer { alpha = by(cue.k, .4f, 0f, .4f, 1f) }
    Part.FOCUS -> Modifier.graphicsLayer { val k = LAND.transform(cue.k); alpha = .25f + .75f * k }
    Part.BAR -> Modifier.graphicsLayer { scaleX = min(1f, LAND.transform(cue.k) / .55f); transformOrigin = TransformOrigin(0f, .5f) }
    Part.TITLE -> Modifier.graphicsLayer { val k = LAND.transform(cue.k); alpha = .3f + .7f * k; if (cue.plays || cue.waits) compositingStrategy = CompositingStrategy.Offscreen }.drawWithContent {
        drawContent()
        if (cue.plays || cue.waits) { // behind a soft edge, 2.5 widths of it
            val k = LAND.transform(cue.k); val w = size.width; val x = -1.5f * w * (1 - k)
            drawRect(Brush.horizontalGradient(.4f to Color.Black, .6f to Color.Transparent, startX = x, endX = x + 2.5f * w), blendMode = BlendMode.DstIn)
        }
    }
    Part.BUTTON, Part.PILL -> Modifier.graphicsLayer { alpha = min(1f, LAND.transform(cue.k) / .2f); val h = size.height / 2
        if (cue.plays || cue.waits) { val side = (size.width / 2 - h) * (1 - LAND.transform(cue.k)); clip = true; shape = Dot(side, h) } }
    else -> Modifier
})
/** A pill as far as it has grown from its middle. */
private class Dot(val side: Float, val r: Float) : androidx.compose.ui.graphics.Shape {
    override fun createOutline(size: androidx.compose.ui.geometry.Size, layoutDirection: androidx.compose.ui.unit.LayoutDirection, density: androidx.compose.ui.unit.Density) =
        androidx.compose.ui.graphics.Outline.Rounded(androidx.compose.ui.geometry.RoundRect(side, 0f, size.width - side, size.height, r, r))
}
