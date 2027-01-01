package app.monthwise.model

import java.time.DayOfWeek
import java.time.LocalDate
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.truncate

/*
 * Bóveda's arithmetic, the workbook's formulas written once (js/model.js, figure for figure; ModelTest checks it):
 *
 *   Pay periods   A month runs from its payday to the next one: "January" is the money paid on 25 January, spent until
 *                 the payday in February. A payday that falls on a weekend moves to the Friday before (or the Monday
 *                 after, or stays, as set).
 *   Weeks         A month's weeks are the Sundays from its payday to the next, both days counted.
 *   Lines         fixed   an amount for each month
 *                 weekly  so much each time, so many times a week, times the month's weeks, rounded up to the thousand
 *                         if asked
 *                 link    the same as another line, month by month
 *   Totals        income, expenses, savings and debt a month, each as a share of income; what is left over; and how much
 *                 debt the salary could still carry.
 *   Spending      a pay period's budgets (the plan's amounts, or your own) less what has been spent from them.
 *   Balance       what you have, less what is set aside, is what is free; each savings pot's year-end estimate adds the
 *                 savings the plan still has to come this year.
 */

enum class Group(val key: String) { INCOME("income"), EXPENSE("expense"), SAVING("saving"), DEBT("debt") }
enum class Kind(val key: String) { FIXED("fixed"), WEEKLY("weekly"), LINK("link") }
enum class AccountKind(val key: String) { SPENDING("spending"), SAVINGS("savings"), CREDIT("credit"), INVESTMENT("investment") }
enum class FundKind(val key: String) { PENSION("pension"), SEVERANCE("severance"), OTHER("other") }
enum class ExtraKind(val key: String) { ACCOUNT("account"), FUND("fund"), SALARY("salary"), AMOUNT("amount") }
enum class Shift(val key: String) { BEFORE("before"), AFTER("after"), NONE("none") }

data class Settings(var currency: String = "COP", var payday: Int = 25, var shift: Shift = Shift.BEFORE, var capacity: Double = 0.35)

class Line(
    var id: String, var group: Group, var name: String, var kind: Kind = Kind.FIXED,
    var note: String = "", var salary: Boolean = false,
    var price: Double = 0.0, var times: Int = 0, var round: Boolean = false, var link: String? = null,
    /** A fixed line's amounts, kept on any line so switching kinds and back loses nothing. */
    var v: DoubleArray = DoubleArray(12),
    /** A bill paid every 2 or 3 months, and which of them it is paid in. */
    var every: Int = 1, var due: Int = 0,
) {
    fun copy(id: String = this.id) = Line(id, group, name, kind, note, salary, price, times, round, link, v.copyOf(), every, due)
}

class Plan(var id: String, var year: Int, val lines: MutableList<Line>, var created: Long, var updated: Long)
class Entry(var id: String, var envelope: String, var note: String, var amount: Double, var date: String?)
class Period(
    val budgets: MutableMap<String, Double> = LinkedHashMap(), val paid: MutableMap<String, Boolean> = LinkedHashMap(),
    val entries: MutableList<Entry> = ArrayList(),
)
class Spending(var tracked: MutableList<String> = ArrayList(), var withNext: String? = null, val periods: MutableMap<String, Period> = LinkedHashMap())
data class Account(var id: String, var name: String, var kind: AccountKind, var amount: Double)
data class Fund(var id: String, var name: String, var kind: FundKind, var amount: Double)
data class Extra(var kind: ExtraKind, var ref: String? = null, var name: String? = null, var amount: Double = 0.0)
data class Pot(var id: String, var name: String, var saved: Double, var line: String, var extras: MutableList<Extra> = ArrayList())
data class Salary(var id: String, var company: String, var date: String?, var amount: Double, var est: Boolean = false, var growth: Double = 0.0)
class Balance(
    val accounts: MutableList<Account> = ArrayList(), val pots: MutableList<Pot> = ArrayList(),
    val funds: MutableList<Fund> = ArrayList(), val salaries: MutableList<Salary> = ArrayList(),
)
class State(
    val settings: Settings, var plans: MutableList<Plan>, var activePlan: String,
    val spending: Spending, val balance: Balance, var created: Long, var updated: Long,
    /** Nothing typed in yet: the planner offers to restore a backup until something is. */
    var fresh: Boolean = false,
)

