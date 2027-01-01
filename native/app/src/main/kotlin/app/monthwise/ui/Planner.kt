package app.monthwise.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.layout.FirstBaseline
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.monthwise.model.Group
import app.monthwise.model.Kind
import app.monthwise.model.Line
import app.monthwise.model.Model
import app.monthwise.model.MonthFigures
import app.monthwise.model.PlanFigures
import app.monthwise.model.Words
import app.monthwise.model.Words.T
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

val Group.title get() = when (this) { Group.INCOME -> "Income"; Group.EXPENSE -> "Expenses"; Group.SAVING -> "Savings"; Group.DEBT -> "Debt" }
private val Group.adds get() = when (this) { Group.INCOME -> "Add income"; Group.EXPENSE -> "Add expense"; Group.SAVING -> "Add saving"; Group.DEBT -> "Add debt" }
fun named(m: Int) = upFirst(Say.longMonth(m))

@Composable
fun Planner(app: App, stage: @Composable (@Composable ColumnScope.() -> Unit) -> Unit) {
    val p = app.plan; val c = Model.computePlan(p, app.settings); val m = app.shownMonth
    stage {
        if (app.restoreOffered) Block { RestoreNotice(app) }
        Block(if (app.restoreOffered) BLOCK else 0.dp) {
            Lead(buttons = { BackupButton(app); Round(Sign.PLUS, T("New planner")) { app.newYear() } }) { mod ->
                val plans = app.store.plans; val at = plans.indexOf(p)
                // the year that is open, tapped again, opens what manages it
                Strip(plans.mapIndexed { i, x -> Choice("${x.year}", sign = Sign.PENCIL.takeIf { i == at }, say = "${x.year}, ${T("Manage this planner")}".takeIf { i == at }) }, at, mod) { if (it == at) app.open(Dlg.Year()) else app.open(plans[it]) }
            }
        }
        Block(BLOCK) { Year(app, c, m) }
        Block(BLOCK) { Switch(Group.entries.map { Choice(T(it.title)) }, app.group.ordinal, lead = true) { app.show(Group.entries[it]) } }
    }
    Rest {
        CompositionLocalProvider(LocalZone provides Zone.PANEL) { key(app.group) { Block(BLOCK) { GroupPanel(app, c, app.group, m) } } }
        Block { Hint(T("Each month runs from its payday to the next one. Weekly lines count the Sundays in between.")) }
    }
}

@Composable
private fun RestoreNotice(app: App) = Row(Modifier.fillMaxWidth().background(Ink.CARD, RoundedCornerShape(12.dp)).padding(16.dp), Arrangement.spacedBy(12.dp)) {
    Icon(Sign.DOWNLOAD, 20.dp, Ink.ACCENT, Modifier.padding(top = 1.dp))
    Column(Modifier.weight(1f)) {
        Say(T("Coming from a backup?"), Type(600, 14, 1.45), modifier = Modifier.padding(bottom = 4.dp))
        Say(T("Restore it from Google Drive or a file in Settings, or start filling in this planner."), Type(400, 14, 1.45), Ink.SOFT)
        Actions(top = 12.dp) { Pill(T("Restore")) { app.go(Tab.SETTINGS) }; Pill(T("Start fresh")) { app.startFresh() } }
    }
}

// ---------------------------------------------------------------- the year, as budget capacity
/** Where the whole income (100%) stands, in parts of the columns' height; above it is room for a month that goes past it. */
private const val LINE = .8f
private val SPENT = listOf(Group.EXPENSE, Group.SAVING, Group.DEBT)
private fun out(x: MonthFigures) = x.expense + x.saving + x.debt
private fun used(x: MonthFigures) = if (x.income > 0) out(x) / x.income else if (out(x) > 0) Double.POSITIVE_INFINITY else 0.0
private fun usage(x: MonthFigures): String {
    val left = x.income - out(x)
    if (x.income <= 0) return if (out(x) > 0) T("No income for {v} planned", "v" to Say.money(out(x))) else T("Nothing planned yet")
    if (abs(left) < 1) return T("{p} of the income assigned", "p" to Say.pct(1.0))
    return T(if (left > 0) "{p} assigned · {q} left" else "{p} assigned · {q} short", "p" to Say.pct(out(x) / x.income), "q" to Say.pct(abs(left) / x.income))
}
/** A part of a column: which money, and where it starts and ends, in parts of the plot. */
private class Piece(val kind: Int, val at: Float, val to: Float)
private fun pieces(x: MonthFigures): List<Piece> {
    var at = 0f
    return SPENT.mapIndexedNotNull { i, g ->
        val v = if (x.income > 0) (max(0.0, x.of(g)) / x.income * LINE).toFloat() else 0f
        if (v <= .0005f) null else Piece(i, at, at + v).also { at += v }
    }
}

