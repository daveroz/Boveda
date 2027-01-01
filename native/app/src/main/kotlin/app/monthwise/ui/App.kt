package app.monthwise.ui

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import app.monthwise.model.Account
import app.monthwise.model.AccountKind
import app.monthwise.model.Entry
import app.monthwise.model.Extra
import app.monthwise.model.ExtraKind
import app.monthwise.model.Fund
import app.monthwise.model.FundKind
import app.monthwise.model.Group
import app.monthwise.model.Kind
import app.monthwise.model.Line
import app.monthwise.model.Model
import app.monthwise.model.Plan
import app.monthwise.model.Pot
import app.monthwise.model.Salary
import app.monthwise.model.Store
import app.monthwise.model.Words
import app.monthwise.model.Words.T
import app.monthwise.model.YearMonthKey
import java.time.LocalDate
import kotlin.math.abs
import kotlin.math.max

/** What the app asks of the phone it runs on (MainActivity). */
interface Phone {
    /** A light tick under the finger: "tap", "switch", or "step" while a stepper is held. */
    fun feel(kind: String)
    fun pickDay(at: LocalDate?, on: (LocalDate?) -> Unit)
    fun save(name: String, text: String)
    fun pickFile()
    fun backup(): Backup
    fun connect()
    fun disconnect()
    fun schedule(frequency: String, wifiOnly: Boolean)
    fun backupNow()
    fun fetchBackup()
    /** "on", "off", or "none" on a phone without a screen lock. */
    fun lock(): String
    fun setLock(on: Boolean)
}
/** How the backups to Google Drive stand. */
class Backup(val connected: Boolean = false, val account: String? = null, val frequency: String = "off", val wifiOnly: Boolean = true, val last: Long = 0, val lastSize: Long = 0,
    val error: String? = null, val busy: Boolean = false, val setup: Boolean = false, val name: String = "", val sha1: String = "") {
    /** Is it late or failing? */
    val late get() = connected && frequency != "off" && (error != null || last == 0L || System.currentTimeMillis() - last > (mapOf("daily" to 1, "weekly" to 7)[frequency] ?: 31).let { it * 2 + 1 } * 86_400_000L)
}

enum class Tab(val title: String, val sign: Sign) { PLANNER("Planner", Sign.CALENDAR), SPENDING("Spending", Sign.CASH), BALANCE("Balance", Sign.LEVELS), SETTINGS("Settings", Sign.SETTINGS) }
enum class Section(val title: String, val tone: Tone) { ACCOUNTS("Accounts", Tone.SILVER), SAVINGS("Savings", Tone.EMERALD), FUNDS("Funds", Tone.HEATHER), SALARY("Salary", Tone.SAND) }

/** What is open over the page; `back`: the dialog it was opened from, if any; `isNew`: what it shows was just made, and goes again if left empty. */
sealed class Dlg(val back: Dlg? = null, val isNew: Boolean = false) {
    /** An amount to take away or add, and what came of the last one, to undo. */
    var by by mutableStateOf<Double?>(null)
    var done by mutableStateOf<Done?>(null)
    class Done(val before: DoubleArray, val text: String)

    class OfLine(val id: String, isNew: Boolean = false) : Dlg(null, isNew)
    class Year : Dlg()
    class NewYear(year: Int, from: String?) : Dlg() { var year by mutableIntStateOf(year); var from by mutableStateOf(from) }
    class Weeks : Dlg()
    class Free : Dlg()
    class Capacity : Dlg()
    class Envelope(val name: String) : Dlg()
    class OfEntry(val id: String, back: Dlg?, isNew: Boolean) : Dlg(back, isNew)
    class Track : Dlg()
    class OfAccount(val id: String, isNew: Boolean = false) : Dlg(null, isNew)
    class OfPot(val id: String, isNew: Boolean = false) : Dlg(null, isNew)
    class AddExtra(val id: String) : Dlg()
    class ExtraAmount(val id: String, val i: Int) : Dlg(OfPot(id))
    class OfFund(val id: String, isNew: Boolean = false) : Dlg(null, isNew)
    class OfSalary(val id: String, isNew: Boolean = false) : Dlg(null, isNew)
    class Payday : Dlg()
    class AutoBackup : Dlg()
    class RestoreFrom : Dlg()
    class Restore(val text: String, val drive: Boolean, val name: String, val found: Store.Peek) : Dlg()
    class BackupFailed(val text: String) : Dlg()
    class Message(val title: String, val sub: String, val text: String) : Dlg()
    class DeleteYear(back: Dlg) : Dlg(back)
}

