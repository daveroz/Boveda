package app.monthwise.ui

import android.graphics.Bitmap
import android.graphics.Canvas
import android.view.MotionEvent
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.toArgb
import app.monthwise.light.Light
import app.monthwise.model.Account
import app.monthwise.model.AccountKind
import app.monthwise.model.Entry
import app.monthwise.model.Fund
import app.monthwise.model.FundKind
import app.monthwise.model.Group
import app.monthwise.model.Kind
import app.monthwise.model.Model
import app.monthwise.model.Pot
import app.monthwise.model.Salary
import app.monthwise.model.Store
import app.monthwise.model.Words
import java.util.Locale
import java.util.concurrent.TimeUnit
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowLooper

/** What changes is shown at once: after each change the open page looks as if it were drawn from nothing. */
@RunWith(RobolectricTestRunner::class) @Config(sdk = [34], qualifiers = "w390dp-h2400dp-mdpi", application = android.app.Application::class) @GraphicsMode(GraphicsMode.Mode.NATIVE)
class ShowsTest {
    private var epoch by mutableIntStateOf(0)
    private val stale = ArrayList<String>(); private val still = ArrayList<String>()
    private lateinit var a: ComponentActivity; private lateinit var app: App
    private fun idle(ms: Long = 60) = ShadowLooper.idleMainLooper(ms, TimeUnit.MILLISECONDS)
    private fun look(): Bitmap { val v = a.window.decorView; val b = Bitmap.createBitmap(v.width, v.height, Bitmap.Config.ARGB_8888); repeat(2) { idle(); v.draw(Canvas(b)) }; return b }
    private fun start(made: App) {
        a = Robolectric.buildActivity(ComponentActivity::class.java).setup().get(); Type.load(a.assets); val light = Light(a); app = made
        a.setContent { key(epoch) { Home(app, light, calm = true, moves = false) } }; idle(300)
    }
    /** Does it, and compares what the page then shows with the same page drawn from nothing. */
    private fun does(what: String, f: App.() -> Unit) {
        val was = look(); app.f(); idle(700); val shows = look(); epoch++; idle(300); val is_ = look()
        if (!shows.sameAs(is_)) stale += what
        if (was.sameAs(is_)) still += what
    }
    @Test fun shows() {
        Words.speak(Locale("en")); start(App(Store(null, {}), NoPhone()))
        app.store.addPlan(app.plan.year + 1, app.plan.id); app.store.addPlan(app.plan.year + 1, null); app.store.open(app.store.plans[0].id); app.draw(); idle(300)
        does("a fresh start") { startFresh() }
        does("the next year") { open(store.plans[1]) }
        does("the year after") { open(store.plans[2]) }
        does("the first year again") { open(store.plans[0]) }
        does("the year beside it, tapped") { tapBeside() }; assertEquals(app.store.plans[1].id, app.plan.id)
        does("the first year, once more") { open(store.plans[0]) }
        does("a month") { pickMonth((shownMonth + 2) % 12) }
        does("another year, with a month picked") { open(store.plans[1]) }
        does("back to the first") { open(store.plans[0]) }
        does("the year moved") { moveYear(-1) }
        for (g in Group.entries) { does("the group $g") { show(g) }
            val l = app.plan.lines.firstOrNull { it.group == g && it.kind == Kind.FIXED } ?: continue
            does("an amount of $g") { change { l.v = DoubleArray(12) { 1_234_567.0 } } }; does("a name of $g") { rename(l, "Something else") } }
        does("a line moved up") { up(plan.lines.last { it.group == group }) }
        does("a line deleted") { delete(plan.lines.first { it.group == group }) }
        does("a year of its own") { copyPlan() }
        does("the year deleted") { deletePlan() }
        does("Spending") { go(Tab.SPENDING) }
        for (k in listOf(0, 2, 1)) does("pay period $k") { pickPeriod(periods[k]) }
        does("something tracked") { track("Something else", !tracked("Something else")) }
        app.store.spending.tracked.firstOrNull()?.let { n ->
            does("a budget") { budget(n, 777_000.0) }; does("something spent") { change { entries += Entry(Store.uid(), n, "Here", 55_000.0, today().toString()) } } }
        Model.spending(app)?.let { n -> does("a bill paid") { paid(n) } }
        does("Balance") { go(Tab.BALANCE) }
        does("an account") { change { store.balance.accounts += Account(Store.uid(), "An account", AccountKind.SPENDING, 5_000_000.0) } }
        does("its amount") { change { store.balance.accounts.last().amount = 1_000_000.0 } }
        does("the next pay period counted") { countNext(true) }
        does("savings") { show(Section.SAVINGS) }
        does("a pot") { change { store.balance.pots += Pot(Store.uid(), "A pot", 900_000.0, "") } }
        does("what it holds") { change { store.balance.pots.last().saved = 400_000.0 } }
        does("funds") { show(Section.FUNDS) }
        does("a fund") { change { store.balance.funds += Fund(Store.uid(), "A fund", FundKind.PENSION, 900_000.0) } }
        does("its amount, too") { change { store.balance.funds.last().amount = 800_000.0 } }
        does("salaries") { show(Section.SALARY) }
        does("a salary") { change { store.balance.salaries += Salary(Store.uid(), "Somewhere", "2024-02-01", 9_000_000.0) } }
        does("its raise") { change { store.balance.salaries.last().amount = 9_900_000.0 } }
        does("Settings") { go(Tab.SETTINGS) }
        does("the payday") { change { settings.payday = 12 } }
        does("the planner after all that") { go(Tab.PLANNER) }
        println("nothing to see from: $still"); assertEquals("what the page still shows as it was", emptyList<String>(), stale)
    }
    /** A finger on the choice to the right of the chosen one in the page's first switch, found by its old gold. */
    private fun tapBeside() {
        val b = look(); System.getProperty("boveda.out")?.let { java.io.File(it, "tap.png").outputStream().use { o -> b.compress(Bitmap.CompressFormat.PNG, 100, o) } }; val gold = Ink.FILL.toArgb(); val y = (0 until b.height).first { y -> (0 until b.width).count { b.getPixel(it, y) == gold } > 40 } + 18
        val xs = (0 until b.width).filter { b.getPixel(it, y - 14) == gold }; val x = xs.last() + 30f; println("tap at $x, $y"); val at = android.os.SystemClock.uptimeMillis()
        for (what in listOf(MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP)) { a.window.decorView.dispatchTouchEvent(MotionEvent.obtain(at, at + 40, what, x, y.toFloat(), 0)); idle(40) }
    }
    private fun Model.spending(app: App) = app.store.active.lines.firstOrNull { it.group == Group.EXPENSE && it.name.isNotBlank() && !app.tracked(it.name) }?.name
}
