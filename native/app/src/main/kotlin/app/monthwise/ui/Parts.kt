package app.monthwise.ui

import android.os.SystemClock
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.waitForUpOrCancellation
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.layoutId
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.monthwise.model.Words
import app.monthwise.model.Words.T
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.abs
import kotlin.math.max

/** Small parts every page is made of. The corner rule: 12 on the page, 6 inside a card or a dialog, 4 the least; buttons are pills and discs. */
val LocalInside = compositionLocalOf { false }
val corner: Dp @Composable get() = if (LocalInside.current) 6.dp else 12.dp
private val EASED = CubicBezierEasing(.25f, .1f, .25f, 1f)
fun uptime() = SystemClock.uptimeMillis().toDouble()

@Composable
fun Say(text: String, style: TextStyle, color: Color = Ink.ECRU, modifier: Modifier = Modifier, lines: Int = Int.MAX_VALUE, align: TextAlign = TextAlign.Unspecified, wraps: Boolean = true) =
    BasicText(text, modifier.trimmed(style), if (align == TextAlign.Unspecified) style.copy(color = color) else style.copy(color = color, textAlign = align), maxLines = lines, softWrap = wraps, overflow = if (lines == 1) TextOverflow.Ellipsis else TextOverflow.Clip)
private val LOCALE get() = if (Words.es) java.util.Locale("es", "CO") else java.util.Locale.US
fun caps(s: String) = s.uppercase(LOCALE)
fun upFirst(s: String) = s.replaceFirstChar { it.titlecase(LOCALE) }
@Composable fun Hint(text: String) = Say(text, Type.hint, Ink.LABEL, Modifier.padding(top = 12.dp))
@Composable fun Note(text: String, modifier: Modifier = Modifier) = Say(text, Type.hint, Ink.LABEL, modifier.padding(top = 12.dp))

/** What can be tapped: its ground lightens under the finger at once, and lets go slowly. */
@Composable
fun Modifier.tap(rest: Color, held: Color, shape: Shape, enabled: Boolean = true, feel: String? = "tap", role: Role = Role.Button, slow: Int = 360, on: () -> Unit): Modifier {
    val touch = remember { MutableInteractionSource() }; val pressed by touch.collectIsPressedAsState(); val app = LocalApp.current
    val colour = animateColorAsState(if (pressed) held else rest, if (pressed || slow == 0) snap() else tween(slow, easing = EASED), label = "")
    return this.clip(shape).drawBehind { drawRect(colour.value) }.clickable(touch, null, enabled, role = role) { feel?.let(app.phone::feel); on() }
}
/** A card: what it holds is cut by its corners. */
@Composable
fun Card(modifier: Modifier = Modifier, color: Color = Ink.CARD, content: @Composable ColumnScope.() -> Unit) {
    val r = corner
    Column(modifier.fillMaxWidth().clip(RoundedCornerShape(r)).background(color)) { CompositionLocalProvider(LocalInside provides true) { content() } }
}