/** The app's state and everything it can do: js/app.js's `ui`, `act` and `bind`. */
class App(val store: Store, val phone: Phone) {
    /** Goes up with every change, so that what shows is drawn again. */
    var tick by mutableIntStateOf(0); private set
    var tab by mutableStateOf(Tab.PLANNER)
    var dialog by mutableStateOf<Dlg?>(null); private set
    var group by mutableStateOf(Group.EXPENSE)
    var part by mutableStateOf(Section.ACCOUNTS)
    /** The month picked on the planner, the pay period on Spending, the salary on the chart; null: the one running now. */
    var month by mutableStateOf<Int?>(null)
    var periodKey by mutableStateOf<String?>(null)
    var salary by mutableStateOf<String?>(null)
    private var hideRestore = false
    var scene: Scene? = null
    /** When the finger last came down, so motion is timed from it, not from its lifting. */
    var touched = 0.0
    val tap get() = uptime().let { if (it - touched in 0.0..300.0) touched else it }

    val plan get() = store.active
    val settings get() = store.settings
    fun today(): LocalDate = LocalDate.now()
    private fun nowPeriod() = Model.periodOf(today(), settings)
    val nowKey get() = nowPeriod().key
    val shownMonth get() = month ?: nowPeriod().let { if (it.year == plan.year) it.month else 0 }
    val shownPeriod get() = periodKey ?: nowKey
    /** Three pay periods: the one before this one (its bills still count until ticked off), the one running now and the next one (for a payday that comes early). */
    val periods get() = nowPeriod().let { n -> listOf(-1, 0, 1).map(n::plus) }
    val restoreOffered get() = store.data.fresh && !hideRestore

    fun draw() { if (periodKey != null && periods.none { it.key == periodKey }) periodKey = null; tick++ }
    private fun changed() { store.touch(); draw() }
    fun change(f: () -> Unit) { f(); changed() }

    // ---------------------------------------------------------------- moving about
    /** To be scrolled to its top: the tab tapped again, or Settings opened by another page's button. */
    var toTop by mutableStateOf<Tab?>(null)
    fun go(to: Tab, fresh: Boolean = false) {
        val at = tap; dialog = null
        if (to == tab) { toTop = to; return }
        if (fresh) toTop = to
        val from = tab; tab = to; draw()
        scene?.navigate(at, from.ordinal, to.ordinal); scene?.arrive(at, true)
    }
    fun show(g: Group) { if (g != group) { val at = tap; group = g; scene?.panelIn(at) } }
    fun show(p: Section) { if (p != part) { val at = tap; part = p; scene?.panelIn(at) } }
    fun pickMonth(m: Int) { if (m != shownMonth) { val at = tap; month = m; scene?.named(at) } }
    fun pickPeriod(k: YearMonthKey) { val at = tap; periodKey = k.key.takeIf { it != nowKey }; scene?.arrive(at, moves = false, below = true) }
    fun open(p: Plan) { val at = tap; store.open(p.id); month = null; draw(); scene?.arrive(at, false) }
    /** Closes the dialog, then returns to the planner; false when there is nothing to undo. */
    fun back(): Boolean { if (dialog != null) close() else if (tab != Tab.PLANNER) go(Tab.PLANNER) else return false; return true }

