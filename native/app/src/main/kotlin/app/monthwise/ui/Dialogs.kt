package app.monthwise.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import app.monthwise.model.AccountKind
import app.monthwise.model.Extra
import app.monthwise.model.ExtraKind
import app.monthwise.model.FundKind
import app.monthwise.model.Group
import app.monthwise.model.Kind
import app.monthwise.model.Line
import app.monthwise.model.Model
import app.monthwise.model.Shift
import app.monthwise.model.SpendingFigures
import app.monthwise.model.Words
import app.monthwise.model.Words.T

/** What is open, if it is still there (a line deleted elsewhere closes it). */
@Composable
fun Dialog(app: App, d: Dlg) {
    app.tick; val b = app.store.balance
    when (d) {
        is Dlg.OfLine -> app.line(d.id)?.let { LineDialog(app, d, it) } ?: Gone(app)
        is Dlg.OfEntry -> EntryDialog(app, d)
        is Dlg.Envelope -> EnvelopeDialog(app, d)
        is Dlg.OfAccount -> AccountDialog(app, d)
        is Dlg.OfPot -> PotDialog(app, d)
        is Dlg.OfFund -> FundDialog(app, d)
        is Dlg.OfSalary -> SalaryDialog(app, d)
        is Dlg.Free -> FreeDialog(app)
        is Dlg.Year -> {
            val c = Model.computePlan(app.plan, app.settings)
            Sheet(app, "${app.plan.year}", T("{n} lines · left over {v} in the year", "n" to app.plan.lines.size, "v" to Say.money(c.total.surplus))) {
                piece { Stepper(T("Year"), T("Move this planner to another year"), "${app.plan.year}", true, true, T("A year earlier"), T("A year later")) { app.moveYear(it) } }
                actions { Pill(T("Copy to {y}", "y" to app.freeYear(app.plan.year))) { app.copyPlan() } }
                actions { Bin(T("Delete this planner"), enabled = app.store.plans.size > 1) { app.open(Dlg.DeleteYear(d)) }; Done(app) }
            }
        }
        is Dlg.DeleteYear -> Ask(app, T("Delete {y}?", "y" to app.plan.year), "", T("Its lines and amounts go. Spending and balance stay."), T("Delete")) { app.deletePlan() }
        is Dlg.NewYear -> Sheet(app, T("New planner"), T("One planner a year; add as many as you like")) {
            val taken = app.store.plans.any { it.year == d.year }; val from = listOf(null to T("The usual lines, empty")) + app.store.plans.reversed().map { it.id to T("A copy of {y}", "y" to it.year) }
            piece { Stepper(T("Year"), T(if (taken) "There is a planner for this year already" else "Its months start on payday"), "${d.year}", true, true, T("A year earlier"), T("A year later")) { d.year = (d.year + it).coerceIn(1990, 2200); true } }
            piece { Field(T("Start from")) { Picks(from.map { it.second to null }, from.indexOfFirst { it.first == d.from }) { d.from = from[it].first } } }
            piece { Note(T("A copy keeps every line and amount; weekly lines follow the new year's weeks.")) }
            actions { Pill(T("Cancel")) { app.close() }; Pill(T("Create"), lit = true, enabled = !taken, modifier = Modifier.cue(Part.BUTTON)) { app.create(d) } }
        }
        is Dlg.Weeks -> {
            val m = app.shownMonth; val p = Model.period(app.plan.year, m, app.settings)
            Sheet(app, T("Weeks in {m}", "m" to Say.longMonth(m)), "${Say.day(p.start)} – ${Say.day(p.end)}") {
                piece { Say(T("{m} runs from its payday, {a}, to the next one, {b}. It has {n}: the Sundays in between, as the workbook counted them. Weekly lines multiply by this.", "m" to named(m), "a" to Say.longDay(p.start), "b" to Say.longDay(p.next), "n" to Words.n(Model.weeks(app.plan.year, m, app.settings), "week")), Type.text, Ink.SOFT) }
                piece { Say(T("Payday is the {d}; on a weekend it moves as set in Settings.", "d" to app.settings.payday), Type.text, Ink.SOFT, Modifier.padding(top = 12.dp)) }
                actions { Done(app, T("OK")) }
            }
        }
        is Dlg.Capacity -> {
            val mo = Model.computePlan(app.plan, app.settings).months[app.shownMonth]; val share = app.settings.capacity
            Sheet(app, T("Debt capacity"), named(app.shownMonth)) {
                piece { Say(T("What is left of the salary after expenses, times this share: how much a month a new loan could take."), Type.text, Ink.SOFT) }
                piece { Field(T("Share of what is left")) { MoneyWell(Math.round(share * 10000) / 100.0, T("Share of what is left"), "35", "%") { v -> if (v != null && v > 0 && v < 100) app.change { app.settings.capacity = v / 100 } } } }
                piece { Result("(${Say.money(mo.salary)} − ${Say.money(mo.expense)}) × ${Say.pct(share)}", mo.capacity) }
                piece { Note(T("{p} of the salary. The salary is the income line marked Salary.", "p" to Say.pct(mo.capacityPct))) }
                actions { Done(app, T("OK")) }
            }
        }
        is Dlg.Track -> {
            val year = Model.keyPeriod(app.shownPeriod)!!.year; val lines = Model.planFor(app.store.data, year)?.lines?.filter { it.group == Group.EXPENSE && !app.tracked(it.name) } ?: emptyList()
            Sheet(app, T("Track an expense"), T("Its budget comes from the {y} planner", "y" to year)) {
                piece { if (lines.isEmpty()) Nothing(T("Every expense in the planner is tracked already.")) else Picks(lines.map { it.name to null }, -1, end = Sign.PLUS) { app.startTracking(lines[it].name, true) } }
                actions { Done(app) }
            }
        }
        is Dlg.AddExtra -> {
            val all = b.accounts.map { Triple(ExtraKind.ACCOUNT, it.id, it.name to T("Account")) } + b.funds.map { Triple(ExtraKind.FUND, it.id, it.name to T("Fund")) } +
                Triple(ExtraKind.SALARY, null, T("The latest salary") to T("From the salary history")) + Triple(ExtraKind.AMOUNT, null, T("An amount") to T("Typed in"))
            Sheet(app, T("Also counts on"), T("Added to the pot's year-end estimate")) {
                piece { Picks(all.map { it.third }, -1, end = Sign.PLUS) { app.addExtra(d.id, all[it].first, all[it].second) } }
                actions { Done(app, T("Cancel")) }
            }
        }
        is Dlg.ExtraAmount -> b.pots.find { it.id == d.id }?.let { pot -> pot.extras.getOrNull(d.i)?.let { x ->
            Sheet(app, T("An amount"), pot.name) {
                piece { Field(T("Name"), top = 0.dp) { TextWell(x.name ?: "", T("A bonus…"), T("Name"), true) { v -> app.change { x.name = v } } } }
                piece { Field(T("Amount")) { MoneyWell(x.amount, T("Amount")) { v -> app.change { x.amount = v ?: 0.0 } } } }
                actions { Done(app) }
            }
        } } ?: Gone(app)
        is Dlg.Payday -> {
            val s = app.settings; val next = NextPayday(app)
            Sheet(app, T("Payday"), T("Day of the month")) {
                piece { Grid((1..31).toList(), 7) { n, shape, mod ->
                    Box(mod.height(44.dp).tap(if (n == s.payday) Ink.FILL else Ink.GROUND, Ink.CHOSEN, shape) { app.change { s.payday = n } }, Alignment.Center) { Say("$n", Type(500, 16, 1.0, fig = true)) }
                } }
                piece { Field(T("If it falls on a weekend"), top = 20.dp) { Switch(listOf("Friday", "Monday", "Same day").map { Choice(T(it)) }, s.shift.ordinal) { app.change { s.shift = Shift.entries[it] } } } }
                piece { Note(T("Next payday: {d}.", "d" to Say.longDay(next.date)) + if (next.why.isEmpty()) "" else " " + next.why) }
                actions { Done(app) }
            }
        }
        is Dlg.AutoBackup -> { val st = app.phone.backup()
            Sheet(app, T("Automatic backups"), T("Google Drive")) {
                piece { Field(T("How often"), top = 0.dp) { Switch(OFTEN.map { Choice(T(it.second)) }, OFTEN.indexOfFirst { it.first == st.frequency }) { app.store.saveNow(); app.phone.schedule(OFTEN[it].first, st.wifiOnly); app.draw() } } }
                piece { Field(T("Network")) { Switch(listOf(Choice(T("Wi-Fi only")), Choice(T("Any network"))), if (st.wifiOnly) 0 else 1) { app.phone.schedule(st.frequency, it == 0); app.draw() } } }
                piece { Note(T("Wi-Fi only never uses mobile data. Off backs up only when you tap the round button at the top of a page.")) }
                actions { Done(app) }
            } }
        is Dlg.RestoreFrom -> Sheet(app, T("Restore"), T("Google Drive or a file")) {
            piece { Say(T("Restoring a backup replaces what is on this phone."), Type.text, Ink.SOFT) }
            actions { Pill(T("From Google Drive")) { app.close(); app.phone.fetchBackup(); app.draw() }; Pill(T("From a file")) { app.close(); app.phone.pickFile() } }
            actions { Pill(T("Cancel")) { app.close() } }
        }
        is Dlg.Restore -> {
            val at = runCatching { java.time.Instant.parse(d.found.exported) }.getOrNull() ?: d.found.state.updated.takeIf { it > 0 }?.let(java.time.Instant::ofEpochMilli)
            Ask(app, T("Restore this backup?"), if (d.drive) T("From Google Drive") else d.name, T("It replaces everything on this phone with the backup: {plans}.", "plans" to if (d.found.years.isEmpty()) T("no planners") else T("planners for {y}", "y" to d.found.years.joinToString(", "))) +
                if (at != null) " " + T("Made {when}.", "when" to Say.moment(at.atZone(java.time.ZoneId.systemDefault()).toLocalDateTime())) else "", T("Restore")) { app.restore(d) }
        }
        is Dlg.BackupFailed -> Sheet(app, T("Couldn't back up"), T("Google Drive")) {
            piece { Say(d.text, Type.text, Ink.SOFT) }
            actions { Pill(T("Backup settings")) { app.close(); app.go(Tab.SETTINGS, true) }; Done(app, T("OK")) }
        }
        is Dlg.Message -> Sheet(app, d.title, d.sub) { piece { Say(d.text, Type.text, Ink.SOFT) }; actions { Done(app, T("OK")) } }
    }
}
@Composable private fun Gone(app: App) = LaunchedEffect(Unit) { app.close() }

