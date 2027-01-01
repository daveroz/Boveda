package app.monthwise.ui

import app.monthwise.model.Model
import app.monthwise.model.Words
import app.monthwise.model.Words.T
import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import java.util.Locale
import kotlin.math.abs
import kotlin.math.floor

/** How amounts, shares and days read: the web app's own ways, whatever the phone's own formats. */
object Say {
    private val whole = DecimalFormat("#,##0", DecimalFormatSymbols(Locale.US))
    private fun near(v: Double) = floor(v + .5) // halves up, as the web app rounds
    /** A whole amount, Nova's digits: 16,500,000; a minus sign when below zero. */
    fun money(v: Double): String = if (!v.isFinite()) "--" else near(v).let { (if (it < 0) "−" else "") + whole.format(abs(it)) }
    fun pct(share: Double?): String = when {
        share == null || !share.isFinite() -> "–"
        share > 0 && share < .005 -> "<1%"
        else -> "${near(share * 100).toLong()}%"
    }
    private val EN = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(' ')
    private val EN_LONG = "January February March April May June July August September October November December".split(' ')
    private val ES = "ene feb mar abr may jun jul ago sept oct nov dic".split(' ')
    private val ES_LONG = "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split(' ')
    private val EN_DAYS = "Monday Tuesday Wednesday Thursday Friday Saturday Sunday".split(' ')
    private val ES_DAYS = "lunes martes miércoles jueves viernes sábado domingo".split(' ')
    /** A month's name (0 to 11). */
    fun month(m: Int) = (if (Words.es) ES else EN)[m]
    fun longMonth(m: Int) = (if (Words.es) ES_LONG else EN_LONG)[m]
    private fun inDate(m: Int) = if (Words.es) ES[m] else if (m == 8) "Sept" else EN[m]
    fun day(d: LocalDate) = "${d.dayOfMonth} ${if (Words.es) "de " else ""}${inDate(d.monthValue - 1)}"
    fun weekday(d: LocalDate) = (if (Words.es) ES_DAYS else EN_DAYS)[d.dayOfWeek.value - 1]
    fun longDay(d: LocalDate) = weekday(d).take(3) + (if (Words.es) ", " else " ") + day(d)
    fun fullDay(d: LocalDate) = day(d) + (if (Words.es) " de " else " ") + d.year
    fun monthYear(d: LocalDate) = inDate(d.monthValue - 1) + (if (Words.es) " de " else " ") + d.year
    fun moment(d: LocalDateTime) = if (Words.es) "%d/%02d/%d, %d:%02d %s".format(d.dayOfMonth, d.monthValue, d.year, (d.hour + 11) % 12 + 1, d.minute, if (d.hour < 12) "a. m." else "p. m.")
        else "${fullDay(d.toLocalDate())}, %02d:%02d".format(d.hour, d.minute)
    fun date(iso: String?): LocalDate? = iso?.let { runCatching { LocalDate.parse(it) }.getOrNull() }
    fun ago(ts: Long, now: Long = System.currentTimeMillis()): String {
        if (ts == 0L) return T("never")
        val s = (now - ts) / 1000
        return when {
            s < 60 -> T("just now")
            s < 3600 -> T("{n} min ago", "n" to s / 60)
            s < 86400 -> T("{n} h ago", "n" to s / 3600)
            else -> fullDay(Instant.ofEpochMilli(ts).atZone(ZoneId.systemDefault()).toLocalDate())
        }
    }
    fun size(n: Long) = if (n >= 1048576) one(n / 1048576.0) + " MB" else "${maxOf(1, near(n / 1024.0).toLong())} KB"
    private fun one(v: Double) = String.format(Locale.US, "%.1f", v)
    /** A rise, with its sign: +8.5%. */
    fun rise(r: Double?) = r?.let { (if (it >= 0) "+" else "") + one(it * 100) + "%" } ?: ""
    /** ×2.4, as the language writes it. */
    fun times(v: Double) = (near(v * 10) / 10).let { if (it == floor(it)) "${it.toLong()}" else one(it).let { s -> if (Words.es) s.replace('.', ',') else s } }
    /** An axis's amounts: 20M. */
    fun compact(v: Double): String {
        fun short(x: Double) = one(x).removeSuffix(".0").let { if (Words.es) it.replace('.', ',') else it }
        return if (Words.es) when { v >= 1e6 -> short(v / 1e6) + "\u00A0M"; v >= 1e3 -> short(v / 1e3) + "\u00A0k"; else -> short(v) }
        else when { v >= 1e9 -> short(v / 1e9) + "B"; v >= 1e6 -> short(v / 1e6) + "M"; v >= 1e3 -> short(v / 1e3) + "K"; else -> short(v) }
    }

    // ---------------------------------------------------------------- amounts being typed
    fun group(raw: String): String {
        val s = raw.filter { it.isDigit() && it < '\u0080' || it == '.' }
        val dot = s.indexOf('.')
        val int = (if (dot < 0) s else s.substring(0, dot)).replace(Regex("^0+(?=\\d)"), "")
        val dec = if (dot < 0) null else s.substring(dot + 1).replace(".", "").take(2)
        return int.replace(Regex("\\B(?=(\\d{3})+(?!\\d))"), ",") + (if (dec == null) "" else ".$dec")
    }
    fun shown(v: Double?): String = if (v == null || !v.isFinite()) "" else (if (v < 0) "-" else "") + group(plain(near(abs(v) * 100) / 100))
    /** A number without a needless .0: 35, 12.5. */
    fun plain(v: Double): String = java.math.BigDecimal(v.toString()).stripTrailingZeros().toPlainString()
    fun parse(s: String): Double? = s.replace(",", "").trim().let { if (it.isEmpty() || it == ".") null else it.toDoubleOrNull() }
    /** A formula as it reads: 480000 + 95000 × 1.19. */
    fun pretty(f: String) = f.replace("*", " × ").replace("/", " ÷ ").replace(Regex("([^eE(,\\s])([+-])"), "$1 $2 ").replace(Regex("\\s+"), " ").trim()
    /** What is typed in an amount: its value, or null while it adds up to none; and whether it is a sum. */
    class Typed(val value: Double?, val sum: Boolean)
    fun typed(raw: String) = if (Model.isFormula(raw)) Typed(Model.calc(raw.trim()).takeIf { it.isFinite() }, true) else Typed(parse((if (raw.trim().startsWith("-")) "-" else "") + group(raw)), false)
}