data class PayPeriod(val year: Int, val month: Int, val start: LocalDate, val next: LocalDate) { val end: LocalDate get() = next.minusDays(1) }
data class YearMonthKey(val year: Int, val month: Int) {
    val key: String get() = "%d-%02d".format(java.util.Locale.ROOT, year, month + 1)
    fun plus(months: Int): YearMonthKey { val n = year * 12 + month + months; return YearMonthKey(Math.floorDiv(n, 12), Math.floorMod(n, 12)) }
}

class MonthFigures(
    val month: Int, val weeks: Int, val period: PayPeriod, val income: Double, val expense: Double, val saving: Double, val debt: Double,
    val salary: Double, val capacity: Double,
) {
    val surplus = income - (expense + saving + debt)
    val expensePct = Model.share(expense, income)
    val savingPct = Model.share(saving, income)
    val debtPct = Model.share(debt, income)
    val capacityPct = Model.share(capacity, salary)
    fun of(g: Group) = when (g) { Group.INCOME -> income; Group.EXPENSE -> expense; Group.SAVING -> saving; Group.DEBT -> debt }
}
class GroupFigures(val lines: List<Line>, val total: DoubleArray) { val year = total.sum() }
class YearFigures(val income: Double, val expense: Double, val saving: Double, val debt: Double, val surplus: Double, val weeks: Int, val salary: Double, val capacity: Double) {
    val expensePct = Model.share(expense, income)
    val savingPct = Model.share(saving, income)
    val debtPct = Model.share(debt, income)
    fun of(g: Group) = when (g) { Group.INCOME -> income; Group.EXPENSE -> expense; Group.SAVING -> saving; Group.DEBT -> debt }
}
class PlanFigures(
    val plan: Plan, val year: Int, val weeks: IntArray, val periods: List<PayPeriod>, val values: Map<String, DoubleArray>,
    val groups: Map<Group, GroupFigures>, val months: List<MonthFigures>, val total: YearFigures,
)

class Envelope(val name: String, val budget: Double, val planned: Double?, val own: Boolean, val spent: Double, val entries: List<Entry>) {
    val left = budget - spent
    val share = if (budget > 0) spent / budget else if (spent > 0) 1.0 else 0.0
}
class Bill(val name: String, val id: String, val amount: Double, val paid: Boolean, val due: Boolean, val every: Int, val next: Int = 0, val months: List<Int> = emptyList())
class SpendingFigures(val key: String, val at: YearMonthKey?, val period: PayPeriod?, val plan: Plan?, val envelopes: List<Envelope>, val bills: List<Bill>) {
    val budget = envelopes.sumOf { it.budget }
    val spent = envelopes.sumOf { it.spent }
    /** An envelope spent past its budget has nothing more to take from what you have. */
    val left = envelopes.sumOf { max(0.0, it.left) }
    val unpaid = bills.filter { !it.paid }.sumOf { it.amount }
    val aside = bills.filter { !it.due }.sumOf { it.amount }
    val over = envelopes.count { it.left < 0 }
}
class SalaryRow(val salary: Salary, val amount: Double, val rise: Double?)
class LateBills(val key: String, val period: PayPeriod, val bills: List<Bill>) { val unpaid = bills.sumOf { it.amount } }
class ExtraRow(val extra: Extra, val value: Double)
class PotRow(val pot: Pot, val toCome: Double, val extras: List<ExtraRow>, val linked: Boolean) {
    val saved = pot.saved
    val estimate = saved + extras.sumOf { it.value } + toCome
}
class BalanceFigures(
    val today: LocalDate, val spending: SpendingFigures, val next: SpendingFigures?, val nextKey: String, val prev: LateBills?, val prevKey: String,
    val until: LocalDate, val needs: Double, val accounts: List<Account>, val have: Double, val owed: Double, val invested: Double, val everyday: Double,
    val potsSaved: Double, val saved: Double, val pots: List<PotRow>, val funds: List<Fund>, val salaries: List<SalaryRow>,
    val latestSalary: Double, val currentSalary: SalaryRow?, val planYear: Int?,
) {
    val spendable = everyday - potsSaved
    val setAside = saved + needs
    val free = have - setAside
    val fundsTotal = funds.sumOf { it.amount }
}