// ---------------------------------------------------------------- buttons
@Composable
fun Pill(label: String, modifier: Modifier = Modifier, lit: Boolean = false, enabled: Boolean = true, rests: Boolean = false, sign: Sign? = null, on: () -> Unit) {
    Row(modifier.graphicsLayer { alpha = if (enabled || rests) 1f else .35f }.defaultMinSize(minHeight = 44.dp)
        .tap(if (rests) Ink.RESTS else if (lit) Ink.FILL else Ink.GROUND, if (lit) Ink.HELD else Ink.CHOSEN, RoundedCornerShape(22.dp), enabled && !rests, on = on).padding(horizontal = 18.dp),
        Arrangement.spacedBy(10.dp, Alignment.CenterHorizontally), Alignment.CenterVertically) {
        if (sign != null) Icon(sign, 17.dp, Ink.ECRU)
        Say(caps(label), Type.button, if (rests) Ink.SOFT else Ink.ECRU, align = TextAlign.Center)
    }
}
/** A round button: pressed, it dips, and a light runs once round its edge. `hold` repeats while the finger stays. */
@Composable
fun Round(sign: Sign, label: String, modifier: Modifier = Modifier, enabled: Boolean = true, color: Color = Ink.ECRU, hold: (() -> Boolean)? = null, on: () -> Unit) {
    val run = remember { Animatable(1f) }; val scope = rememberCoroutineScope(); val scene = LocalScene.current; val app = LocalApp.current
    val act by rememberUpdatedState(hold); val able by rememberUpdatedState(enabled)
    var fired by remember { mutableStateOf(false) }
    Box(modifier.size(44.dp).graphicsLayer { alpha = if (enabled) 1f else .35f; val k = .88f + .12f * EASE.transform((run.value * 760 / 300).coerceAtMost(1f)); scaleX = k; scaleY = k }
        .drawWithContent {
            drawContent()
            if (run.value < 1f && run.value > 0f) rotate(-180 + 360 * CubicBezierEasing(0f, 0f, .58f, 1f).transform(run.value)) {
                val a = (1 - (run.value - .75f) / .25f).coerceIn(0f, 1f)
                drawCircle(Brush.sweepGradient(0f to Ink.ACCENT.copy(alpha = 0f), 60 / 360f to Ink.ACCENT.copy(alpha = a), 110 / 360f to Ink.ACCENT.copy(alpha = 0f), 1f to Ink.ACCENT.copy(alpha = 0f)), size.width / 2 - 1.dp.toPx(), style = Stroke(1.75.dp.toPx()))
            }
        }
        .then(if (hold == null) Modifier else Modifier.pointerInput(Unit) {
            awaitEachGesture {
                awaitFirstDown(false); fired = false
                val again = scope.launch { delay(420); while (able && act!!()) { fired = true; app.phone.feel("step"); delay(70) } }
                waitForUpOrCancellation(); again.cancel()
            }
        })
        .tap(Ink.GROUND, Ink.CHOSEN, CircleShape, enabled) {
            if (!scene.calm) scope.launch { run.snapTo(0f); run.animateTo(1f, tween(760, easing = LinearEasing)) }
            if (!fired) on(); fired = false
        }.semantics { contentDescription = label }, Alignment.Center) { Icon(sign, 16.dp, color) }
}
/** A row of buttons: the pills share what room there is, the discs stay round; what doesn't fit goes under. */
@Composable
fun Actions(modifier: Modifier = Modifier, top: Dp = 16.dp, content: @Composable () -> Unit) = Layout(content, modifier.fillMaxWidth().padding(top = top)) { all, c ->
    val gap = 12.dp.roundToPx(); val lines = ArrayList<MutableList<Int>>(); var room = 0
    val wide = all.map { if (it.layoutId == "round") 44.dp.roundToPx() else it.maxIntrinsicWidth(Constraints.Infinity).coerceAtMost(c.maxWidth) }
    all.indices.forEach { i -> if (lines.isEmpty() || room + gap + wide[i] > c.maxWidth) { lines += mutableListOf(i); room = wide[i] } else { lines.last() += i; room += gap + wide[i] } }
    val put = lines.map { line ->
        val pills = line.count { all[it].layoutId != "round" }; val spare = c.maxWidth - line.sumOf { wide[it] } - gap * (line.size - 1)
        line.map { i -> all[i].measure(if (all[i].layoutId == "round") Constraints() else Constraints.fixedWidth(wide[i] + spare / max(1, pills))) }
    }
    val high = put.map { l -> l.maxOf { it.height } }
    layout(c.maxWidth, high.sum() + gap * max(0, lines.size - 1)) {
        var y = 0
        put.forEachIndexed { n, line -> var x = 0; line.forEach { it.place(x, y + (high[n] - it.height) / 2); x += it.width + gap }; y += high[n] + gap }
    }
}
@Composable fun Bin(label: String, sign: Sign = Sign.TRASH, enabled: Boolean = true, on: () -> Unit) = Round(sign, label, Modifier.layoutId("round"), enabled, on = on)

// ---------------------------------------------------------------- choices
class Choice(val label: String, val now: Boolean = false, val sign: Sign? = null, val say: String? = null)