/**
 * The year, after a car's velocity bar: each column is its month's whole income, filled from the bottom by expenses, savings
 * and debt, in one light that belongs to the axis: lit at its foot, dark toward its value, the same in every month, with a
 * line where it ends. The track left up to 100% is what is left over; above it lies a rust zone, and what reaches into it
 * (what the month plans past its income) is darkened.
 */
@Composable
private fun Year(app: App, c: PlanFigures, m: Int) = Column(Modifier.fillMaxWidth().background(Ink.CARD, RoundedCornerShape(12.dp)).padding(16.dp)) {
    val mo = c.months[m]
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        Say("${T("Budget capacity")}\u00A0·\u00A0${c.year}", Type.label, Ink.LABEL, Modifier.weight(1f).cue(Part.LABEL))
        Row(Modifier.clickable(remember { MutableInteractionSource() }, null, onClickLabel = T("How the weeks are counted")) { app.phone.feel("tap"); app.open(Dlg.Weeks()) }.cue(Part.LABEL), verticalAlignment = Alignment.CenterVertically) { Say(Words.n(mo.weeks, "week"), Type.label, Ink.LABEL); Icon(Sign.INFO, 11.dp, Ink.LABEL, Modifier.padding(start = 5.dp)) }
    }
    Row(Modifier.padding(top = 12.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        (SPENT.map { Color(0xFF000000.toInt() or it.tone.shades[2]) to it.title } + (Ink.TRACK to "Left over")).forEachIndexed { i, (color, name) ->
            Row(Modifier.cue(Part.KEY), Arrangement.spacedBy(5.dp), Alignment.CenterVertically) {
                if (i > 0) Box(Modifier.padding(end = 3.dp).size(1.dp, 10.dp).background(Ink.RING))
                Box(Modifier.size(6.dp, 10.dp).background(color)); Say(T(name), Type.small, Ink.SOFT, wraps = false)
            }
        }
    }
    val all = remember(c) { c.months.map(::pieces) }
    // how far up the plot each kind goes in the year, from the lowest it starts to the highest it ends: its light spans that
    val spans = remember(all) { List(3) { k -> val of = all.flatten().filter { it.kind == k }; val lo = min(of.minOfOrNull { it.at } ?: 1f, .99f); lo..max(min(1f, of.maxOfOrNull { it.to } ?: 0f), lo + .01f) } }
    BoxWithConstraints(Modifier.padding(top = 22.dp).fillMaxWidth().height(136.dp).drawBehind { axis() }.padding(start = 12.dp)) {
        val cell = (maxWidth - 55.dp) / 12
        Row(Modifier.fillMaxHeight(), Arrangement.spacedBy(5.dp)) {
            c.months.forEachIndexed { i, x -> Column12(all[i], spans, used(x), x.income > 0, i, i == m, "${named(i)}: ${usage(x)}", Modifier.weight(1f)) { if (i != m) app.phone.feel("tap"); app.pickMonth(i) } }
        }
        // the chosen month's share sits just over its bars
        val u = used(mo); val top = if (mo.income <= 0) (if (u > 0) 1f else 0f) else min(u.toFloat(), 1 / LINE) * LINE
        Box(Modifier.offset((cell + 5.dp) * m - 10.dp, 136.dp * (1 - top) - 6.dp - 11.dp).width(cell + 20.dp).height(11.dp), Alignment.Center) {
            Rolling(if (mo.income > 0) Say.pct(u) else "–", if (mo.income > 0) u else 0.0, Type(500, 11, 1.0, 0.0, true), if (u > 1.0005) Ink.SHORT else Ink.ECRU, Modifier.wrapContentWidth(unbounded = true), Part.SHARE)
        }
    }
    // twelve names don't fit side by side on a phone: each its first letter, the chosen one whole
    BoxWithConstraints(Modifier.fillMaxWidth()) { val whole = maxWidth > 345.dp
        Row(Modifier.padding(start = 12.dp).fillMaxWidth(), Arrangement.spacedBy(5.dp)) {
            repeat(12) { i -> val on = i == m; val name = upFirst(Say.month(i)).take(3)
                Column(Modifier.weight(1f).cue(Part.MONTH), horizontalAlignment = Alignment.CenterHorizontally) {
                    Box(Modifier.size(1.dp, 5.dp).background(if (on) Ink.ACCENT else Ink.RING))
                    Say(if (on || whole) name else name.take(1), Type(if (on) 600 else 400, 11, 1.0), if (on) Ink.ECRU else Ink.LABEL, Modifier.padding(top = 4.dp).wrapContentWidth(unbounded = true), wraps = false)
                }
            }
        }
    }
    Row(Modifier.padding(top = 16.dp).fillMaxWidth().drawBehind { drawRect(Ink.EDGE, size = Size(size.width, 1.dp.toPx())) }.padding(top = 15.dp), Arrangement.spacedBy(12.dp)) {
        CompositionLocalProvider(LocalZone provides Zone.PAGE) { Box(Modifier.alignByBaseline().cue(Part.TITLE)) { Say(named(m), Type.label, Ink.LABEL, Modifier.cue(Part.LABEL), wraps = false) } }
        val short = mo.surplus < 0; val say = Type(400, 14, 1.3)
        if (mo.income > 0) Inline(T(if (short) "{p} assigned · {v} short" else "{p} assigned · {v} left over", "p" to Say.pct(out(mo) / mo.income)), say, Ink.SOFT, Modifier.weight(1f).alignByBaseline(), end = true) { Money(abs(mo.surplus), Type.fig16, if (short) Ink.SHORT else Ink.ECRU) }
        else Say(usage(mo), say, Ink.SOFT, Modifier.weight(1f).alignByBaseline(), align = TextAlign.End)
    }
}
/** The axis: a tick every 10% of the income, longer at 0, 50% and 100%, rust past it; no figures, so the bars get the width. */
private fun DrawScope.axis() {
    val one = 1.dp.toPx(); val to = 6.dp.toPx(); val h = size.height
    drawRect(Ink.TICK, Offset(to - one, h * (1 - LINE)), Size(one, h * LINE)); drawRect(Ink.SHORT, Offset(to - one, 0f), Size(one, h * (1 - LINE)))
    repeat(13) { k -> val w = (if (k % 5 == 0) 6 else 3).dp.toPx(); drawRect(if (k > 10) Ink.SHORT else Ink.TICK, Offset(to - w, h * (1 - k / 10f * LINE) - one), Size(w, one)) }
}
@Composable
private fun Column12(pieces: List<Piece>, spans: List<ClosedFloatingPointRange<Float>>, used: Double, income: Boolean, i: Int, on: Boolean, say: String, modifier: Modifier, pick: () -> Unit) {
    val light = LocalLight.current; val cue = rememberCue(Part.COLUMN); val place = remember { FloatArray(2) }
    Box(modifier.fillMaxHeight().onPlaced { cue.at = it; val row = it.parentLayoutCoordinates!!; place[0] = row.localPositionOf(it, Offset.Zero).x; place[1] = row.size.width.toFloat() }
        .clickable(remember { MutableInteractionSource() }, null, role = Role.Tab, onClick = pick).semantics { contentDescription = say; selected = on }
        .drawBehind {
            val h = size.height; val zone = h * (1 - LINE); val rust = Ink.PAST
            drawRect(Brush.verticalGradient(listOf(rust.copy(alpha = .34f), rust.copy(alpha = .14f)), 0f, zone), size = Size(size.width, zone)); drawRect(Ink.FREE, Offset(0f, zone), Size(size.width, h - zone))
            val grown = min(1f, LAND.transform(cue.k) / .55f); if (grown <= 0) return@drawBehind
            if (!income) { if (used > 0) drawRect(Ink.SHORT, Offset(0f, h * (1 - grown)), Size(size.width, h * grown)); return@drawBehind }
            val wide = place[1]; val unit = 1.dp.toPx(); val x = place[0].roundToInt().toFloat()
            translate(x - place[0] - x, 0f) { drawIntoCanvas { canvas ->
                pieces.forEachIndexed { n, p ->
                    val foot = (h - (h * p.at + if (n > 0) 2 * unit else 0f) * grown).roundToInt().toFloat(); val top = (h - h * min(p.to, 2f) * grown).roundToInt().toFloat()
                    if (foot > max(0f, top)) light.bar(canvas.nativeCanvas, p.kind, x, top, x + size.width, foot, wide, h, spans[p.kind].let { it.start * h..it.endInclusive * h }, grown, unit, (0xFF000000 or SPENT[p.kind].tone.shades[2].toLong()).toInt())
                }
            } }
        })
}