object Model {
    const val MONTHS = 12

    // ---------------------------------------------------------------- formulas
    private class Bad : Exception()
    /**
     * Works out what is typed in an amount: a number (1,250,000 or 1250000.5) or a little sum, as a spreadsheet would take
     * it: + - * / (also x, ×, ÷), brackets, a % after a number, and ROUNDUP, ROUNDDOWN, ROUND, SUM, MIN and MAX. NaN when
     * it isn't one.
     */
    fun calc(input: String?): Double {
        // × and ÷ for * and /; an x between numbers too (3 x 4), but not the x of MAX
        var s = (input ?: "").trim().removePrefix("=").replace("×", "*").replace(Regex("(\\d|\\))\\s*[xX]\\s*(?=[\\d(.])"), "$1*").replace("÷", "/")
            .replace("−", "-").replace(Regex("\\s+"), "")
        if (s.isEmpty()) return Double.NaN
        // thousands' commas inside a number (1,894,000); other commas separate a function's arguments
        s = s.replace(Regex("(\\d),(?=\\d{3}(?!\\d))"), "$1")
        return try { Sum(s).whole() } catch (e: Bad) { Double.NaN }
    }
    private class Sum(val s: String) {
        var i = 0
        fun peek(): Char = if (i < s.length) s[i] else '\u0000'
        fun take(c: Char) { if (peek() != c) throw Bad(); i++ }
        fun whole(): Double { val v = expr(); return if (i == s.length && v.isFinite()) v else Double.NaN }
        fun expr(): Double {
            var v = term()
            while (peek() == '+' || peek() == '-') { val op = s[i++]; val w = term(); v = if (op == '+') v + w else v - w }
            return v
        }
        fun term(): Double {
            var v = factor()
            while (peek() == '*' || peek() == '/') { val op = s[i++]; val w = factor(); v = if (op == '*') v * w else v / w }
            return v
        }
        fun factor(): Double {
            if (peek() == '+') { i++; return factor() }
            if (peek() == '-') { i++; return -factor() }
            var v: Double
            if (peek() == '(') { i++; v = expr(); take(')') }
            else if (peek() in 'A'..'Z' || peek() in 'a'..'z') {
                val from = i
                while (peek() in 'A'..'Z' || peek() in 'a'..'z') i++
                val name = s.substring(from, i).uppercase(java.util.Locale.ROOT)
                take('(')
                val args = ArrayList<Double>()
                if (peek() != ')') { args += expr(); while (peek() == ',' || peek() == ';') { i++; args += expr() } }
                take(')')
                v = fn(name, args)
            } else {
                val m = NUMBER.find(s.substring(i)) ?: throw Bad()
                i += m.value.length
                v = m.value.toDouble()
            }
            while (peek() == '%') { i++; v /= 100 }
            return v
        }
        fun fn(name: String, a: List<Double>): Double {
            val n = { k: Int -> a.getOrElse(k) { 0.0 } }
            return when (name) {
                "ROUNDUP" -> roundAway(n(0), n(1), 1)
                "ROUNDDOWN" -> roundAway(n(0), n(1), -1)
                "ROUND" -> roundAway(n(0), n(1), 0)
                "SUM" -> a.sum()
                "MIN" -> a.minOrNull() ?: 0.0
                "MAX" -> a.maxOrNull() ?: 0.0
                else -> throw Bad()
            }
        }
    }
    private val NUMBER = Regex("^(\\d+\\.?\\d*|\\.\\d+)")
    /** Rounds as a spreadsheet does, away from zero: up (`how` 1), down (-1) or to the nearest (0): 656660 up to -3 digits is 657000. */
    fun roundAway(v: Double, digits: Double, how: Int): Double {
        val f = 10.0.pow(-truncate(digits)); val sign = if (v < 0) -1 else 1; val x = abs(v) / f
        val eps = 1e-9 * max(1.0, x)
        val r = when (how) { 1 -> ceil(x - eps); -1 -> floor(x + eps); else -> floor(x + 0.5 + eps) }
        return sign * r * f
    }
    /** Is it a formula, rather than a plain number? */
    fun isFormula(s: String): Boolean = Regex("[+*/×÷()%A-Za-z]|\\d\\s*-").containsMatchIn(s.replace(Regex("^\\s*-"), ""))

