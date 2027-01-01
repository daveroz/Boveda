package app.monthwise.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.awaitHorizontalTouchSlopOrCancellation
import androidx.compose.foundation.gestures.horizontalDrag
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.asAndroidPath
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Fill
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import app.monthwise.light.Spray
import app.monthwise.model.Account
import app.monthwise.model.AccountKind
import app.monthwise.model.BalanceFigures
import app.monthwise.model.FundKind
import app.monthwise.model.Model
import app.monthwise.model.SalaryRow
import app.monthwise.model.Words
import app.monthwise.model.Words.T
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.time.LocalDate
import java.time.temporal.ChronoUnit
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sqrt

val FundKind.title get() = when (this) { FundKind.PENSION -> "Pension"; FundKind.SEVERANCE -> "Severance"; FundKind.OTHER -> "Fund" }

/**
 * Balance: what is free, then four sections (accounts, savings, funds, the salary). One colour family for each kind of money:
 * silver to spend from, emerald set aside, heather for the long term; each account or fund a step of it.
 */
@Composable
fun Balance(app: App, stage: @Composable (@Composable ColumnScope.() -> Unit) -> Unit) {
    val b = Model.computeBalance(app.store.data, app.today())
    stage {
        Block { FreeCard(app, b) }
        Block(BLOCK) { Lead(buttons = { BackupButton(app) }) { Switch(Section.entries.map { s -> Choice(T(s.title)) }, app.part.ordinal, it, true) { i -> app.show(Section.entries[i]) } } }
    }
    Rest { CompositionLocalProvider(LocalZone provides Zone.PANEL) { key(app.part) { Block(BLOCK) { Card {
        when (app.part) { Section.ACCOUNTS -> Accounts(app, b); Section.SAVINGS -> Savings(app, b); Section.FUNDS -> Funds(app, b); Section.SALARY -> Salaries(app, b) }
        AddRow(T(when (app.part) { Section.ACCOUNTS -> "Add account"; Section.SAVINGS -> "Add savings pot"; Section.FUNDS -> "Add fund"; Section.SALARY -> "Add salary" }), modifier = Modifier.cue(Part.ITEM)) { app.add(app.part) }
    } } } } }
}
@Composable
private fun Head(tone: Tone, label: String, v: Double, short: Boolean = false, under: @Composable ColumnScope.() -> Unit = {}) = Total(tone) {
    Say(label, Type.label, tone.label, Modifier.cue(Part.LABEL)); Money(v, Type.fig34, modifier = Modifier.padding(top = 4.dp)); under()
}
@Composable
private fun Record(name: String, detail: String?, v: Double, color: Color?, above: Boolean = true, on: () -> Unit) = Item(on, Modifier.cue(Part.ITEM), true) {
    if (above) Words(name.ifEmpty { T("Untitled") }, detail, true, color)
    else Words(name.ifEmpty { T("Untitled") }) { Row(verticalAlignment = Alignment.CenterVertically) { Box(Modifier.padding(end = 7.dp)) { Swatch(color) }; Say(detail ?: "", Type.detail, Ink.SOFT) } }
    Money(v, Type.value, if (v != 0.0) Ink.ECRU else Ink.LABEL)
}
/** Each account counted in what you have, with its colour: a step of its kind's family, in the accounts' order. */
private fun hues(all: List<Account>) = listOf(AccountKind.SPENDING, AccountKind.SAVINGS).flatMap { k -> all.filter { it.kind == k }.let { of -> of.map { it.id }.zip(k.tone!!.of(of.size)) } }.toMap()