    fun open(d: Dlg) { val at = tap; dialog = d; draw(); scene?.dialogIn(at) }
    fun close() {
        val d = dialog ?: return; val b = store.balance
        if (d.isNew) when (d) { // a new thing left empty goes away again
            is Dlg.OfLine -> line(d.id)?.let { l -> if (l.name.isBlank() && Model.lineValues(plan, l, IntArray(12) { 4 }).all { it == 0.0 }) plan.lines.remove(l) }
            is Dlg.OfEntry -> entries.removeAll { it.id == d.id && it.amount == 0.0 }
            is Dlg.OfAccount -> b.accounts.removeAll { it.id == d.id && it.name.isBlank() && it.amount == 0.0 }
            is Dlg.OfPot -> b.pots.removeAll { it.id == d.id && it.name.isBlank() && it.saved == 0.0 }
            is Dlg.OfFund -> b.funds.removeAll { it.id == d.id && it.name.isBlank() && it.amount == 0.0 }
            is Dlg.OfSalary -> b.salaries.removeAll { it.id == d.id && it.company.isBlank() && it.amount == 0.0 }
            else -> {}
        }
        leave(d.back); changed()
    }
    private fun leave(to: Dlg? = null) { dialog = to; if (to != null) scene?.dialogIn(tap) }
    private fun gone(f: () -> Unit) { f(); leave(); changed() }

    // ---------------------------------------------------------------- planners and their lines
    fun freeYear(y: Int): Int { var n = y + 1; while (store.plans.any { it.year == n }) n++; return n }
    fun newYear() = open(Dlg.NewYear(freeYear(store.plans.maxOf { it.year }), store.plans.last().id))
    private fun made(year: Int, from: String?) { val at = tap; store.addPlan(year, from) ?: return; month = null; leave(); draw(); scene?.arrive(at, false) }
    fun create(d: Dlg.NewYear) = made(d.year, d.from)
    fun copyPlan() = made(freeYear(plan.year), plan.id)
    fun deletePlan() = gone { store.removePlan(plan.id); month = null }
    fun moveYear(by: Int): Boolean {
        val p = plan; var n = p.year + by
        while (store.data.plans.any { it !== p && it.year == n }) n += by
        if (n !in 1990..2200) return false
        change { p.year = n; store.data.plans.sortBy { it.year } }; return true
    }
    fun startFresh() { hideRestore = true; store.data.fresh = false; store.save(); draw() }

