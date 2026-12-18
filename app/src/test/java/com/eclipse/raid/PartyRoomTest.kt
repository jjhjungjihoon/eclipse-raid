package com.eclipse.raid

import com.eclipse.raid.core.ClassId
import com.eclipse.raid.core.PartyRooms
import com.eclipse.raid.core.SlotKind
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Random

class PartyRoomTest {

    @Test
    fun generatedCodeHasSixUnambiguousCharacters() {
        val rng = Random(7)
        repeat(50) {
            val code = PartyRooms.generateCode(rng)
            assertEquals(6, code.length)
            assertTrue(PartyRooms.isValid(code))
            assertFalse(code.any { it in "01IO" })
            assertTrue(code.all { it in PartyRooms.ALPHABET })
        }
    }

    @Test
    fun normalizeUppercasesAndStripsSeparators() {
        assertEquals("AB23CD", PartyRooms.normalize(" ab-23 cd "))
        assertEquals("K7X2QP", PartyRooms.normalize("k7x2qp"))
    }

    @Test
    fun isValidRejectsWrongLengthAndAmbiguousLetters() {
        assertTrue(PartyRooms.isValid("K7X2QP"))
        assertFalse(PartyRooms.isValid("K7X2Q"))
        assertFalse(PartyRooms.isValid("K7X2QP9"))
        assertFalse(PartyRooms.isValid("K7X2QO")) // O is not in the alphabet
        assertFalse(PartyRooms.isValid("K7X2Q0"))
        assertFalse(PartyRooms.isValid("k7x2qp"))
    }

    @Test
    fun createRoomHostsPlayerAndLeavesThreeAiSeats() {
        val room = PartyRooms.createRoom("K7X2QP", ClassId.TWINBLADE, "비서투")
        assertEquals(4, room.slots.size)
        assertEquals("K7X2QP", room.code)
        assertTrue(room.hostIsPlayer)
        assertEquals(SlotKind.PLAYER, room.slots[0].kind)
        assertEquals(ClassId.TWINBLADE, room.slots[0].classId)
        assertEquals("비서투", room.slots[0].name)
        assertEquals(3, room.waitingCount)
        assertFalse(room.isFull)
    }

    @Test
    fun fillAiSeatsNamedCompanionsForEachClassRole() {
        val room = PartyRooms.createRoom("K7X2QP", ClassId.GREATSWORD, "비서투")
        PartyRooms.fillAi(room)
        assertEquals(0, room.waitingCount)
        assertTrue(room.isFull)
        val aiClasses = room.slots.drop(1).map { it.classId }.toSet()
        assertEquals(setOf(ClassId.GREATSWORD, ClassId.TWINBLADE, ClassId.MAGE), aiClasses)
        assertTrue(room.slots.drop(1).all { it.kind == SlotKind.AI_MERC && !it.waiting })
        assertTrue(room.slots.drop(1).any { it.name == "발레리아" })
        assertTrue(room.slots.drop(1).any { it.name == "카이" })
        assertTrue(room.slots.drop(1).any { it.name == "루나" })
    }

    @Test
    fun joinRoomPutsPlayerInSecondSlotAndKeepsRemoteHost() {
        val room = PartyRooms.joinRoom(PartyRooms.normalize("k7x2qp"), ClassId.MAGE, "비서투")
        assertEquals("K7X2QP", room.code)
        assertFalse(room.hostIsPlayer)
        assertEquals(SlotKind.REMOTE_HOST, room.slots[0].kind)
        assertEquals(SlotKind.PLAYER, room.slots[1].kind)
        assertEquals(ClassId.MAGE, room.slots[1].classId)
        assertEquals(4, room.slots.size)
        assertTrue(room.waitingCount >= 1)
        PartyRooms.fillAi(room)
        assertTrue(room.isFull)
    }
}
