package io.github.vivekx01.kharchapaani

import org.junit.Assert.assertEquals
import org.junit.Test

class BankSmsFilterTest {
    @Test
    fun `recognises bank senders`() {
        for (s in listOf("VM-HDFCBK", "JD-SBIUPI-S", "AX-ICICIT-T", "HDFCBK", "ad-axisbk-s")) {
            assertEquals(s, true, BankSmsFilter.isBankSender(s))
        }
    }

    @Test
    fun `rejects people, shops and promotions`() {
        for (s in listOf("+919800000000", "57575", "VM-SWIGGY-S", "VM-HDFCBK-P", "Amma", "", null)) {
            assertEquals("$s", false, BankSmsFilter.isBankSender(s))
        }
    }

    @Test
    fun `keeps transactions and drops secrets`() {
        val kept = listOf(
            "Rs 250.00 debited from A/c XX4821 to RAVI STORES",
            "A/C X9104 debited by 250.0 on date 28Dec26 trf to RAVI",
            "INR 450 spent using Card XX7742",
        )
        val dropped = listOf(
            "123456 is your OTP for a payment of Rs 540 debited at SWIGGY",
            "Use verification code 9912 to approve Rs 100 paid",
            "Your KYC is complete",
            "Get a loan of Rs 5,00,000 today",
        )
        for (t in kept) assertEquals(t, true, BankSmsFilter.isTransaction(t))
        for (t in dropped) assertEquals(t, false, BankSmsFilter.isTransaction(t))
    }
}
