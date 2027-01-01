package app.monthwise.model

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import java.io.File
import java.time.LocalDate
import kotlin.math.abs
import kotlin.math.max

/** Every figure, against those the web app works out from the same made-up planners (cases.json). */
@RunWith(RobolectricTestRunner::class)
class ModelTest {
    private var at = ""
    private fun same(what: String, want: Any?, got: Double?) {
        val w = if (want == null || want == JSONObject.NULL) null else (want as Number).toDouble()
        assertTrue("$at $what: $want, not $got", if (w == null || got == null) w == null && got == null else abs(w - got) <= 1e-9 * max(1.0, abs(w)))
    }
    private fun all(what: String, want: JSONArray, vararg got: Double?) { assertEquals("$at $what", want.length(), got.size); got.forEachIndexed { i, g -> same("$what $i", want.opt(i), g) } }
    private fun JSONArray.each(f: (Int, JSONObject) -> Unit) = (0 until length()).forEach { f(it, getJSONObject(it)) }

    private fun check(text: String) {
        val all = JSONObject(text)
        val sums = all.getJSONArray("sums")
        for (i in 0 until sums.length()) sums.getJSONArray(i).let { same(it.getString(0), it.opt(1), Model.calc(it.getString(0)).takeIf(Double::isFinite)); assertEquals(it.getString(0), it.getBoolean(2), Model.isFormula(it.getString(0))) }
        all.getJSONArray("cases").each { n, case ->
            val first = Store.repair(case.getJSONObject("state"))
            // and the same after it has been written and read again
            for (state in listOf(first, Store.repair(JSONObject(Store.serialize(first).toString())))) {
                val want = case.getJSONObject("figures")
                want.getJSONArray("plans").each { i, p ->
                    at = "case $n plan $i"
                    val plan = state.plans[i]; val c = Model.computePlan(plan, state.settings)
                    all("weeks", p.getJSONArray("weeks"), *c.weeks.map { it.toDouble() }.toTypedArray())
                    for (m in 0 until 12) {
                        assertEquals(at, p.getJSONArray("start").getString(m), c.periods[m].start.toString()); assertEquals(at, p.getJSONArray("next").getString(m), c.periods[m].next.toString())
                        val x = c.months[m]
                        all("month $m", p.getJSONArray("months").getJSONArray(m), x.income, x.expense, x.saving, x.debt, x.surplus, x.salary, x.capacity, x.expensePct, x.savingPct, x.debtPct, x.capacityPct)
                    }
                    plan.lines.forEachIndexed { k, l -> all(l.name, p.getJSONArray("values").getJSONArray(k), *c.values.getValue(l.id).toTypedArray()) }
                    all("year", p.getJSONArray("total"), c.total.income, c.total.expense, c.total.saving, c.total.debt, c.total.surplus, c.total.salary, c.total.capacity, c.total.weeks.toDouble())
                }
                want.getJSONArray("spend").each { _, p ->
                    at = "case $n ${p.getString("key")}"
                    val c = Model.computeSpending(state, p.getString("key"))
                    all("sums", p.getJSONArray("sums"), c.budget, c.spent, c.left, c.unpaid, c.aside, c.over.toDouble())
                    c.envelopes.forEachIndexed { i, e -> p.getJSONArray("env").getJSONArray(i).let { assertEquals(at, it.getString(0), e.name); all(e.name, JSONArray((1..6).map { k -> it.opt(k) }), e.budget, e.spent, e.left, e.share, e.planned, e.entries.size.toDouble()) } }
                    assertEquals(at, p.getJSONArray("bills").toString(), JSONArray(c.bills.map { JSONArray(listOf(it.name, it.amount, it.paid, it.due, it.every, it.months.joinToString(","), it.next)) }).toString())
                }
                want.getJSONArray("balance").each { _, p ->
                    at = "case $n ${p.getString("day")}"
                    val c = Model.computeBalance(state, LocalDate.parse(p.getString("day")))
                    assertEquals(at, listOf(p.getString("key"), p.getString("nextKey"), p.getBoolean("next"), p.getString("until"), p.opt("planYear")), listOf(c.spending.key, c.nextKey, c.next != null, c.until.toString(), c.planYear ?: JSONObject.NULL))
                    same("prev", p.opt("prev"), c.prev?.unpaid)
                    all("sums", p.getJSONArray("v"), c.have, c.owed, c.invested, c.everyday, c.potsSaved, c.spendable, c.saved, c.setAside, c.free, c.needs, c.fundsTotal, c.latestSalary, c.currentSalary?.amount ?: 0.0)
                    c.pots.forEachIndexed { i, x -> all(x.pot.name, p.getJSONArray("pots").getJSONArray(i), x.saved, x.toCome, x.estimate) }
                    c.salaries.forEachIndexed { i, x -> all("salary $i", p.getJSONArray("sal").getJSONArray(i), x.amount, x.rise) }
                }
            }
        }
    }

    @Test fun `every figure is the web app's`() = check(javaClass.getResource("/cases.json")!!.readText())
    /** A real backup's figures, which never come into the repository: -Dboveda.private=<cases made from it>. */
    @Test fun `and a backup's own`() { System.getProperty("boveda.private")?.let { check(File(it).readText()) } }

    @Test fun `a renamed line keeps what follows it`() {
        val s = Store(null, {})
        s.period("2026-01").entries += Entry("1", "Groceries", "", 5.0, null); s.period("2026-01").budgets["Groceries"] = 9.0
        s.renamed("groceries", "Food")
        assertEquals(listOf("Food", "Transport"), s.spending.tracked); assertEquals(9.0, s.period("2026-01").budgets["Food"]!!, 0.0); assertEquals("Food", s.period("2026-01").entries[0].envelope)
    }
    @Test fun `a planner copied to another year stands on its own`() {
        var kept = ""; val s = Store(null, { kept = it })
        val one = s.active; one.lines[1].v[0] = 7.0; one.lines += Line("x", Group.DEBT, "Same", Kind.LINK, link = one.lines[1].id)
        val two = s.addPlan(one.year + 1, one.id)!!
        assertEquals(7.0, Model.computePlan(two, s.settings).values.getValue(two.lines.last().id)[0], 0.0)
        assertTrue(two.lines.none { a -> one.lines.any { it.id == a.id } })
        assertEquals(s.plans.map { it.year }, Store(kept, {}).plans.map { it.year })
        assertEquals(null, s.addPlan(one.year, null))
    }
    @Test fun `what isn't a backup is refused`() {
        for (bad in listOf("", "[]", "{}", "{\"app\":\"other\",\"plans\":[]}")) assertTrue(bad, runCatching { Store.peek(bad) }.isFailure)
    }
    @Test fun `every phrase keeps its blanks in Spanish`() {
        val blanks = { s: String -> Regex("\\{\\w+\\}").findAll(s).map { it.value }.toSet() }
        for ((en, es) in Words.ES) assertEquals(en, blanks(en), blanks(es))
    }
}