    // ---------------------------------------------------------------- pay periods
    /** The payday of a month (which may run past 11, or below 0): the set day, or the month's last, moved off a weekend as set. */
    fun payday(year: Int, month: Int, s: Settings): LocalDate {
        val first = LocalDate.of(year, 1, 1).plusMonths(month.toLong())
        val d = first.withDayOfMonth(min(max(1, if (s.payday == 0) 25 else s.payday), first.lengthOfMonth()))
        return when (s.shift) {
            Shift.BEFORE -> when (d.dayOfWeek) { DayOfWeek.SATURDAY -> d.minusDays(1); DayOfWeek.SUNDAY -> d.minusDays(2); else -> d }
            Shift.AFTER -> when (d.dayOfWeek) { DayOfWeek.SATURDAY -> d.plusDays(2); DayOfWeek.SUNDAY -> d.plusDays(1); else -> d }
            Shift.NONE -> d
        }
    }
    /** A month's pay period: from its payday to the day before the next one. */
    fun period(year: Int, month: Int, s: Settings) = PayPeriod(year, month, payday(year, month, s), payday(year, month + 1, s))
    /** The Sundays from a month's payday to the next payday, both counted. */
    fun weeks(year: Int, month: Int, s: Settings): Int {
        val a = payday(year, month, s).toEpochDay(); val b = payday(year, month + 1, s).toEpochDay()
        val firstSun = a + Math.floorMod(3 - a, 7L) // day number 3 was a Sunday (4 Jan 1970)
        return if (firstSun > b) 0 else ((b - firstSun) / 7).toInt() + 1
    }
    /** The pay period a day falls in. */
    fun periodOf(d: LocalDate, s: Settings): YearMonthKey {
        val here = YearMonthKey(d.year, d.monthValue - 1)
        return if (d < payday(here.year, here.month, s)) here.plus(-1) else here
    }
    fun keyPeriod(key: String?): YearMonthKey? = key?.let { Regex("^(\\d{4})-(\\d{2})$").find(it) }?.let { YearMonthKey(it.groupValues[1].toInt(), it.groupValues[2].toInt() - 1) }

    // ---------------------------------------------------------------- a planner
    fun sameName(a: String?, b: String?) = (a ?: "").trim().equals((b ?: "").trim(), ignoreCase = true)
    fun share(part: Double, whole: Double): Double? = if (whole > 0) part / whole else null

    /** A line's amount in each of the 12 months. */
    fun lineValues(plan: Plan, line: Line, weeksOf: IntArray, seen: MutableSet<String> = HashSet()): DoubleArray = when (line.kind) {
        Kind.WEEKLY -> DoubleArray(MONTHS) { val raw = line.price * line.times * weeksOf[it]; if (line.round) roundAway(raw, -3.0, 1) else raw }
        Kind.LINK -> {
            val src = plan.lines.find { it.id == line.link }
            if (src == null || !seen.add(line.id)) DoubleArray(MONTHS) else lineValues(plan, src, weeksOf, seen)
        }
        Kind.FIXED -> line.v.copyOf()
    }

    /** Everything a planner shows: each month's weeks and pay period, each line's amounts, each group's totals and share of income, what is left over, and the debt the salary could carry. */
    fun computePlan(plan: Plan, s: Settings): PlanFigures {
        val weeksOf = IntArray(MONTHS) { weeks(plan.year, it, s) }
        val periods = List(MONTHS) { period(plan.year, it, s) }
        val values = plan.lines.associate { it.id to lineValues(plan, it, weeksOf) }
        fun total(lines: List<Line>) = DoubleArray(MONTHS) { m -> lines.sumOf { values.getValue(it.id)[m] } }
        val groups = Group.entries.associateWith { g -> plan.lines.filter { it.group == g }.let { GroupFigures(it, total(it)) } }
        val income = groups.getValue(Group.INCOME)
        val salary = total(income.lines.filter { it.salary }.ifEmpty { income.lines.take(1) })
        val months = List(MONTHS) { m ->
            val expense = groups.getValue(Group.EXPENSE).total[m]
            MonthFigures(m, weeksOf[m], periods[m], income.total[m], expense, groups.getValue(Group.SAVING).total[m], groups.getValue(Group.DEBT).total[m],
                salary[m], (salary[m] - expense) * s.capacity)
        }
        val year = YearFigures(months.sumOf { it.income }, months.sumOf { it.expense }, months.sumOf { it.saving }, months.sumOf { it.debt },
            months.sumOf { it.surplus }, weeksOf.sum(), salary.sum(), months.sumOf { it.capacity })
        return PlanFigures(plan, plan.year, weeksOf, periods, values, groups, months, year)
    }

