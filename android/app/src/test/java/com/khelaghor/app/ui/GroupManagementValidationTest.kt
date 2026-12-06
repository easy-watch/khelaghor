package com.khelaghor.app.ui

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class GroupManagementValidationTest {
    @Test
    fun `accepts supported group counts only`() {
        assertTrue(isValidGroupCount(2))
        assertTrue(isValidGroupCount(4))
        assertFalse(isValidGroupCount(1))
        assertFalse(isValidGroupCount(5))
    }

    @Test
    fun `requires one supported valid assignment for every approved team`() {
        val approved = setOf("team-a", "team-b")
        assertTrue(isValidGroupAssignments(listOf(
            GroupAssignmentInput("team-a", "A"),
            GroupAssignmentInput("team-b", "B"),
        ), approved))

        assertFalse(isValidGroupAssignments(listOf(GroupAssignmentInput("team-a", "A")), approved))
        assertFalse(isValidGroupAssignments(listOf(
            GroupAssignmentInput("team-a", "A"),
            GroupAssignmentInput("team-b", "Z"),
        ), approved))
        assertFalse(isValidGroupAssignments(listOf(
            GroupAssignmentInput("team-a", "A"),
            GroupAssignmentInput("unknown", "B"),
        ), approved))
    }
}