// ---------------------------------------------------------------- what a dialog is made of
/** A dialog's parts, which arrive one after another. */
private interface Pieces { @Composable fun piece(content: @Composable () -> Unit); @Composable fun actions(content: @Composable () -> Unit) }
private object Made : Pieces {
    @Composable override fun piece(content: @Composable () -> Unit) = Box(Modifier.fillMaxWidth().cue(Part.PIECE)) { content() }
    @Composable override fun actions(content: @Composable () -> Unit) = Box(Modifier.fillMaxWidth().cue(Part.PIECE)) { Actions { content() } }
}
@Composable
private fun Sheet(app: App, title: String, sub: String, body: @Composable Pieces.() -> Unit) {
    val focus = androidx.compose.ui.platform.LocalFocusManager.current; val fields = remember { Fields { focus.clearFocus(); app.close() } }
    Column(Modifier.fillMaxWidth().cue(Part.PAGE).clip(RoundedCornerShape(12.dp)).background(Ink.CARD).clickable(remember { MutableInteractionSource() }, null) { focus.clearFocus() }.padding(16.dp, 20.dp, 16.dp, 16.dp)) {
        Column(Modifier.fillMaxWidth().cue(Part.BLOCK).padding(bottom = 16.dp)) {
            Box(Modifier.cue(Part.TITLE)) { Say(caps(title), Type(600, 22, 1.0, .04), modifier = Modifier.semantics { heading() }) }
            if (sub.isNotEmpty()) Say(sub, Type(400, 14, 1.35), Ink.SOFT, Modifier.padding(top = 4.dp))
        }
        CompositionLocalProvider(LocalFields provides fields) { Column(Modifier.fillMaxWidth().cue(Part.BLOCK)) { Made.body() } }
    }
}
@Composable private fun Done(app: App, label: String = T("Done")) = Pill(label, Modifier.cue(Part.BUTTON), lit = true) { app.close() }
@Composable private fun Ask(app: App, title: String, sub: String, text: String, go: String, on: () -> Unit) = Sheet(app, title, sub) {
    piece { Say(text, Type.text, Ink.SOFT) }; actions { Pill(T("Cancel")) { app.close() }; Pill(go, Modifier.cue(Part.BUTTON), lit = true, on = on) }
}
@Composable private fun Nothing(text: String) = Card(color = Ink.RAISED) { Item { Say(text, Type.detail, Ink.SOFT, Modifier.weight(1f)) } }
/** A group of cells 4 apart as one shape: its four outer corners are its own, those inside one step in. */
@Composable
private fun <X> Grid(cells: List<X>, across: Int, cell: @Composable (X, androidx.compose.ui.graphics.Shape, Modifier) -> Unit) = Column(Modifier.clip(RoundedCornerShape(6.dp)), Arrangement.spacedBy(4.dp)) {
    cells.chunked(across).forEach { line -> Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) { line.forEach { cell(it, RoundedCornerShape(4.dp), Modifier.weight(1f)) }; repeat(across - line.size) { Spacer(Modifier.weight(1f)) } } }
}
@Composable
private fun Undone(d: Dlg, undo: () -> Unit) { d.done?.let { Row(Modifier.padding(top = 12.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) { Say(it.text, Type(400, 14, 1.45), Ink.SOFT, Modifier.weight(1f)); Pill(T("Undo"), on = undo) } } }
/** Take an amount away, or add it: an amount to type with − and + beside it, then what changed and an undo. */
@Composable
private fun TakeOrAdd(app: App, d: Dlg, was: Double, set: (Double) -> Unit) = Column {
    val on = (d.by ?: 0.0) > 0
    Field(T("Take away or add"), top = 12.dp) { Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Bottom) {
        Box(Modifier.weight(1f)) { MoneyWell(d.by, T("Take away or add"), T("An amount")) { d.by = it } }
        Round(Sign.MINUS, T("Take it away"), enabled = on) { app.move(d, -1, was, set) }; Round(Sign.PLUS, T("Add it"), enabled = on) { app.move(d, 1, was, set) }
    } }
    Undone(d) { val back = d.done!!.before[0]; app.change { set(back); d.done = null } }
}