@Composable
private fun Accounts(app: App, b: BalanceFigures) {
    val hues = hues(b.accounts); val counted = b.accounts.filter { it.id in hues }
    Head(Tone.SILVER, T("What you have"), b.have) { if (counted.isNotEmpty()) Split(counted.map { it.amount to hues.getValue(it.id) }, Tone.SILVER.track) }
    b.accounts.forEach { a -> key(a.id) {
        Record(a.name, when (a.kind) { AccountKind.CREDIT -> T("Owed on a card"); AccountKind.INVESTMENT -> T("Investment, not counted"); else -> null }, if (a.kind == AccountKind.CREDIT) -a.amount else a.amount, hues[a.id]) { app.open(Dlg.OfAccount(a.id)) }
    } }
}
@Composable
private fun Foot(share: Double?, all: Double, color: Color = Ink.SOFT) = Row(Modifier.padding(top = 8.dp).fillMaxWidth(), Arrangement.SpaceBetween) {
    if (share != null) Say(T("{p} of December's", "p" to Say.pct(share)), Type.detail, color)
    Say(T("By December: {v}", "v" to Say.money(all)), Type.detail, color)
}
@Composable
private fun Savings(app: App, b: BalanceFigures) {
    val hues = hues(b.accounts); val saving = b.accounts.filter { it.kind == AccountKind.SAVINGS }; val december = b.pots.sumOf { it.estimate } + saving.sumOf { it.amount }
    Head(Tone.EMERALD, T("Saved"), b.saved) {
        if (december > 0) { Track((b.saved / december).toFloat(), 8.dp, Modifier.padding(top = 12.dp), Tone.EMERALD.track, Ink.OK); Foot(b.saved / december, december, Tone.EMERALD.soft) }
    }
    b.pots.forEach { p -> key(p.pot.id) {
        Item({ app.open(Dlg.OfPot(p.pot.id)) }, Modifier.cue(Part.ITEM), true, 14.dp) {
            val has = p.estimate > 0; val part = if (has) (p.saved / p.estimate).coerceIn(0.0, 1.0) else 0.0
            Column(Modifier.weight(1f)) {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) { Say(p.pot.name.ifEmpty { T("Untitled") }, Type.name, modifier = Modifier.weight(1f).alignByBaseline()); Box(Modifier.alignByBaseline()) { Money(p.saved, Type.value, if (p.saved != 0.0) Ink.ECRU else Ink.LABEL) } }
                if (has) Track(part.toFloat(), 4.dp, Modifier.padding(top = 10.dp), color = Ink.OK)
                Foot(part.takeIf { has }, p.estimate)
            }
        }
    } }
    // a savings account shows with the pots too, and opens the same as it does under Accounts
    saving.forEach { a -> key(a.id) { Record(a.name, T("Savings account"), a.amount, hues[a.id], false) { app.open(Dlg.OfAccount(a.id)) } } }
}
@Composable
private fun Funds(app: App, b: BalanceFigures) {
    val hues = Tone.HEATHER.of(b.funds.size)
    Head(Tone.HEATHER, T("In funds"), b.fundsTotal) { if (b.funds.isNotEmpty()) Split(b.funds.mapIndexed { i, f -> f.amount to hues[i] }, Tone.HEATHER.track) }
    b.funds.forEachIndexed { i, f -> key(f.id) { Record(f.name, T(f.kind.title), f.amount, hues[i], false) { app.open(Dlg.OfFund(f.id)) } } }
}

// ---------------------------------------------------------------- the salary
private val SalaryRow.day get() = Say.date(salary.date)
private val SalaryRow.who get() = salary.company.ifEmpty { T("Untitled") }
private fun joined(vararg all: String?) = all.filterNot { it.isNullOrEmpty() }.joinToString(" · ")

/**
 * Salary: on top, the salary picked (the one paid now, to start with), then each over time as a line, lit under, from the
 * first one to today; past today, dotted in gold, one still to come or an estimate. Touch or drag along the chart to pick another; a tap on
 * the top opens it. A salary with no date has no place on the chart, so it is listed; with fewer than two dated, all are.
 */