    fun planFor(state: State, year: Int) = state.plans.find { it.year == year }
    /** A line of a planner by its name, in a group (or any). */
    fun lineNamed(plan: Plan?, name: String?, group: Group? = null) = plan?.lines?.find { (group == null || it.group == group) && sameName(it.name, name) }

    // ---------------------------------------------------------------- spending
    /** How often a bill is paid: every month, or every 2 or 3; and which months (those that leave `due` over `every`). */
    fun billEvery(l: Line) = if (l.every == 2 || l.every == 3) l.every else 1
    fun billDue(l: Line) = Math.floorMod(l.due, billEvery(l))

    /**
     * A pay period's envelopes: each tracked expense, its budget (yours for this period, or the plan's for its month), what
     * has been spent from it and what is left; and the period's other expenses as bills to tick off as paid.
     */
    fun computeSpending(state: State, key: String): SpendingFigures {
        val p = keyPeriod(key)
        val s = state.settings
        val plan = p?.let { planFor(state, it.year) }
        val c = plan?.let { computePlan(it, s) }
        val rec = state.spending.periods[key] ?: Period()
        val tracked = state.spending.tracked
        val envelopes = tracked.map { name ->
            val own = rec.budgets[name]
            val planned = lineNamed(plan, name, Group.EXPENSE)?.let { c!!.values.getValue(it.id)[p!!.month] }
            val list = rec.entries.filter { sameName(it.envelope, name) }
            Envelope(name, own ?: planned ?: 0.0, planned, own != null, list.sumOf { it.amount }, list)
        }
        if (p == null || plan == null || c == null) return SpendingFigures(key, p, p?.let { period(it.year, it.month, s) }, plan, envelopes, emptyList())
        // A bill paid every few months (a bimonthly water bill): in the months between payments what has been set aside for the
        // next one so far is held, with nothing to tick; in the month it is paid, the months since the last payment come
        // together as one bill to tick off. A month before January comes from the year before's planner, if there is one.
        val before by lazy { planFor(state, p.year - 1)?.let { computePlan(it, s) } }
        fun valueAt(l: Line, m: Int): Double {
            if (m >= 0) return c.values.getValue(l.id)[m]
            val bl = lineNamed(before?.plan, l.name, Group.EXPENSE)
            return if (bl != null) before!!.values.getValue(bl.id)[m + MONTHS] else c.values.getValue(l.id)[p.month]
        }
        val bills = plan.lines.filter { l -> l.group == Group.EXPENSE && tracked.none { sameName(it, l.name) } }.map { l ->
            val every = billEvery(l)
            val paid = rec.paid[l.name] == true
            if (every == 1) return@map Bill(l.name, l.id, c.values.getValue(l.id)[p.month], paid, true, every)
            val since = Math.floorMod(p.month - billDue(l), every) // months since the last month it was paid in
            if (since > 0) Bill(l.name, l.id, (0 until since).sumOf { valueAt(l, p.month - it) }, false, false, every, Math.floorMod(p.month + every - since, MONTHS),
                List(since) { Math.floorMod(p.month - since + 1 + it, MONTHS) })
            else Bill(l.name, l.id, (0 until every).sumOf { valueAt(l, p.month - it) }, paid, true, every, 0, List(every) { Math.floorMod(p.month - every + 1 + it, MONTHS) })
        }.filter { it.amount != 0.0 }
        return SpendingFigures(key, p, period(p.year, p.month, s), plan, envelopes, bills)
    }

