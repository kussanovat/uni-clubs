import { pool } from './pool.js';

export async function createEventRegistration(event_id, user_id) {
    const [result] = await pool.query(`
        INSERT INTO event_registrations (event_id, user_id, status)
        VALUES (?, ?, ?)
        `, [event_id, user_id, 'pending'])
    return result.insertId
}

export async function getEventRegistrationsByEventId(event_id) {
    const [result] = await pool.query(`
        SELECT * FROM event_registrations
        WHERE event_id = ?
        `, [event_id])
    return result
}

export async function getEventRegistrationsByUserId(user_id) {
    const [result] = await pool.query(`
        SELECT * FROM event_registrations
        WHERE user_id = ?
        `, [user_id])
    return result
}

export async function updateEventRegistrationStatus(event_id, user_id, status) {
    const [result] = await pool.query(`
        UPDATE event_registrations
        SET status = ?
        WHERE event_id = ? AND user_id = ?
        `, [status, event_id, user_id])
    return result.affectedRows
}

export async function declinePendingEventRegistrationsByEventId(event_id) {
    const [result] = await pool.query(`
        UPDATE event_registrations
        SET status = 'declined'
        WHERE event_id = ? AND status = 'pending'
        `, [event_id])
    return result.affectedRows
}

export async function acceptPendingEventRegistrationsByEventId(event_id) {
    const [result] = await pool.query(`
        UPDATE event_registrations
        SET status = 'registered'
        WHERE event_id = ? AND status = 'pending'
        `, [event_id])
    return result.affectedRows
}

export async function deleteEventRegistration(event_id, user_id) {
    const [result] = await pool.query(`
        DELETE FROM event_registrations
        WHERE event_id = ? AND user_id = ?
        `, [event_id, user_id])
    return result.affectedRows
}

export async function getEventRegistration(event_id, user_id) {
    const [result] = await pool.query(`
        SELECT * FROM event_registrations
        WHERE event_id = ? AND user_id = ?
        `, [event_id, user_id])
    return result[0]
}

export async function upsertEventRegistration(event_id, user_id) {
    const [result] = await pool.query(`
        INSERT INTO event_registrations (event_id, user_id, status)
        VALUES (?, ?, 'registered')
        ON DUPLICATE KEY UPDATE
            status = 'registered',
            registered_at = CURRENT_TIMESTAMP
        `, [event_id, user_id])
    return result.affectedRows
}