    fun line(id: String) = plan.lines.find { it.id == id }
    fun addLine(g: Group) {
        val l = Line(Store.uid(), g, ""); val last = plan.lines.indexOfLast { it.group == g }
        plan.lines.add(if (last < 0) plan.lines.size else last + 1, l); open(Dlg.OfLine(l.id, true))
    }
    fun rename(l: Line, name: String) = change { val old = l.name; l.name = name; if (old.isNotBlank()) store.renamed(old, name.trim()) }
    fun kind(l: Line, k: Kind) { if (l.kind != k) change { if (k == Kind.LINK && l.link == null) l.link = plan.lines.find { it !== l && it.kind != Kind.LINK }?.id; if (k == Kind.WEEKLY && l.times == 0 && l.price == 0.0) l.times = 1; l.kind = k } }
    fun fill(l: Line, d: Dlg) { val v = d.by ?: return
        change { d.done = Dlg.Done(l.v.copyOf(), T("{v} in each month: {y} in {year}.", "v" to Say.money(v), "y" to Say.money(v * 12), "year" to plan.year)); l.v = DoubleArray(12) { v }; d.by = null } }
    /** An amount taken away from every month of the line, or added to it; a month with less than that stops at 0. */
    fun moveAll(l: Line, d: Dlg, sign: Int) {
        val by = d.by?.takeIf { it > 0 } ?: return; val before = l.v.copyOf()
        change {
            l.v = DoubleArray(12) { max(0.0, before[it] + sign * by) }
            val floored = if (sign < 0) before.count { it < by } else 0
            d.done = Dlg.Done(before, T(if (sign > 0) "{v} added to each month: {y} more in {year}." else if (floored > 0) "Up to {v} taken away from each month: {y} less in {year}." else "{v} taken away from each month: {y} less in {year}.",
                "v" to Say.money(by), "y" to Say.money(abs(l.v.sum() - before.sum())), "year" to plan.year) + if (floored > 0) " " + T("{months} had less, so they stop at 0.", "months" to Words.n(floored, "month")) else "")
            d.by = null
        }
    }
    fun undoAll(l: Line, d: Dlg) { val was = d.done ?: return; change { l.v = was.before.copyOf(); d.done = null } }
    fun times(l: Line, by: Int): Boolean { val n = (l.times + by).coerceIn(0, 14); if (n == l.times) return false; change { l.times = n }; return true }
    fun every(l: Line, n: Int) = change { l.every = n; l.due = if (n > 1) (nowPeriod().month + 1) % n else 0 }
    fun move(l: Line, g: Group) = change { l.group = g; group = g }
    fun up(l: Line) { val same = plan.lines.filter { it.group == l.group }; val i = same.indexOf(l); if (i > 0) change { val to = plan.lines.indexOf(same[i - 1]); plan.lines.remove(l); plan.lines.add(to, l) } }
    fun delete(l: Line) = gone { plan.lines.remove(l); plan.lines.forEach { if (it.kind == Kind.LINK && it.link == l.id) { it.kind = Kind.FIXED; it.link = null } } }
    fun tracked(name: String) = store.spending.tracked.any { Model.sameName(it, name) }
    fun track(name: String, on: Boolean) = change { store.spending.tracked.let { t -> if (!on) t.removeAll { Model.sameName(it, name) } else if (!tracked(name)) t.add(name) } }

    // ---------------------------------------------------------------- spending
    private val record get() = store.period(shownPeriod)
    val entries get() = record.entries
    /** Dated today in this pay period or the next (spent now, from money paid early); undated in one gone by. */
    fun addEntry(name: String? = store.spending.tracked.firstOrNull()) {
        name ?: return
        val e = Entry(Store.uid(), name, "", 0.0, if (shownPeriod >= nowKey) today().toString() else null)
        entries += e; open(Dlg.OfEntry(e.id, dialog as? Dlg.Envelope, true))
    }
    fun delete(d: Dlg.OfEntry) { entries.removeAll { it.id == d.id }; leave(d.back); changed() }
    fun budget(name: String, v: Double?) = change { if (v == null) record.budgets.remove(name) else record.budgets[name] = v }
    fun paid(name: String) = change { if (record.paid[name] == true) record.paid.remove(name) else record.paid[name] = true }
    fun startTracking(name: String, on: Boolean) { track(name, on); leave() }
    fun countNext(on: Boolean) = change { store.spending.withNext = if (on) nowPeriod().plus(1).key else null }