/** The switch, after the car's mode selector: the chosen word stands on a lighter piece that slides to the next choice. Tap a word or swipe across. A page's own (`lead`) has its piece in old gold. */
@Composable
fun Switch(options: List<Choice>, at: Int, modifier: Modifier = Modifier, lead: Boolean = false, onPick: (Int) -> Unit) {
    val out = corner; val app = LocalApp.current; val n = options.size; val measurer = rememberTextMeasurer(); val calm = LocalScene.current.calm
    val k by animateFloatAsState(at.toFloat(), if (calm) snap() else tween(320, easing = GLIDE), label = ""); val pick by rememberUpdatedState(onPick); val here by rememberUpdatedState(at)
    BoxWithConstraints(modifier.fillMaxWidth().height(44.dp).clip(RoundedCornerShape(out)).background(Ink.GROUND).pointerInput(n) {
        var far = 0f
        detectHorizontalDragGestures({ far = 0f }, onDragEnd = {
            if (abs(far) >= 24.dp.toPx()) { val to = (here + if (far > 0) 1 else -1).coerceIn(0, n - 1); if (to != here) { app.phone.feel("switch"); pick(to) } }
        }) { _, d -> far += d }
    }) {
        val d = LocalDensity.current; val cell = (maxWidth - 8.dp) / n
        // whether its words fit as if each were chosen, so the size is the same whichever is
        val tight = remember(options.map { it.label }, maxWidth, Words.es) { options.any { o ->
            with(d) { measurer.measure(o.label, Type(600, 14, 1.15), softWrap = false).size.width + (if (o.sign != null) 19.dp.roundToPx() else 0) + (if (o.now) 10.dp.roundToPx() else 0) > (cell - 12.dp).toPx() + .5f } } }
        val r = if (out > 8.dp) 8.dp else 4.dp
        Box(Modifier.padding(4.dp).width(cell).fillMaxHeight().graphicsLayer { translationX = k * cell.toPx() }.background(if (lead) Ink.FILL else Ink.PICKED, RoundedCornerShape(r)))
        Row(Modifier.fillMaxSize().padding(horizontal = 4.dp)) {
            options.forEachIndexed { i, o ->
                val on = i == at; val color by animateColorAsState(if (on) Ink.ECRU else Ink.LABEL, tween(320, easing = EASED), label = "")
                Row(Modifier.weight(1f).fillMaxHeight().clickable(remember { MutableInteractionSource() }, null, role = Role.Tab) { if (!on) app.phone.feel("switch"); pick(i) }
                    .semantics { selected = on; o.say?.let { contentDescription = it } }.padding(horizontal = if (tight) 2.dp else 6.dp), Arrangement.Center, Alignment.CenterVertically) { Chosen(o, on, color, if (tight) 12 else 14) }
            }
        }
    }
}
@Composable
private fun RowScope.Chosen(o: Choice, on: Boolean, color: Color, size: Int) {
    Say(o.label, Type(if (on) 600 else 400, size, 1.15), color, Modifier.weight(1f, false), align = TextAlign.Center)
    if (o.sign != null) Icon(o.sign, 12.dp, color, Modifier.padding(start = 7.dp))
    if (o.now) Box(Modifier.padding(start = 6.dp, top = 1.dp).size(4.dp).background(if (on) Ink.NOW_ON else Ink.ACCENT))
}
/** A page's own choice: up to four are a switch; more are a strip that scrolls sideways, the chosen one filled. */
@Composable
fun Strip(options: List<Choice>, at: Int, modifier: Modifier = Modifier, onPick: (Int) -> Unit) {
    if (options.size <= 4) return Switch(options, at, modifier, true, onPick)
    val scroll = rememberScrollState(); val app = LocalApp.current; val places = remember { HashMap<Int, IntArray>() }; var first by remember { mutableStateOf(true) }
    LaunchedEffect(at, options.size) {
        places[at]?.let { (x, w) -> val to = x - (scroll.viewportSize - w) / 2; if (first) scroll.scrollTo(to) else scroll.animateScrollTo(to) }
        first = false
    }
    Row(modifier.fillMaxWidth().height(44.dp).clip(RoundedCornerShape(12.dp)).background(Ink.GROUND).horizontalScroll(scroll).padding(4.dp)) {
        options.forEachIndexed { i, o ->
            val on = i == at; val color by animateColorAsState(if (on) Ink.ECRU else Ink.LABEL, tween(320, easing = EASED), label = ""); val ground by animateColorAsState(if (on) Ink.FILL else Color.Transparent, tween(320, easing = EASED), label = "")
            Row(Modifier.fillMaxHeight().onPlaced { places[i] = intArrayOf(it.parentLayoutCoordinates!!.localPositionOf(it, Offset.Zero).x.toInt(), it.size.width) }.background(ground, RoundedCornerShape(8.dp))
                .clickable(remember { MutableInteractionSource() }, null, role = Role.Tab) { if (!on) app.phone.feel("switch"); onPick(i) }.semantics { selected = on; o.say?.let { contentDescription = it } }.padding(horizontal = 12.dp), Arrangement.Center, Alignment.CenterVertically) { Chosen(o, on, color, 14) }
        }
    }
}
/** On or off: a row to tap, its switch at the end. A choice between two things is a Switch, never this. */
@Composable
fun Flip(name: String, on: Boolean, modifier: Modifier = Modifier, onSet: (Boolean) -> Unit) = Card(modifier, Ink.RAISED) {
    Item({ onSet(!on) }, feel = "switch", held = Ink.CHOSEN, role = Role.Switch) {
        Say(name, Type.name, modifier = Modifier.weight(1f))
        val calm = LocalScene.current.calm
        val k by animateFloatAsState(if (on) 1f else 0f, if (calm) snap() else tween(320, easing = GLIDE), label = "")
        val ground by animateColorAsState(if (on) Ink.FILL else Ink.CHOSEN, tween(320, easing = EASED), label = ""); val thumb by animateColorAsState(if (on) Ink.CARD else Ink.TICK, tween(320, easing = EASED), label = "")
        Box(Modifier.size(48.dp, 28.dp).background(ground, RoundedCornerShape(6.dp)).padding(3.dp)) { Box(Modifier.size(22.dp).graphicsLayer { translationX = 20.dp.toPx() * k }.background(thumb, RoundedCornerShape(4.dp))) }
    }
}

