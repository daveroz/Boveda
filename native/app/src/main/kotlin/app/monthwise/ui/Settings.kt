package app.monthwise.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import app.monthwise.model.Model
import app.monthwise.model.Shift
import app.monthwise.model.Words.T
import java.time.LocalDate
import java.time.YearMonth
import java.time.temporal.ChronoUnit

val OFTEN = listOf("off" to "Off", "daily" to "Daily", "weekly" to "Weekly", "monthly" to "Monthly")
val Shift.says get() = when (this) { Shift.BEFORE -> "Friday before"; Shift.AFTER -> "Monday after"; Shift.NONE -> "Same day" }

/** The next payday: its date (moved off a weekend as set), how far away it is, and, when it moved, why. */
class NextPayday(app: App) {
    private val s = app.settings; private val p = Model.periodOf(app.today(), s)
    val date: LocalDate = Model.period(p.year, p.month, s).next
    private val set = p.plus(1).let { n -> YearMonth.of(n.year, n.month + 1).let { it.atDay(s.payday.coerceIn(1, it.lengthOfMonth())) } }
    val why = if (set == date) "" else T(if (s.shift == Shift.AFTER) "Day {n} falls on a {wd}, so you're paid the Monday after." else "Day {n} falls on a {wd}, so you're paid the Friday before.", "n" to set.dayOfMonth, "wd" to Say.weekday(set))
    val away = ChronoUnit.DAYS.between(app.today(), date).let { if (it <= 1) T("Tomorrow") else T("{n} days away", "n" to it) }
}