@Composable
private fun Salaries(app: App, b: BalanceFigures) {
    val dated = b.salaries.filter { it.day != null }
    if (dated.size >= 2) SalaryChart(app, b, dated)
    else Total(Tone.SAND) {
        Say(T("Salary now"), Type.label, Tone.SAND.label, Modifier.cue(Part.LABEL)); val now = b.currentSalary
        if (now != null) Money(now.amount, Type.fig34, modifier = Modifier.padding(top = 4.dp))
        Say(if (now != null) joined(now.who, now.day?.let { T("since {when}", "when" to Say.monthYear(it)) }, Say.rise(now.rise)) else T("Add your salary to see it over the years."), Type.detail, Tone.SAND.soft, Modifier.padding(top = 8.dp))
    }
    (if (dated.size >= 2) b.salaries.filter { it.day == null } else b.salaries.reversed()).forEach { r -> key(r.salary.id) {
        Item({ app.open(Dlg.OfSalary(r.salary.id)) }, Modifier.cue(Part.ITEM), true) {
            Words(r.who, joined(r.day?.let(Say::monthYear) ?: T("No date"), Say.rise(r.rise)), tags = listOfNotNull(T("Estimate").takeIf { r.salary.est })); Money(r.amount, Type.value)
        }
    } }
}
/** What the top of the salary card says of a salary: the one paid now, one to come, an estimate, or the year it began. */
private fun said(b: BalanceFigures, r: SalaryRow): Pair<String, String> {
    val d = r.day!!; val now = r.salary.id == b.currentSalary?.salary?.id; val ahead = d > b.today; val since = Say.monthYear(d)
    return (if (now) T("Salary now") else if (r.salary.est) T("Estimate for {y}", "y" to d.year) else if (ahead) T("Salary from {when}", "when" to since) else T("Salary in {y}", "y" to d.year)) to
        joined(r.who, if (now) T("since {when}", "when" to since) else if (r.salary.est) since else if (ahead) null else T("from {when}", "when" to since), Say.rise(r.rise))
}
private const val W = 314f; private const val H = 150f; private const val LEFT = 30f; private const val RIGHT = 6f; private const val EASED = 4f