// ---------------------------------------------------------------- a line of the planner
@Composable
private fun LineDialog(app: App, d: Dlg.OfLine, l: Line) {
    val p = app.plan; val c = Model.computePlan(p, app.settings); val m = app.shownMonth; val vals = c.values.getValue(l.id)
    Sheet(app, l.name.ifEmpty { T("New line") }, "${T(l.group.title)} · ${T("{v} in {y}", "v" to Say.money(vals.sum()), "y" to p.year)}") {
        piece { Field(T("Name"), top = 0.dp) { TextWell(l.name, T("What it is"), T("Name"), d.isNew) { app.rename(l, it) } } }
        piece { Field(T("Kind")) { Switch(listOf("Amount", "Weekly", "Same as").map { Choice(T(it)) }, l.kind.ordinal) { app.kind(l, Kind.entries[it]) } } }
        when (l.kind) {
            Kind.FIXED -> {
                // one amount for all twelve: = puts it in each month, − and + take it away or add it; the months below, three across
                piece { Field(T("Put in, take away or add, in all 12")) { Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Bottom) {
                    val on = (d.by ?: 0.0) > 0
                    Box(Modifier.weight(1f)) { MoneyWell(d.by, T("Amount"), T("Amount")) { d.by = it } }
                    Round(Sign.EQUAL, T("Put it in every month"), enabled = d.by != null) { app.fill(l, d) }; Round(Sign.MINUS, T("Take it away from every month"), enabled = on) { app.moveAll(l, d, -1) }; Round(Sign.PLUS, T("Add it to every month"), enabled = on) { app.moveAll(l, d, 1) }
                } } }
                if (d.done != null) piece { Undone(d) { app.undoAll(l, d) } }
                piece { Months(app, d, l, c.weeks) }
            }
            Kind.WEEKLY -> {
                piece { Field(T("Each time")) { MoneyWell(l.price, T("Each time")) { v -> app.change { l.price = v ?: 0.0 } } } }
                piece { Field(T("Times a week")) { Stepper(Words.n(l.times, "time"), null, "${l.times}", l.times > 0, l.times < 14, T("Once less"), T("Once more")) { app.times(l, it) } } }
                piece { Field(T("Round up")) { Switch(listOf(Choice(T("As it comes")), Choice(T("To the thousand"))), if (l.round) 1 else 0) { app.change { l.round = it == 1 } } } }
                piece { Result("${named(m)}: ${l.times} × ${Say.money(l.price)} × ${Words.n(c.weeks[m], "week")}${if (l.round) T(", rounded up") else ""}", vals[m]) }
                piece { Field(T("Note")) { TextWell(l.note, T("Public transport and a car ride…"), T("Note")) { v -> app.change { l.note = v } } } }
            }
            Kind.LINK -> { val others = p.lines.filter { it !== l && it.kind != Kind.LINK }
                piece { Field(T("The same as")) { Picks(others.map { it.name to T(it.group.title) }, others.indexOfFirst { it.id == l.link }) { app.change { l.link = others[it].id } } } } }
        }
        if (l.group == Group.INCOME) piece { Field(T("Salary")) { Flip(T("Counts as salary"), l.salary) { app.change { l.salary = it } } } }
        if (l.group == Group.EXPENSE) {
            val on = app.tracked(l.name); val every = Model.billEvery(l)
            piece { Field(T("Spending")) { Switch(listOf(Choice(T("A bill")), Choice(T("Track a budget"))), if (on) 1 else 0) { app.track(l.name, it == 1) } } }
            if (!on) {
                piece { Field(T("Paid")) { Switch(listOf("Monthly", "Every 2 months", "Every 3 months").map { Choice(T(it)) }, every - 1) { app.every(l, it + 1) } } }
                if (every > 1) {
                    piece { Field(T("Paid in")) { Switch(List(every) { k -> Choice((0..2).joinToString(", ") { Say.month(k + it * every) } + "…") }, Model.billDue(l)) { app.change { l.due = it } } } }
                    piece { Note(T("The planner keeps its amount every month. Between payments that amount is set aside on the Balance page; in the month it is paid, the months since the last payment come together to tick off once.")) }
                }
            }
        }
        piece { Field(T("Section")) { Switch(Group.entries.map { Choice(T(it.title)) }, l.group.ordinal) { app.move(l, Group.entries[it]) } } }
        actions { Bin(T("Move up"), Sign.ARROW) { app.up(l) }; Bin(T("Delete this line")) { app.delete(l) }; Done(app) }
    }
}
/** A line's twelve months, every amount at one size: the largest that lets the longest show whole. */
@Composable
private fun Months(app: App, d: Dlg.OfLine, l: Line, weeks: IntArray) = BoxWithConstraints(Modifier.padding(top = 16.dp)) {
    val across = if (androidx.compose.ui.platform.LocalConfiguration.current.screenWidthDp < 360) 2 else 3; val measurer = rememberTextMeasurer(); val density = LocalDensity.current; val amounts = l.v.map { Say.shown(it) }
    val size = remember(amounts, maxWidth) { val room = with(density) { ((maxWidth - 4.dp * (across - 1)) / across - 26.dp).toPx() }
        listOf(16, 14, 12, 11).let { s -> s.firstOrNull { z -> amounts.all { measurer.measure(it, Type(500, z, 1.2, fig = true)).size.width <= room } } ?: s.last() } }
    Grid((0..11).toList(), across) { i, shape, mod ->
        MonthWell(l.v[i], named(i), size, shape, mod, { Row { Say(upFirst(Say.month(i)), Type.label, Ink.LABEL); Say(" · ${Words.n(weeks[i], "wk")}", Type.label, Ink.TICK, lines = 1) } }) { v -> app.change { l.v[i] = v ?: 0.0; d.done = null } }
    }
}

