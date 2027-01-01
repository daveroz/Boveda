package app.monthwise.model

import app.monthwise.model.Words.T
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import kotlin.math.floor

/**
 * What Bóveda keeps: the planners (one a year), what you track and spend each pay period, your accounts, savings pots,
 * funds and salaries, and the settings, as one JSON text. The app keeps it in one file (`keep`), the very one the web
 * app wrote, so its figures carry over; Android's own backup and Google Drive take it from there. A backup is the whole
 * of it; restoring one replaces what is here.
 */
class Store(kept: String?, private val keep: (String) -> Unit, private val later: (() -> Unit) -> Unit = { it() }) {
    var data: State = kept?.let { runCatching { JSONObject(it) }.getOrNull() }?.takeIf { it.optJSONArray("plans") != null }?.let(::repair) ?: fresh()
        private set
    private var waits = false
    private val listeners = ArrayList<() -> Unit>()

    val settings get() = data.settings
    val plans: List<Plan> get() = data.plans
    val active: Plan get() = data.plans.find { it.id == data.activePlan } ?: data.plans.last()
    val spending get() = data.spending
    val balance get() = data.balance

    fun onChange(f: () -> Unit) { listeners += f }
    fun saveNow() { waits = false; keep(serialize(data).toString()) }
    /** Saves a moment later, once for all that changes until then. */
    fun save() { if (!waits) { waits = true; later { if (waits) saveNow() } } }
    fun touch() { data.updated = now(); data.fresh = false; save(); listeners.forEach { it() } }

    fun open(id: String) { if (plans.any { it.id == id }) { data.activePlan = id; save(); listeners.forEach { it() } } }
    /** A planner for another year: a copy of one (its lines and amounts), or the usual lines to fill in. */
    fun addPlan(year: Int, fromId: String?): Plan? {
        if (plans.any { it.year == year }) return null
        val src = plans.find { it.id == fromId }
        val plan = if (src == null) starterPlan(year) else {
            val ids = src.lines.associate { it.id to uid() }
            Plan(uid(), year, src.lines.mapTo(ArrayList()) { l -> l.copy(ids.getValue(l.id)).also { if (it.kind == Kind.LINK) it.link = ids[l.link] } }, now(), now())
        }
        data.plans.add(plan); data.plans.sortBy { it.year }; data.activePlan = plan.id
        touch()
        return plan
    }
    fun removePlan(id: String): Boolean {
        if (plans.size < 2) return false
        data.plans.removeAll { it.id == id }
        if (plans.none { it.id == data.activePlan }) data.activePlan = plans.last().id
        touch()
        return true
    }
    /** A pay period's record (budgets, expenses, bills paid), made when first needed. */
    fun period(key: String) = data.spending.periods.getOrPut(key) { Period() }
    /** A line renamed in a planner: what tracks it by name (budgets, expenses, bills, pots) follows. */
    fun renamed(from: String, to: String) {
        if (from.isEmpty() || to.isEmpty() || Model.sameName(from, to)) return
        fun same(x: String) = Model.sameName(x, from)
        data.spending.tracked = data.spending.tracked.mapTo(ArrayList()) { if (same(it)) to else it }
        for (rec in data.spending.periods.values) {
            for (k in rec.budgets.keys.filter(::same)) rec.budgets[to] = rec.budgets.remove(k)!!
            for (k in rec.paid.keys.filter(::same)) rec.paid[to] = rec.paid.remove(k)!!
            for (e in rec.entries) if (same(e.envelope)) e.envelope = to
        }
        for (p in data.balance.pots) if (same(p.line)) p.line = to
    }
    fun exportJSON(): String = serialize(data, Instant.now().toString()).toString(1)
    /** Replaces everything here with a backup's. */
    fun restore(text: String) {
        data = peek(text).state
        data.fresh = false; data.updated = now()
        saveNow()
        listeners.forEach { it() }
    }

    class Peek(val state: State, val exported: String?) { val years get() = state.plans.map { it.year } }

