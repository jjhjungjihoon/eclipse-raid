package com.eclipse.raid.core

import java.util.Random

enum class SlotKind { PLAYER, AI_MERC, REMOTE_HOST }

data class PartySlot(
    val name: String,
    val classId: ClassId,
    val roleLabel: String,
    val kind: SlotKind,
    val waiting: Boolean = false
)

/** A 4-slot raid party room. Local prototype: the room lives on this device, empty seats fill with AI mercenaries. */
class PartyRoom(
    val code: String,
    val hostIsPlayer: Boolean,
    val slots: MutableList<PartySlot>
) {
    val waitingCount: Int get() = slots.count { it.waiting }
    val isFull: Boolean get() = waitingCount == 0
    val filledCount: Int get() = slots.count { !it.waiting }
}

object PartyRooms {
    const val CODE_LENGTH = 6

    /** No 0/O/1/I so codes are easy to read aloud and type. */
    const val ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    const val AI_WAITING_LABEL = "AI 용병 대기"

    fun generateCode(random: Random = Random()): String = buildString {
        repeat(CODE_LENGTH) { append(ALPHABET[random.nextInt(ALPHABET.length)]) }
    }

    fun normalize(input: String): String = input.trim().uppercase().filter { it.isLetterOrDigit() }

    fun isValid(code: String): Boolean = code.length == CODE_LENGTH && code.all { it in ALPHABET }

    private fun aiWaitingSlot(c: ClassId): PartySlot =
        PartySlot(AI_WAITING_LABEL, c, c.displayName + " · AI 용병", SlotKind.AI_MERC, waiting = true)

    private fun aiFilledSlot(c: ClassId): PartySlot =
        PartySlot(RaidBalance.AI_NAMES[c] ?: c.heroName, c, c.displayName + " · AI 용병", SlotKind.AI_MERC, waiting = false)

    /** 방 만들기: the player hosts, the three AI mercenary seats start on standby. */
    fun createRoom(code: String, playerClass: ClassId, playerName: String): PartyRoom {
        val slots = ArrayList<PartySlot>()
        slots.add(
            PartySlot(
                playerName.ifBlank { "비서투" }, playerClass,
                "파티장 · ${playerClass.displayName}", SlotKind.PLAYER
            )
        )
        for (c in RaidBalance.AI_CLASSES) slots.add(aiWaitingSlot(c))
        return PartyRoom(code, hostIsPlayer = true, slots = slots)
    }

    /** 코드로 참가: the room host is shown as a remote leader, the player takes slot 2, AI seats remain. */
    fun joinRoom(code: String, playerClass: ClassId, playerName: String): PartyRoom {
        val slots = ArrayList<PartySlot>()
        slots.add(PartySlot("원정대장", ClassId.GREATSWORD, "파티장 · 다른 원정대", SlotKind.REMOTE_HOST, waiting = false))
        slots.add(
            PartySlot(
                playerName.ifBlank { "비서투" }, playerClass,
                "참가자 · ${playerClass.displayName}", SlotKind.PLAYER
            )
        )
        val aiClasses = RaidBalance.AI_CLASSES.filter { it != ClassId.GREATSWORD }
        for (c in aiClasses) slots.add(aiWaitingSlot(c))
        return PartyRoom(code, hostIsPlayer = false, slots = slots)
    }

    /** AI 용병으로 채우기: every waiting seat gets its named AI companion. */
    fun fillAi(room: PartyRoom): PartyRoom {
        for (i in room.slots.indices) {
            val s = room.slots[i]
            if (s.waiting && s.kind == SlotKind.AI_MERC) {
                room.slots[i] = aiFilledSlot(s.classId)
            }
        }
        return room
    }
}