// ---------------------------------------------------------------- rows
/** A row in a card, a hairline over it unless it is the first. */
@Composable
fun Item(onTap: (() -> Unit)? = null, modifier: Modifier = Modifier, line: Boolean = false, pad: Dp = 12.dp, enabled: Boolean = true, held: Color = Ink.PRESS, feel: String = "tap", role: Role = Role.Button, content: @Composable RowScope.() -> Unit) =
    Row(modifier.fillMaxWidth().defaultMinSize(minHeight = 56.dp).then(if (onTap == null) Modifier else Modifier.tap(Color.Transparent, held, RoundedCornerShape(0.dp), enabled, feel, role, 0, onTap))
        .drawBehind { if (line) drawRect(Ink.DIV, Offset(16.dp.toPx(), 0f), Size(size.width - 32.dp.toPx(), 1.dp.toPx())) }
        .graphicsLayer { alpha = if (enabled) 1f else .35f }.padding(16.dp, pad), Arrangement.spacedBy(12.dp), Alignment.CenterVertically, content)
@Composable fun Tag(text: String) = Say(caps(text), Type.tag, Ink.SOFT, Modifier.background(Ink.CHOSEN).padding(6.dp, 3.dp, 6.dp, 2.dp), wraps = false)
/** The square beside a name in the colour of its part of the bar, or hollow where it has none. */
@Composable fun Swatch(color: Color?) = Box(Modifier.size(8.dp).background(color ?: Ink.TRACK))
/** A row's name, its square, its tags, and what stands under it. */
@Composable
fun RowScope.Words(name: String, detail: String? = null, square: Boolean = false, color: Color? = null, tags: List<String> = emptyList(), ink: Color = Ink.ECRU, struck: Boolean = false, under: (@Composable () -> Unit)? = null) = Column(Modifier.weight(1f)) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        if (square) Box(Modifier.padding(end = 10.dp)) { Swatch(color) }
        Say(name, if (struck) Type.name.copy(textDecoration = androidx.compose.ui.text.style.TextDecoration.LineThrough) else Type.name, ink, Modifier.weight(1f, false))
        tags.forEach { Box(Modifier.padding(start = 8.dp)) { Tag(it) } }
    }
    if (detail != null) Say(detail, Type.detail, Ink.SOFT, Modifier.padding(start = if (square) 18.dp else 0.dp, top = 4.dp))
    if (under != null) Box(Modifier.padding(start = if (square) 18.dp else 0.dp, top = 4.dp)) { under() }
}
@Composable fun AddRow(label: String, line: Boolean = true, modifier: Modifier = Modifier, held: Color = Ink.PRESS, on: () -> Unit) = Item(on, modifier, line, held = held) { Icon(Sign.PLUS, 16.dp, Ink.SOFT); Say(label, Type.name, Ink.SOFT, Modifier.weight(1f)) }
/** A section's title and, at the right, where it stands. */
@Composable
fun Head(title: String, modifier: Modifier = Modifier, top: Dp = 32.dp, end: (@Composable RowScope.() -> Unit)? = null) =
    Row(modifier.fillMaxWidth().padding(top = top, bottom = 12.dp).defaultMinSize(minHeight = 15.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        Say(caps(title), Type.section, Ink.SOFT, Modifier.weight(1f).cue(Part.LABEL).semantics { heading() }); end?.invoke(this)
    }
/** A list to choose one of: the chosen one ticked. */
@Composable
fun Picks(names: List<Pair<String, String?>>, at: Int, scrolls: Boolean = false, end: Sign? = null, last: (@Composable () -> Unit)? = null, onPick: (Int) -> Unit) = Card(color = Ink.RAISED) {
    val list = @Composable {
        names.forEachIndexed { i, (name, detail) -> Item({ onPick(i) }, line = i > 0, held = Ink.CHOSEN) {
            Words(name, detail); if (end != null) Icon(end, 16.dp, Ink.SOFT) else if (i == at) Icon(Sign.CHECK, 18.dp, Ink.ACCENT, weight = 2f) } }
        last?.invoke()
    }
    if (scrolls) Column(Modifier.fades()) { list() } else list()
}
/** A long list in a dialog scrolls by itself; its foot fades while there is more under it. */
@Composable
private fun Modifier.fades(): Modifier {
    val scroll = rememberScrollState()
    return this.graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }.drawWithContent {
        drawContent()
        if (scroll.maxValue - scroll.value > 2) drawRect(Brush.verticalGradient(listOf(Color.Black, Color.Transparent), size.height - 48.dp.toPx(), size.height), blendMode = BlendMode.DstIn)
    }.heightIn(max = 224.dp).verticalScroll(scroll)
}