    // ---------------------------------------------------------------- balance
    fun add(p: Section) { val id = Store.uid(); val b = store.balance
        open(when (p) {
            Section.ACCOUNTS -> { b.accounts += Account(id, "", AccountKind.SPENDING, 0.0); Dlg.OfAccount(id, true) }
            Section.SAVINGS -> { b.pots += Pot(id, "", 0.0, ""); Dlg.OfPot(id, true) }
            Section.FUNDS -> { b.funds += Fund(id, "", FundKind.PENSION, 0.0); Dlg.OfFund(id, true) }
            Section.SALARY -> { b.salaries += Salary(id, "", today().toString(), 0.0); Dlg.OfSalary(id, true) }
        }) }
    /** An amount taken away from an account, a pot or a fund, or added to it; one that had less stops at 0. */
    fun move(d: Dlg, sign: Int, was: Double, set: (Double) -> Unit) {
        val by = d.by?.takeIf { it > 0 } ?: return
        val now = if (sign > 0) was + by else if (was < 0) was - by else max(0.0, was - by)
        change {
            set(now)
            d.done = Dlg.Done(doubleArrayOf(was), T(if (sign > 0) "{v} added: it was {was}, now {now}." else if (was >= 0 && was < by) "It had only {was}, so it stops at 0." else "{v} taken away: it was {was}, now {now}.",
                "v" to Say.money(by), "was" to Say.money(was), "now" to Say.money(now)))
            d.by = null
        }
    }
    fun delete(d: Dlg) { val b = store.balance
        gone { when (d) {
            is Dlg.OfAccount -> { b.accounts.removeAll { it.id == d.id }; b.pots.forEach { p -> p.extras.removeAll { it.kind == ExtraKind.ACCOUNT && it.ref == d.id } } }
            is Dlg.OfPot -> b.pots.removeAll { it.id == d.id }
            is Dlg.OfFund -> b.funds.removeAll { it.id == d.id }
            is Dlg.OfSalary -> b.salaries.removeAll { it.id == d.id }
            else -> {}
        } } }
    fun addExtra(id: String, kind: ExtraKind, ref: String?) {
        val pot = store.balance.pots.find { it.id == id } ?: return
        pot.extras += Extra(kind, ref, if (kind == ExtraKind.AMOUNT) "" else null)
        leave(if (kind == ExtraKind.AMOUNT) Dlg.ExtraAmount(id, pot.extras.size - 1) else Dlg.OfPot(id)); changed()
    }
    fun estimate(r: Salary, on: Boolean) = change {
        if (on) { r.est = true; if (r.growth == 0.0) r.growth = .1 }
        else { r.amount = Math.round(Model.salaryHistory(store.balance.salaries).find { it.salary.id == r.id }?.amount ?: r.amount).toDouble(); r.est = false; r.growth = 0.0 }
    }

    // ---------------------------------------------------------------- backups
    /** A backup started from a page's head, followed until it lands. */
    class Quick(val since: Long) { var seen = false; var done = false }
    var quick by mutableStateOf<Quick?>(null); private set
    /** Sets a timer, for what shows only a while. */
    var later: (Long, () -> Unit) -> Unit = { _, _ -> }
    fun backUp() {
        val st = phone.backup()
        if (!st.connected) return go(Tab.SETTINGS, true)
        if (st.busy || quick != null) return
        store.saveNow(); val q = Quick(System.currentTimeMillis()); quick = q; phone.backupNow()
        later(6500) { backupChanged() }; draw()
    }
    /** The phone's backup changed state: connected, backed up, failed. */
    fun backupChanged() {
        val q = quick; val st = phone.backup()
        if (q != null && !q.done) {
            val landed = st.last >= q.since && st.error == null
            if (st.busy) q.seen = true
            else if (landed) { q.done = true; later(2400) { if (quick === q) { quick = null; draw() } } }
            else if (q.seen || System.currentTimeMillis() - q.since >= 6000) { quick = null; st.error?.let { open(Dlg.BackupFailed(it)) } }
        }
        draw()
    }
    fun exportFile() = phone.save("Bóveda backup ${today()}.json", store.exportJSON())
    /** A backup, from Drive or a file: asked about before it replaces what is here. */
    fun offer(text: String, drive: Boolean, name: String = "") {
        val found = runCatching { Store.peek(text) }.getOrNull()
        open(if (found != null) Dlg.Restore(text, drive, name, found) else Dlg.Message(T("Couldn't restore"), name, T("That isn't a Bóveda backup. Save one from Settings, or make one from the workbook with tools/import_workbook.py.")))
    }
    fun restore(d: Dlg.Restore) {
        store.restore(d.text); month = null; periodKey = null; salary = null; hideRestore = true
        open(Dlg.Message(T("Restored"), "", T("Everything from the backup is on this phone now.")))
    }
}
val LocalApp = staticCompositionLocalOf<App> { error("no app") }