/** Where everything on the chart stands, in its own units (314 across). */
private class Plot(b: BalanceFigures, val rows: List<SalaryRow>) {
    private fun at(d: LocalDate) = d.year * 12f + d.monthValue - 1 + (d.dayOfMonth - 1) / 31f // in months, a day a 31st of one
    val starts = rows.map { at(it.day!!) }; val now = at(b.today); val t0 = starts[0]; val later = starts.count { it > now }
    val t1 = max(max(now, if (later > 0) starts.last() + 4 else now), t0 + 1)
    val ticks: List<Double>; val top: Double
    init { // up to three steps of 1, 2, 2.5 or 5 times a power of ten, the top a whole step at or over the most
        val most = max(1.0, rows.maxOf { it.amount }) * 1.1; val mag = 10.0.pow(floor(log10(most / 3)))
        val step = listOf(1.0, 2.0, 2.5, 5.0, 10.0).map { it * mag }.first { it * 3 >= most }; val n = ceil(most / step).toInt(); top = step * n; ticks = List(n) { step * (it + 1) }
    }
    fun x(m: Float) = LEFT + (m - t0) / (t1 - t0) * (W - LEFT - RIGHT)
    fun y(v: Double) = (H - v.coerceIn(0.0, top) / top * H).toFloat()
    val past = ArrayList<Offset>(); val ahead = ArrayList<Offset>(); val cut = now.coerceIn(t0, t1)
    init {
        val all = ArrayList<Pair<Float, Double>>()
        rows.forEachIndexed { i, r -> if (i > 0) all += starts[i] to rows[i - 1].amount; all += starts[i] to r.amount }; all += t1 to rows.last().amount
        all.forEachIndexed { k, (m, v) ->
            if (m <= cut) past += Offset(x(m), y(v))
            if (k > 0 && all[k - 1].first < cut && m > cut) Offset(x(cut), y(all[k - 1].second)).let { past += it; ahead += it }
            if (m >= cut) ahead += Offset(x(m), y(v))
        }
    }
    /** Its steps' corners eased a little, less where a step is short. */
    fun path(points: List<Offset>, k: Float, left: Float = 0f) = Path().also { p ->
        val q = points.filterIndexed { i, o -> i == 0 || (o - points[i - 1]).getDistance() > .01f }; fun at(o: Offset) = Offset((o.x - left) * k, o.y * k)
        fun go(a: Offset, b: Offset, d: Float) = a + (b - a) * (d / (b - a).getDistance())
        q.forEachIndexed { i, o ->
            if (i == 0) at(o).let { p.moveTo(it.x, it.y) } else if (i == q.size - 1) at(o).let { p.lineTo(it.x, it.y) } else {
                val r = minOf(EASED, (o - q[i - 1]).getDistance() / 2, (q[i + 1] - o).getDistance() / 2)
                val a = at(go(o, q[i - 1], r)); val c = at(o); val z = at(go(o, q[i + 1], r)); p.lineTo(a.x, a.y); p.quadraticTo(c.x, c.y, z.x, z.y)
            }
        }
    }
    /** Each salary's dot: on its step, just past the eased corner. */
    val dots = rows.mapIndexed { i, r -> Offset(x(starts[i]) + if (i > 0) min(EASED, (x(if (i < rows.size - 1) starts[i + 1] else t1) - x(starts[i])) / 2) else 0f, y(r.amount)) }
    val from = x(t0) - 3; val to = x(t1) + 3; val lit = past.size > 1
    /** How far along the line a dot is: when the line reaches it as it draws itself in. */
    fun along(i: Int) = ((dots[i].x - from) / (to - from)).coerceIn(0f, 1f)
    fun nearest(x: Float): Int { var best = 0; starts.indices.forEach { if (abs(x(starts[it]) - x) <= abs(x(starts[best]) - x)) best = it }; return best }
    /** Where the light under the line lies, painted once at its very size. */
    fun spray(k: Float): Spray {
        val edges = rows.mapIndexedNotNull { i, r -> val a = x(starts[i]); val z = x(min(cut, if (i < rows.size - 1) starts[i + 1] else t1)); if (z > a && H - y(r.amount) > .5f) floatArrayOf(a - from, z - from, y(r.amount)) else null }
        val under = path(past, k, from).apply { lineTo((past.last().x - from) * k, H * k); lineTo((x(t0) - from) * k, H * k); close() }
        return Spray.make(((to - from) * k).toInt().coerceAtLeast(1), (H * k).toInt().coerceAtLeast(1), k, H, edges, under.asAndroidPath())
    }
}
@Composable
private fun SalaryChart(app: App, b: BalanceFigures, dated: List<SalaryRow>) {
    val plot = remember(b.today, dated.map { Triple(it.salary.date, it.amount, it.salary.est) }) { Plot(b, dated) }
    val pick = listOf(app.salary, b.currentSalary?.salary?.id).map { id -> dated.indexOfFirst { it.salary.id == id } }.firstOrNull { it >= 0 } ?: (dated.size - 1)
    val told = dated.map { said(b, it) }
    Box(Modifier.tap(Color.Transparent, Color.Transparent, RoundedCornerShape(0.dp), slow = 0) { app.open(Dlg.OfSalary(dated[pick].salary.id)) }) {
        Total(Tone.SAND, pad = 16.dp) {
            Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) { Say(told[pick].first, Type.label, Tone.SAND.label); Icon(Sign.CHEVRON, 16.dp, Ink.ECRU) }
            Money(dated[pick].amount, Type.fig34, modifier = Modifier.padding(top = 4.dp), part = Part.PICKED)
            // every salary's words stand in the same place, only the picked one's seen: the space is the tallest's and the chart never moves
            Box(Modifier.padding(top = 8.dp)) { told.forEachIndexed { i, t -> if (i == pick) Say(t.second, Type.detail, Tone.SAND.soft) else Say(t.second, Type.detail, Color.Transparent, Modifier.clearAndSetSemantics {}) } }
        }
    }
    Column(Modifier.fillMaxWidth().padding(16.dp, 20.dp, 16.dp, 16.dp)) {
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            val k = with(LocalDensity.current) { maxWidth.toPx() } / W; val high = maxWidth * ((H + 18) / W)
            val spray by produceState<Spray?>(null, plot, k) { value = withContext(Dispatchers.Default) { if (plot.lit) plot.spray(k) else null } }
            val cue = rememberCue(Part.CHART); val scene = LocalScene.current; val now by rememberUpdatedState(pick)
            val settle = remember { Animatable(1f) }; var near by remember(plot) { mutableFloatStateOf(plot.dots[pick].x) }; val first = remember { booleanArrayOf(true) }
            LaunchedEffect(pick, plot) {
                if (first[0] || scene.calm) { first[0] = false; near = plot.dots[pick].x; return@LaunchedEffect }
                coroutineScope { launch { settle.snapTo(0f); settle.animateTo(1f, tween(200, easing = LinearEasing)) }
                    var last = withFrameNanos { it }; val to = plot.dots[pick].x // the light glides after the salary picked, from wherever it is by then
                    while (near != to) withFrameNanos { near += (to - near) * (1 - exp(-(it - last) / 70e6f)); last = it; if (abs(to - near) < .4f) near = to }
                }
            }
            val measurer = rememberTextMeasurer(); val size = if (androidx.compose.ui.platform.LocalConfiguration.current.screenWidthDp < 380) 13 else 11
            val style = Type(400, 11, 1.0).let { s -> s.copy(fontSize = s.fontSize * (size / 11f) * (k / LocalDensity.current.density)) }
            fun words(s: String, color: Color = Ink.LABEL) = measurer.measure(s, style.copy(color = color), softWrap = false)
            val amounts = remember(plot, k, Words.es) { plot.ticks.map { words(Say.compact(it)) } }; val today = remember(k, Words.es) { words(T("Today")) }
            val years = remember(plot, k, pick) { plot.years(pick).map { (y, x, side, on) -> Triple(words("$y", if (on) Ink.ECRU else Ink.LABEL), x, side) } }
            val tell = "${told[pick].first}: ${Say.money(dated[pick].amount)}, ${told[pick].second}"
            Canvas(Modifier.fillMaxWidth().height(high).cue(Part.CHART, cue).semantics { contentDescription = "${T("Salaries")}. $tell" }.pointerInput(plot, k) {
                fun at(x: Float) { val i = plot.nearest(x / k); if (i != now) { app.phone.feel("step"); app.salary = plot.rows[i].salary.id } }
                awaitEachGesture {
                    val down = awaitFirstDown(); at(down.position.x)
                    val drag = awaitHorizontalTouchSlopOrCancellation(down.id) { change, _ -> change.consume(); at(change.position.x) } ?: return@awaitEachGesture
                    horizontalDrag(drag.id) { it.consume(); at(it.position.x) }
                }
            }) { chart(plot, k, if (cue.waits) 0f else cue.k, cue.lasts.toFloat(), spray, near, pick, LAND.transform(settle.value), amounts, today, years) }
        }
        if (plot.ahead.size > 1) Row(Modifier.padding(top = 14.dp), Arrangement.spacedBy(16.dp)) {
            if (plot.lit) Key(T("Salary")) { drawRect(Ink.SALARY, Offset(0f, size.height / 2 - 1.dp.toPx()), Size(size.width, 2.dp.toPx())) }
            Key(if (dated.takeLast(plot.later).any { it.salary.est }) T("Estimate") else T("Still to come")) { val r = .75.dp.toPx(); var x = r; while (x < size.width) { drawCircle(Ink.ACCENT, r, Offset(x, size.height / 2)); x += 3 * r * 1.05f } }
        }
        since(b, dated)?.let { Say(it, Type.detail, Ink.SOFT, Modifier.padding(top = 12.dp)) }
    }
}
@Composable
private fun Key(name: String, mark: DrawScope.() -> Unit) = Row(horizontalArrangement = Arrangement.spacedBy(7.dp), verticalAlignment = Alignment.CenterVertically) { Canvas(Modifier.size(16.dp, 4.dp), mark); Say(name, Type(400, 12, 1.2), Ink.SOFT) }
/** How far it has come: from the first salary to the latest that has happened. */
private fun since(b: BalanceFigures, dated: List<SalaryRow>): String? {
    val real = dated.filter { !it.salary.est && it.day!! <= b.today }; if (real.size < 2) return null
    val a = real.first(); val z = real.last(); val years = ChronoUnit.DAYS.between(a.day, z.day) * 86400.0 / 31557600; val k = if (a.amount > 0) z.amount / a.amount else return null
    if (k == 0.0) return null
    return T("×{f} since {when}", "f" to Say.times(k), "when" to Say.monthYear(a.day!!)) + if (years >= 1) " · " + T("{p} a year on average", "p" to Say.pct(k.pow(1 / years) - 1)) else ""
}
private data class YearAt(val year: Int, val x: Float, val side: Float, val on: Boolean)
/** The picked salary's year under the axis, and the first and last where it leaves them room and they are other years; `side`: 0 starts at x, .5 centred, 1 ends there. */
private fun Plot.years(pick: Int): List<YearAt> {
    val m = starts[pick]; val x = x(m)
    fun of(m: Float) = floor(m / 12).toInt()
    val out = ArrayList<YearAt>()
    if (x - x(t0) >= 34 && of(t0) != of(m)) out += YearAt(of(t0), x(t0), 0f, false)
    if (x(t1) - x >= 34 && of(t1) != of(m) && of(t1) != of(t0)) out += YearAt(of(t1), x(t1), 1f, false)
    return out + YearAt(of(m), x, if (x - x(t0) < 14) 0f else if (x(t1) - x < 14) 1f else .5f, true)
}
private fun DrawScope.chart(p: Plot, k: Float, t: Float, lasts: Float, spray: Spray?, near: Float, pick: Int, settle: Float, amounts: List<TextLayoutResult>, today: TextLayoutResult, years: List<Triple<TextLayoutResult, Float, Float>>) {
    fun words(w: TextLayoutResult, x: Float, side: Float, base: Float) = Offset(x * k - w.size.width * side, base * k - w.firstBaseline)
    val dots = PathEffect.dashPathEffect(floatArrayOf(2 * k, 3 * k))
    p.ticks.forEachIndexed { i, v -> val y = p.y(v) * k; drawLine(Ink.DIV, Offset(LEFT * k, y), Offset(W * k, y), k); drawText(amounts[i], topLeft = words(amounts[i], LEFT - 6, 1f, p.y(v) + 3.5f)) }
    val open = min(1f, LAND.transform(t) / .75f)
    clipRect(p.from * k, -6 * k, (p.from + (p.to - p.from) * open) * k, (H + 6) * k) {
        if (spray != null) drawIntoCanvas { spray.draw(it.nativeCanvas, p.from * k, (near - p.from) * k, 60 * k) }
        if (p.lit) drawPath(p.path(p.past, k), Ink.SALARY, style = Stroke(2 * k, join = StrokeJoin.Round))
        if (p.ahead.size > 1) drawPath(p.path(p.ahead, k), Ink.ACCENT, style = Stroke(1.5f * k, pathEffect = dots))
    }
    if (p.later > 0) drawLine(Ink.RING, Offset(p.x(p.now) * k, 0f), Offset(p.x(p.now) * k, H * k), k, pathEffect = dots)
    drawLine(Ink.TICK, Offset(LEFT * k, H * k), Offset(W * k, H * k), k)
    // each dot pops in as the line reaches it
    fun pop(i: Int): Float { if (t >= 1) return 1f; return ((t - (1 - sqrt(1 - .75f * p.along(i)))) * lasts / 200).coerceIn(0f, 1f) }
    fun grown(e: Float) = if (e < .6f) .2f + 1.15f * e / .6f else 1.35f - .35f * (e - .6f) / .4f
    p.rows.forEachIndexed { i, r ->
        val e = EASE_OUT.transform(pop(i)); if (e <= 0) return@forEachIndexed; val at = p.dots[i] * k; val a = min(1f, e / .6f); val s = grown(e) * k
        if (r.salary.est) { drawCircle(Ink.CARD, 2.5f * s, at, a); drawCircle(Ink.ACCENT, 2.5f * s, at, a, Stroke(1.5f * s)) } else drawCircle(Ink.SALARY, 2.5f * s, at, a)
    }
    if (p.later > 0) { val to = words(today, p.x(p.now) - 4, 1f, 9f); drawText(today, Ink.CARD, to, drawStyle = Stroke(4 * k, join = StrokeJoin.Round)); drawText(today, Ink.LABEL, to, drawStyle = Fill) }
    val e = EASE_OUT.transform(pop(pick)); val s = (if (t < 1) grown(e) else .7f + .3f * settle) * k; val at = p.dots[pick] * k
    if (e > 0) { drawCircle(if (p.rows[pick].salary.est) Ink.ACCENT else Ink.SALARY_DOT, 4.5f * s, at, min(1f, e / .6f)); drawCircle(Ink.CARD, 4.5f * s, at, min(1f, e / .6f), Stroke(2 * s)) }
    years.forEach { (w, x, side) -> drawText(w, topLeft = words(w, x, side, H + 14)) }
}
private val EASE_OUT = androidx.compose.animation.core.CubicBezierEasing(0f, 0f, .58f, 1f)