// ---------------------------------------------------------------- what is typed
/** The dialog's boxes to type in, top to bottom: the keyboard's own button goes to the next one, and from the last one closes it. */
class Fields(val done: () -> Unit) {
    class One(val focus: FocusRequester) { var at: LayoutCoordinates? = null }
    val all = ArrayList<One>()
    fun next(one: One) {
        val list = all.filter { it.at?.isAttached == true }.sortedWith(compareBy({ it.at!!.positionInRoot().y }, { it.at!!.positionInRoot().x }))
        list.getOrNull(list.indexOf(one) + 1)?.focus?.requestFocus() ?: done()
    }
}
val LocalFields = compositionLocalOf<Fields?> { null }

@Composable
fun Field(label: String, modifier: Modifier = Modifier, top: Dp = 16.dp, content: @Composable () -> Unit) = Column(modifier.padding(top = top)) { Say(label, Type.label, Ink.LABEL, Modifier.padding(bottom = 8.dp)); content() }

@Composable
private fun Typing(text: TextFieldValue, onText: (TextFieldValue) -> Unit, hint: String, style: TextStyle, modifier: Modifier, keys: KeyboardType, first: Boolean, say: String, onFocus: (Boolean) -> Unit) {
    val fields = LocalFields.current; val one = remember { Fields.One(FocusRequester()) }; var focused by remember { mutableStateOf(false) }
    DisposableEffect(fields) { fields?.all?.add(one); onDispose { fields?.all?.remove(one) } }
    if (first) LaunchedEffect(Unit) { one.focus.requestFocus() }
    BasicTextField(text, onText, modifier.trimmed(style).focusRequester(one.focus).onPlaced { one.at = it }.onFocusChanged { if (it.isFocused != focused) { focused = it.isFocused; onFocus(it.isFocused) } }.semantics { contentDescription = say },
        textStyle = style.copy(color = Ink.ECRU), singleLine = true, cursorBrush = SolidColor(Ink.ACCENT),
        keyboardOptions = KeyboardOptions(KeyboardCapitalization.Sentences.takeIf { keys == KeyboardType.Text } ?: KeyboardCapitalization.None, keyboardType = keys, imeAction = ImeAction.Next),
        keyboardActions = KeyboardActions { fields?.next(one) },
        decorationBox = { inner -> Box(contentAlignment = if (style.textAlign == TextAlign.End) Alignment.CenterEnd else Alignment.CenterStart) { if (text.text.isEmpty()) Say(hint, style, if (focused) Ink.LABEL else Ink.TICK, lines = 1); inner() } })
}
@Composable
private fun ground(focused: Boolean) = animateColorAsState(if (focused) Ink.CHOSEN else Ink.RAISED, tween(360, easing = EASED), label = "").value