@Composable
fun Settings(app: App, stage: @Composable (@Composable ColumnScope.() -> Unit) -> Unit) {
    val st = app.phone.backup(); val q = app.quick; val s = app.settings
    stage {
        Block { LastBackup(st, st.busy || q != null && !q.done) }
        Block(BLOCK) {
            if (!st.connected) Pill(T("Connect Google Drive"), Modifier.fillMaxWidth(), lit = true, rests = st.busy) { app.phone.connect(); app.draw() }
            else { val busy = st.busy || q != null && !q.done; Pill(if (q?.done == true) T("Backed up") else if (busy) T("Backing up…") else T("Back up now"), Modifier.fillMaxWidth(), lit = true, rests = busy, sign = Sign.CHECK.takeIf { q?.done == true }) { app.backUp() } }
        }
    }
    Rest {
        Block(BLOCK) { Card {
            if (st.setup) Column(Modifier.padding(16.dp, 16.dp, 16.dp, 16.dp)) {
                Say(T("Google lets the app into Drive only once it's registered in Google Cloud, a one-time setup (see the README). Register it with these two, exactly:"), Type.text, Ink.SOFT, Modifier.padding(bottom = 8.dp))
                SelectionContainer { Say("${st.name}\nSHA-1 ${st.sha1}", Type(500, 12, 1.5).copy(fontFamily = FontFamily.Monospace), Ink.SOFT) }
            }
            if (st.connected) {
                Row2(Sign.CALENDAR, T("Automatic backups"), if (st.wifiOnly) T("Wi-Fi only") else T("Any network"), T(OFTEN.first { it.first == st.frequency }.second), line = st.setup) { app.open(Dlg.AutoBackup()) }
                Row2(Sign.DOWNLOAD, T("Restore"), enabled = !st.busy) { app.open(Dlg.RestoreFrom()) }
            } else Row2(Sign.DOWNLOAD, T("Restore from a file"), line = st.setup) { app.phone.pickFile() }
            Row2(Sign.SHARE, T("Save a backup file")) { app.exportFile() }
            if (st.connected) Item(null, Modifier.cue(Part.ITEM), true) {
                Icon(Sign.PERSON, 20.dp, Ink.ACCENT, Modifier.padding(end = 4.dp))
                Column(Modifier.weight(1f)) { Say(if (st.account != null) T("Signed in") else T("Signed in to Google Drive"), Type.name); if (st.account != null) Say(st.account, Type.detail, Ink.SOFT, Modifier.padding(top = 4.dp), lines = 1) }
                Box(Modifier.height(32.dp).clickable(remember { MutableInteractionSource() }, null) { app.phone.feel("tap"); app.phone.disconnect(); app.draw() }, Alignment.Center) { Say(T("Disconnect"), Type.value, Ink.ACCENT, wraps = false) }
            }
        } }
        Block { Hint(T("A copy of everything goes to a Bóveda folder in your own Google Drive, as often as you choose. Restoring one replaces what is on this phone. Bóveda has no server.")) }
        val next = NextPayday(app)
        Block { Head(T("Payday")) { Say(upFirst(Say.longDay(next.date)), Type.value, Ink.SOFT, lines = 1) } }
        Block { Card {
            Say((if (next.why.isEmpty()) "" else next.why + " ") + next.away + ".", Type.detail, Ink.SOFT, Modifier.padding(16.dp, 16.dp, 16.dp, 4.dp))
            Row2(Sign.CALENDAR, T("Day of the month"), value = "${s.payday}", line = false) { app.open(Dlg.Payday()) }
            Row2(Sign.SWAP, T("On a weekend"), value = T(s.shift.says)) { app.open(Dlg.Payday()) }
        } }
        Block { Hint(T("Each month runs from one payday to the next, so changing it changes every month's weeks.")) }
        val lock = app.phone.lock() // on or off, on a phone with a screen lock of its own
        if (lock != "none") {
            Block { Head(T("Lock")) }
            Block { Flip(T("Open with your fingerprint"), lock == "on") { app.phone.setLock(it); app.draw() } }
            Block { Hint(T("Asked when you open the app, and when you come back after a minute away. Your phone's PIN, pattern or password works too.")) }
        }
    }
}
/** A row to tap: its sign, its name, what it is set to, and a chevron. */
@Composable
private fun Row2(sign: Sign, name: String, detail: String? = null, value: String? = null, line: Boolean = true, enabled: Boolean = true, on: () -> Unit) = Item(on, Modifier.cue(Part.ITEM), line, enabled = enabled) {
    Icon(sign, 20.dp, Ink.ACCENT, Modifier.padding(end = 4.dp)); Words(name, detail)
    if (value != null) Say(value, Type.value, Ink.SOFT, wraps = false); Icon(Sign.CHEVRON, 16.dp, Ink.SOFT)
}
/** When the last one went, and its size, or what went wrong. */
@Composable
private fun LastBackup(st: Backup, busy: Boolean) = Column(Modifier.fillMaxWidth().background(Ink.CARD, RoundedCornerShape(12.dp)).padding(16.dp)) {
    Say(T(if (st.connected) "Last backup" else "Google Drive backup"), Type.label, Ink.LABEL, Modifier.cue(Part.LABEL))
    Row(Modifier.padding(top = 4.dp).fillMaxWidth(), Arrangement.SpaceBetween) {
        Say(if (!st.connected) T("Not connected") else if (st.last > 0) upFirst(Say.ago(st.last)) else T("None yet"), Type(500, 22, 1.1), modifier = Modifier.alignByBaseline())
        val more = if (busy) T("Working…") else if (st.connected && st.last > 0 && st.error == null) T("{size} in Google Drive", "size" to Say.size(st.lastSize)) else null
        if (more != null) Say(more, Type.detail, Ink.SOFT, Modifier.alignByBaseline())
    }
    if (!busy && (st.error != null || !st.connected)) Row(Modifier.padding(top = 4.dp)) {
        if (st.error != null) Icon(Sign.ALERT, 14.dp, Ink.SHORT, Modifier.padding(top = 3.dp, end = 6.dp))
        Say(if (st.error != null) T(if (st.connected) "Last try failed: {e}" else "Couldn't connect: {e}", "e" to st.error) else T("Connect it once, then backups run on their own."), Type.detail, Ink.SOFT)
    }
}
