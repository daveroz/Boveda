package app.monthwise.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.key
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.monthwise.model.BalanceFigures
import app.monthwise.model.Bill
import app.monthwise.model.Model
import app.monthwise.model.Words.T
import java.time.temporal.ChronoUnit
import kotlin.math.max
import kotlin.math.min

@Composable
fun Spending(app: App, stage: @Composable (@Composable ColumnScope.() -> Unit) -> Unit) {
    val key = app.shownPeriod; val sp = Model.computeSpending(app.store.data, key)
    stage {
        Block { FreeCard(app, Model.computeBalance(app.store.data, app.today())) }
        Block(BLOCK) {
            Lead(buttons = { BackupButton(app) }) { mod -> val all = app.periods
                Strip(all.map { Choice("${Say.month(it.month)} ${"%02d".format(it.year % 100)}", now = it.key == app.nowKey) }, all.indexOfFirst { it.key == key }, mod) { app.pickPeriod(all[it]) }
            }
        }
    }
    Rest { CompositionLocalProvider(LocalZone provides Zone.BELOW) {
        Block { Head(T("Budgets")) { Sum(sp.left, T("left of {budget}", "budget" to Say.money(sp.budget))) } }
        // each budget as a tile, two to a row: what is left of it (or how far over), a bar of what is spent, its amount
        Block {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                (sp.envelopes + null).chunked(2).forEach { two ->
                    Row(Modifier.height(IntrinsicSize.Max), Arrangement.spacedBy(12.dp)) {
                        two.forEach { e ->
                            val mod = Modifier.weight(1f).fillMaxHeight()
                            if (e == null) Tile(mod, Ink.GROUND, Ink.CHOSEN, Arrangement.spacedBy(12.dp, Alignment.CenterVertically), { app.open(Dlg.Track()) }) { Icon(Sign.PLUS, 16.dp, Ink.SOFT); Say(T("Track another expense"), Type(400, 14, 1.3), Ink.SOFT) }
                            else key(e.name) { Budget(mod, e.name, e.own, e.left, e.budget, e.share.toFloat()) { app.open(Dlg.Envelope(e.name)) } }
                        }
                        if (two.size < 2) Spacer(Modifier.weight(1f))
                    }
                }
            }
        }
        if (sp.plan == null) Block { Hint(T("There is no {y} planner yet, so budgets start at nothing. Add one on the Planner page.", "y" to sp.period?.year)) }
        Block { Hint(T("A budget is the planner's amount for this month, unless you set your own for this period. Expenses you don't track are bills.")) }
        if (sp.bills.isNotEmpty()) {
            Block { Head(T("Bills to pay")) { Sum(sp.unpaid) } }
            Block { Card { sp.bills.forEachIndexed { i, b -> key(b.name) { BillRow(b, i > 0) { app.paid(b.name) } } } } }
            Block { Hint(if (key < app.nowKey) T("Tick a bill once it is paid: until then it still counts in what is free to use.") else T("Tick a bill once it is paid.")) }
        }
    } }
}
/** A section's sum beside its title. */
@Composable
private fun Sum(v: Double, of: String? = null) = Flowing(end = true, apart = 8.dp) { Money(v, Type(600, 16, 1.0, -.01)); if (of != null) Say(of, Type.small, Ink.LABEL, wraps = false) }

@Composable
private fun Tile(modifier: Modifier, rest: Color, held: Color, apart: Arrangement.Vertical, on: () -> Unit, content: @Composable ColumnScope.() -> Unit) =
    Box(modifier.cue(Part.ITEM)) { Column(Modifier.fillMaxWidth().fillMaxHeight().tap(rest, held, RoundedCornerShape(12.dp), slow = 0, on = on).padding(16.dp), apart, content = content) }
