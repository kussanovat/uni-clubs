import { pool } from './pool.js';

// think about date conversion
export async function createEvent(title, club_id, description, event_date, location, is_registration_open = false, banner = null) {
    const [result] = await pool.query(`
        INSERT INTO events (title, club_id, description, event_date, location, is_registration_open, banner)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        `, [title, club_id, description, event_date, location, is_registration_open, banner])
    return result.insertId
}

export async function getAllEvents() {
    const [result] = await pool.query(`
        SELECT * FROM events
        `)
    return result
}

export async function getUpcomingEvents() {
    const [result] = await pool.query(`
        SELECT id, club_id, title, description, event_date, location, banner, is_registration_open
        FROM events
        WHERE event_date >= NOW()
        ORDER BY event_date ASC
        `)
    return result
}

export async function getEventsByClubId(club_id) {
    const [result] = await pool.query(`
        SELECT * FROM events
        WHERE club_id = ?
        `, [club_id])
    return result
}

export async function getEventById(id) {
    const [result] = await pool.query(`
        SELECT * FROM events
        WHERE id = ?
        `, [id])
    return result[0]
}

export async function updateEvent(id, title, description, event_date, location, is_registration_open = false, banner = null) {
    const [result] = await pool.query(`
        UPDATE events
        SET title = ?, description = ?, event_date = ?, location = ?, is_registration_open = ?, banner = ?
        WHERE id = ?
        `, [title, description, event_date, location, is_registration_open, banner, id])
    return result.affectedRows
}

export async function deleteEvent(id) {
    const [result] = await pool.query(`
        DELETE FROM events
        WHERE id = ?
        `, [id])
    return result.affectedRows
}

export async function getUserCalendarEvents(userId) {
    const [result] = await pool.query(`
        SELECT
            e.id,
            e.club_id,
            e.title,
            e.description,
            e.event_date,
            e.location,
            e.banner,
            c.name AS club_name,
            MAX(CASE WHEN er.user_id = ? AND er.status = 'registered' THEN 1 ELSE 0 END) AS is_registered
        FROM events e
        JOIN clubs c ON c.id = e.club_id
        LEFT JOIN club_memberships cm ON cm.club_id = e.club_id AND cm.user_id = ?
        LEFT JOIN event_registrations er ON er.event_id = e.id AND er.user_id = ? AND er.status = 'registered'
        WHERE cm.user_id IS NOT NULL OR er.user_id IS NOT NULL
        GROUP BY e.id, c.name
        ORDER BY e.event_date ASC
        `, [userId, userId, userId])
    return result
}
