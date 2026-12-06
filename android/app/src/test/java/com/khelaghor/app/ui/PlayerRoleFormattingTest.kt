package com.khelaghor.app.ui

import org.junit.Assert.assertEquals
import org.junit.Test

class PlayerRoleFormattingTest {
    @Test
    fun `formats known player roles in Bangla`() {
        assertEquals("ব্যাটার", formatPlayerRole("BATTER"))
        assertEquals("বোলার", formatPlayerRole("BOWLER"))
        assertEquals("উইকেটকিপার", formatPlayerRole("WICKET_KEEPER"))
        assertEquals("অলরাউন্ডার", formatPlayerRole("ALL_ROUNDER"))
    }

    @Test
    fun `preserves unknown roles and gives blank roles a fallback`() {
        assertEquals("SPECIALIST", formatPlayerRole("SPECIALIST"))
        assertEquals("খেলোয়াড়", formatPlayerRole(""))
    }
}
