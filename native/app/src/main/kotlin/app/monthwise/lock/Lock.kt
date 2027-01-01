package app.monthwise.lock

import android.graphics.SurfaceTexture
import android.os.SystemClock
import android.view.TextureView
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.waitForUpOrCancellation
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.displayCutout
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.union
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.max
import androidx.compose.ui.unit.min
import androidx.compose.ui.viewinterop.AndroidView
import app.monthwise.R
import app.monthwise.model.Words.T
import app.monthwise.ui.Icon
import app.monthwise.ui.Ink
import app.monthwise.ui.Say
import app.monthwise.ui.Sign
import app.monthwise.ui.Type
import kotlin.math.roundToInt

/**
 * The lock: the vault's door over the whole app until the phone knows its owner. The activity listens for the finger; this
 * only shows the door, above a fingerprint, which is the lock's one button. There are no words but why no finger can be tried;
 * what it asks is still there to be read out.
 */
class Lock(val forge: Forge?) {
    /** What the fingerprint asks for: the finger again, or the phone's PIN. */
    var ask = {}; var pin = {}
    /** The door is there; the page behind it may be built; the page is seen. */
    var shut by mutableStateOf(false); private set
    var drawn by mutableStateOf(false); private set
    var opens by mutableStateOf(false); private set
    var seen by mutableStateOf(true); private set
    /** This phone can't draw the solid door: its picture stands there. */
    var flat by mutableStateOf(forge == null); private set
    /** The page comes in; the door is open and gone. */
    var onCome = {}; var onDrawn = {}
    internal var words by mutableStateOf(""); internal var shown by mutableStateOf(false); internal var forPin by mutableStateOf(false); internal var listens = false

    init { forge?.let { it.shown = { drawn = true; onDrawn() }; it.comes = ::come; it.done = ::end; it.fails = { flat = true; drawn = true; onDrawn(); if (opens) end() } } }

    private fun say(text: String, pin: Boolean = false, seen: Boolean = false) { words = text; forPin = pin; shown = seen; listens = pin && !seen }
    fun show() { shut = true; opens = false; seen = false; if (flat) { drawn = true; onDrawn() }; forge?.still(); say("") }
    fun again() { if (opens) return; forge?.still(); say(""); ask() }
    /** It listens; a quick tap on the fingerprint asks for the PIN instead (a finger that rests there is only being read). */
    fun finger() { if (shut && !opens) { forge?.still(); say(T("Touch the fingerprint sensor."), true) } }
    /** A finger the phone doesn't know: the light blinks red, and nothing moves. */
    fun wrong(why: String?) { if (shut && !opens) { forge?.red(false); say(why ?: T("Not recognized. Try again."), forPin, flat) } }
    /** Not asking any more, and the app is still locked: why, if there is a reason; `pin`: too many tries, and only the PIN is left. */
    fun closed(why: String?, pin: Boolean = false) { if (shut && !opens) { if (why != null) forge?.red(true) else forge?.still(); say(why ?: T("Bóveda is locked."), pin, why != null) } }
    fun opened() {
        if (!shut || opens) return
        opens = true; say("")
        if (flat) { come(); end() } else forge?.unlock()
    }
    private fun come() { if (opens && !seen) { seen = true; onCome() } }
    internal fun end() { if (!opens) return; come(); opens = false; shut = false }
}