// ---------------------------------------------------------------- one group at a time
/** What a line is, under its name; a saving also shows what it has put away from the year's first month up to the chosen one. */
@Composable
private fun LineDetail(app: App, l: Line, c: PlanFigures, m: Int) {
    val vals = c.values.getValue(l.id); val year = l.group == Group.SAVING && vals.sum() != 0.0; val same = vals.all { it == vals[0] }
    val cycle = if (l.group == Group.EXPENSE && Model.billEvery(l) > 1) " · " + T("paid every {n} months", "n" to Model.billEvery(l)) else ""
    val what = when (l.kind) {
        Kind.WEEKLY -> "${T("Weekly")} · ${l.times} × ${Say.money(l.price)} × ${Words.n(c.weeks[m], "week")}${if (l.round) T(", rounded up") else ""}"
        Kind.LINK -> c.plan.lines.find { it.id == l.link }.let { src -> T("Same as {line}", "line" to (src?.name ?: "?")) + if (src != null) " (${T(src.group.key)})" else "" }
        Kind.FIXED -> if (!same && year) null else (if (same) (if (vals[0] != 0.0) T("Every month") else T("Not set")) else T("Changes by month")) + cycle
    }
    if (!year) return Say(what ?: "", Type.detail, Ink.SOFT)
    Flowing {
        if (what != null) Say("$what\u00A0· ", Type.detail, Ink.SOFT)
        Inline(T("{v} saved by {m}", "m" to Say.longMonth(m)), Type.detail, Ink.SOFT) { Money(vals.take(m + 1).sum(), Type.detail, Ink.SOFT) }
    }
}
/** A sentence with a figure in it ({v}), which rolls; where it doesn't fit it goes on in the next line. */
@Composable
fun Inline(text: String, style: androidx.compose.ui.text.TextStyle, color: Color, modifier: Modifier = Modifier, end: Boolean = false, figure: @Composable () -> Unit) = Flowing(modifier, end) {
    val at = text.indexOf("{v}"); val before = text.substring(0, max(0, at)); val after = text.substring(at + 3)
    if (before.isNotEmpty()) Say(before, style, color)
    if (after.length < 24) Row { Box(Modifier.alignByBaseline()) { figure() }; Say(after, style, color, Modifier.alignByBaseline(), wraps = false) } else { figure(); Say(after, style, color) }
}
/** Pieces of a line on one baseline, going on under it where they don't fit. */
@Composable
fun Flowing(modifier: Modifier = Modifier, end: Boolean = false, apart: Dp = 0.dp, content: @Composable () -> Unit) = Layout(content, modifier) { all, c ->
    val put = all.map { it.measure(Constraints(maxWidth = c.maxWidth)) }; val gap = apart.roundToPx(); val lines = ArrayList<MutableList<androidx.compose.ui.layout.Placeable>>(); var room = 0
    put.forEach { if (lines.isEmpty() || room + gap + it.width > c.maxWidth) { lines += mutableListOf(it); room = it.width } else { lines.last() += it; room += gap + it.width } }
    fun base(p: androidx.compose.ui.layout.Placeable) = p[FirstBaseline].let { if (it == androidx.compose.ui.layout.AlignmentLine.Unspecified) p.height else it }
    val ups = lines.map { l -> l.maxOf(::base) }; val highs = lines.mapIndexed { i, l -> ups[i] + l.maxOf { it.height - base(it) } }
    val widest = lines.maxOfOrNull { l -> l.sumOf { it.width } + gap * (l.size - 1) } ?: 0; val w = max(c.minWidth, widest)
    layout(w, highs.sum(), mapOf(FirstBaseline to (ups.firstOrNull() ?: 0))) {
        var y = 0
        lines.forEachIndexed { i, l -> var x = if (end) w - l.sumOf { it.width } - gap * (l.size - 1) else 0; l.forEach { it.place(x, y + ups[i] - base(it)); x += it.width + gap }; y += highs[i] }
    }
}