    companion object {
        fun now() = System.currentTimeMillis()
        fun uid(): String = (1..6).map { "0123456789abcdefghijklmnopqrstuvwxyz".random() }.joinToString("") + now().toString(36).takeLast(4)

        private fun fixed(group: Group, name: String, salary: Boolean = false) = Line(uid(), group, T(name), salary = salary)
        /** A first planner: the usual lines, every amount still to fill in. */
        fun starterPlan(year: Int) = Plan(uid(), year, mutableListOf(
            fixed(Group.INCOME, "Salary", true), fixed(Group.EXPENSE, "Rent"), fixed(Group.EXPENSE, "Groceries"),
            Line(uid(), Group.EXPENSE, T("Transport"), Kind.WEEKLY, times = 5, round = true),
            fixed(Group.EXPENSE, "Bills"), fixed(Group.EXPENSE, "Phone and internet"), fixed(Group.SAVING, "Emergency fund"), fixed(Group.DEBT, "Credit card"),
        ), now(), now())
        fun fresh(): State {
            val plan = starterPlan(LocalDate.now().year)
            return State(Settings(), mutableListOf(plan), plan.id, Spending(mutableListOf(T("Groceries"), T("Transport"))), Balance(mutableListOf(
                Account(uid(), T("Debit card"), AccountKind.SPENDING, 0.0), Account(uid(), T("Cash"), AccountKind.SPENDING, 0.0), Account(uid(), T("Credit card"), AccountKind.CREDIT, 0.0))),
                now(), now(), true)
        }

        /** Reads a backup without keeping it: what it holds, for asking before it replaces what is here. */
        fun peek(text: String): Peek {
            val j = JSONObject(text)
            require(j.optString("app") == "monthwise" && j.optJSONArray("plans") != null) { "not a Bóveda backup" }
            return Peek(repair(j), j.str("exported").ifEmpty { null })
        }

        // ---------------------------------------------------------------- repair: anything read is made whole
        private fun amount(v: Any?): Double = when (v) { is Number -> v.toDouble(); is String -> v.trim().toDoubleOrNull() ?: 0.0; is Boolean -> if (v) 1.0 else 0.0; else -> 0.0 }.let { if (it.isFinite()) it else 0.0 }
        private fun text(v: Any?, max: Int = 60) = (if (v == null || v == JSONObject.NULL) "" else if (v is Number) JSONObject.numberToString(v) else v.toString()).take(max)
        /** Amounts are kept as totals: a sum typed in an earlier version, or brought from the workbook, becomes its total. */
        private fun total(f: Any?, v: Any?): Double { val x = if (f is String && f.isNotBlank()) Model.calc(f.trim().take(200)) else Double.NaN; return if (x.isFinite()) x else amount(v) }
        private fun round(v: Double) = floor(v + 0.5).toInt()
        private fun date(v: Any?) = (v as? String)?.takeIf { Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(it) }
        private fun id(v: Any?) = (v as? String)?.takeIf { it.isNotEmpty() }?.take(40) ?: uid()
        private fun yes(v: Any?) = when (v) { null, JSONObject.NULL, false, "" -> false; is Number -> v.toDouble() != 0.0; else -> true }
        private fun JSONObject.str(k: String) = text(opt(k), Int.MAX_VALUE)
        private fun JSONObject?.list(k: String): List<JSONObject> = this?.optJSONArray(k)?.let { a -> (0 until a.length()).mapNotNull { a.optJSONObject(it) } } ?: emptyList()
        private inline fun <reified E : Enum<E>> of(v: Any?, dflt: E, key: (E) -> String) = enumValues<E>().find { key(it) == v } ?: dflt

        private fun repairLine(l: JSONObject): Line {
            val f = l.optJSONArray("f"); val v = l.optJSONArray("v")
            val out = Line(id(l.opt("id")), of(l.opt("group"), Group.EXPENSE) { it.key }, text(l.opt("name")), of(l.opt("kind"), Kind.FIXED) { it.key },
                text(l.opt("note"), 200), yes(l.opt("salary")), v = DoubleArray(12) { total(f?.opt(it), v?.opt(it)) })
            if (out.kind == Kind.WEEKLY) { out.price = total(l.opt("pf"), l.opt("price")); out.times = round(amount(l.opt("times"))).coerceIn(0, 14); out.round = yes(l.opt("round")) }
            if (out.kind == Kind.LINK) out.link = l.opt("link") as? String
            val every = amount(l.opt("every"))
            if (every == 2.0 || every == 3.0) { out.every = every.toInt(); out.due = round(amount(l.opt("due"))).coerceIn(0, out.every - 1) }
            return out
        }
        private fun repairPlan(p: JSONObject): Plan {
            val lines = p.list("lines").mapTo(ArrayList(), ::repairLine)
            for (l in lines) if (l.kind == Kind.LINK && lines.none { it.id == l.link && it !== l }) { l.kind = Kind.FIXED; l.link = null }
            val year = round(amount(p.opt("year"))).let { if (it == 0) LocalDate.now().year else it }
            return Plan(id(p.opt("id")), year.coerceIn(1990, 2200), lines, stamp(p.opt("created")), stamp(p.opt("updated")))
        }
        private fun stamp(v: Any?) = amount(v).toLong().let { if (it == 0L) now() else it }

        fun repair(s: JSONObject): State {
            val st = s.optJSONObject("settings")
            val capacity = amount(st?.opt("capacity"))
            val settings = Settings(st?.str("currency")?.takeIf { Regex("^[A-Z]{3}$").matches(it) } ?: "COP",
                round(amount(if (st?.has("payday") == true) st.opt("payday") else 25)).let { if (it == 0) 25 else it }.coerceIn(1, 31),
                of(st?.opt("shift"), Shift.BEFORE) { it.key }, if (capacity > 0 && capacity < 1) capacity else 0.35)
            var plans: MutableList<Plan> = s.list("plans").mapTo(ArrayList(), ::repairPlan)
            if (plans.isEmpty()) plans.add(starterPlan(LocalDate.now().year))
            plans = plans.distinctBy { it.year }.sortedBy { it.year }.toMutableList() // one planner a year
            val active = plans.find { it.id == s.opt("activePlan") } ?: plans.find { it.year == LocalDate.now().year } ?: plans.last()

            val sp = s.optJSONObject("spending")
            val spending = Spending()
            sp?.optJSONArray("tracked")?.let { a -> spending.tracked = (0 until a.length()).map { text(a.opt(it)) }.filter { it.isNotEmpty() }.distinct().toMutableList() }
            // the next pay period counted in what is free, its pay having come early (until its payday)
            (sp?.opt("withNext") as? String)?.let { if (Model.keyPeriod(it) != null) spending.withNext = it }
            sp?.optJSONObject("periods")?.let { all ->
                for (key in all.keys()) {
                    val rec = all.optJSONObject(key)
                    if (Model.keyPeriod(key) == null || rec == null) continue
                    val out = Period()
                    rec.optJSONObject("budgets")?.let { o -> for (k in o.keys()) (o.opt(k) as? Number)?.let { out.budgets[text(k)] = it.toDouble() } }
                    rec.optJSONObject("paid")?.let { o -> for (k in o.keys()) if (yes(o.opt(k))) out.paid[text(k)] = true }
                    rec.list("entries").mapTo(out.entries) { Entry(id(it.opt("id")), text(it.opt("envelope")), text(it.opt("note"), 80), amount(it.opt("amount")), date(it.opt("date"))) }
                    spending.periods[key] = out
                }
            }

            val b = s.optJSONObject("balance")
            val balance = Balance(
                b.list("accounts").mapTo(ArrayList()) { Account(id(it.opt("id")), text(it.opt("name")), of(it.opt("kind"), AccountKind.SPENDING) { k -> k.key }, total(it.opt("f"), it.opt("amount"))) },
                b.list("pots").mapTo(ArrayList()) { p ->
                    Pot(id(p.opt("id")), text(p.opt("name")), total(p.opt("f"), p.opt("saved")), text(p.opt("line")), p.list("extras").mapTo(ArrayList()) { x ->
                        val kind = of(x.opt("kind"), ExtraKind.AMOUNT) { it.key }
                        Extra(kind, text(x.opt("ref"), 40).ifEmpty { null }, text(x.opt("name")).ifEmpty { null }, if (kind == ExtraKind.AMOUNT) amount(x.opt("amount")) else 0.0)
                    })
                },
                b.list("funds").mapTo(ArrayList()) { Fund(id(it.opt("id")), text(it.opt("name")), of(it.opt("kind"), FundKind.OTHER) { k -> k.key }, amount(it.opt("amount"))) },
                b.list("salaries").mapTo(ArrayList()) { Salary(id(it.opt("id")), text(it.opt("company")), date(it.opt("date")), amount(it.opt("amount")), yes(it.opt("est")), if (yes(it.opt("est"))) amount(it.opt("growth")) else 0.0) },
            )
            return State(settings, plans, active.id, spending, balance, stamp(s.opt("created")), stamp(s.opt("updated")), s.opt("fresh") == true)
        }

        // ---------------------------------------------------------------- as text, as the web app wrote it
        fun serialize(s: State, exported: String? = null): JSONObject {
            fun <X> list(of: List<X>, make: (X) -> JSONObject) = JSONArray().also { a -> of.forEach { a.put(make(it)) } }
            fun obj(vararg all: Pair<String, Any?>) = JSONObject().also { o -> all.forEach { (k, v) -> if (v != null) o.put(k, v) } }
            val out = obj("app" to "monthwise", "exported" to exported, "version" to 1, // `app`: a backup's mark, kept from the first name
                "settings" to s.settings.let { obj("currency" to it.currency, "payday" to it.payday, "shift" to it.shift.key, "capacity" to it.capacity) },
                "plans" to list(s.plans) { p ->
                    obj("id" to p.id, "year" to p.year, "lines" to list(p.lines) { l ->
                        obj("id" to l.id, "group" to l.group.key, "name" to l.name, "kind" to l.kind.key, "note" to l.note.ifEmpty { null }, "salary" to (if (l.salary) true else null),
                            "price" to (if (l.kind == Kind.WEEKLY) l.price else null), "times" to (if (l.kind == Kind.WEEKLY) l.times else null), "round" to (if (l.kind == Kind.WEEKLY) l.round else null),
                            "link" to (if (l.kind == Kind.LINK) l.link else null), "v" to JSONArray().also { a -> l.v.forEach { a.put(it) } },
                            "every" to (if (l.every > 1) l.every else null), "due" to (if (l.every > 1) l.due else null))
                    }, "created" to p.created, "updated" to p.updated)
                },
                "activePlan" to s.activePlan,
                "spending" to obj("tracked" to JSONArray(s.spending.tracked), "withNext" to s.spending.withNext, "periods" to JSONObject().also { o ->
                    s.spending.periods.forEach { (key, rec) ->
                        o.put(key, obj("budgets" to JSONObject(rec.budgets.toMap()), "paid" to JSONObject(rec.paid.toMap()), "entries" to list(rec.entries) {
                            obj("id" to it.id, "envelope" to it.envelope, "note" to it.note, "amount" to it.amount, "date" to (it.date ?: JSONObject.NULL))
                        }))
                    }
                }),
                "balance" to obj(
                    "accounts" to list(s.balance.accounts) { obj("id" to it.id, "name" to it.name, "kind" to it.kind.key, "amount" to it.amount) },
                    "pots" to list(s.balance.pots) { p ->
                        obj("id" to p.id, "name" to p.name, "saved" to p.saved, "line" to p.line, "extras" to list(p.extras) { x ->
                            obj("kind" to x.kind.key, "ref" to x.ref, "name" to x.name, "amount" to (if (x.kind == ExtraKind.AMOUNT) x.amount else null))
                        })
                    },
                    "funds" to list(s.balance.funds) { obj("id" to it.id, "name" to it.name, "kind" to it.kind.key, "amount" to it.amount) },
                    "salaries" to list(s.balance.salaries) {
                        obj("id" to it.id, "company" to it.company, "date" to (it.date ?: JSONObject.NULL), "amount" to it.amount, "est" to (if (it.est) true else null), "growth" to (if (it.est) it.growth else null))
                    }),
                "created" to s.created, "updated" to s.updated)
            if (s.fresh) out.put("fresh", true)
            return out
        }
    }
}