@Composable
fun Door(lock: Lock) {
    val focus = LocalFocusManager.current; LaunchedEffect(Unit) { focus.clearFocus() }
    val real = LocalDensity.current
    CompositionLocalProvider(LocalDensity provides Density(real.density, 1f)) {
        val d = LocalDensity.current; val top = with(d) { WindowInsets.statusBars.union(WindowInsets.displayCutout).getTop(d).toDp() }; val low = with(d) { WindowInsets.navigationBars.getBottom(d).toDp() }
        BoxWithConstraints(Modifier.fillMaxSize().pointerInput(lock) { awaitEachGesture { awaitFirstDown(); if (lock.opens) lock.end() } }) { // a tap while it opens goes straight in
            val high = maxHeight - low
            // the screen's upper part, as the sensor, or the phone's own sheet for the finger, takes the lower; on whole pixels
            val side = min(min(maxWidth * .58f, high * .29f), 240.dp); val at = max(top + side / 2, high * .26f)
            val px = with(d) { Place(maxWidth.roundToPx(), maxHeight.roundToPx(), density, 2f * (side.toPx() / 2).roundToInt(), (maxWidth.toPx() / 2).roundToInt().toFloat(), at.toPx().roundToInt().toFloat()) }
            if (lock.flat) Flat(px)
            else AndroidView({ c -> Screen(c, lock.forge!!) }, Modifier.fillMaxSize()) { it.at(px) }
            if (!lock.opens) {
                Print(lock, Modifier.align(Alignment.TopCenter).offset(y = high * .75f - 44.dp))
                Box(Modifier.align(Alignment.TopCenter).offset(y = high * .75f + 52.dp).fillMaxWidth().padding(horizontal = 24.dp).semantics { liveRegion = LiveRegionMode.Polite; if (!lock.shown) contentDescription = lock.words }, Alignment.TopCenter) {
                    if (lock.shown) Say(lock.words, Type.text, Ink.ECRU, align = TextAlign.Center)
                }
            }
        }
    }
}
@Composable
private fun Print(lock: Lock, modifier: Modifier) {
    var held by remember { mutableStateOf(false) }; fun go() { if (lock.forPin) lock.pin() else lock.again() }
    Box(modifier.size(88.dp).semantics { role = Role.Button; contentDescription = T(if (lock.forPin) "Use screen lock" else "Unlock"); onClick { go(); true } }.pointerInput(lock) {
        awaitEachGesture {
            awaitFirstDown(); val from = SystemClock.uptimeMillis(); held = true; val up = waitForUpOrCancellation(); held = false
            if (up != null && !lock.opens && !(lock.listens && SystemClock.uptimeMillis() - from > 350)) go()
        }
    }.graphicsLayer { alpha = if (held) .6f else 1f }, Alignment.Center) { Icon(Sign.PRINT, 56.dp, Ink.ECRU, weight = 1.25f) }
}
/** The door's picture on a plain wall, for a phone that can't draw the solid one. */
@Composable
private fun Flat(at: Place) = with(LocalDensity.current) {
    Box(Modifier.fillMaxSize().background(Ink.BG).drawBehind {
        val w = size.width * .7f; val h = size.height * .46f
        scale(1f, h / w, Offset(at.x, 0f)) { drawRect(Brush.radialGradient(0f to Color(0xFF07221B), .34f to Color(0xFF061813), .68f to Color(0xFF030C09), 1f to Ink.BG, center = Offset(at.x, 0f), radius = w), size = Size(size.width, size.height * w / h)) }
    }) { Image(painterResource(R.drawable.door), null, Modifier.offset { androidx.compose.ui.unit.IntOffset((at.x - at.wide / 2).toInt(), (at.y - at.wide / 2).toInt()) }.size(at.wide.toDp())) }
}
/** The piece of the screen the vault is drawn on. */
private class Screen(c: android.content.Context, val forge: Forge) : TextureView(c), TextureView.SurfaceTextureListener {
    private var place: Place? = null; private var on: SurfaceTexture? = null; private var drawn: Place? = null
    init { isOpaque = false; surfaceTextureListener = this }
    fun at(p: Place) { place = p; begin() }
    private fun begin() { val p = place ?: return; val s = on ?: return; if (drawn == p || width != p.w || height != p.h) return; drawn = p; forge.start(s, p) }
    override fun onSurfaceTextureAvailable(s: SurfaceTexture, w: Int, h: Int) { on = s; begin() }
    override fun onSurfaceTextureSizeChanged(s: SurfaceTexture, w: Int, h: Int) { on = s; drawn = null; begin() }
    override fun onSurfaceTextureDestroyed(s: SurfaceTexture): Boolean { on = null; drawn = null; forge.stop(); return true }
    override fun onSurfaceTextureUpdated(s: SurfaceTexture) {}
}