/** A box for words. */
@Composable
fun TextWell(value: String, hint: String, label: String, first: Boolean = false, on: (String) -> Unit) {
    var text by remember { mutableStateOf(TextFieldValue(value, TextRange(value.length))) }; var focused by remember { mutableStateOf(false) }
    Box(Modifier.fillMaxWidth().defaultMinSize(minHeight = 50.dp).background(ground(focused), RoundedCornerShape(corner)).padding(16.dp, 13.dp), Alignment.CenterStart) {
        Typing(text, { text = it; if (it.text != value) on(it.text) }, hint, Type(500, 16, 1.4), Modifier.fillMaxWidth(), KeyboardType.Text, first, label) { focused = it }
    }
}
/** What an amount being typed shows and is worth: thousands set apart as it goes, or a sum, shown worked out once it is left. */
@Composable
fun Amount(value: Double?, hint: String, label: String, style: TextStyle, modifier: Modifier = Modifier, first: Boolean = false, plain: Boolean = false, onFocus: (Boolean) -> Unit = {}, on: (Double?) -> Unit) {
    fun shown(v: Double?) = if (plain) v?.let(Say::plain) ?: "" else Say.shown(v)
    var text by remember { mutableStateOf(shown(value).let { TextFieldValue(it, TextRange(it.length)) }) }
    val mine = remember { arrayOf(value) } // the amount it last took or gave
    if ((value ?: 0.0) != (mine[0] ?: 0.0)) { mine[0] = value; text = shown(value).let { TextFieldValue(it, TextRange(it.length)) } }
    Typing(text, { next ->
        val t = Say.typed(next.text)
        if (t.sum && !plain) { text = next; if (t.value != null) { mine[0] = t.value; on(t.value) } }
        else {
            val g = if (plain) next.text else (if (next.text.trim().startsWith("-")) "-" else "") + Say.group(next.text)
            val before = next.text.take(next.selection.end).count { it.isDigit() || it == '.' }
            var pos = if (g.startsWith("-") && next.selection.end > 0) 1 else 0; var seen = 0
            while (pos < g.length && seen < before) { if (g[pos].isDigit() || g[pos] == '.') seen++; pos++ }
            val same = g == text.text; text = if (g == next.text) next else TextFieldValue(g, TextRange(pos))
            if (!same) Say.parse(g).let { mine[0] = it; on(it) }
        }
    }, hint, style, modifier, KeyboardType.Decimal, first, label) { f ->
        onFocus(f)
        if (!f && !plain) Say.typed(text.text).let { if (it.sum && it.value != null) text = TextFieldValue(shown(it.value)) }
    }
}
/** A box for an amount, which is always pesos; `code` stands at its left (a %). */
@Composable
fun MoneyWell(value: Double?, label: String, hint: String = "0", code: String? = null, first: Boolean = false, on: (Double?) -> Unit) {
    var focused by remember { mutableStateOf(false) }
    Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = 50.dp).background(ground(focused), RoundedCornerShape(corner)).padding(horizontal = 16.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
        if (code != null) Say(code, Type(400, 14, 1.0), Ink.SOFT)
        Amount(value, hint, label, Type(500, 22, 1.3, fig = true).copy(textAlign = TextAlign.End), Modifier.weight(1f).padding(vertical = 10.dp), first, code != null, { focused = it }, on)
    }
}
/** One of a line's twelve months. */
@Composable
fun MonthWell(value: Double, label: String, size: Int, shape: Shape, modifier: Modifier, name: @Composable () -> Unit, on: (Double?) -> Unit) {
    var focused by remember { mutableStateOf(false) }
    Column(modifier.defaultMinSize(minHeight = 72.dp).background(ground(focused), shape).padding(12.dp), Arrangement.SpaceBetween) {
        name(); Amount(value, "0", label, Type(500, size, 1.2, fig = true).copy(textAlign = TextAlign.End), Modifier.fillMaxWidth().padding(top = 4.dp), onFocus = { focused = it }, on = on)
    }
}
/** A day, picked on the phone's own calendar. */
@Composable
fun DayWell(date: String?, label: String, on: (String?) -> Unit) {
    val app = LocalApp.current; val d = Say.date(date)
    Box(Modifier.fillMaxWidth().defaultMinSize(minHeight = 50.dp).tap(Ink.RAISED, Ink.CHOSEN, RoundedCornerShape(corner)) { app.phone.pickDay(d) { on(it?.toString()) } }.padding(16.dp, 13.dp).semantics { contentDescription = label }, Alignment.CenterStart) {
        Say(d?.let(Say::fullDay) ?: T("No date"), Type(500, 16, 1.4), if (d == null) Ink.TICK else Ink.ECRU)
    }
}
/** A count, with a minus and a plus that repeat while held. */
@Composable
fun Stepper(name: String, detail: String?, count: String, low: Boolean, high: Boolean, less: String, more: String, on: (Int) -> Boolean) = Card(color = Ink.RAISED) {
    Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = 60.dp).padding(16.dp, 8.dp, 12.dp, 8.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) { Say(name, Type.name); if (detail != null) Say(detail, Type.detail, Ink.SOFT, Modifier.padding(top = 4.dp)) }
        Say(count, Type(500, 22, 1.0, fig = true), modifier = Modifier.defaultMinSize(minWidth = 30.dp), align = TextAlign.Center)
        Round(Sign.MINUS, less, enabled = low, hold = { on(-1) }) { on(-1) }; Round(Sign.PLUS, more, enabled = high, hold = { on(1) }) { on(1) }
    }
}
/** What something comes to, under what it is worked out from. */
@Composable
fun Result(math: String, v: Double) = Row(Modifier.padding(top = 16.dp).fillMaxWidth().background(Ink.GROUND, RoundedCornerShape(corner)).padding(16.dp, 14.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
    Say(math, Type(400, 14, 1.45), Ink.SOFT, Modifier.weight(1f)); Money(v, Type.fig22)
}
/** Two things at the two ends of a line; the second under the first where they don't both fit. */
@Composable
fun Apart(modifier: Modifier = Modifier, content: @Composable () -> Unit) = Layout(content, modifier) { two, c ->
    val (a, b) = two.map { it.measure(Constraints(maxWidth = c.maxWidth)) }; val w = c.maxWidth; val line = a.width + 12.dp.roundToPx() + b.width <= w
    val h = if (line) maxOf(a.height, b.height) else a.height + 8.dp.roundToPx() + b.height
    layout(w, h) { if (line) { a.place(0, (h - a.height) / 2); b.place(w - b.width, (h - b.height) / 2) } else { a.place(0, 0); b.place(0, h - b.height) } }
}