    // ---------------------------------------------------------------- balance
    /** Salaries in order, each estimate worked out from the one before it (a growth of 15% on the last). */
    fun salaryHistory(list: List<Salary>): List<SalaryRow> {
        var prev: Double? = null
        return list.sortedBy { it.date ?: "" }.map { r ->
            val was = prev
            val amount = if (r.est && was != null) was * (1 + r.growth) else r.amount
            prev = amount
            SalaryRow(r, amount, if (was != null && was > 0) amount / was - 1 else null)
        }
    }
    /** A date's month, counted from year 0: January 2026 is 2026 × 12. */
    fun monthNo(iso: String?): Int? = iso?.let { Regex("^(\\d{4})-(\\d{2})").find(it) }?.let { it.groupValues[1].toInt() * 12 + it.groupValues[2].toInt() - 1 }

    /**
     * Where the money stands today: what you have, what is set aside (savings; the bills of the pay period before this one
     * not yet ticked off; what is still to spend or pay in this pay period, and in the next one when you count it: its pay
     * came early), what is free; the funds; and each pot's estimate at the end of the year: what is in it, what it counts
     * on, and the plan's savings for it still to come this year (the months whose payday is still ahead).
     */
    fun computeBalance(state: State, today: LocalDate): BalanceFigures {
        val s = state.settings; val b = state.balance
        val cur = periodOf(today, s)
        val spending = computeSpending(state, cur.key)
        val nextKey = cur.plus(1).key
        val next = if (state.spending.withNext == nextKey) computeSpending(state, nextKey) else null
        // the period before: its budgets closed with it, but a bill of it not yet ticked off is still to pay (one set aside between payments is not: it is part of a later bill)
        val before = cur.plus(-1)
        val late = computeSpending(state, before.key).bills.filter { it.due && !it.paid }
        val prev = if (late.isNotEmpty()) LateBills(before.key, period(before.year, before.month, s), late) else null
        fun of(kind: AccountKind) = b.accounts.filter { it.kind == kind }.sumOf { it.amount }
        val salaries = salaryHistory(b.salaries)
        val latest = salaries.lastOrNull()?.amount ?: 0.0
        // the salary paid now: the latest that is not an estimate and has started (the first one, if none has yet)
        val nowMonth = today.year * 12 + today.monthValue - 1
        val current = salaries.lastOrNull { !it.salary.est && (monthNo(it.salary.date) ?: 0) <= nowMonth } ?: salaries.firstOrNull()
        val plan = planFor(state, today.year)
        val c = plan?.let { computePlan(it, s) }
        fun extra(x: Extra) = when (x.kind) {
            ExtraKind.ACCOUNT -> b.accounts.find { it.id == x.ref }?.amount ?: 0.0
            ExtraKind.FUND -> b.funds.find { it.id == x.ref }?.amount ?: 0.0
            ExtraKind.SALARY -> latest
            ExtraKind.AMOUNT -> x.amount
        }
        val pots = b.pots.map { p ->
            val line = lineNamed(plan, p.line, Group.SAVING)
            val toCome = if (line == null) 0.0 else c!!.values.getValue(line.id).filterIndexed { m, _ -> c.periods[m].start > today }.sum()
            PotRow(p, toCome, p.extras.map { ExtraRow(it, extra(it)) }, line != null)
        }
        val potsSaved = pots.sumOf { it.saved }
        val needs = (prev?.unpaid ?: 0.0) + spending.left + spending.unpaid + (next?.let { it.left + it.unpaid } ?: 0.0)
        // the same free, as it reads best: a savings account counts in what you have and in what is set aside, so it drops out;
        // what is left is the money in the everyday accounts, less the pots, less what the pay period still needs
        return BalanceFigures(today, spending, next, nextKey, prev, before.key, (next ?: spending).period!!.next, needs, b.accounts.toList(),
            of(AccountKind.SPENDING) + of(AccountKind.SAVINGS) - of(AccountKind.CREDIT), of(AccountKind.CREDIT), of(AccountKind.INVESTMENT),
            of(AccountKind.SPENDING) - of(AccountKind.CREDIT), potsSaved, potsSaved + of(AccountKind.SAVINGS), pots, b.funds.toList(), salaries, latest, current,
            if (plan != null) today.year else null)
    }
}