@Composable
private fun Budget(modifier: Modifier, name: String, own: Boolean, left: Double, budget: Double, share: Float, on: () -> Unit) = Tile(modifier, Ink.CARD, Ink.PRESS, Arrangement.Top, on) {
    val over = left < 0
    Flowing { Say(name, Type(400, 14, 1.3), Ink.LABEL); if (own) Box(Modifier.padding(start = 4.dp)) { Tag(T("Own budget")) } }
    Money(left, Type.fig22, if (over) Ink.SHORT else Ink.ECRU, Modifier.padding(top = 12.dp))
    Spacer(Modifier.height(12.dp).weight(1f))
    Track(min(1f, share), 4.dp, color = if (over) Ink.SHORT else Ink.SPENT)
    Say(T(if (over) "over {budget}" else "left of {budget}", "budget" to Say.money(budget)), Type.detail, Ink.SOFT, Modifier.padding(top = 12.dp))
}
/** A thin bar, filled as far as its share. */
@Composable
fun Track(share: Float, high: Dp, modifier: Modifier = Modifier, track: Color = Ink.TRACK, color: Color = Ink.SPENT) =
    Box(modifier.fillMaxWidth().height(high).background(track)) { Box(Modifier.fillMaxWidth(share.coerceIn(0f, 1f)).fillMaxHeight().cue(Part.BAR).background(color)) }

/**
 * Free to use until payday: the main reading on Balance and on Spending. What you have to spend, less what the pay period
 * still needs: one figure, how many days are left, and how far through the pay period today is. A tap shows the sum.
 */
@Composable
fun FreeCard(app: App, b: BalanceFigures) = Column(Modifier.fillMaxWidth().tap(Ink.CARD, Ink.PRESS, RoundedCornerShape(12.dp), slow = 0) { app.open(Dlg.Free()) }.padding(16.dp)) {
    val start = b.spending.period!!.start; fun days(a: java.time.LocalDate, z: java.time.LocalDate) = ChronoUnit.DAYS.between(a, z).toInt()
    val left = max(1, days(b.today, b.until)); val len = max(1, days(start, b.until)); val day = (days(start, b.today) + 1).coerceIn(1, len)
    Row(Modifier.cue(Part.LABEL), verticalAlignment = Alignment.CenterVertically) { Say(T("Free to use until {d}", "d" to Say.longDay(b.until)), Type.label, Ink.LABEL); Icon(Sign.INFO, 11.dp, Ink.LABEL, Modifier.padding(start = 5.dp)) }
    Row(Modifier.padding(top = 4.dp).fillMaxWidth(), Arrangement.SpaceBetween, Alignment.Bottom) {
        Money(b.free, Type.free, if (b.free < 0) Ink.SHORT else Ink.ECRU)
        Say(if (left == 1) T("1 day left") else T("{n} days left", "n" to left), Type.detail, Ink.SOFT, align = TextAlign.End)
    }
    Track(day / len.toFloat(), 4.dp, Modifier.padding(top = 16.dp), Ink.EDGE, Ink.ACCENT)
    Row(Modifier.padding(top = 8.dp).fillMaxWidth(), Arrangement.SpaceBetween) {
        listOf(T("Paid {d}", "d" to Say.day(start)), T("Day {n} of {t}", "n" to day, "t" to len), T("Payday {d}", "d" to Say.day(b.until))).forEach { Say(it, Type.detail, Ink.SOFT) }
    }
}

/** A pay period's bill: ticked once it is paid; one paid every few months shows what is set aside for it meanwhile. */
@Composable
private fun BillRow(b: Bill, line: Boolean, on: () -> Unit) {
    val months = b.months.joinToString(" + ") { Say.month(it) }
    Item(if (b.due) on else null, Modifier.cue(Part.ITEM), line) {
        Box(Modifier.size(22.dp).graphicsLayer { alpha = if (b.due) 1f else .4f }.background(androidx.compose.animation.animateColorAsState(if (b.paid) Ink.OK else Ink.CHOSEN, androidx.compose.animation.core.tween(360), label = "").value), Alignment.Center) { if (b.paid) Icon(Sign.CHECK, 16.dp, Color.Black, weight = 2f) }
        Words(b.name, if (!b.due) T("Set aside for {month}", "month" to Say.longMonth(b.next)) + (if (b.months.size > 1) " · $months" else "") else months.takeIf { b.every > 1 }, ink = if (b.paid) Ink.LABEL else Ink.ECRU, struck = b.paid)
        Money(b.amount, if (b.paid) Type.value.copy(textDecoration = androidx.compose.ui.text.style.TextDecoration.LineThrough) else Type.value, if (b.paid) Ink.LABEL else if (b.due) Ink.ECRU else Ink.SOFT)
    }
}