/** A section's total, in the light of its money: two soft swirls over the whole card's head, quieter behind the words and the bar. */
@Composable
fun Total(tone: Tone, modifier: Modifier = Modifier, pad: Dp = 14.dp, content: @Composable ColumnScope.() -> Unit) {
    val light = LocalLight.current; val flow = LocalFlow.current
    Box(modifier.fillMaxWidth()) {
        Box(Modifier.matchParentSize().drawBehind { drawIntoCanvas { light.veil(it.nativeCanvas, tone.light, size.width, size.height, flow()) } })
        Column(Modifier.fillMaxWidth().padding(16.dp, pad), content = content)
    }
}
/** A bar in parts, 2 apart, each as long as its share; parts with nothing in them are left out. */
@Composable
fun Split(parts: List<Pair<Double, Color>>, track: Color, modifier: Modifier = Modifier) {
    val live = parts.filter { it.first > 0 }; val total = live.sumOf { it.first }
    Box(modifier.padding(top = 12.dp).fillMaxWidth().height(8.dp).cue(Part.BAR).drawBehind {
        if (total <= 0) return@drawBehind drawRect(track, alpha = .45f)
        val gap = 2.dp.toPx(); val room = size.width - gap * (live.size - 1); var x = 0f
        live.forEach { (v, c) -> val w = max(gap, (v / total).toFloat() * room); drawRect(c, Offset(x, 0f), Size(w, size.height)); x += w + gap }
    })
}
@Composable
private fun GroupPanel(app: App, c: PlanFigures, g: Group, m: Int) = Card {
    val gr = c.groups.getValue(g); val mo = c.months[m]; val total = gr.total[m]; fun now(l: Line) = c.values.getValue(l.id)[m]
    val live = gr.lines.filter { now(it) > 0 }; val hues = g.tone.of(live.size) // each line with something in the month, a step of the group's family
    Total(g.tone) {
        Say(T(g.title) + if (g != Group.INCOME && mo.income > 0) " · " + T("{p} of the income", "p" to Say.pct(total / mo.income)) else "", Type.label, g.tone.label, Modifier.cue(Part.LABEL))
        Money(total, Type.fig34, modifier = Modifier.padding(top = 4.dp))
        Split(live.mapIndexed { k, l -> now(l) to hues[k] }, g.tone.track)
        if (g == Group.DEBT) Box(Modifier.padding(top = 16.dp).fillMaxWidth().clickable(remember { MutableInteractionSource() }, null, onClickLabel = T("How debt capacity is worked out")) { app.phone.feel("tap"); app.open(Dlg.Capacity()) }) {
            Row(Modifier.fillMaxWidth().padding(bottom = 2.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                Row(Modifier.cue(Part.LABEL), verticalAlignment = Alignment.CenterVertically) { Say(T("Debt capacity"), Type.label, g.tone.label); Icon(Sign.INFO, 11.dp, g.tone.label, Modifier.padding(start = 5.dp)) }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { Box(Modifier.alignByBaseline()) { Money(mo.capacity, Type(600, 16, 1.0)) }; Say(T("{p} of the salary", "p" to Say.pct(mo.capacityPct)), Type.small, g.tone.label, Modifier.alignByBaseline(), wraps = false) }
            }
        }
    }
    gr.lines.forEachIndexed { i, l -> key(l.id) {
        val v = now(l); val at = live.indexOf(l)
        Item({ app.open(Dlg.OfLine(l.id)) }, Modifier.cue(Part.ITEM), line = true) {
            Words(l.name.ifEmpty { T("Untitled") }, null, true, hues.getOrNull(at), listOfNotNull(T("Salary").takeIf { l.salary && g == Group.INCOME }, T("Tracked").takeIf { g == Group.EXPENSE && app.tracked(l.name) })) { LineDetail(app, l, c, m) }
            Column(horizontalAlignment = Alignment.End) { Money(v, Type.value, if (v != 0.0) Ink.ECRU else Ink.LABEL); if (v != 0.0 && total > 0) Say(Say.pct(v / total), Type.detail, Ink.SOFT, Modifier.padding(top = 4.dp)) }
        }
    } }
    AddRow(T(g.adds), modifier = Modifier.cue(Part.ITEM)) { app.addLine(g) }
}