// ---------------------------------------------------------------- spending
@Composable
private fun EnvelopeDialog(app: App, d: Dlg.Envelope) {
    val sp = Model.computeSpending(app.store.data, app.shownPeriod); val e = sp.envelopes.find { Model.sameName(it.name, d.name) } ?: return Gone(app)
    Sheet(app, e.name, T("{spent} of {budget} · {left} left", "spent" to Say.money(e.spent), "budget" to Say.money(e.budget), "left" to Say.money(e.left))) {
        piece { Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Bottom) {
            Field(T("Budget this period"), Modifier.weight(1f), 0.dp) { MoneyWell(if (e.own) e.budget else null, T("Budget this period"), Say.shown(e.planned ?: 0.0)) { app.budget(e.name, it) } }
            if (e.own) Pill(T("Plan's")) { app.budget(e.name, null) }
        } }
        piece { Note(if (e.planned != null) T("The planner has {v} for this month.", "v" to Say.money(e.planned)) else T("This expense is not in the planner for this year.")) }
        piece { Field(T("Expenses")) { Card(color = Ink.RAISED) {
            if (e.entries.isEmpty()) Item { Say(T("Nothing spent yet"), Type.detail, Ink.SOFT, Modifier.weight(1f)) }
            e.entries.reversed().forEachIndexed { i, x -> Item({ app.open(Dlg.OfEntry(x.id, d, false)) }, line = i > 0, held = Ink.CHOSEN) { Words(x.note.ifEmpty { T("Expense") }, Say.date(x.date)?.let(Say::longDay) ?: T("No date")); Money(x.amount, Type.value) } }
            AddRow(T("Add expense"), held = Ink.CHOSEN) { app.addEntry(e.name) }
        } } }
        actions { Pill(T("Stop tracking")) { app.startTracking(e.name, false) }; Done(app) }
    }
}
@Composable
private fun EntryDialog(app: App, d: Dlg.OfEntry) {
    val e = app.entries.find { it.id == d.id } ?: return Gone(app); val names = app.store.spending.tracked
    Sheet(app, T(if (d.isNew) "New expense" else "Expense"), e.envelope) {
        piece { Field(T("Amount"), top = 0.dp) { MoneyWell(e.amount.takeIf { it != 0.0 }, T("Amount"), first = d.isNew) { v -> app.change { e.amount = v ?: 0.0 } } } }
        piece { Field(T("For")) { Picks(names.map { it to null }, names.indexOfFirst { Model.sameName(it, e.envelope) }, true) { app.change { e.envelope = names[it] } } } }
        piece { Field(T("What")) { TextWell(e.note, T("Lunch, a taxi…"), T("What")) { v -> app.change { e.note = v } } } }
        piece { Field(T("Day")) { DayWell(e.date, T("Day")) { v -> app.change { e.date = v } } } }
        actions { Bin(T("Delete this expense")) { app.delete(d) }; Done(app) }
    }
}
/** The sum behind free to use, and the switch that counts the next pay period too, when its pay comes early. */
@Composable
private fun FreeDialog(app: App) {
    val b = Model.computeBalance(app.store.data, app.today()); val sp = b.spending; val nx = b.next
    val cur = Say.longMonth(sp.period!!.month); val after = Say.longMonth(Model.keyPeriod(b.nextKey)!!.month); val before = Say.longMonth(Model.keyPeriod(b.prevKey)!!.month)
    Sheet(app, T("Free to use"), T("Until {d}", "d" to Say.longDay(b.until))) {
        piece { Field(T("Pay periods"), top = 0.dp) { Switch(listOf(Choice(T("Only {m}", "m" to cur)), Choice(T("With {m}", "m" to after))), if (nx != null) 1 else 0) { app.countNext(it == 1) } } }
        piece { Note(T("Paid early? Count {m}'s budgets and bills too, so the early pay doesn't show as free. On its payday, {d}, it goes back to one pay period.", "m" to after, "d" to Say.longDay(sp.period.next)), Modifier.padding(bottom = 16.dp)) }
        piece { Column(Modifier.padding(top = 4.dp)) {
            // what a pay period still needs, named by its month when two are counted
            @Composable fun needs(x: SpendingFigures, m: String) {
                Ledger(T("Left in the budgets"), -x.left, if (nx != null) m else "")
                Ledger(T("Bills to pay"), -x.unpaid, listOfNotNull(m.takeIf { nx != null }, if (x.aside > 0) T("{v} set aside", "v" to Say.money(x.aside)) else null).joinToString(" · "))
            }
            Ledger(T("In your accounts"), b.everyday, (b.accounts.filter { it.kind == AccountKind.SPENDING }.map { it.name } + b.accounts.filter { it.kind == AccountKind.CREDIT && it.amount != 0.0 }.map { "− " + it.name }).joinToString(" · "))
            Ledger(T("Saved in the pots"), -b.potsSaved)
            Ledger(T("You have to spend"), b.spendable, total = true)
            b.prev?.let { Ledger(T("Still to pay from {m}", "m" to before), -it.unpaid, it.bills.joinToString(" · ") { x -> x.name }) }
            needs(sp, cur); if (nx != null) needs(nx, after)
            Ledger(T("Free to use"), b.free, total = true)
        } }
        if (b.prev != null) piece { Note(T("{m}'s bills count until they're ticked off: pick {m} on Spending to tick them.", "m" to upFirst(before)), Modifier.padding(bottom = 8.dp)) }
        piece { Note(T("Savings accounts and investments stay out of it: what is in them is not for spending.")) }
        actions { Done(app, T("OK")) }
    }
}
@Composable
private fun Ledger(name: String, v: Double, detail: String = "", total: Boolean = false) = Row(Modifier.fillMaxWidth().drawBehind { if (total) drawRect(Ink.EDGE, size = Size(size.width, 1.dp.toPx())) }.padding(vertical = 10.dp), Arrangement.spacedBy(12.dp)) {
    Column(Modifier.weight(1f).alignByBaseline()) { Say(name, Type(if (total) 600 else 400, 16, 1.3), if (total) Ink.ECRU else Ink.SOFT); if (detail.isNotEmpty()) Say(detail, Type.detail, Ink.SOFT, Modifier.padding(top = 4.dp)) }
    Box(Modifier.alignByBaseline()) { Money(v, if (total) Type(600, 16, 1.0, -.01, even = true) else Type(500, 16, 1.0, -.01, true, true), if (total && v < 0) Ink.SHORT else Ink.ECRU) }
}

