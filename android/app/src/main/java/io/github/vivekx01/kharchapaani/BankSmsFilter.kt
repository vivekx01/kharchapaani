package io.github.vivekx01.kharchapaani

/**
 * Decides which messages may be kept at all. Everything it rejects is dropped
 * without being stored. The detailed parsing happens later, in `src/core/parse`.
 */
object BankSmsFilter {
    /** Indian business senders look like "VM-HDFCBK" or "JD-SBIUPI-S". */
    private val header = Regex("^(?:[A-Z]{2}-)?([A-Z0-9]{3,11})(?:-([A-Z]))?$")

    private val banks = listOf(
        "HDFC", "SBI", "ICICI", "AXIS", "KOTAK", "PNB", "BOB", "CANBNK", "CANARA", "UNIONB", "IDFC",
        "INDUS", "YESB", "FEDB", "FEDER", "IDBI", "RBL", "AUBANK", "AUSFB", "BOIIND", "CENTBK", "INDBNK",
        "IOBCHN", "UCOBNK", "MAHABK", "PSBANK", "KBLBNK", "KVBANK", "SIBSMS", "PAYTMB", "AMEX",
        "ONECRD", "SCBANK", "HSBC", "CITI", "DBSBNK", "BAJAJF", "AIRBNK", "IPBMSG", "JKBANK",
    )

    private val secret =
        Regex("\\b(otp|one[- ]time pass(word|code)?|verification code|cvv)\\b", RegexOption.IGNORE_CASE)
    private val amount = Regex("(\\brs\\.?|\\binr\\.?|₹)\\s*\\d|\\b(debited|credited) by\\s+\\d", RegexOption.IGNORE_CASE)
    private val movement = Regex(
        "\\b(debited|credited|spent|sent|withdrawn|deposited|received|paid|deducted|refund(ed)?|reversed|reversal|cashback|emi)\\b",
        RegexOption.IGNORE_CASE,
    )

    fun isBankSender(sender: String?): Boolean {
        val match = header.matchEntire(sender?.trim()?.uppercase() ?: return false) ?: return false
        val (name, kind) = match.destructured
        // "-P" marks promotions. A name of digits only is a phone number or short code.
        return kind != "P" && name.any(Char::isLetter) && banks.any(name::contains)
    }

    fun isTransaction(text: String): Boolean =
        !secret.containsMatchIn(text) && amount.containsMatchIn(text) && movement.containsMatchIn(text)

    fun accepts(sender: String?, text: String): Boolean = isBankSender(sender) && isTransaction(text)
}