// ---------------------------------------------------------------- balance
@Composable
private fun AccountDialog(app: App, d: Dlg.OfAccount) {
    val a = app.store.balance.accounts.find { it.id == d.id } ?: return Gone(app)
    val kind = when (a.kind) { AccountKind.SPENDING -> "To spend from"; AccountKind.SAVINGS -> "Savings account"; AccountKind.CREDIT -> "Owed on a card"; AccountKind.INVESTMENT -> "Investment, not counted" }
    val what = when (a.kind) { AccountKind.SPENDING -> "Counts in what you have."; AccountKind.SAVINGS -> "Counts in what you have, and as saved."; AccountKind.CREDIT -> "What you owe on it comes off what you have."
        AccountKind.INVESTMENT -> "Kept apart: it isn't counted in what you have, but a savings pot can count on it." }
    Sheet(app, a.name.ifEmpty { T("New account") }, T(kind)) {
        piece { Field(T("Name"), top = 0.dp) { TextWell(a.name, T("Debit card, cash…"), T("Name"), d.isNew) { v -> app.change { a.name = v } } } }
        val label = T(if (a.kind == AccountKind.CREDIT) "Owed" else "Balance")
        piece { Field(label) { MoneyWell(a.amount, label) { v -> app.change { a.amount = v ?: 0.0; d.done = null } } } }
        piece { TakeOrAdd(app, d, a.amount) { a.amount = it } }
        piece { Field(T("Kind")) { Switch(listOf("To spend", "Savings", "Card debt", "Invested").map { Choice(T(it)) }, a.kind.ordinal) { app.change { a.kind = AccountKind.entries[it] } } } }
        piece { Note(T(what)) }
        actions { Bin(T("Delete this account")) { app.delete(d) }; Done(app) }
    }
}
@Composable
private fun PotDialog(app: App, d: Dlg.OfPot) {
    val b = Model.computeBalance(app.store.data, app.today()); val pc = b.pots.find { it.pot.id == d.id } ?: return Gone(app); val pot = pc.pot
    val lines = listOf("") + (Model.planFor(app.store.data, app.today().year)?.lines?.filter { it.group == Group.SAVING }?.map { it.name } ?: emptyList())
    fun name(x: Extra) = when (x.kind) { ExtraKind.ACCOUNT -> b.accounts.find { it.id == x.ref }?.name ?: "?"; ExtraKind.FUND -> b.funds.find { it.id == x.ref }?.name ?: "?"; ExtraKind.SALARY -> T("The latest salary"); ExtraKind.AMOUNT -> x.name?.ifEmpty { null } ?: T("An amount") }
    Sheet(app, pot.name.ifEmpty { T("New savings pot") }, T("By December: {v}", "v" to Say.money(pc.estimate))) {
        piece { Field(T("Name"), top = 0.dp) { TextWell(pot.name, T("Mortgage, a trip…"), T("Name"), d.isNew) { v -> app.change { pot.name = v } } } }
        piece { Field(T("Saved")) { MoneyWell(pot.saved, T("Saved")) { v -> app.change { pot.saved = v ?: 0.0; d.done = null } } } }
        piece { TakeOrAdd(app, d, pot.saved) { pot.saved = it } }
        piece { Field(T("Fed by the planner line")) { Picks(lines.map { it.ifEmpty { T("None") } to null }, lines.indexOfFirst { Model.sameName(it, pot.line) }) { app.change { pot.line = lines[it] } } } }
        piece { Field(T("Also counts on")) { Card(color = Ink.RAISED) {
            pc.extras.forEachIndexed { i, x -> Item(line = i > 0) {
                Words(name(x.extra), when (x.extra.kind) { ExtraKind.ACCOUNT -> T("Account"); ExtraKind.FUND -> T("Fund"); ExtraKind.SALARY -> T("From the salary history"); ExtraKind.AMOUNT -> null })
                Say(Say.money(x.value), Type.value); Round(Sign.CLOSE, T("Remove")) { app.change { pot.extras.removeAt(i) } }
            } }
            AddRow(T("Add"), pc.extras.isNotEmpty(), held = Ink.CHOSEN) { app.open(Dlg.AddExtra(pot.id)) }
        } } }
        piece { Result(T("{saved} saved + {extras} + {toCome} still to come from the planner this year", "saved" to Say.money(pc.saved), "extras" to Say.money(pc.extras.sumOf { it.value }), "toCome" to Say.money(pc.toCome)), pc.estimate) }
        actions { Bin(T("Delete this pot")) { app.delete(d) }; Done(app) }
    }
}
@Composable
private fun FundDialog(app: App, d: Dlg.OfFund) {
    val f = app.store.balance.funds.find { it.id == d.id } ?: return Gone(app)
    Sheet(app, f.name.ifEmpty { T("New fund") }, T(f.kind.title)) {
        piece { Field(T("Name"), top = 0.dp) { TextWell(f.name, T("Pension fund…"), T("Name"), d.isNew) { v -> app.change { f.name = v } } } }
        piece { Field(T("Value")) { MoneyWell(f.amount, T("Value")) { v -> app.change { f.amount = v ?: 0.0; d.done = null } } } }
        piece { TakeOrAdd(app, d, f.amount) { f.amount = it } }
        piece { Field(T("Kind")) { Switch(listOf("Pension", "Severance", "Other").map { Choice(T(it)) }, f.kind.ordinal) { app.change { f.kind = FundKind.entries[it] } } } }
        actions { Bin(T("Delete this fund")) { app.delete(d) }; Done(app) }
    }
}
@Composable
private fun SalaryDialog(app: App, d: Dlg.OfSalary) {
    val r = app.store.balance.salaries.find { it.id == d.id } ?: return Gone(app); val h = Model.salaryHistory(app.store.balance.salaries).find { it.salary.id == r.id }
    Sheet(app, r.company.ifEmpty { T("New salary") }, if (h?.rise != null) T("{p} on the one before", "p" to Say.rise(h.rise)) else "") {
        piece { Field(T("Company"), top = 0.dp) { TextWell(r.company, T("Where"), T("Company"), d.isNew) { v -> app.change { r.company = v } } } }
        piece { Field(T("Since")) { DayWell(r.date, T("Since")) { v -> app.change { r.date = v } } } }
        piece { Field(T("Kind")) { Switch(listOf(Choice(T("Actual")), Choice(T("Estimate"))), if (r.est) 1 else 0) { app.estimate(r, it == 1) } } }
        if (r.est) {
            piece { Field(T("Rise on the one before")) { MoneyWell(Math.round(r.growth * 10000) / 100.0, T("Rise on the one before"), "10", "%") { v -> app.change { r.growth = (v ?: 0.0) / 100 } } } }
            piece { Result(T("Estimated"), h?.amount ?: 0.0) }
        } else piece { Field(T("Monthly salary")) { MoneyWell(r.amount, T("Monthly salary")) { v -> app.change { r.amount = v ?: 0.0 } } } }
        actions { Bin(T("Delete")) { app.delete(d) }; Done(app) }
    }
}
